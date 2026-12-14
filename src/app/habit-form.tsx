// Add / edit screen. If the URL has an "id" parameter we are editing
// an existing habit; otherwise we are creating a new one.
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ALL_DAYS, DAY_LABELS, HabitErrors, NAME_MAX_LENGTH, Period, to12Hour, to24Hour, validateHabit } from '../lib/habit';
import { addHabit, deleteHabit, getHabit, updateHabit } from '../lib/storage';
import { removeCheckins } from '../lib/checkins';
import { cancelHabitReminders, ensureNotificationPermission, scheduleHabitReminders } from '../lib/notifications';

export default function HabitFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = typeof id === 'string';

  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>(ALL_DAYS);
  // What the user types, in 12-hour form (e.g. "8:00"), plus the AM/PM choice.
  const [reminderTime, setReminderTime] = useState('8:00');
  const [period, setPeriod] = useState<Period>('AM');
  const [errors, setErrors] = useState<HabitErrors>({});
  const [saving, setSaving] = useState(false);

  // When editing, load the existing habit into the form fields.
  useEffect(() => {
    if (!isEditing) return;
    getHabit(id).then((habit) => {
      if (!habit) return router.back();
      setName(habit.name);
      setDays(habit.days);
      const { time, period } = to12Hour(habit.reminderTime);
      setReminderTime(time);
      setPeriod(period);
    });
  }, [id, isEditing]);

  function toggleDay(day: number) {
    setDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day]));
  }

  async function handleSave() {
    // Convert to 24-hour for storage. An invalid time becomes '' so the
    // validator flags it, and we show a 12-hour friendly message instead.
    const input = { name, days, reminderTime: to24Hour(reminderTime, period) ?? '' };
    const found = validateHabit(input);
    if (found.reminderTime) found.reminderTime = 'Enter a time like 8:00 or 12:30, then pick AM or PM.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    let habit;
    try {
      habit = isEditing ? await updateHabit(id, input) : await addHabit(input);
    } catch {
      Alert.alert('Could not save', 'Something went wrong saving your habit. Please try again.');
      setSaving(false);
      return;
    }

    // The habit is saved. Now set up its reminders. If this part fails we
    // still keep the habit, and just tell the user reminders are off.
    const goBack = [{ text: 'OK', onPress: () => router.back() }];
    try {
      const allowed = await ensureNotificationPermission();
      if (!allowed) {
        Alert.alert(
          'Reminders are off',
          'Your habit was saved, but notifications are not allowed. You can turn them on in Settings.',
          goBack
        );
        return;
      }
      if (habit) await scheduleHabitReminders(habit);
    } catch {
      Alert.alert('Reminder not set', 'Your habit was saved, but the reminder could not be scheduled.', goBack);
      return;
    }
    router.back();
  }

  function handleDelete() {
    if (!isEditing) return;
    Alert.alert('Delete habit?', `"${name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteHabit(id);
          await cancelHabitReminders(id).catch(() => {}); // a leftover reminder is harmless
          await removeCheckins(id);
          router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isEditing ? 'Edit habit' : 'New habit' }} />

      <Text style={styles.label}>Name</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Read 10 pages"
        maxLength={NAME_MAX_LENGTH}
        autoFocus={!isEditing}
      />
      <Text style={styles.hint}>
        {name.trim().length}/{NAME_MAX_LENGTH}
      </Text>
      {errors.name && <Text style={styles.error}>{errors.name}</Text>}

      <Text style={styles.label}>Frequency</Text>
      <View style={styles.row}>
        <Pressable style={[styles.chip, days.length === 7 && styles.chipOn]} onPress={() => setDays(ALL_DAYS)}>
          <Text style={[styles.chipText, days.length === 7 && styles.chipTextOn]}>Every day</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {DAY_LABELS.map((label, day) => {
          const on = days.includes(day);
          return (
            <Pressable key={label} style={[styles.chip, on && styles.chipOn]} onPress={() => toggleDay(day)}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {errors.days && <Text style={styles.error}>{errors.days}</Text>}

      <Text style={styles.label}>Reminder time</Text>
      <View style={styles.timeRow}>
        <TextInput
          style={[styles.input, styles.timeInput]}
          value={reminderTime}
          onChangeText={setReminderTime}
          placeholder="8:00"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
        />
        {(['AM', 'PM'] as const).map((p) => (
          <Pressable key={p} style={[styles.chip, period === p && styles.chipOn]} onPress={() => setPeriod(p)}>
            <Text style={[styles.chipText, period === p && styles.chipTextOn]}>{p}</Text>
          </Pressable>
        ))}
      </View>
      {errors.reminderTime && <Text style={styles.error}>{errors.reminderTime}</Text>}

      <Pressable style={[styles.button, saving && styles.disabled]} onPress={handleSave} disabled={saving}>
        <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save'}</Text>
      </Pressable>

      {isEditing && (
        <Pressable style={styles.deleteButton} onPress={handleDelete}>
          <Text style={styles.deleteText}>Delete habit</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20 },
  label: { fontSize: 15, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#d0d4da', borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: '#fff' },
  hint: { fontSize: 12, color: '#888', marginTop: 4, alignSelf: 'flex-end' },
  error: { color: '#c62828', marginTop: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeInput: { width: 100 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: '#d0d4da' },
  chipOn: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  chipText: { color: '#333' },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  button: { marginTop: 32, backgroundColor: '#2563eb', padding: 16, borderRadius: 12, alignItems: 'center' },
  disabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  deleteButton: { marginTop: 16, padding: 16, alignItems: 'center' },
  deleteText: { color: '#c62828', fontSize: 16 },
});
