const CACHE_NAME = 'novara-customer-pwa-v24';
const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/novara-logo.jpg', '/app-icon-192.png'];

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
    fetch(event.request).catch(() => caches.match(event.request).then((res) => res || caches.match('/')))
  );
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'Novara Ride Update', body: 'Your trip status has updated.' };
  event.waitUntil(
    self.registration.showNotification(data.title || 'Novara Ride', {
      body: data.body || '',
      icon: '/icon-customer.svg',
      badge: '/icon-customer.svg'
    })
  );
});
