// Streak math. These are "pure functions": they only look at their inputs and
// return a result (no database, no screen), which makes them easy to test.
//
// Rules:
//  - Only days the habit is DUE count. Rest days are skipped and never
//    break a streak (a Mon/Wed/Fri habit done all three days = streak of 3).
//  - Today doesn't break your streak until it's over: if today is due but not
//    logged yet, the streak counts up to yesterday.
//  - Nothing before the habit was created counts.
import { Habit } from './habit';
import { dateKey } from './dates';

// Midnight on the same calendar day (local time).
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function isDue(habit: Habit, date: Date): boolean {
  return habit.days.includes(date.getDay());
}

// How many due days in a row (ending today, or yesterday) were done.
export function currentStreak(habit: Habit, doneDays: string[], today: Date = new Date()): number {
  const done = new Set(doneDays);
  const created = startOfDay(new Date(habit.createdAt));
  let day = startOfDay(today);
  // Today not done yet? Start counting from yesterday instead.
  if (isDue(habit, day) && !done.has(dateKey(day))) day = addDays(day, -1);

  let streak = 0;
  while (day >= created) {
    if (isDue(habit, day)) {
      if (!done.has(dateKey(day))) break;
      streak++;
    }
    day = addDays(day, -1);
  }
  return streak;
}

// The longest run of done due days, ever.
export function bestStreak(habit: Habit, doneDays: string[], today: Date = new Date()): number {
  const done = new Set(doneDays);
  const end = startOfDay(today);
  let best = 0;
  let run = 0;
  for (let day = startOfDay(new Date(habit.createdAt)); day <= end; day = addDays(day, 1)) {
    if (!isDue(habit, day)) continue;
    if (done.has(dateKey(day))) {
      run++;
      best = Math.max(best, run);
    } else if (dateKey(day) !== dateKey(end)) {
      run = 0; // a missed day (but today isn't over yet, so it doesn't reset)
    }
  }
  return best;
}

// Percent of due days done in the last `days` days (including today if done).
// Returns null when there were no due days yet.
export function completionRate(habit: Habit, doneDays: string[], days = 30, today: Date = new Date()): number | null {
  const done = new Set(doneDays);
  const created = startOfDay(new Date(habit.createdAt));
  const end = startOfDay(today);
  let due = 0;
  let hit = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(end, -i);
    if (day < created) break;
    if (!isDue(habit, day)) continue;
    const isToday = i === 0;
    if (done.has(dateKey(day))) {
      due++;
      hit++;
    } else if (!isToday) {
      due++; // today only counts once it's done
    }
  }
  return due === 0 ? null : Math.round((hit / due) * 100);
}

// One cell of the progress calendar.
export type DayState = 'done' | 'missed' | 'rest' | 'open' | 'future' | 'before';

export function dayState(habit: Habit, doneDays: Set<string>, date: Date, today: Date = new Date()): DayState {
  const day = startOfDay(date);
  const now = startOfDay(today);
  if (day > now) return 'future';
  if (day < startOfDay(new Date(habit.createdAt))) return 'before';
  if (!isDue(habit, day)) return 'rest';
  if (doneDays.has(dateKey(day))) return 'done';
  return day.getTime() === now.getTime() ? 'open' : 'missed';
}
