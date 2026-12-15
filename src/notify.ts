// Notifications. In the Android and desktop app they come from the Tauri notification plugin, and a daily reminder is scheduled on the
// device (no server involved, so it also fires when the app is closed). In the browser only the Notification API exists: messages
// while the page is open, no scheduling.
import { BRAND } from './brand';

const tauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const canSchedule = tauri;
export const supported = () => tauri() || (typeof Notification !== 'undefined');
const plugin = () => import('@tauri-apps/plugin-notification');

export type Permission = 'granted' | 'denied' | 'default' | 'unsupported';

export async function permission(): Promise<Permission> {
  if (tauri()) return (await (await plugin()).isPermissionGranted()) ? 'granted' : 'default';
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

// Must be called from a tap. Android 13+ shows the system dialog.
export async function ask(): Promise<Permission> {
  if (tauri()) {
    const p = await plugin();
    if (await p.isPermissionGranted()) return 'granted';
    const r = await p.requestPermission();
    return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'default';
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

const CHANNEL = 'doekop';
let channel: Promise<void> | undefined;
const ensureChannel = (p: Awaited<ReturnType<typeof plugin>>) => (channel ||= p.createChannel({ id: CHANNEL, name: 'Doek op', description: 'Herinneringen en nieuws van je huisgenoot', importance: p.Importance.Default }).catch(() => {}));

// Shown right away.
export async function show(title: string, body: string, tag = 'doekop') {
  if ((await permission()) !== 'granted') return;
  try {
    if (tauri()) {
      const p = await plugin();
      await ensureChannel(p);
      await p.sendNotification({ title, body, channelId: CHANNEL });
    } else {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, { body, tag, icon: 'icon-192.png' });
      else new Notification(title, { body, tag });
    }
  } catch { /* a missed notification is not worth an error */ }
}

// Ids 9000.. belong to the reminders, so they can be cancelled without touching anything else.
const BASE = 9000, DAYS = 14;

// The next two weeks of reminders at `time`, one per day. Today's is left out when there is nothing left to do. Run again whenever
// the plan or the settings change; the app also runs it on every start, which keeps the window rolling.
export async function scheduleReminders(opts: { enabled: boolean; time: string; name: string; skipToday: boolean }) {
  if (!tauri()) return;
  const p = await plugin();
  try {
    await p.cancel(Array.from({ length: DAYS }, (_, i) => BASE + i));
    if (!opts.enabled || (await permission()) !== 'granted') return;
    await ensureChannel(p);
    const [h, m] = opts.time.split(':').map(Number);
    const now = Date.now();
    for (let i = 0; i < DAYS; i++) {
      const at = new Date(); at.setDate(at.getDate() + i); at.setHours(h, m, 0, 0);
      if (at.getTime() <= now + 30_000 || (i === 0 && opts.skipToday)) continue;
      await p.sendNotification({
        id: BASE + i, channelId: CHANNEL, schedule: p.Schedule.at(at, false, true),
        title: BRAND.name, body: `${opts.name}, je taken van vandaag wachten. Tik op het gordijn.`,
      });
    }
  } catch { /* no permission or no plugin: reminders stay off */ }
}
