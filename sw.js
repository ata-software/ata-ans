const CACHE_NAME = "ata-ans-v64-reply-rotation";
const ASSETS = [
  "./", "./index.html", "./style.css?v=62", "./app.js?v=64", "./wallpaper.js?v=63", "./sigil.js?v=62",
  "./deccal.webp", "./buyu.webp", "./arkaplan.webp", "./manifest.json?v=62", "./logo.png?v=62",
  "./a1Q/style.css?v=19.5.1", "./a1Q/app.js?v=19.5.1", "./a1Q/hexa-gpu.js",
  "./a1Q/hexa-shield.js", "./a1Q/avatar.png?v=19.5.1",
  "./a1Q/fonts/eczar-bold.ttf", "./a1Q/fonts/ibm-plex-sans-bold.ttf",
  "./a1Q/fonts/ibm-plex-sans-regular.ttf"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE_NAME).then(cache =>
    Promise.allSettled(ASSETS.map(asset => cache.add(asset)))));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.map(key =>
    (key === "ata-pwa-v44" || (key.startsWith("ata-ans-") && key !== CACHE_NAME))
      ? caches.delete(key) : Promise.resolve()
  ))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const request = e.request;
  const url = new URL(request.url);
  // Live JSONBin is intentionally untouched; never cache API requests or mutations.
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      !url.href.startsWith(self.registration.scope) ||
      request.headers.get("range") || /\.mp4$/i.test(url.pathname)) return;
  const lookup = () => caches.open(CACHE_NAME).then(cache => cache.match(request)).catch(() => undefined);
  const online = async () => {
    const response = await fetch(request);
    if (response.ok) {
      try { const cache = await caches.open(CACHE_NAME); await cache.put(request, response.clone()); } catch {}
    }
    return response;
  };
  // Static images and fonts (including the mobile avatar) are cached locally.
  if (/\.(?:png|jpe?g|webp|svg|ico|ttf|woff2?)$/i.test(url.pathname)) {
    e.respondWith((async () => {
      const cached = await Promise.race([lookup(), new Promise(resolve => setTimeout(resolve,180))]);
      return cached || fetch(request);
    })());
    return;
  }
  e.respondWith(online().catch(async () => (await lookup()) || Response.error()));
});
