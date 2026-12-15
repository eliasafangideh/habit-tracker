// Small "Mute / Sound on" pill for the top-right corner of the voice screens.
import { Pressable, StyleSheet, Text } from 'react-native';
// Insets = how much space the notch / Dynamic Island takes at the top.
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../lib/theme';

export function MuteButton({ muted, onPress }: { muted: boolean; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      style={[styles.pill, { top: insets.top + 12 }]}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={muted ? 'Turn sound on' : 'Mute voice'}
    >
      <Text style={styles.text}>{muted ? '🔇 Muted' : '🔊 Mute'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute', // float over the screen instead of taking up a row
    right: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: { color: colors.text, fontWeight: '700', fontSize: 14 },
});
