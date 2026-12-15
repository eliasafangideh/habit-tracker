// "You did it" screen: the mirror image of the tough-love screen.
// Opens when you tap "Yes" on a habit (/celebrate?habitId=...), congratulates
// you and motivates you, out loud.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getHabit } from '../lib/storage';
import { buildCelebrationMessage } from '../lib/celebrate';
import { useVoice } from '../lib/useVoice';
import { MuteButton } from '../components/MuteButton';
import { colors } from '../lib/theme';

export default function CelebrateScreen() {
  const { habitId } = useLocalSearchParams<{ habitId?: string }>();
  const [message, setMessage] = useState<{ cheer: string; push: string } | null>(null);
  const { say, replay, voiceNote, muted, toggleMute } = useVoice();

  useEffect(() => {
    (async () => {
      // Look up the habit's name for the message. If that fails (offline),
      // still celebrate, just without the name.
      const habit = habitId ? await getHabit(habitId).catch(() => undefined) : undefined;
      const msg = buildCelebrationMessage(habit?.name ?? 'Your habit');
      setMessage(msg);
      say(`${msg.cheer} ${msg.push}`);
    })();
  }, []);

  if (!message) return <View style={styles.container} />;

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>YOU DID IT</Text>
      <Text style={styles.cheer}>{message.cheer}</Text>
      <Text style={styles.push}>{message.push}</Text>

      <Pressable style={styles.secondary} onPress={replay}>
        <Text style={styles.secondaryText}>🔊 Play again</Text>
      </Pressable>
      <Pressable style={styles.primary} onPress={() => router.back()}>
        <Text style={styles.primaryText}>LET'S KEEP GOING</Text>
      </Pressable>
      {voiceNote && <Text style={styles.voiceNote}>{voiceNote}</Text>}
      <MuteButton muted={muted} onPress={toggleMute} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 28, justifyContent: 'center' },
  kicker: { color: colors.accent, fontSize: 13, fontWeight: '900', letterSpacing: 4, marginBottom: 18 },
  cheer: { color: colors.text, fontSize: 30, fontWeight: '900', lineHeight: 38 },
  push: { color: colors.textMuted, fontSize: 19, marginTop: 20, lineHeight: 28 },
  secondary: { marginTop: 40, padding: 14, alignItems: 'center' },
  secondaryText: { color: colors.textMuted, fontSize: 16 },
  primary: { marginTop: 8, backgroundColor: colors.accent, padding: 18, borderRadius: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 1.5 },
  voiceNote: { color: colors.textFaint, fontSize: 12, marginTop: 24, textAlign: 'center' },
});
