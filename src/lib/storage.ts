// Saves and loads habits on the device using AsyncStorage,
// a simple key-value store (like a small saved-settings file).
// Everything is stored as one JSON string under a single key.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Habit, HabitInput, isHabit, normalizeTime } from './habit';

const STORAGE_KEY = 'habits.v1';

export async function loadHabits(): Promise<Habit[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isHabit) : [];
  } catch {
    return []; // corrupted data: start fresh rather than crash
  }
}

async function saveHabits(habits: Habit[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
}

export async function getHabit(id: string): Promise<Habit | undefined> {
  return (await loadHabits()).find((h) => h.id === id);
}

function clean(input: HabitInput): HabitInput {
  return {
    name: input.name.trim(),
    days: [...new Set(input.days)].sort(),
    reminderTime: normalizeTime(input.reminderTime),
  };
}

export async function addHabit(input: HabitInput): Promise<Habit> {
  const habits = await loadHabits();
  const habit: Habit = {
    ...clean(input),
    // Good enough for local-only IDs. The database will create real IDs in phase 2.
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  await saveHabits([...habits, habit]);
  return habit;
}

// Returns the updated habit, or undefined if no habit has that id.
export async function updateHabit(id: string, input: HabitInput): Promise<Habit | undefined> {
  const habits = await loadHabits();
  const updated = habits.map((h) => (h.id === id ? { ...h, ...clean(input) } : h));
  await saveHabits(updated);
  return updated.find((h) => h.id === id);
}

export async function deleteHabit(id: string): Promise<void> {
  const habits = await loadHabits();
  await saveHabits(habits.filter((h) => h.id !== id));
}
