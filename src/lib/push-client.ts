import { Capacitor } from '@capacitor/core';
import { savePushSubscription } from '@/app/actions';

function urlBase64ToUint8Array(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - base64.length % 4) % 4);
  const raw = atob(base64 + pad);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

export async function registerPushSubscription() {
  if (Capacitor.isNativePlatform()) throw new Error('Native push notifications are not configured in this app yet.');
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) throw new Error('Background push is not configured for this deployment.');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('This browser does not support background push notifications.');
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('The browser did not provide a complete push subscription.');
  const saved = await savePushSubscription({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent });
  if (!saved.ok) throw new Error(saved.error);
  window.dispatchEvent(new Event('momin:push-subscription-changed'));
}
