// "You missed it" screen: roasts you, then motivates you, out loud.
// It opens two ways:
//  - automatically, when a habit was missed yesterday (once per day)
//  - right away when you tap "No" on a habit (/tough-love?habitId=...)
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
// Text-to-speech: the phone's built-in voice reads text out loud.
import * as Speech from 'expo-speech';
// Controls how the app's sound behaves (e.g. whether it obeys the silent switch).
import { setAudioModeAsync } from 'expo-audio';
import { findMissedYesterday, loadCheckins, markToughLoveSeen, setDayStatus, yesterday } from '../lib/checkins';
import { Habit } from '../lib/habit';
import { loadHabits } from '../lib/storage';
import { buildToughLoveMessage, pickToughLoveVoice } from '../lib/toughLove';

export default function ToughLoveScreen() {
  const [message, setMessage] = useState<{ roast: string; comeback: string } | null>(null);
  const [missed, setMissed] = useState<Habit[]>([]);
  // Set when you tapped "No" on a habit: this screen is about TODAY.
  const { habitId } = useLocalSearchParams<{ habitId?: string }>();
  const day = habitId ? new Date() : yesterday();
  const [voice, setVoice] = useState<string | undefined>();

  function speak(msg: { roast: string; comeback: string }, voiceId = voice) {
    Speech.stop();
    // A deeper pitch and slightly slower pace sound more commanding.
    Speech.speak(`${msg.roast} ... ${msg.comeback}`, { voice: voiceId, rate: 0.95, pitch: 0.8 });
  }

  async function handleDidIt() {
    for (const habit of missed) await setDayStatus(habit.id, day, 'done');
    router.back();
  }

  useEffect(() => {
    (async () => {
      const habits = await loadHabits();
      const missed = habitId
        ? habits.filter((h) => h.id === habitId)
        : findMissedYesterday(habits, await loadCheckins());
      if (missed.length === 0) return router.back();
      setMissed(missed);
      const msg = buildToughLoveMessage(
        missed.map((h) => h.name),
        habitId ? 'today' : 'yesterday'
      );
      setMessage(msg);
      // Only the automatic morning check counts as "seen for today".
      if (!habitId) await markToughLoveSeen();
      // iPhones mute app sounds when the ring/silent switch is on. This
      // screen is meant to be heard, so ask iOS to play it anyway.
      // (Like a video app, it still respects the volume buttons.)
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      const voiceId = pickToughLoveVoice(await Speech.getAvailableVoicesAsync().catch(() => []));
      setVoice(voiceId);
      speak(msg, voiceId);
    })();
    // Stop talking if the screen closes mid-sentence.
    return () => {
      Speech.stop();
    };
  }, []);

  if (!message) return <View style={styles.container} />;

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>YOU MISSED IT</Text>
      <Text style={styles.roast}>{message.roast}</Text>
      <Text style={styles.comeback}>{message.comeback}</Text>

      <Pressable style={styles.secondary} onPress={() => speak(message)}>
        <Text style={styles.secondaryText}>🔊 Play again</Text>
      </Pressable>
      <Pressable style={styles.primary} onPress={() => router.back()}>
        <Text style={styles.primaryText}>I'm back on it</Text>
      </Pressable>
      {/* For when you did it but forgot to log it. */}
      <Pressable style={styles.secondary} onPress={handleDidIt}>
        <Text style={styles.secondaryText}>
          Actually, I did it. Log it for {habitId ? 'today' : 'yesterday'}.
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111', padding: 28, justifyContent: 'center' },
  kicker: { color: '#ef4444', fontSize: 14, fontWeight: '800', letterSpacing: 2, marginBottom: 16 },
  roast: { color: '#fff', fontSize: 28, fontWeight: '800', lineHeight: 36 },
  comeback: { color: '#d1d5db', fontSize: 20, marginTop: 20, lineHeight: 28 },
  secondary: { marginTop: 40, padding: 14, alignItems: 'center' },
  secondaryText: { color: '#9ca3af', fontSize: 16 },
  primary: { marginTop: 8, backgroundColor: '#ef4444', padding: 16, borderRadius: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
