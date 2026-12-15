-- Phase 2 database: habits + the daily Yes/No log.
-- Paste this whole file into Supabase > SQL Editor and click Run.
-- It is safe to run more than once.
--
-- Security model:
--  * Row Level Security (RLS) is ON for every table. With RLS on, Postgres
--    hides every row unless a "policy" below allows it.
--  * Each row stores the owner's user id. The policies only allow a row
--    when that id equals auth.uid(): the id of the logged-in user, taken
--    from their signed login token (so it can't be faked by the app).
--  * Not-logged-in visitors (the "anon" role) get no access at all.
--  * The same input limits as the app (src/lib/habit.ts) are enforced here
--    too, so a modified app can't store bad data.

-- ---------- habits ----------
create table if not exists public.habits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null
                  check (char_length(name) between 1 and 50 and name = btrim(name)),
  -- Days of the week: 0 = Sunday ... 6 = Saturday.
  days          smallint[] not null
                  check (cardinality(days) between 1 and 7
                         and days <@ array[0,1,2,3,4,5,6]::smallint[]),
  -- 24-hour "HH:MM", e.g. "07:30".
  reminder_time text not null
                  check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at    timestamptz not null default now()
);

create index if not exists habits_user_id_idx on public.habits (user_id);

-- ---------- day_logs (did you do it? yes / no) ----------
create table if not exists public.day_logs (
  habit_id   uuid not null references public.habits (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The calendar day in the user's own time zone.
  day        date not null
               check (day between date '2020-01-01' and current_date + 2),
  status     text not null check (status in ('done', 'missed')),
  created_at timestamptz not null default now(),
  primary key (habit_id, day)   -- one answer per habit per day
);

create index if not exists day_logs_user_id_idx on public.day_logs (user_id);

-- ---------- Row Level Security ----------
alter table public.habits   enable row level security;
alter table public.day_logs enable row level security;

-- Logged-in users only; anonymous visitors get nothing.
revoke all on public.habits, public.day_logs from anon;
grant select, insert, update, delete on public.habits, public.day_logs to authenticated;

-- habits: you can only see and change your own.
drop policy if exists "habits: owner can read"   on public.habits;
drop policy if exists "habits: owner can insert" on public.habits;
drop policy if exists "habits: owner can update" on public.habits;
drop policy if exists "habits: owner can delete" on public.habits;

create policy "habits: owner can read" on public.habits
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "habits: owner can insert" on public.habits
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "habits: owner can update" on public.habits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);  -- can't hand a habit to someone else
create policy "habits: owner can delete" on public.habits
  for delete to authenticated using ((select auth.uid()) = user_id);

-- day_logs: your own rows, and only for habits that are also yours
-- (so nobody can attach log entries to another user's habit).
drop policy if exists "day_logs: owner can read"   on public.day_logs;
drop policy if exists "day_logs: owner can insert" on public.day_logs;
drop policy if exists "day_logs: owner can update" on public.day_logs;
drop policy if exists "day_logs: owner can delete" on public.day_logs;

create policy "day_logs: owner can read" on public.day_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "day_logs: owner can insert" on public.day_logs
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );
create policy "day_logs: owner can update" on public.day_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );
create policy "day_logs: owner can delete" on public.day_logs
  for delete to authenticated using ((select auth.uid()) = user_id);
