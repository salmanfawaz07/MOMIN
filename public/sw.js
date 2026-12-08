self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {}
  const title = payload.title || 'MOMIN';
  const options = {
    body: payload.body || 'A reminder for your routine',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: payload.tag || 'momin-reminder',
    data: { url: payload.url || '/home' },
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      for (const client of clients) client.postMessage({ type: 'MOMIN_PUSH_RECEIVED', payload });
    }),
  ]));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || '/home';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    for (const client of clients) if (client.url.includes(url) && 'focus' in client) return client.focus();
    return clients.openWindow ? clients.openWindow(url) : null;
  }));
});
