// Saves and loads habits in the Supabase database (the "habits" table).
//
// We never send a user id from the app: the database fills it in from
// your login token, and Row Level Security only lets you see your own rows.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Habit, HabitInput, isHabit, normalizeTime } from './habit';
import { currentUserId, supabase } from './supabase';

// Database columns use snake_case; the app uses camelCase. This is one row
// as the database returns it.
type HabitRow = { id: string; name: string; days: number[]; reminder_time: string; created_at: string };
const COLUMNS = 'id, name, days, reminder_time, created_at';

function fromRow(row: HabitRow): Habit {
  return { id: row.id, name: row.name, days: row.days, reminderTime: row.reminder_time, createdAt: row.created_at };
}

// Same clean-up as before: trim the name, remove duplicate days, pad the time.
function clean(input: HabitInput) {
  return {
    name: input.name.trim(),
    days: [...new Set(input.days)].sort(),
    reminder_time: normalizeTime(input.reminderTime),
  };
}

// Your own habits. (Since phase 4, the database also lets you READ your
// partners' habits, so we must ask for only ours.)
export async function loadHabits(): Promise<Habit[]> {
  const { data, error } = await supabase
    .from('habits')
    .select(COLUMNS)
    .eq('user_id', await currentUserId())
    .order('created_at');
  if (error) throw error;
  // Still don't trust data blindly: skip anything malformed instead of crashing.
  return (data as HabitRow[]).map(fromRow).filter(isHabit);
}

export async function getHabit(id: string): Promise<Habit | undefined> {
  const { data, error } = await supabase.from('habits').select(COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as HabitRow) : undefined;
}

export async function addHabit(input: HabitInput): Promise<Habit> {
  // .select().single() asks the database to send back the row it created,
  // including the id and created_at it generated.
  const { data, error } = await supabase.from('habits').insert(clean(input)).select(COLUMNS).single();
  if (error) throw error;
  return fromRow(data as HabitRow);
}

// Returns the updated habit, or undefined if no habit has that id.
export async function updateHabit(id: string, input: HabitInput): Promise<Habit | undefined> {
  const { data, error } = await supabase
    .from('habits')
    .update(clean(input))
    .eq('id', id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as HabitRow) : undefined;
}

// Its day log rows are deleted by the database too ("on delete cascade").
export async function deleteHabit(id: string): Promise<void> {
  const { error } = await supabase.from('habits').delete().eq('id', id);
  if (error) throw error;
}

// ---- Old phone-only data (phase 1), used once to move it to Supabase ----
export const LOCAL_HABITS_KEY = 'habits.v1';

export async function loadLocalHabits(): Promise<Habit[]> {
  const raw = await AsyncStorage.getItem(LOCAL_HABITS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isHabit) : [];
  } catch {
    return [];
  }
}

// A partner's habits (read-only: the database refuses any change).
export async function loadHabitsOf(userId: string): Promise<Habit[]> {
  const { data, error } = await supabase.from('habits').select(COLUMNS).eq('user_id', userId).order('created_at');
  if (error) throw error;
  return (data as HabitRow[]).map(fromRow).filter(isHabit);
}
