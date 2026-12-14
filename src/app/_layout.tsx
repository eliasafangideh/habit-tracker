// The root layout wraps every screen. A "Stack" is a navigator where
// new screens slide in on top of the previous one (with a back button).
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { loadHabits } from '../lib/storage';
import { resyncAllReminders } from '../lib/notifications';

export default function RootLayout() {
  // Once, when the app starts: make sure every habit's reminders are scheduled.
  useEffect(() => {
    loadHabits().then(resyncAllReminders).catch(() => {});
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack>
        <Stack.Screen name="index" options={{ title: 'My Habits' }} />
        <Stack.Screen name="habit-form" options={{ presentation: 'modal', title: 'Habit' }} />
        <Stack.Screen name="tough-love" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      </Stack>
    </>
  );
}
