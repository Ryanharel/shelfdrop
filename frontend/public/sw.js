// Minimal PWA Service Worker to enable "Add to Home Screen" on mobile devices
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Network-first pass-through so scans and API calls stay always fresh
});
