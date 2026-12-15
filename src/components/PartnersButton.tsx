// "Partners" button for the top-left corner of the home screen header.
import { Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { colors } from '../lib/theme';

export function PartnersButton() {
  return (
    <Pressable onPress={() => router.push('/partners')} hitSlop={8}>
      <Text style={styles.text}>Partners</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ text: { color: colors.accent, fontSize: 16 } });
