// The root layout wraps every screen. A "Stack" is a navigator where
// new screens slide in on top of the previous one (with a back button).
//
// Login gate: "Stack.Protected" only allows its screens while its guard
// is true. Logged out, the only reachable screen is sign-in. Logged in,
// sign-in is hidden and the habit screens appear. Expo Router switches
// automatically whenever you log in or out.
import { useEffect } from 'react';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, useSession } from '../lib/auth';
import { LogoutButton } from '../components/LogoutButton';
import { PartnersButton } from '../components/PartnersButton';
import { colors } from '../lib/theme';
import { loadHabits } from '../lib/storage';
import { ensureMigrated } from '../lib/migrateLocal';
import { cancelAllReminders, resyncAllReminders } from '../lib/notifications';

// Keep the splash screen up until we know whether you're logged in,
// so the login screen doesn't flash for a moment on every launch.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SessionProvider>
      <RootNavigator />
    </SessionProvider>
  );
}

function RootNavigator() {
  const { session, isLoading } = useSession();
  const userId = session?.user.id;

  useEffect(() => {
    if (!isLoading) SplashScreen.hide();
  }, [isLoading]);

  // When you log in (or open the app logged in): move any old phone data
  // to the cloud, then make sure every habit's reminders are scheduled.
  // When you log out: clear reminders so the next person doesn't get yours.
  useEffect(() => {
    if (isLoading) return;
    if (!userId) {
      cancelAllReminders().catch(() => {});
      return;
    }
    ensureMigrated()
      .catch(() => {})
      .then(loadHabits)
      .then(resyncAllReminders)
      .catch(() => {});
  }, [userId, isLoading]);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        // Default look for every screen: dark header, dark background.
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text, // title and back-arrow color
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="index" options={{ title: 'My Habits', headerLeft: () => <PartnersButton />, headerRight: () => <LogoutButton /> }} />
          <Stack.Screen name="progress" options={{ title: 'Progress' }} />
          <Stack.Screen name="partners" options={{ title: 'Partners' }} />
          <Stack.Screen name="partner" options={{ title: 'Partner' }} />
          <Stack.Screen name="habit-form" options={{ presentation: 'modal', title: 'Habit' }} />
          <Stack.Screen name="tough-love" options={{ presentation: 'fullScreenModal', headerShown: false }} />
          <Stack.Screen name="celebrate" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
