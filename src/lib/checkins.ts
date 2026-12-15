// The daily log: for each habit and day, did you do it ("done") or not
// ("missed")? Stored in the Supabase "day_logs" table, one row per habit per day.
//
// In the app we keep the same simple shape as before:
//   { "<habitId>": ["2026-12-13", "2026-12-14", ...] }
// one of those for "done" days (checkins) and one for "missed" days (misses).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Habit } from './habit';
import { supabase } from './supabase';

// Still on the phone: "already showed tough love today" is a device thing.
const TOUGH_LOVE_SEEN_KEY = 'toughLoveSeen.v1';

export type Checkins = Record<string, string[]>;
export type DayLogs = { checkins: Checkins; misses: Checkins };
export type DayStatus = 'done' | 'missed' | null;

// A calendar day in YOUR time zone, as "YYYY-MM-DD".
// (toISOString() would use UTC, which can be a different day at night.)
export function dateKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

export function yesterday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
}

export function isDueOn(habit: Habit, date: Date): boolean {
  return habit.days.includes(date.getDay()); // getDay(): 0 = Sunday, matching our days
}

type DayLogRow = { habit_id: string; day: string; status: 'done' | 'missed' };

// Loads your whole log (done + missed) in one request.
export async function loadDayLogs(): Promise<DayLogs> {
  const { data, error } = await supabase.from('day_logs').select('habit_id, day, status');
  if (error) throw error;
  const logs: DayLogs = { checkins: {}, misses: {} };
  for (const row of data as DayLogRow[]) {
    const bucket = row.status === 'done' ? logs.checkins : logs.misses;
    (bucket[row.habit_id] ??= []).push(row.day);
  }
  return logs;
}

export async function loadCheckins(): Promise<Checkins> {
  return (await loadDayLogs()).checkins;
}

export function isDone(checkins: Checkins, habitId: string, date: Date): boolean {
  return checkins[habitId]?.includes(dateKey(date)) ?? false;
}

// Records your Yes/No answer for a day. null clears the answer.
export async function setDayStatus(habitId: string, date: Date, status: DayStatus): Promise<DayLogs> {
  const day = dateKey(date);
  const { error } =
    status === null
      ? await supabase.from('day_logs').delete().eq('habit_id', habitId).eq('day', day)
      : // "upsert" = insert, or update if a row for this habit + day already exists.
        await supabase.from('day_logs').upsert({ habit_id: habitId, day, status }, { onConflict: 'habit_id,day' });
  if (error) throw error;
  return loadDayLogs();
}

// Habits that were due yesterday, existed yesterday, and weren't logged.
export function findMissedYesterday(habits: Habit[], checkins: Checkins, now: Date = new Date()): Habit[] {
  const day = yesterday(now);
  const dayKey = dateKey(day);
  return habits.filter(
    (h) => isDueOn(h, day) && dateKey(new Date(h.createdAt)) <= dayKey && !isDone(checkins, h.id, day)
  );
}

// So the tough-love screen shows once per day, not every time you open the app.
export async function toughLoveSeenToday(now: Date = new Date()): Promise<boolean> {
  return (await AsyncStorage.getItem(TOUGH_LOVE_SEEN_KEY)) === dateKey(now);
}

export async function markToughLoveSeen(now: Date = new Date()): Promise<void> {
  await AsyncStorage.setItem(TOUGH_LOVE_SEEN_KEY, dateKey(now));
}

// ---- Old phone-only log (before phase 2), used once to move it to Supabase ----
export const LOCAL_CHECKINS_KEY = 'checkins.v1';
export const LOCAL_MISSES_KEY = 'misses.v1';

export async function loadLocalDateLists(storageKey: string): Promise<Checkins> {
  const raw = await AsyncStorage.getItem(storageKey);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const clean: Checkins = {};
    for (const [id, dates] of Object.entries(parsed)) {
      if (Array.isArray(dates)) clean[id] = dates.filter((d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d));
    }
    return clean;
  } catch {
    return {};
  }
}
