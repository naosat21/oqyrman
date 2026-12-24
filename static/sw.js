const CACHE = 'oqyrman-v68';
const DATA = 'oqyrman-data';
const MEDIA = 'oqyrman-media';
const CV_CACHE = 'opencv-4.10.0';
const KEEP = [CACHE, DATA, MEDIA, CV_CACHE];
const NETWORK_WAIT = 6000;
const SHELL = [
  '/', '/index.html', '/manifest.json', '/cv-worker.js', '/hall3d.js', '/vendor/three.module.min.js', '/icons/icon-192.png',
  '/icons/favicon-48.png', '/avatars/flame.webp', '/avatars/owl.webp', '/avatars/cat.webp', '/avatars/fox.webp', '/avatars/leopard.webp',
  '/avatars/leaf.webp', '/style.css', '/css/glass.css', '/css/features.css', '/css/desktop.css', '/img/hall.webp', '/img/room.webp', '/theme.js', '/i18n/kk.js', '/i18n/kk-features.js', '/i18n/kk-class.js', '/css/class.css',
  '/i18n.js', '/imaging.js', '/stickers.js', '/js/core.js', '/js/ui.js', '/js/sync.js', '/js/settings.js', '/js/auth.js', '/js/shelves.js',
  '/js/nav.js', '/js/camera.js', '/js/viewer.js', '/js/book-text.js', '/js/pdf-file.js', '/js/pdf-flip.js', '/js/pdf-reader.js', '/js/text-reader.js',
  '/js/share-card.js', '/js/recap.js', '/js/reads.js', '/js/class-rules.js', '/js/classroom.js', '/js/class-sheets.js', '/js/home.js', '/js/today.js', '/js/welcome.js', '/room3d.js', '/js/notes.js', '/js/quotes-data.js',
  '/js/quotes.js', '/js/profile.js', '/js/account.js', '/js/session.js', '/js/hall-socket.js', '/js/hall-room.js', '/js/hall-seats.js',
  '/js/hall-scene.js', '/js/hall-walk.js', '/js/hall-stickers.js', '/js/hall-sound.js', '/js/hall-panel.js', '/js/hall-reader.js',
  '/js/hall-stats.js', '/js/rewards.js', '/js/clubs.js', '/js/push.js', '/js/boot.js', '/scene/actors.js', '/scene/characters.js',
  '/scene/furniture.js', '/scene/garden.js', '/scene/gear.js', '/scene/kit.js', '/scene/layout.js', '/scene/motion.js',
  '/scene/myshelf.js', '/scene/room.js', '/scene/seasons.js', '/scene/wing.js', '/scene/bake.js', '/scene/quality.js', '/scene/homeware.js',
];
const DATA_PATH = /^\/(?:books(?:\/[0-9a-f-]{36}\/notes)?|shelves|notes|clubs|auth\/(?:me|config)|hall\/stats|push\/config)$/;
const SKIP_PATH = /^\/(books|shelves|notes|auth|hall|ws|clubs|push|rewards|account|home|recap|consent)(\/|$)/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(request) {
  const network = fetch(request).then((res) => {
    if (res.status === 401) caches.delete(DATA);
    else if (res.ok) { const copy = res.clone(); caches.open(DATA).then((c) => c.put(request, copy)); }
    return res;
  });
  const fallback = () => caches.open(DATA).then((c) => c.match(request)).then((hit) => hit || network);
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(resolve, NETWORK_WAIT); });
  return Promise.race([network, slow.then(() => caches.open(DATA).then((c) => c.match(request)).then((hit) => hit || network))])
    .catch(fallback)
    .finally(() => clearTimeout(timer));
}

function cacheFirst(request, name) {
  return caches.open(name).then((c) => c.match(request).then((hit) => hit || fetch(request).then((res) => {
    if (res.ok || res.type === 'opaque') c.put(request, res.clone());
    return res;
  })));
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/vendor/opencv-')) return e.respondWith(cacheFirst(e.request, CV_CACHE));
  if (url.pathname.startsWith('/uploads/')) return e.respondWith(cacheFirst(e.request, MEDIA));
  if (DATA_PATH.test(url.pathname)) return e.respondWith(networkFirst(e.request));
  if (SKIP_PATH.test(url.pathname)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/')))
  );
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data?.json() || {}; } catch {}
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/';
  e.waitUntil(self.registration.showNotification(String(data.title || 'Oqyrman').slice(0, 120), {
    body: String(data.body || '').slice(0, 300),
    tag: typeof data.tag === 'string' ? data.tag.slice(0, 64) : undefined,
    icon: '/icons/icon-192.png',
    badge: '/icons/favicon-48.png',
    data: { url },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const win = list.find((c) => new URL(c.url).origin === location.origin);
    if (!win) return self.clients.openWindow(url);
    win.postMessage({ type: 'open', url });
    return win.focus();
  }));
});
