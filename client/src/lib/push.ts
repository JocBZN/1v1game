/**
 * Web push, opt-in: "tell me when my friend plays my duel". Needs the service worker (production
 * build) and, on iPhone, the app added to the home screen.
 */
import { api } from './api';
import { currentLang } from './i18n';
import { track } from './analytics';

export type PushState = 'unsupported' | 'denied' | 'off' | 'on';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const keyBytes = (b64url: string) => {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
};

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ?? null;
}

/** Whether this browser gets notifications from us now. */
export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  if (!reg) return 'unsupported';
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Ask for permission and subscribe; the server keeps the subscription for this account. */
export async function enablePush(where: string): Promise<PushState> {
  const reg = await registration();
  if (!reg) return 'unsupported';
  track('push_ask', { where });
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    track('push_answer', { where, granted: false });
    return perm === 'denied' ? 'denied' : 'off';
  }
  const { key } = await api.pushKey();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await api.pushSubscribe(sub.toJSON(), currentLang(), where);
  track('push_answer', { where, granted: true });
  return 'on';
}
