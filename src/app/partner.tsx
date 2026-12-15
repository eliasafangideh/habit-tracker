// A partner's habits, READ-ONLY. (/partner?userId=...&name=...)
// There are no buttons that change anything, and even if someone tried,
// the database's write rules only allow the owner to change their data.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Habit, describeDays, formatTime } from '../lib/habit';
import { loadHabitsOf } from '../lib/storage';
import { Checkins, findMissedYesterday, isDone, isDueOn, loadDayLogs } from '../lib/checkins';
import { currentStreak } from '../lib/streaks';
import { describeError, withTimeout } from '../lib/errors';
import { colors } from '../lib/theme';

export default function PartnerScreen() {
  const { userId, name } = useLocalSearchParams<{ userId: string; name?: string }>();
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [logs, setLogs] = useState<{ checkins: Checkins; misses: Checkins }>({ checkins: {}, misses: {} });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [h, l] = await Promise.all([
        withTimeout(loadHabitsOf(userId), "Loading your partner's habits"),
        withTimeout(loadDayLogs(userId), "Loading your partner's log"),
      ]);
      setHabits(h);
      setLogs(l);
    } catch (e) {
      setError(describeError(e));
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const headerOptions = useMemo(() => ({ title: name ?? 'Partner' }), [name]);
  const today = new Date();

  if (error || habits === null) {
    return (
      <View style={[styles.container, styles.center]}>
        <Stack.Screen options={headerOptions} />
        {error ? (
          <>
            <Text style={styles.muted}>{error}</Text>
            <Pressable style={styles.retry} onPress={load}>
              <Text style={styles.retryText}>TRY AGAIN</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </View>
    );
  }

  const missedYesterday = new Set(findMissedYesterday(habits, logs.checkins).map((h) => h.id));

  return (
    <View style={styles.container}>
      <Stack.Screen options={headerOptions} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={habits}
        keyExtractor={(h) => h.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={<Text style={styles.viewOnly}>VIEW ONLY · Hold them accountable 💪</Text>}
        ListEmptyComponent={<Text style={styles.muted}>{name ?? 'Your partner'} has no habits yet.</Text>}
        renderItem={({ item }) => {
          const due = isDueOn(item, today);
          const status = !due
            ? 'Rest day'
            : isDone(logs.checkins, item.id, today)
              ? '✓ Done today'
              : isDone(logs.misses, item.id, today)
                ? '✗ Missed today'
                : 'Not yet today';
          const streak = currentStreak(item, logs.checkins[item.id] ?? []);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.name}>{item.name}</Text>
                {missedYesterday.has(item.id) && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>MISSED YESTERDAY</Text>
                  </View>
                )}
              </View>
              <Text style={styles.meta}>
                {describeDays(item.days)} · {formatTime(item.reminderTime)}
              </Text>
              <View style={styles.cardBottom}>
                <Text style={[styles.status, status.startsWith('✓') && styles.statusDone]}>{status}</Text>
                <Text style={styles.streak}>{streak > 0 ? `🔥 ${streak}` : ''}</Text>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  list: { padding: 16, gap: 12 },
  viewOnly: { color: colors.textFaint, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, marginBottom: 4 },
  muted: { color: colors.textMuted, textAlign: 'center' },
  retry: { marginTop: 16, backgroundColor: colors.accent, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 },
  retryText: { color: '#fff', fontWeight: '800', letterSpacing: 1.5 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { color: colors.text, fontSize: 18, fontWeight: '800', flexShrink: 1 },
  meta: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  status: { color: colors.textMuted, fontWeight: '700' },
  statusDone: { color: colors.accent },
  streak: { color: colors.accent, fontWeight: '800' },
  badge: { backgroundColor: 'rgba(248, 113, 113, 0.18)', borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8 },
  badgeText: { color: colors.danger, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
});
