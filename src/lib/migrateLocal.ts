// One-time move of phase 1 data (saved only on this phone) into Supabase.
// Runs right after you log in. If there's nothing on the phone, it does nothing.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { LOCAL_HABITS_KEY, loadLocalHabits } from './storage';
import { LOCAL_CHECKINS_KEY, LOCAL_MISSES_KEY, loadLocalDateLists } from './checkins';

// Returns how many habits were moved.
export async function migrateLocalData(): Promise<number> {
  const localHabits = await loadLocalHabits();
  if (localHabits.length === 0) {
    await AsyncStorage.multiRemove([LOCAL_HABITS_KEY, LOCAL_CHECKINS_KEY, LOCAL_MISSES_KEY]);
    return 0;
  }
  const [checkins, misses] = await Promise.all([
    loadLocalDateLists(LOCAL_CHECKINS_KEY),
    loadLocalDateLists(LOCAL_MISSES_KEY),
  ]);

  // 1. Upload all habits in one request. The database gives them new ids,
  //    returned in the same order we sent them.
  const { data, error } = await supabase
    .from('habits')
    .insert(
      localHabits.map((h) => ({
        name: h.name.trim(),
        days: [...new Set(h.days)].sort(),
        reminder_time: h.reminderTime,
        created_at: h.createdAt,
      }))
    )
    .select('id');
  if (error) throw error;
  const newIds = (data as { id: string }[]).map((r) => r.id);

  // 2. Upload the log, pointing each entry at the habit's NEW id.
  const rows: { habit_id: string; day: string; status: 'done' | 'missed' }[] = [];
  const seen = new Set<string>();
  localHabits.forEach((habit, i) => {
    // "done" wins if a day somehow ended up in both lists.
    for (const [list, status] of [[checkins, 'done'], [misses, 'missed']] as const) {
      for (const day of list[habit.id] ?? []) {
        const key = `${i}|${day}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ habit_id: newIds[i], day, status });
      }
    }
  });
  if (rows.length > 0) {
    const { error: logError } = await supabase.from('day_logs').insert(rows);
    if (logError) {
      // Undo step 1 so a retry next time doesn't create duplicate habits.
      await supabase.from('habits').delete().in('id', newIds);
      throw logError;
    }
  }

  // 3. Everything is in the cloud now; clear the phone copy.
  await AsyncStorage.multiRemove([LOCAL_HABITS_KEY, LOCAL_CHECKINS_KEY, LOCAL_MISSES_KEY]);
  return localHabits.length;
}

// Screens call this before loading data. The move runs at most once per
// app launch (every caller shares the same running promise), and a failure
// is remembered only until the next launch, when it will try again.
let migration: Promise<number> | null = null;
export function ensureMigrated(): Promise<number> {
  migration ??= migrateLocalData().catch((e) => {
    migration = null;
    throw e;
  });
  return migration;
}
