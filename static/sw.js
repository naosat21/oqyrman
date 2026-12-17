const CACHE = 'oqyrman-v47';
const CV_CACHE = 'opencv-4.10';
const SHELL = ['/', '/index.html', '/theme.js', '/i18n.js', '/style.css', '/app.js', '/imaging.js', '/stickers.js', '/cv-worker.js', '/manifest.json', '/icons/icon-192.png', '/icons/favicon-48.png', '/hall3d.js', '/avatars/flame.webp', '/avatars/owl.webp', '/avatars/cat.webp', '/avatars/fox.webp', '/avatars/leopard.webp', '/avatars/leaf.webp', '/vendor/three.module.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== CV_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const opencv = url.pathname.endsWith('/opencv.js');
  if (e.request.method !== 'GET' || /^\/(books|shelves|notes|auth|hall|ws)(\/|$)/.test(url.pathname)) return;
  if (url.origin !== location.origin && !opencv) return;

  if (url.pathname.startsWith('/uploads/') || opencv) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(opencv ? CV_CACHE : CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/')))
  );
});
