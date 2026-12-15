// Home screen: the list of habits, plus today's log (did you do it?).
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';
import { currentStreak } from '../lib/streaks';
import { Link, router, useFocusEffect } from 'expo-router';
import { Habit, describeDays, formatTime } from '../lib/habit';
import { loadHabits } from '../lib/storage';
import {
  Checkins,
  findMissedYesterday,
  isDone,
  isDueOn,
  loadDayLogs,
  setDayStatus,
  DayStatus,
  toughLoveSeenToday,
} from '../lib/checkins';
import { ensureMigrated } from '../lib/migrateLocal';
import { describeError, withTimeout } from '../lib/errors';

// "🔥 3-day streak", or a nudge when there isn't one yet.
function streakLabel(days: number): string {
  if (days === 0) return 'No streak yet. Start one today.';
  return `🔥 ${days}-day streak`;
}

export default function HabitListScreen() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [checkins, setCheckins] = useState<Checkins>({});
  const [misses, setMisses] = useState<Checkins>({});
  // "loading" and "error" are separate from the data, so the spinner can
  // ALWAYS be turned off (in "finally"), whatever happened.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // First time after logging in: move old phone-only habits to the cloud.
      // If that fails we say so, but still go on to load what's in the cloud.
      try {
        await withTimeout(ensureMigrated(), 'Moving your old habits to the cloud');
      } catch (e) {
        console.error('[habits] migration failed', e);
        Alert.alert('Could not move your old habits', `${describeError(e)}\n\nThey're still on this phone. We'll try again next launch.`);
      }
      const [loadedHabits, logs] = await Promise.all([
        withTimeout(loadHabits(), 'Loading your habits'),
        withTimeout(loadDayLogs(), 'Loading your daily log'),
      ]);
      setHabits(loadedHabits);
      setCheckins(logs.checkins);
      setMisses(logs.misses);
      // Missed something yesterday? Open the tough-love screen (once a day).
      if (findMissedYesterday(loadedHabits, logs.checkins).length > 0 && !(await toughLoveSeenToday())) {
        router.push('/tough-love');
      }
    } catch (e) {
      console.error('[habits] load failed', e); // shows in the terminal running Expo
      setError(describeError(e));
    } finally {
      setLoading(false); // runs after success AND after an error
    }
  }, []);

  // Load once when the screen first appears. (Before, we ONLY loaded on
  // "focus" events. Right after logging in, this screen can appear without
  // ever getting a focus event, so nothing loaded and the spinner never stopped.)
  useEffect(() => {
    load();
  }, [load]);

  // Reload when you come BACK to this screen (e.g. after saving a habit).
  // (On a normal app start this also fires once; a second quick load is harmless.)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function answer(habitId: string, status: DayStatus) {
    let result;
    try {
      result = await setDayStatus(habitId, new Date(), status);
    } catch {
      Alert.alert('Not saved', 'Could not save your answer. Check your internet connection and try again.');
      return;
    }
    setCheckins(result.checkins);
    setMisses(result.misses);
    // Said "Yes"? Celebrate. Said "No"? Time for some tough love.
    if (status === 'done') {
      router.push({ pathname: '/celebrate', params: { habitId } });
    } else if (status === 'missed') {
      router.push({ pathname: '/tough-love', params: { habitId } });
    }
  }

  const today = new Date();


  if (error) {
    return (
      <View style={[styles.container, styles.center, styles.errorBox]}>
        <Text style={styles.emptyTitle}>Couldn't load your habits</Text>
        <Text style={[styles.emptyText, styles.errorText]}>{error}</Text>
        <Pressable style={styles.retryButton} onPress={load}>
          <Text style={styles.addButtonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (loading && habits.length === 0) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        // On newer iOS the header is see-through and the list starts underneath it.
        // "automatic" tells iOS to push the list down so the first habit isn't
        // hidden behind the header (that's why it only showed after a swipe).
        contentInsetAdjustmentBehavior="automatic"
        data={habits}
        keyExtractor={(h) => h.id}
        contentContainerStyle={habits.length === 0 ? styles.center : styles.list}
        // Pull down to reload.
        refreshing={loading}
        onRefresh={load}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No habits yet</Text>
            <Text style={styles.emptyText}>Tap "Add habit" to create your first one.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const due = isDueOn(item, today);
          const done = isDone(checkins, item.id, today);
          const missed = isDone(misses, item.id, today);
          return (
            <View style={styles.card}>
              {/* Tap the name area to see progress (and edit from there). */}
              <Link href={{ pathname: '/progress', params: { id: item.id } }} asChild>
                <Pressable style={styles.cardInfo}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.meta}>
                    {describeDays(item.days)} · {formatTime(item.reminderTime)}
                  </Text>
                  <Text style={styles.streak}>{streakLabel(currentStreak(item, checkins[item.id] ?? []))}</Text>
                </Pressable>
              </Link>
              {/* Today's log: "Did it?" with Yes / No. Tap the result to change your answer. */}
              {!due ? null : done ? (
                <Pressable style={[styles.logButton, styles.logButtonDone]} onPress={() => answer(item.id, null)}>
                  <Text style={[styles.logText, styles.logTextDone]}>✓ Done</Text>
                </Pressable>
              ) : missed ? (
                <Pressable style={[styles.logButton, styles.logButtonMissed]} onPress={() => answer(item.id, null)}>
                  <Text style={[styles.logText, styles.logTextMissed]}>✗ Missed</Text>
                </Pressable>
              ) : (
                <View style={styles.askBox}>
                  <Text style={styles.askText}>DID IT?</Text>
                  <View style={styles.answerRow}>
                    <Pressable
                      style={[styles.answerButton, styles.yesButton]}
                      onPress={() => answer(item.id, 'done')}
                      accessibilityLabel={`Yes, I did ${item.name}`}
                    >
                      <Text style={styles.answerText}>Yes</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.answerButton, styles.noButton]}
                      onPress={() => answer(item.id, 'missed')}
                      accessibilityLabel={`No, I didn't do ${item.name}`}
                    >
                      <Text style={styles.answerText}>No</Text>
                    </Pressable>
                  </View>
                </View>
              )}
              {due ? null : (
                <Text style={styles.restDay}>Rest day</Text>
              )}
            </View>
          );
        }}
      />
      <Link href="/habit-form" asChild>
        <Pressable style={styles.addButton}>
          <Text style={styles.addButtonText}>+ ADD HABIT</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, gap: 12 },
  empty: { alignItems: 'center', padding: 24 },
  emptyTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 6 },
  emptyText: { fontSize: 15, color: colors.textMuted },
  errorBox: { padding: 24 },
  errorText: { textAlign: 'center', marginTop: 4 },
  retryButton: { marginTop: 16, backgroundColor: colors.accent, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardInfo: { flex: 1, marginRight: 12 },
  name: { fontSize: 18, fontWeight: '800', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 4, letterSpacing: 0.3 },
  streak: { fontSize: 13, color: colors.accent, marginTop: 6, fontWeight: '700' },
  // Today's answer badges: blue when done, black when missed.
  logButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5 },
  logButtonDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  logButtonMissed: { backgroundColor: colors.black, borderColor: colors.border },
  logText: { fontWeight: '700' },
  logTextDone: { color: '#fff' },
  logTextMissed: { color: colors.textMuted },
  askBox: { alignItems: 'center' },
  askText: { color: colors.textMuted, fontWeight: '700', fontSize: 12, letterSpacing: 1, marginBottom: 6 },
  answerRow: { flexDirection: 'row', gap: 8 },
  answerButton: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5 },
  yesButton: { backgroundColor: colors.accent, borderColor: colors.accent },
  noButton: { backgroundColor: colors.black, borderColor: '#3f3f46' },
  answerText: { color: '#fff', fontWeight: '800' },
  restDay: { color: colors.textFaint, fontSize: 13 },
  addButton: { margin: 16, backgroundColor: colors.accent, padding: 18, borderRadius: 14, alignItems: 'center' },
  addButtonText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 1.5 },
});
