import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const REMINDER_CHANNEL_ID = 'linden-daily-checkin';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export const REMINDER_TIME_PRESETS = ['08:30', '13:00', '20:30', '21:30'] as const;

export function parseTimeHHMM(time: string): { hour: number; minute: number } {
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  return {
    hour: Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : 20,
    minute: Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 30,
  };
}

export interface ReminderResult {
  scheduled: boolean;
  reason?: string;
}

export async function syncDailyReminder(
  enabled: boolean,
  timeHHMM: string,
): Promise<ReminderResult> {
  if (Platform.OS === 'web') {
    return {
      scheduled: false,
      reason: 'Saved preference. OS daily notifications activate on iOS & Android builds.',
    };
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!enabled) {
      return { scheduled: false };
    }

    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') {
      return {
        scheduled: false,
        reason: 'Notifications permission was denied in device settings.',
      };
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
        name: 'Daily check-in',
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: undefined,
      });
    }

    const { hour, minute } = parseTimeHHMM(timeHHMM);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Linden · Gentle check-in',
        body: 'Have 30 seconds to note today’s energy, symptoms, or supplements?',
        ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });

    return { scheduled: true };
  } catch (err) {
    return {
      scheduled: false,
      reason: err instanceof Error ? err.message : 'Could not schedule reminder.',
    };
  }
}
