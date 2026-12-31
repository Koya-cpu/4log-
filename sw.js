// Mero の Service Worker。アプリの骨組み（HTML・CSS・JS・アイコン）をキャッシュして、
// 再読み込みや機内モードでも画面を開けるようにする。API（Appwrite / Supabase）の通信は、
// キャッシュせずそのまま通す（データは常に最新を取りに行く）。
const CACHE = 'mero-shell-v2';
const CDN = ['https://cdn.jsdelivr.net/npm/appwrite@16.0.2', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'];
const SHELL = [
  './index.html',
  './manifest.webmanifest',
  './icon.png',
  './central-ui/central-ui.css',
  './central-ui/central-ui.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon-180.png',
  ...CDN
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isCdn = CDN.some(c => req.url.startsWith(c));

  // 画面の移動：ネットワーク優先、失敗したらキャッシュの index.html
  if (req.mode === 'navigate' && isSameOrigin) {
    event.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 骨組み（同一オリジンの静的ファイルと CDN）：キャッシュ優先
  if ((isSameOrigin && !url.pathname.includes('/api/')) || isCdn) {
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
  // それ以外（Appwrite / Supabase の API など）は何もしない＝通常どおり通信する
});
