// Service worker do Diamond Night: deixa o app instalável e jogável contra bots sem internet.
// Código e páginas: rede primeiro (sempre a versão nova), cache só quando estiver offline.
// Imagens, fontes e a biblioteca de conexão: cache primeiro (não mudam).
const CACHE = 'diamondnight-v1';
const CORE = ['/', '/manifest.webmanifest', '/img/icon-192.png', '/img/card-back.webp'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const put = (req, res) => { if (res && (res.ok || res.type === 'opaque')) caches.open(CACHE).then(c => c.put(req, res)).catch(() => {}); return res; };

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const fonts = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  const lib = /(^|\.)(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)$/.test(url.hostname);
  if (!same && !fonts && !lib) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => put('/', res.clone()) && res).catch(() => caches.match('/')));
    return;
  }
  if (fonts || lib || url.pathname.startsWith('/img/') || url.pathname.startsWith('/vendor/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => put(req, res.clone()) && res)));
    return;
  }
  e.respondWith(fetch(req).then(res => put(req, res.clone()) && res).catch(() => caches.match(req)));
});
