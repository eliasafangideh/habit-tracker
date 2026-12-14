// The daily log: which days you did each habit ("check-ins").
// Stored on the phone with AsyncStorage, like habits. In phase 3 this
// moves to Supabase.
//
// Shape on disk: { "<habitId>": ["2026-12-13", "2026-12-14", ...] }
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Habit } from './habit';

const CHECKINS_KEY = 'checkins.v1';
const TOUGH_LOVE_SEEN_KEY = 'toughLoveSeen.v1';
// Days you answered "No" (same shape as check-ins).
const MISSES_KEY = 'misses.v1';

export type Checkins = Record<string, string[]>;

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

export async function loadCheckins(): Promise<Checkins> {
  return loadDateLists(CHECKINS_KEY);
}

export async function loadMisses(): Promise<Checkins> {
  return loadDateLists(MISSES_KEY);
}

async function loadDateLists(storageKey: string): Promise<Checkins> {
  const raw = await AsyncStorage.getItem(storageKey);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    // Don't trust stored data blindly: keep only lists of date strings.
    const clean: Checkins = {};
    for (const [id, dates] of Object.entries(parsed)) {
      if (Array.isArray(dates)) clean[id] = dates.filter((d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d));
    }
    return clean;
  } catch {
    return {};
  }
}

export function isDone(checkins: Checkins, habitId: string, date: Date): boolean {
  return checkins[habitId]?.includes(dateKey(date)) ?? false;
}

// Marks a habit done for a day, or un-marks it if it was already done.
export async function toggleCheckin(habitId: string, date: Date): Promise<Checkins> {
  const checkins = await loadCheckins();
  const key = dateKey(date);
  const dates = checkins[habitId] ?? [];
  checkins[habitId] = dates.includes(key) ? dates.filter((d) => d !== key) : [...dates, key];
  await AsyncStorage.setItem(CHECKINS_KEY, JSON.stringify(checkins));
  return checkins;
}

export type DayStatus = 'done' | 'missed' | null;

// Records your Yes/No answer for a day. null clears the answer.
export async function setDayStatus(
  habitId: string,
  date: Date,
  status: DayStatus
): Promise<{ checkins: Checkins; misses: Checkins }> {
  const [checkins, misses] = await Promise.all([loadCheckins(), loadMisses()]);
  const key = dateKey(date);
  checkins[habitId] = (checkins[habitId] ?? []).filter((d) => d !== key);
  misses[habitId] = (misses[habitId] ?? []).filter((d) => d !== key);
  if (status === 'done') checkins[habitId].push(key);
  if (status === 'missed') misses[habitId].push(key);
  await Promise.all([
    AsyncStorage.setItem(CHECKINS_KEY, JSON.stringify(checkins)),
    AsyncStorage.setItem(MISSES_KEY, JSON.stringify(misses)),
  ]);
  return { checkins, misses };
}

export async function removeCheckins(habitId: string): Promise<void> {
  const [checkins, misses] = await Promise.all([loadCheckins(), loadMisses()]);
  delete checkins[habitId];
  delete misses[habitId];
  await Promise.all([
    AsyncStorage.setItem(CHECKINS_KEY, JSON.stringify(checkins)),
    AsyncStorage.setItem(MISSES_KEY, JSON.stringify(misses)),
  ]);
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
