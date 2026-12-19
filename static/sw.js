/* Yule Love This — lightweight service worker for 1:1 game Web Push turn alerts. */
self.addEventListener('push', function (event) {
  let data = { title: 'Yule Love This', body: 'Your turn!', url: '/' };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch (e) {}

  event.waitUntil(
    self.registration.showNotification(data.title || 'Yule Love This', {
      body: data.body || 'Tap to open your game board.',
      icon: '/static/img/icon-192.png',
      badge: '/static/img/icon-192.png',
      data: { url: data.url || '/' },
      tag: data.url || 'ylt-turn',
      renotify: true,
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.url === targetUrl && 'focus' in c) return c.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
