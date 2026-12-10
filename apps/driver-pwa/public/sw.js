const CACHE_NAME = 'novara-driver-pwa-v14';
const SHELL_ASSETS = ['/driver-app/', '/driver-app/manifest.webmanifest', '/driver-app/novara-logo.jpg', '/driver-app/app-icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io')) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request).then((res) => res || caches.match('/driver-app/')))
  );
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'New Novara Ride Offer', body: 'Open Novara Driver to accept before countdown expires.' };
  event.waitUntil(
    self.registration.showNotification(data.title || 'Novara Driver Alert', {
      body: data.body || '',
      icon: '/driver-app/icon-driver.svg',
      badge: '/driver-app/icon-driver.svg',
      vibrate: [200, 100, 200],
      requireInteraction: true
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow('/driver-app/driver/ride-requests');
    })
  );
});
