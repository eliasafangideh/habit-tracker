// Partners screen: your name, your partners, requests, and invite codes.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import {
  DISPLAY_NAME_MAX,
  PartnerItem,
  claimInvite,
  createInvite,
  getMyName,
  loadPartnerItems,
  removePartnership,
  respondInvite,
  setMyName,
} from '../lib/partners';
import { supabase } from '../lib/supabase';
import { describeError, withTimeout } from '../lib/errors';
import { colors } from '../lib/theme';

export default function PartnersScreen() {
  const [items, setItems] = useState<PartnerItem[] | null>(null);
  const [name, setName] = useState('');
  const [savedName, setSavedName] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, myName] = await Promise.all([withTimeout(loadPartnerItems(), 'Loading partners'), getMyName()]);
      setItems(list);
      setSavedName(myName);
      if (myName) setName(myName);
      else {
        // First visit: suggest the part of your email before the @.
        const { data } = await supabase.auth.getSession();
        setName((data.session?.user.email ?? '').split('@')[0].slice(0, DISPLAY_NAME_MAX));
      }
    } catch (e) {
      setError(describeError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Runs an action, shows any error as a popup, then reloads the list.
  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await action();
      if (success) Alert.alert(success);
      await load();
    } catch (e) {
      Alert.alert('Something went wrong', describeError(e));
    } finally {
      setBusy(false);
    }
  }

  async function ensureName() {
    // Partners need a name to see. Save it automatically if you haven't yet.
    if (!savedName) await setMyName(name);
  }

  function shareCode(item: PartnerItem) {
    Share.share({
      message: `Be my accountability partner on Habit Tracker! Open the app, go to Partners, and enter my code: ${item.code}`,
    });
  }

  function confirmRemove(item: PartnerItem) {
    Alert.alert('Remove partner?', `You and ${item.otherName} will stop seeing each other's habits.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => run(() => removePartnership(item.id)) },
    ]);
  }

  if (error) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.muted}>{error}</Text>
        <Pressable style={styles.button} onPress={load}>
          <Text style={styles.buttonText}>TRY AGAIN</Text>
        </Pressable>
      </View>
    );
  }
  if (!items) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const partners = items.filter((i) => i.kind === 'partner');
  const incoming = items.filter((i) => i.kind === 'incoming');
  const outgoing = items.filter((i) => i.kind === 'outgoing');
  const codes = items.filter((i) => i.kind === 'code');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      {/* Your name */}
      <Text style={styles.section}>YOUR NAME (WHAT PARTNERS SEE)</Text>
      <View style={styles.row}>
        <TextInput
          placeholderTextColor={colors.textFaint}
          keyboardAppearance="dark"
          style={[styles.input, styles.flex]}
          value={name}
          onChangeText={setName}
          maxLength={DISPLAY_NAME_MAX}
          placeholder="Your name"
        />
        <Pressable
          style={[styles.smallButton, (busy || name.trim() === savedName) && styles.disabled]}
          disabled={busy || name.trim() === savedName}
          onPress={() => run(() => setMyName(name), 'Name saved')}
        >
          <Text style={styles.buttonText}>SAVE</Text>
        </Pressable>
      </View>

      {/* Requests waiting for YOUR answer */}
      {incoming.length > 0 && <Text style={styles.section}>REQUESTS</Text>}
      {incoming.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.cardTitle}>{item.otherName}</Text>
          <Text style={styles.muted}>used your code {item.code} and wants to be partners.</Text>
          <View style={[styles.row, styles.mt]}>
            <Pressable style={[styles.smallButton, styles.flex]} disabled={busy} onPress={() => run(() => respondInvite(item.id, true), `You and ${item.otherName} are now partners.`)}>
              <Text style={styles.buttonText}>ACCEPT</Text>
            </Pressable>
            <Pressable style={[styles.darkButton, styles.flex]} disabled={busy} onPress={() => run(() => respondInvite(item.id, false))}>
              <Text style={styles.buttonText}>DECLINE</Text>
            </Pressable>
          </View>
        </View>
      ))}

      {/* Partners */}
      <Text style={styles.section}>PARTNERS</Text>
      {partners.length === 0 && <Text style={styles.muted}>No partners yet. Create a code below and send it to a friend.</Text>}
      {partners.map((item) => (
        <View key={item.id} style={styles.card}>
          <Link href={{ pathname: '/partner', params: { userId: item.otherId!, name: item.otherName } }} asChild>
            <Pressable>
              <Text style={styles.cardTitle}>{item.otherName}</Text>
              <Text style={styles.link}>View their habits ›</Text>
            </Pressable>
          </Link>
          <Pressable onPress={() => confirmRemove(item)} hitSlop={8} style={styles.mt}>
            <Text style={styles.danger}>Remove partner</Text>
          </Pressable>
        </View>
      ))}

      {/* Requests YOU sent */}
      {outgoing.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.muted}>Waiting for {item.otherName === 'Your partner' ? 'them' : item.otherName} to accept…</Text>
          <Pressable onPress={() => run(() => removePartnership(item.id))} hitSlop={8} style={styles.mt}>
            <Text style={styles.danger}>Cancel request</Text>
          </Pressable>
        </View>
      ))}

      {/* Your invite codes */}
      <Text style={styles.section}>INVITE A PARTNER</Text>
      {codes.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.code}>{item.code}</Text>
          <Text style={styles.muted}>Expires {new Date(item.expiresAt).toLocaleString()}</Text>
          <View style={[styles.row, styles.mt]}>
            <Pressable style={[styles.smallButton, styles.flex]} onPress={() => shareCode(item)}>
              <Text style={styles.buttonText}>SHARE</Text>
            </Pressable>
            <Pressable style={[styles.darkButton, styles.flex]} disabled={busy} onPress={() => run(() => removePartnership(item.id))}>
              <Text style={styles.buttonText}>CANCEL</Text>
            </Pressable>
          </View>
        </View>
      ))}
      <Pressable
        style={[styles.button, busy && styles.disabled]}
        disabled={busy}
        onPress={() =>
          run(async () => {
            await ensureName();
            await createInvite();
          })
        }
      >
        <Text style={styles.buttonText}>CREATE INVITE CODE</Text>
      </Pressable>

      {/* Enter a friend's code */}
      <Text style={styles.section}>HAVE A CODE?</Text>
      <View style={styles.row}>
        <TextInput
          placeholderTextColor={colors.textFaint}
          keyboardAppearance="dark"
          style={[styles.input, styles.flex, styles.codeInput]}
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          placeholder="ABC234"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
        />
        <Pressable
          style={[styles.smallButton, (busy || code.trim().length !== 6) && styles.disabled]}
          disabled={busy || code.trim().length !== 6}
          onPress={() =>
            run(async () => {
              await ensureName();
              await claimInvite(code);
              setCode('');
            }, 'Request sent! Your friend needs to accept it.')
          }
        >
          <Text style={styles.buttonText}>JOIN</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 48 },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  section: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, marginTop: 18 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1 },
  mt: { marginTop: 10 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 16, color: colors.text, backgroundColor: colors.surface },
  codeInput: { letterSpacing: 4, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  code: { color: colors.text, fontSize: 32, fontWeight: '900', letterSpacing: 8 },
  muted: { color: colors.textMuted, fontSize: 14, marginTop: 4 },
  link: { color: colors.accent, marginTop: 6, fontWeight: '700' },
  danger: { color: colors.danger },
  button: { backgroundColor: colors.accent, padding: 16, borderRadius: 14, alignItems: 'center', marginTop: 6 },
  smallButton: { backgroundColor: colors.accent, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center' },
  darkButton: { backgroundColor: colors.black, borderColor: '#3f3f46', borderWidth: 1, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '800', letterSpacing: 1.5 },
  disabled: { opacity: 0.5 },
});
