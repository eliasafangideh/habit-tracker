// The root layout wraps every screen. A "Stack" is a navigator where
// new screens slide in on top of the previous one (with a back button).
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack>
        <Stack.Screen name="index" options={{ title: 'My Habits' }} />
        <Stack.Screen name="habit-form" options={{ presentation: 'modal', title: 'Habit' }} />
      </Stack>
    </>
  );
}
