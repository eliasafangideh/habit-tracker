// The shape of one habit, plus the validation rules for it.
// Keeping the rules here (one place) means the database can copy
// the exact same limits in phase 2.

export type Habit = {
  id: string;
  name: string;
  // Days of the week the habit is due: 0 = Sunday ... 6 = Saturday.
  // "Every day" is simply all seven days.
  days: number[];
  // 24-hour time as "HH:MM", e.g. "07:30".
  reminderTime: string;
  createdAt: string; // ISO date string
};

export const NAME_MAX_LENGTH = 50;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// Turns "7:30" into "07:30" so users don't have to type the leading zero.
export function normalizeTime(input: string): string {
  const trimmed = input.trim();
  return /^\d:\d\d$/.test(trimmed) ? `0${trimmed}` : trimmed;
}

export type HabitInput = { name: string; days: number[]; reminderTime: string };
export type HabitErrors = Partial<Record<keyof HabitInput, string>>;

// Returns an object of error messages. An empty object means the input is valid.
export function validateHabit(input: HabitInput): HabitErrors {
  const errors: HabitErrors = {};
  const name = input.name.trim();

  if (name.length === 0) errors.name = 'Please enter a name.';
  else if (name.length > NAME_MAX_LENGTH) errors.name = `Use ${NAME_MAX_LENGTH} characters or fewer.`;

  const validDays = input.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (input.days.length === 0 || !validDays) errors.days = 'Pick at least one day.';

  if (!TIME_PATTERN.test(normalizeTime(input.reminderTime))) {
    errors.reminderTime = 'Use 24-hour time, like 07:30 or 21:00.';
  }
  return errors;
}

// ---- 12-hour (AM/PM) helpers ----
// We always STORE time as 24-hour "HH:MM" (easy to sort, schedule, and
// validate in the database later). The screen shows and accepts 12-hour
// time with AM/PM, and these helpers convert between the two.
export type Period = 'AM' | 'PM';

const TIME_12H_PATTERN = /^(0?[1-9]|1[0-2]):([0-5]\d)$/;

// "8:30" + "PM" -> "20:30". Returns null if the text isn't a valid 12-hour time.
export function to24Hour(time12: string, period: Period): string | null {
  const match = TIME_12H_PATTERN.exec(time12.trim());
  if (!match) return null;
  let hour = Number(match[1]) % 12; // 12 AM is midnight (0), 12 PM is noon
  if (period === 'PM') hour += 12;
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

// "20:30" -> { time: "8:30", period: "PM" }
export function to12Hour(time24: string): { time: string; period: Period } {
  const [h, m] = time24.split(':').map(Number);
  return { time: `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`, period: h < 12 ? 'AM' : 'PM' };
}

// "20:30" -> "8:30 PM", for showing on screen.
export function formatTime(time24: string): string {
  const { time, period } = to12Hour(time24);
  return `${time} ${period}`;
}

// Human-friendly frequency text, e.g. "Every day" or "Mon, Wed, Fri".
export function describeDays(days: number[]): string {
  if (days.length === 7) return 'Every day';
  const sorted = [...days].sort();
  if (sorted.join() === '1,2,3,4,5') return 'Weekdays';
  if (sorted.join() === '0,6') return 'Weekends';
  return sorted.map((d) => DAY_LABELS[d]).join(', ');
}

// A data check for anything we read back from storage. We don't blindly
// trust stored data: if something is malformed, we skip it instead of crashing.
export function isHabit(value: unknown): value is Habit {
  if (typeof value !== 'object' || value === null) return false;
  const h = value as Record<string, unknown>;
  return (
    typeof h.id === 'string' &&
    typeof h.name === 'string' &&
    Array.isArray(h.days) &&
    typeof h.reminderTime === 'string' &&
    typeof h.createdAt === 'string' &&
    Object.keys(validateHabit({ name: h.name, days: h.days as number[], reminderTime: h.reminderTime })).length === 0
  );
}
