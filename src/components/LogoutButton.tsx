// "Log out" button for the top-right corner of the header.
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { signOut } from '../lib/auth';
import { colors } from '../lib/theme';

export function LogoutButton() {
  function confirm() {
    Alert.alert('Log out?', 'Your habits stay saved in your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => signOut().catch(() => {}) },
    ]);
  }
  return (
    <Pressable onPress={confirm} hitSlop={8}>
      <Text style={styles.text}>Log out</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ text: { color: colors.accent, fontSize: 16 } });
