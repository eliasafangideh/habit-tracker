// Home screen: the list of habits.
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { Habit, describeDays, formatTime } from '../lib/habit';
import { loadHabits } from '../lib/storage';

export default function HabitListScreen() {
  const [habits, setHabits] = useState<Habit[] | null>(null);

  // Reload whenever this screen comes back into view (e.g. after saving a habit).
  useFocusEffect(
    useCallback(() => {
      loadHabits().then(setHabits);
    }, [])
  );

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
        renderItem={({ item }) => (
          <Link href={{ pathname: '/habit-form', params: { id: item.id } }} asChild>
            <Pressable style={styles.card}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {describeDays(item.days)} · {formatTime(item.reminderTime)}
              </Text>
            </Pressable>
          </Link>
        )}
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
  card: { backgroundColor: '#fff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e3e5e8' },
  name: { fontSize: 17, fontWeight: '600' },
  meta: { fontSize: 14, color: '#666', marginTop: 4 },
  addButton: { margin: 16, backgroundColor: '#2563eb', padding: 16, borderRadius: 12, alignItems: 'center' },
  addButtonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
});
