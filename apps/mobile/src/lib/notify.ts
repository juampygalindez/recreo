import { hhmm, isoDay, notices, type Store } from '@recreo/core';
import * as N from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'agenda',
  HOUR = 8,
  MOST = 50; // iOS keeps 64 at most
N.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

export const allowed = async () => (await N.getPermissionsAsync()).granted;
export async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'android')
    await N.setNotificationChannelAsync(CHANNEL, {
      name: 'Recordatorios, evaluaciones y cierres',
      importance: N.AndroidImportance.DEFAULT,
    });
  return (await N.requestPermissionsAsync()).granted;
}
let last = '';
/** Keeps the phone's scheduled notices equal to the calendar, the nearest first. They work without internet and without the app open. */
export async function schedule(db: Store | null) {
  const d = new Date(),
    today = isoDay(d),
    time = hhmm(d),
    hour = `${String(HOUR).padStart(2, '0')}:00`;
  const L = db
      ? notices(db, { today, time })
          .filter(n => n.on > today || time < hour)
          .slice(0, MOST)
      : [],
    key = JSON.stringify(L);
  if (key === last || !(await allowed())) return;
  last = key;
  await N.cancelAllScheduledNotificationsAsync();
  for (const n of L) {
    if (key !== last) return; // a newer list took over
    await N.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: { url: '/calendario' } },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(`${n.on}T${hour}:00`), channelId: CHANNEL },
    });
  }
}
export const forgetSchedule = () => {
  last = '';
};
