// Log in / create account screen. It's the only screen you can reach
// while logged out (see the guards in _layout.tsx).
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../lib/theme';
import { Stack } from 'expo-router';
import { EMAIL_MAX_LENGTH, PASSWORD_MIN_LENGTH, signIn, signUp, validateCredentials } from '../lib/auth';

export default function SignInScreen() {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignUp = mode === 'signUp';

  async function handleSubmit() {
    setNotice(null);
    const problem = validateCredentials(email, password);
    setError(problem);
    if (problem) return;

    setBusy(true);
    try {
      if (isSignUp) {
        const result = await signUp(email, password);
        if (result.error) setError(result.error);
        else if (result.needsConfirmation) {
          setNotice('Check your email and tap the confirmation link, then come back and log in.');
          setMode('signIn');
          setPassword('');
        }
        // Otherwise you're logged in, and the app switches screens by itself.
      } else {
        setError(await signIn(email, password));
      }
    } catch {
      setError('Could not reach the server. Check your internet connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: isSignUp ? 'Create account' : 'Log in' }} />
      <Text style={styles.title}>HABIT TRACKER</Text>
      <Text style={styles.subtitle}>{isSignUp ? 'Create an account to sync your habits.' : 'Welcome back.'}</Text>

      <Text style={styles.label}>Email</Text>
      <TextInput
        placeholderTextColor={colors.textFaint}
        keyboardAppearance="dark"
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        maxLength={EMAIL_MAX_LENGTH}
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        placeholderTextColor={colors.textFaint}
        keyboardAppearance="dark"
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder={isSignUp ? `At least ${PASSWORD_MIN_LENGTH} characters` : 'Your password'}
        secureTextEntry
        autoCapitalize="none"
        textContentType={isSignUp ? 'newPassword' : 'password'}
        autoComplete={isSignUp ? 'new-password' : 'current-password'}
        maxLength={72}
        onSubmitEditing={handleSubmit}
      />

      {error && <Text style={styles.error}>{error}</Text>}
      {notice && <Text style={styles.notice}>{notice}</Text>}

      <Pressable style={[styles.button, busy && styles.disabled]} onPress={handleSubmit} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{isSignUp ? 'CREATE ACCOUNT' : 'LOG IN'}</Text>}
      </Pressable>

      <Pressable
        style={styles.switch}
        onPress={() => {
          setMode(isSignUp ? 'signIn' : 'signUp');
          setError(null);
          setNotice(null);
        }}
      >
        <Text style={styles.switchText}>{isSignUp ? 'Already have an account? Log in' : 'New here? Create an account'}</Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', backgroundColor: colors.bg },
  title: { fontSize: 34, fontWeight: '900', color: colors.text, marginBottom: 6, letterSpacing: 0.5 },
  subtitle: { fontSize: 16, color: colors.textMuted, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5, color: colors.textMuted, marginTop: 18, marginBottom: 8, textTransform: 'uppercase' },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 16, color: colors.text, backgroundColor: colors.surface },
  error: { color: colors.danger, marginTop: 12 },
  notice: { color: '#93c5fd', marginTop: 12 },
  button: { marginTop: 24, backgroundColor: colors.accent, padding: 18, borderRadius: 14, alignItems: 'center' },
  disabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 1.5 },
  switch: { marginTop: 16, padding: 8, alignItems: 'center' },
  switchText: { color: colors.accent, fontSize: 15 },
});
