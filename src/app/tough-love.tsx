// "You missed it" screen: roasts you, then motivates you, out loud.
// It opens two ways:
//  - automatically, when a habit was missed yesterday (once per day)
//  - right away when you tap "No" on a habit (/tough-love?habitId=...)
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useVoice } from '../lib/useVoice';
import { MuteButton } from '../components/MuteButton';
import { colors } from '../lib/theme';
import { findMissedYesterday, loadCheckins, markToughLoveSeen, setDayStatus, yesterday } from '../lib/checkins';
import { Habit } from '../lib/habit';
import { loadHabits } from '../lib/storage';
import { buildToughLoveMessage } from '../lib/toughLove';

export default function ToughLoveScreen() {
  const [message, setMessage] = useState<{ roast: string; comeback: string } | null>(null);
  const [missed, setMissed] = useState<Habit[]>([]);
  // Set when you tapped "No" on a habit: this screen is about TODAY.
  const { habitId } = useLocalSearchParams<{ habitId?: string }>();
  const day = habitId ? new Date() : yesterday();
  // Speaks with the AI voice, or the phone's voice as a backup (see src/lib/useVoice.ts).
  const { say, replay, voiceNote, muted, toggleMute } = useVoice();

  async function handleDidIt() {
    try {
      for (const habit of missed) await setDayStatus(habit.id, day, 'done');
    } catch {
      return Alert.alert('Not saved', 'Could not log it. Check your internet connection and try again.');
    }
    router.back();
  }

  useEffect(() => {
    (async () => {
      let missed: Habit[];
      try {
        const habits = await loadHabits();
        missed = habitId ? habits.filter((h) => h.id === habitId) : findMissedYesterday(habits, await loadCheckins());
      } catch {
        return router.back(); // offline: skip the roast rather than show a broken screen
      }
      if (missed.length === 0) return router.back();
      setMissed(missed);
      const msg = buildToughLoveMessage(
        missed.map((h) => h.name),
        habitId ? 'today' : 'yesterday'
      );
      setMessage(msg);
      // Only the automatic morning check counts as "seen for today".
      if (!habitId) await markToughLoveSeen();
      say(`${msg.roast} ${msg.comeback}`);
    })();
  }, []);

  if (!message) return <View style={styles.container} />;

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>YOU MISSED IT</Text>
      <Text style={styles.roast}>{message.roast}</Text>
      <Text style={styles.comeback}>{message.comeback}</Text>

      <Pressable style={styles.secondary} onPress={replay}>
        <Text style={styles.secondaryText}>🔊 Play again</Text>
      </Pressable>
      <Pressable style={styles.primary} onPress={() => router.back()}>
        <Text style={styles.primaryText}>I'M BACK ON IT</Text>
      </Pressable>
      {/* For when you did it but forgot to log it. */}
      <Pressable style={styles.secondary} onPress={handleDidIt}>
        <Text style={styles.secondaryText}>
          Actually, I did it. Log it for {habitId ? 'today' : 'yesterday'}.
        </Text>
      </Pressable>
      {voiceNote && <Text style={styles.voiceNote}>{voiceNote}</Text>}
      <MuteButton muted={muted} onPress={toggleMute} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 28, justifyContent: 'center' },
  kicker: { color: colors.danger, fontSize: 13, fontWeight: '900', letterSpacing: 4, marginBottom: 18 },
  roast: { color: colors.text, fontSize: 30, fontWeight: '900', lineHeight: 38 },
  comeback: { color: colors.textMuted, fontSize: 19, marginTop: 20, lineHeight: 28 },
  secondary: { marginTop: 40, padding: 14, alignItems: 'center' },
  secondaryText: { color: colors.textMuted, fontSize: 16 },
  primary: { marginTop: 8, backgroundColor: colors.accent, padding: 18, borderRadius: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 1.5 },
  voiceNote: { color: colors.textFaint, fontSize: 12, marginTop: 24, textAlign: 'center' },
});
