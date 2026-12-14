// Home screen: the list of habits, plus today's log (did you do it?).
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, router, useFocusEffect } from 'expo-router';
import { Habit, describeDays, formatTime } from '../lib/habit';
import { loadHabits } from '../lib/storage';
import {
  Checkins,
  findMissedYesterday,
  isDone,
  isDueOn,
  loadCheckins,
  loadMisses,
  setDayStatus,
  DayStatus,
  toughLoveSeenToday,
} from '../lib/checkins';

export default function HabitListScreen() {
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [checkins, setCheckins] = useState<Checkins>({});
  const [misses, setMisses] = useState<Checkins>({});

  // Reload whenever this screen comes back into view (e.g. after saving a habit).
  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [loadedHabits, loadedCheckins, loadedMisses] = await Promise.all([
          loadHabits(),
          loadCheckins(),
          loadMisses(),
        ]);
        setHabits(loadedHabits);
        setCheckins(loadedCheckins);
        setMisses(loadedMisses);
        // Missed something yesterday? Open the tough-love screen (once a day).
        if (findMissedYesterday(loadedHabits, loadedCheckins).length > 0 && !(await toughLoveSeenToday())) {
          router.push('/tough-love');
        }
      })();
    }, [])
  );

  async function answer(habitId: string, status: DayStatus) {
    const result = await setDayStatus(habitId, new Date(), status);
    setCheckins(result.checkins);
    setMisses(result.misses);
    // Said "No"? Time for some tough love.
    if (status === 'missed') {
      router.push({ pathname: '/tough-love', params: { habitId } });
    }
  }

  const today = new Date();

  if (habits === null) {
    return <ActivityIndicator style={styles.center} />;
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
              {/* Tap the name area to edit the habit. */}
              <Link href={{ pathname: '/habit-form', params: { id: item.id } }} asChild>
                <Pressable style={styles.cardInfo}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.meta}>
                    {describeDays(item.days)} · {formatTime(item.reminderTime)}
                  </Text>
                </Pressable>
              </Link>
              {/* Today's log: "Did it?" with Yes / No. Tap the result to change your answer. */}
              {!due ? null : done ? (
                <Pressable style={[styles.logButton, styles.logButtonDone]} onPress={() => answer(item.id, null)}>
                  <Text style={[styles.logText, styles.logTextDone]}>✓ Done</Text>
                </Pressable>
              ) : missed ? (
                <Pressable style={[styles.logButton, styles.logButtonMissed]} onPress={() => answer(item.id, null)}>
                  <Text style={[styles.logText, styles.logTextDone]}>✗ Missed</Text>
                </Pressable>
              ) : (
                <View style={styles.askBox}>
                  <Text style={styles.askText}>Did it?</Text>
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
          <Text style={styles.addButtonText}>+ Add habit</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f6f7f9' },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, gap: 12 },
  empty: { alignItems: 'center', padding: 24 },
  emptyTitle: { fontSize: 20, fontWeight: '600', marginBottom: 6 },
  emptyText: { fontSize: 15, color: '#666' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e3e5e8',
  },
  cardInfo: { flex: 1, marginRight: 12 },
  logButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: '#2563eb' },
  logButtonDone: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  logText: { color: '#2563eb', fontWeight: '600' },
  logTextDone: { color: '#fff' },
  logButtonMissed: { backgroundColor: '#ef4444', borderColor: '#ef4444' },
  askBox: { alignItems: 'center' },
  askText: { color: '#2563eb', fontWeight: '600', marginBottom: 6 },
  answerRow: { flexDirection: 'row', gap: 8 },
  answerButton: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20 },
  yesButton: { backgroundColor: '#16a34a' },
  noButton: { backgroundColor: '#ef4444' },
  answerText: { color: '#fff', fontWeight: '700' },
  restDay: { color: '#9ca3af', fontSize: 13 },
  name: { fontSize: 17, fontWeight: '600' },
  meta: { fontSize: 14, color: '#666', marginTop: 4 },
  addButton: { margin: 16, backgroundColor: '#2563eb', padding: 16, borderRadius: 12, alignItems: 'center' },
  addButtonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
});
