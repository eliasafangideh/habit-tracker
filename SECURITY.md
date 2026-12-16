# Security review

This document describes how Habit Tracker protects user data, what was
tested, and the known limitations. Reviewed December 2026.

## Threat model

| Asset | Threat | Main control |
|---|---|---|
| A user's habits and daily log | Another user (or a modified app) reads or changes them | Postgres Row Level Security (RLS) |
| Partner data | A partner tries to edit, or a stranger tries to read | Read-only partner policies, invite flow in `SECURITY DEFINER` functions |
| ElevenLabs API key (costs money) | Extracted from the app and abused | Key lives only in a Supabase Edge Function secret |
| Supabase service-role key | Full database bypass if leaked | Never used by the app; not in the repo |
| Login session | Stolen from the device | Supabase Auth, short-lived tokens (see limitations) |

The app is a public client: anyone can download it and read everything inside
it, including the Supabase URL and **publishable** key. That is expected. The
publishable key alone grants nothing; every request is checked by RLS using the
caller's signed login token (`auth.uid()`).

## Controls

### 1. Row Level Security on every table
`supabase/phase2_schema.sql`, `supabase/phase4_partners.sql`

- RLS is enabled on `habits`, `day_logs`, `profiles`, and `partnerships`.
- All access is revoked from the `anon` role (logged-out visitors get nothing).
- **Owner-only writes:** insert/update/delete policies require
  `auth.uid() = user_id`. Update policies also have `WITH CHECK`, so a row
  can't be "given away" to another user.
- `day_logs` inserts/updates also require that the referenced habit belongs to
  the caller, so nobody can attach entries to someone else's habit.
- `user_id` defaults to `auth.uid()`; the app never sends it.

### 2. Accountability partners are read-only and mutual
- Partners get an extra **SELECT-only** policy on `habits` and `day_logs`
  (`is_partner(user_id)`). Postgres ORs SELECT policies, but write policies
  stay owner-only, so a partner can read and never modify.
- Partnerships are created in three steps: the owner creates a code, the
  friend claims it, and the owner accepts it. Both sides consent.
- The app has **no INSERT/UPDATE grant** on `partnerships`. Changes go through
  `create_invite`, `claim_invite`, and `respond_invite`, which check every rule
  themselves (not your own code, only the code owner can accept, codes expire
  after 24 hours, max 3 open codes).
- Those functions are `SECURITY DEFINER` with `set search_path = ''` and
  fully-qualified names (prevents search-path hijacking). `EXECUTE` is revoked
  from `public`/`anon` and granted only to `authenticated`.
- Codes are 6 characters from a 32-symbol alphabet (~1 billion combinations),
  generated from `gen_random_uuid()`. Guessing a code only creates a request
  that its owner can decline.
- Either person can end the partnership; access stops immediately.

### 3. Input validation in two places
- Client: `src/lib/habit.ts` (`validateHabit`), sign-in checks, length limits
  on every text field.
- Database: `CHECK` constraints mirror the client rules: name 1-50 characters
  and trimmed, days 0-6 with at least one, time `HH:MM` (24-hour), status
  `done|missed`, plausible dates, display name 1-30, code format.
- Data read back from storage is re-validated (`isHabit`) instead of trusted.

### 4. Secrets
- Only `EXPO_PUBLIC_SUPABASE_URL` and the publishable key are in the app,
  loaded from `.env` (gitignored; `.env.example` shows the format).
- The ElevenLabs key is a Supabase secret, read only by
  `supabase/functions/tough-love-voice`. The function:
  - requires a valid user JWT (`Verify JWT` on), so only logged-in users can call it;
  - validates input (string, 1-500 characters);
  - logs upstream errors server-side and returns generic messages to the client.

### 5. Authentication
- Supabase Auth email + password, email confirmation on, minimum length 8
  (enforced in the dashboard and the app).
- Login errors don't reveal whether an email has an account.
- Logging out clears scheduled reminders so the next user of the device
  doesn't get them.
- **Account deletion** (App Store requirement) runs in the `delete-account`
  Edge Function. It identifies the caller from their own JWT (there is no user
  id parameter to tamper with) and uses the service key that only exists
  server-side. All user rows are removed by `on delete cascade`.

## Testing performed
- The RLS policies and partner functions were run against Postgres 16 with a
  mocked `auth.uid()`, with three users trying to break the rules:
  - a stranger sees 0 habits, logs, profiles, and partnerships;
  - a pending requester can't read the owner's data or accept their own request;
  - an accepted partner can read, but update/delete/insert on the partner's
    rows are refused and the data is unchanged;
  - after removal, access is gone; `anon` cannot call any function;
  - invalid names, days, times, and statuses are rejected by constraints.
- Unit tests (`npm test`) cover streak logic and input validation.

## Known limitations and next steps
- **Session tokens are stored unencrypted** in AsyncStorage on the device. A
  device-level attacker could read them. Next step: encrypt the session with a
  key kept in `expo-secure-store` (Keychain / Keystore).
- **No per-user rate limit on the voice function.** Text length is capped and
  the ElevenLabs key has a credit limit, but a logged-in user could still spend
  credits. Next step: a `voice_requests` table with a daily limit per user.
- **Invite codes are not rate-limited on claim attempts.** Brute force is
  impractical and harmless (requests need approval), but a limit would be nicer.
- **Partner alerts are in-app only** (a "missed yesterday" badge). Real push
  notifications need a scheduled server job and stored push tokens.
- Expo Go is a development client. A production build should use EAS Build.
