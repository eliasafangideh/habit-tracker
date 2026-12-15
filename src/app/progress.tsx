// Progress screen for one habit: streak stats + a month calendar.
// Opened by tapping a habit on the home screen (/progress?id=...).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Habit, describeDays, formatTime } from '../lib/habit';
import { getHabit } from '../lib/storage';
import { loadDayLogs } from '../lib/checkins';
import { bestStreak, completionRate, currentStreak, dayState, type DayState } from '../lib/streaks';
import { describeError, withTimeout } from '../lib/errors';
import { colors } from '../lib/theme';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function ProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [habit, setHabit] = useState<Habit | null>(null);
  const [doneDays, setDoneDays] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Which month the calendar shows. Starts at the current month.
  const today = new Date();
  const [month, setMonth] = useState({ year: today.getFullYear(), month: today.getMonth() });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [h, logs] = await Promise.all([
        withTimeout(getHabit(id), 'Loading the habit'),
        withTimeout(loadDayLogs(), 'Loading your log'),
      ]);
      if (!h) return router.back(); // deleted
      setHabit(h);
      setDoneDays(logs.checkins[id] ?? []);
    } catch (e) {
      setError(describeError(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);
  // Reload after coming back from the edit screen.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Header title + "Edit" button. useMemo keeps the same object between
  // redraws (unless the name changes), so the header isn't re-set every time.
  const headerOptions = useMemo(
    () => ({
      title: habit?.name ?? 'Progress',
      headerRight: () => (
        <Pressable onPress={() => router.push({ pathname: '/habit-form', params: { id } })} hitSlop={8}>
          <Text style={styles.headerButton}>Edit</Text>
        </Pressable>
      ),
    }),
    [habit?.name, id]
  );
  const header = <Stack.Screen options={headerOptions} />;

  if (error) {
    return (
      <View style={[styles.container, styles.center]}>
        {header}
        <Text style={styles.errorText}>{error}</Text>
        <Pressable style={styles.retry} onPress={load}>
          <Text style={styles.retryText}>TRY AGAIN</Text>
        </Pressable>
      </View>
    );
  }
  if (!habit) {
    return (
      <View style={[styles.container, styles.center]}>
        {header}
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const rate = completionRate(habit, doneDays);
  const doneSet = new Set(doneDays);

  // Build the calendar: blank cells before the 1st, then one cell per day.
  const firstWeekday = new Date(month.year, month.month, 1).getDay();
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate(); // day 0 of next month = last day of this one
  const cells: (Date | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.year, month.month, i + 1)),
  ];
  const isCurrentMonth = month.year === today.getFullYear() && month.month === today.getMonth();

  function shiftMonth(by: number) {
    const d = new Date(month.year, month.month + by, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      {header}
      <Text style={styles.meta}>
        {describeDays(habit.days)} · {formatTime(habit.reminderTime)}
      </Text>

      {/* Stats */}
      <View style={styles.statsRow}>
        <Stat label="CURRENT" value={`🔥 ${currentStreak(habit, doneDays)}`} />
        <Stat label="BEST" value={`🏆 ${bestStreak(habit, doneDays)}`} />
        <Stat label="30 DAYS" value={rate === null ? '–' : `${rate}%`} />
      </View>

      {/* Calendar */}
      <View style={styles.calendar}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => shiftMonth(-1)} hitSlop={12}>
            <Text style={styles.arrow}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTHS[month.month].toUpperCase()} {month.year}
          </Text>
          <Pressable onPress={() => shiftMonth(1)} hitSlop={12} disabled={isCurrentMonth}>
            <Text style={[styles.arrow, isCurrentMonth && styles.arrowDisabled]}>›</Text>
          </Pressable>
        </View>
        <View style={styles.grid}>
          {WEEKDAYS.map((w, i) => (
            <Text key={`h${i}`} style={styles.weekday}>
              {w}
            </Text>
          ))}
          {cells.map((date, i) =>
            date === null ? (
              <View key={`b${i}`} style={styles.cell} />
            ) : (
              <DayCell key={i} date={date} state={dayState(habit, doneSet, date, today)} />
            )
          )}
        </View>
        <View style={styles.legend}>
          <Legend style={styles.cellDone} label="Done" />
          <Legend style={styles.cellMissed} label="Missed" />
          <Legend style={styles.cellOpen} label="Today" />
        </View>
      </View>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function DayCell({ date, state }: { date: Date; state: DayState }) {
  const cellStyle = { done: styles.cellDone, missed: styles.cellMissed, open: styles.cellOpen }[state as string];
  const faint = state === 'rest' || state === 'future' || state === 'before';
  return (
    <View style={styles.cell}>
      <View style={[styles.dot, cellStyle]}>
        <Text style={[styles.dayText, faint && styles.dayTextFaint, state === 'done' && styles.dayTextDone]}>
          {date.getDate()}
        </Text>
      </View>
    </View>
  );
}

function Legend({ style, label }: { style: object; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, style]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 16 },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  headerButton: { color: colors.accent, fontSize: 16 },
  errorText: { color: colors.textMuted, textAlign: 'center' },
  retry: { marginTop: 16, backgroundColor: colors.accent, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 },
  retryText: { color: '#fff', fontWeight: '800', letterSpacing: 1.5 },
  meta: { color: colors.textMuted, fontSize: 14 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '900' },
  statLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 4 },
  calendar: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  monthTitle: { color: colors.text, fontWeight: '800', letterSpacing: 2, fontSize: 14 },
  arrow: { color: colors.accent, fontSize: 28, paddingHorizontal: 8 },
  arrowDisabled: { color: colors.border },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', color: colors.textFaint, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 3 },
  dot: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  cellDone: { backgroundColor: colors.accent },
  cellMissed: { backgroundColor: 'rgba(248, 113, 113, 0.18)' },
  cellOpen: { borderWidth: 1.5, borderColor: colors.accent },
  dayText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  dayTextFaint: { color: colors.textFaint, fontWeight: '400' },
  dayTextDone: { color: '#fff', fontWeight: '800' },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendText: { color: colors.textMuted, fontSize: 12 },
});
