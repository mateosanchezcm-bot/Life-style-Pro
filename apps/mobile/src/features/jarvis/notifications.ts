import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { planNotifications } from './reminderPlan';
import { loadReminderPrefs, loadUpcoming } from './api';

export type NotificationStatus = 'granted' | 'denied' | 'unsupported';

let handlerSet = false;
function ensureHandler() {
  if (handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Rebuilds this device's local JARVIS notifications from the user's data.
 * Local notifications fire with the app closed on Android and iOS; changes made on
 * another device are picked up the next time the app opens here.
 */
export async function syncNotifications(askPermission = false): Promise<NotificationStatus> {
  if (Platform.OS === 'web') return 'unsupported';
  ensureHandler();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && askPermission)
    ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return 'denied';
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('jarvis', {
      name: 'JARVIS',
      importance: Notifications.AndroidImportance.HIGH,
    });
  const [prefs, upcoming] = await Promise.all([loadReminderPrefs(), loadUpcoming()]);
  const plan = planNotifications({ now: new Date(), prefs, ...upcoming });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const item of plan)
    await Notifications.scheduleNotificationAsync({
      identifier: item.key,
      content: { title: item.title, body: item.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(item.at),
        channelId: 'jarvis',
      },
    });
  return 'granted';
}
