// "Account" button for the top-right corner of the home screen:
// log out, or permanently delete your account.
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { deleteAccount, signOut } from '../lib/auth';
import { describeError } from '../lib/errors';
import { colors } from '../lib/theme';

export function LogoutButton() {
  function confirmDelete() {
    // Two steps on purpose: deleting can't be undone.
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, all your habits and history, and your partner connections. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: () =>
            deleteAccount().catch((e) => Alert.alert('Could not delete your account', describeError(e))),
        },
      ]
    );
  }

  function openMenu() {
    Alert.alert('Account', undefined, [
      { text: 'Log out', onPress: () => signOut().catch(() => {}) },
      { text: 'Delete account…', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <Pressable onPress={openMenu} hitSlop={8}>
      <Text style={styles.text}>Account</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ text: { color: colors.accent, fontSize: 16 } });
