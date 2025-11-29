const CACHE_NAME = 'stuck-driver-v1';
const urlsToCache = [
  '/driver',
  '/stuck-logo-new.jpg'
];

// Install service worker and cache resources
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
      .then(() => self.skipWaiting())
  );
});

// Activate and clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch with network-first strategy
self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request)
      .catch(() => caches.match(event.request))
  );
});

// Keep alive ping every 30 seconds
let pingInterval;

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'START_PING') {
    if (pingInterval) clearInterval(pingInterval);
    
    pingInterval = setInterval(() => {
      // Ping to keep connection alive
      fetch('/driver', { method: 'HEAD' }).catch(() => {});
    }, 30000); // 30 seconds
  }
  
  if (event.data && event.data.type === 'STOP_PING') {
    if (pingInterval) {
      clearInterval(pingInterval);
      pingInterval = null;
    }
  }
});
