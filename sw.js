/* Service Worker — بيان المتشابه
   غيّر رقم VERSION عند أي تعديل على ملفات الموقع ليصل التحديث للمستخدمين. */
const VERSION = "v1";
const SHELL = `bayan-shell-${VERSION}`;
const RUNTIME = `bayan-runtime-${VERSION}`;
const DATA = "bayan-data-v1";            // نص المصحف: ثابت لا يُحذف مع تغيّر الإصدار

const FILES = [
  "./", "index.html", "manifest.webmanifest",
  "css/style.css", "css/mobile-style.css", "css/pwa.css",
  "js/logic.js", "js/pwa.js",
  "fonts/hafs.woff2", "fonts/JF_Flat.ttf",
  "img/logo2.jpg",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png", "icons/favicon-32.png"
];
const CDN_HOSTS = ["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keep = [SHELL, RUNTIME, DATA];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

const cacheable = r => r && (r.ok || r.type === "opaque");

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetching = fetch(req).then(res => { if (cacheable(res)) cache.put(req, res.clone()); return res; }).catch(() => null);
  return cached || (await fetching) || Response.error();
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function navigation(req) {
  const index = new URL("index.html", self.registration.scope).href;
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))
    ]);
    if (res.ok) (await caches.open(SHELL)).put(index, res.clone());
    return res;
  } catch (_) {
    return (await caches.match(req, { ignoreSearch: true })) || (await caches.match(index)) || Response.error();
  }
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") return e.respondWith(navigation(req));
  if (url.origin === location.origin) return e.respondWith(staleWhileRevalidate(req, SHELL));
  if (url.hostname === "api.alquran.cloud") return e.respondWith(cacheFirst(req, DATA));
  if (CDN_HOSTS.includes(url.hostname)) return e.respondWith(staleWhileRevalidate(req, RUNTIME));
});
