-- Phase 4: accountability partners.
-- Paste this whole file into Supabase > SQL Editor and click Run (after phase2_schema.sql).
-- Safe to run more than once.
--
-- How it works:
--  1. Alex taps "Create invite code" -> create_invite() makes a pending row
--     with a random 6-character code that expires in 24 hours.
--  2. Alex shares the code with Sam (text, in person...).
--  3. Sam enters it -> claim_invite(code) puts Sam's id on that row.
--  4. Alex sees "Sam wants to be your partner" -> respond_invite(id, true/false).
--  5. Once 'accepted', each can READ the other's habits, daily log and name.
--     Nobody can ever WRITE the other's data: the write policies from phase 2
--     stay owner-only.
--
-- Security notes:
--  * The app can't insert or update partnerships directly (no grants). Every
--    change goes through the functions below, which check the rules.
--  * The functions are SECURITY DEFINER (they run with the table owner's
--    rights so they can find a code that isn't yours yet), so each one checks
--    auth.uid() itself and uses an empty search_path (a standard hardening
--    step against search_path hijacking).
--  * Guessing a code only creates a REQUEST the code's owner must accept.

-- ---------- profiles: the name your partners see ----------
create table if not exists public.profiles (
  user_id      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30 and display_name = btrim(display_name)),
  updated_at   timestamptz not null default now()
);

-- ---------- partnerships (also used for invites) ----------
create table if not exists public.partnerships (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade, -- made the code
  addressee_id uuid references auth.users (id) on delete cascade,          -- entered the code
  code         text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '24 hours',
  accepted_at  timestamptz,
  check (addressee_id is null or addressee_id <> requester_id),           -- no partnering with yourself
  check (status = 'pending' or addressee_id is not null)                  -- accepted needs two people
);

create index if not exists partnerships_requester_idx on public.partnerships (requester_id);
create index if not exists partnerships_addressee_idx on public.partnerships (addressee_id);

-- ---------- helper: are we accepted partners? ----------
create or replace function public.is_partner(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.partnerships p
    where p.status = 'accepted'
      and ((p.requester_id = auth.uid() and p.addressee_id = other)
        or (p.addressee_id = auth.uid() and p.requester_id = other))
  );
$$;

-- ---------- helper: are we linked at all (accepted, or a request in progress)? ----------
-- Used only for names, so you can see WHO entered your code before accepting.
create or replace function public.is_linked(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.partnerships p
    where p.addressee_id is not null
      and ((p.requester_id = auth.uid() and p.addressee_id = other)
        or (p.addressee_id = auth.uid() and p.requester_id = other))
  );
$$;

-- ---------- Row Level Security ----------
alter table public.profiles     enable row level security;
alter table public.partnerships enable row level security;

revoke all on public.profiles, public.partnerships from anon;
revoke all on public.partnerships from authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, delete on public.partnerships to authenticated;  -- no insert/update: use the functions

drop policy if exists "profiles: owner can read"     on public.profiles;
drop policy if exists "profiles: partners can read"  on public.profiles;
drop policy if exists "profiles: owner can insert"   on public.profiles;
drop policy if exists "profiles: owner can update"   on public.profiles;
create policy "profiles: owner can read"    on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
-- Names only: also visible while a request is pending, so you know who's asking.
create policy "profiles: partners can read" on public.profiles for select to authenticated using (public.is_linked(user_id));
create policy "profiles: owner can insert"  on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profiles: owner can update"  on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "partnerships: members can read"   on public.partnerships;
drop policy if exists "partnerships: members can delete" on public.partnerships;
create policy "partnerships: members can read" on public.partnerships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
-- Either person can end a partnership, cancel an invite, or withdraw a request.
create policy "partnerships: members can delete" on public.partnerships for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- Partners get READ-ONLY access to habits and the daily log. (Postgres
-- combines SELECT policies with OR: you see a row if it's yours OR your
-- partner's. Insert/update/delete policies stay owner-only.)
drop policy if exists "habits: partners can read"   on public.habits;
drop policy if exists "day_logs: partners can read" on public.day_logs;
create policy "habits: partners can read"   on public.habits   for select to authenticated using (public.is_partner(user_id));
create policy "day_logs: partners can read" on public.day_logs for select to authenticated using (public.is_partner(user_id));

-- ---------- functions the app calls ----------

-- Makes a new invite code (max 3 open codes per person, to limit spam).
create or replace function public.create_invite()
returns public.partnerships
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O or 1/I, easy to read out loud
  new_code text;
  bytes bytea;
  result public.partnerships;
begin
  if me is null then raise exception 'Not logged in'; end if;
  -- Clean up this user's expired, unclaimed codes.
  delete from public.partnerships
    where requester_id = me and addressee_id is null and expires_at < now();
  if (select count(*) from public.partnerships
      where requester_id = me and addressee_id is null) >= 3 then
    raise exception 'You already have 3 open invite codes. Use or cancel one first.';
  end if;
  loop
    bytes := uuid_send(gen_random_uuid()); -- 16 cryptographically random-ish bytes
    new_code := '';
    for i in 0..5 loop
      new_code := new_code || substr(alphabet, get_byte(bytes, i) % 32 + 1, 1);
    end loop;
    begin
      insert into public.partnerships (requester_id, code) values (me, new_code) returning * into result;
      return result;
    exception when unique_violation then
      -- extremely rare: code already used, try another
    end;
  end loop;
end;
$$;

-- Enter a friend's code. Returns the partnership (still pending until they accept).
create or replace function public.claim_invite(invite_code text)
returns public.partnerships
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.partnerships;
begin
  if me is null then raise exception 'Not logged in'; end if;
  select * into invite from public.partnerships
    where code = upper(btrim(invite_code)) and addressee_id is null and expires_at > now()
    for update;
  if not found then raise exception 'That code is invalid or expired.'; end if;
  if invite.requester_id = me then raise exception 'That is your own code. Send it to a friend.'; end if;
  if exists (select 1 from public.partnerships p
             where p.addressee_id is not null
               and ((p.requester_id = me and p.addressee_id = invite.requester_id)
                 or (p.addressee_id = me and p.requester_id = invite.requester_id))) then
    raise exception 'You are already connected (or have a request) with this person.';
  end if;
  update public.partnerships set addressee_id = me where id = invite.id returning * into invite;
  return invite;
end;
$$;

-- The code's owner accepts or declines a request.
create or replace function public.respond_invite(partnership_id uuid, accept boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not logged in'; end if;
  if accept then
    update public.partnerships set status = 'accepted', accepted_at = now()
      where id = partnership_id and requester_id = me and addressee_id is not null and status = 'pending';
  else
    delete from public.partnerships
      where id = partnership_id and requester_id = me and status = 'pending';
  end if;
  if not found then raise exception 'Request not found.'; end if;
end;
$$;

-- Only logged-in users may call these functions.
revoke execute on function public.is_partner(uuid), public.is_linked(uuid), public.create_invite(), public.claim_invite(text),
  public.respond_invite(uuid, boolean) from public, anon;
grant execute on function public.is_partner(uuid), public.is_linked(uuid), public.create_invite(), public.claim_invite(text),
  public.respond_invite(uuid, boolean) to authenticated;
