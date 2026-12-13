// Local reminder notifications for habits.
//
// "Local" means the phone itself schedules and shows the notification.
// No server is involved, so this works offline and inside Expo Go.
// (Push notifications, which come from a server, are a later phase.)
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Habit } from './habit';

const ANDROID_CHANNEL_ID = 'habit-reminders';

// By default a notification is NOT shown if the app is open on screen.
// This handler says: show it as a banner anyway.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Asks the user for permission (only the first time; after that the OS
// remembers the answer). Returns true if we're allowed to show notifications.
export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android groups notifications into "channels" the user can mute separately.
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Habit reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false; // user said no before; only Settings can change it
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

// Removes every scheduled reminder that belongs to one habit.
// Each reminder stores its habit's id in `data`, so we can find them later.
export async function cancelHabitReminders(habitId: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.habitId === habitId)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

// Replaces a habit's reminders with fresh ones that match its current
// days and time. Safe to call after create AND after edit.
export async function scheduleHabitReminders(habit: Habit): Promise<void> {
  await cancelHabitReminders(habit.id);

  const [hour, minute] = habit.reminderTime.split(':').map(Number);
  const content = {
    title: habit.name,
    body: 'Time for your habit. Keep the streak going!',
    data: { habitId: habit.id },
  };
  const channelId = ANDROID_CHANNEL_ID;

  if (habit.days.length === 7) {
    // Every day: one repeating daily reminder.
    await Notifications.scheduleNotificationAsync({
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId },
    });
    return;
  }

  // Specific days: one repeating weekly reminder per chosen day.
  // Our days are 0 = Sunday ... 6 = Saturday, but the notification API
  // counts 1 = Sunday ... 7 = Saturday, so we add 1.
  await Promise.all(
    habit.days.map((day) =>
      Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: day + 1,
          hour,
          minute,
          channelId,
        },
      })
    )
  );
}

// Wipes all reminders and rebuilds them from the saved habits.
// Run at app start so habits created before this feature (or any
// reminders that got out of sync) end up correct.
export async function resyncAllReminders(habits: Habit[]): Promise<void> {
  const allowed = (await Notifications.getPermissionsAsync()).granted;
  if (!allowed) return; // don't pop a permission prompt on launch
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const habit of habits) await scheduleHabitReminders(habit);
}
