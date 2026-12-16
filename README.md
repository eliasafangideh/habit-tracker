# Habit Tracker

An accountability habit tracker for iOS and Android. Create habits, answer
"Did it?" every day, build streaks, and pair up with an accountability partner
who can see your progress. Miss a day and the app gives you some spoken tough
love; hit it and it hypes you up, in a realistic AI voice.

Built with **Expo (React Native + TypeScript)** and **Supabase** (Postgres,
Auth, Edge Functions), with a focus on **security**: every table is locked down
with Row Level Security, and no secret key ships in the app.

| Home | Progress | You missed it | You did it |
|---|---|---|---|
| ![Home](docs/screenshots/home.png) | ![Progress](docs/screenshots/progress.png) | ![Tough love](docs/screenshots/tough-love.png) | ![Celebrate](docs/screenshots/celebrate.png) |

| Partners | Partner view (read-only) |
|---|---|
| ![Partners](docs/screenshots/partners.png) | ![Partner view](docs/screenshots/partner-view.png) |

## Features
- **Habits:** name, days of the week, reminder time (12-hour with AM/PM).
- **Daily log:** a Yes/No answer for each habit, stored in the cloud.
- **Streaks and progress:** current streak, best streak, 30-day completion
  rate, and a monthly calendar. Rest days never break a streak.
- **Reminders:** local notifications at each habit's time with a rotating
  motivational quote.
- **Tough love / celebration screens:** spoken with an ElevenLabs AI voice
  through a Supabase Edge Function, with the phone's voice as a fallback and a
  remembered **mute** button.
- **Accountability partners:** invite by a 6-character code, accept or
  decline, then view each other's habits **read-only**, with a "missed
  yesterday" badge.
- **Accounts:** email + password sign up and log in; existing on-device data
  is uploaded on first login; in-app account deletion.

## Security highlights
See **[SECURITY.md](SECURITY.md)** for the full review. In short:
- Row Level Security on every table: users can only read and write their own
  rows, and partners can only **read**, and only after both agree.
- Partnership changes go through hardened `SECURITY DEFINER` functions
  (empty `search_path`, auth checks, expiring codes, open-code limits).
- Input is validated in the app **and** by database constraints.
- Only the Supabase publishable key is in the app (from `.env`). The
  ElevenLabs key lives server-side as an Edge Function secret.
- Policies were tested against Postgres by trying to break them with multiple
  users.

## Tech stack
- Expo SDK 58, React Native, TypeScript, Expo Router
- Supabase: Auth, Postgres + RLS, Edge Functions (Deno)
- expo-notifications, expo-audio, expo-speech, expo-file-system
- ElevenLabs text-to-speech
- Tests: Node's built-in test runner via `tsx`

## Project structure
```
src/app/            screens (file name = route): index, sign-in, habit-form,
                    progress, tough-love, celebrate, partners, partner
src/lib/            logic: supabase client, auth, storage, checkins, streaks,
                    partners, voice, notifications, theme
src/lib/__tests__/  unit tests (streaks, validation)
supabase/           SQL schema + RLS (run in order) and the voice Edge Function
```

## Run it yourself
1. `npm install --legacy-peer-deps`
2. Create a Supabase project. In the SQL Editor, run
   `supabase/phase2_schema.sql`, then `supabase/phase4_partners.sql`.
3. Copy `.env.example` to `.env` and fill in your project URL and
   **publishable** key.
4. (Optional AI voice) Deploy `supabase/functions/tough-love-voice` as an Edge
   Function with **Verify JWT** on, and add the secret `ELEVENLABS_API_KEY`.
   Deploy `supabase/functions/delete-account` the same way (Verify JWT on) so
   the in-app **Account → Delete account** works.
5. `npx expo start`, then scan the QR code with Expo Go.

Run the tests with `npm test`, and type-check with `npm run typecheck`.

## Roadmap
- Push notifications to a partner when you miss a day (needs a scheduled
  Edge Function and stored Expo push tokens). Today this is an in-app badge.
- Encrypted session storage (expo-secure-store).
- Per-user rate limit for the AI voice.

## What I learned
Built as a cybersecurity student learning mobile development: React Native and
TypeScript basics, designing RLS policies and testing them adversarially,
keeping secrets server-side, and validating input on both client and server.

## License
MIT. See [LICENSE](LICENSE).
