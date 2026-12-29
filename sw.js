const CACHE_NAME = "elturco-ultra-hd-v202706";
const STATIC_ASSETS = [
  "/styles.css?v=202706",
  "/js/store-core.js?v=202704",
  "/app.js?v=202706",
  "/favicon.svg",
  "/assets/video/omo-diluir-3-pasos-poster.webp",
  "/assets/banners/turco-omo-diluir.webp",
  "/assets/banners/turco-omo-diluir-540w.webp",
  "/assets/banners/turco-confort.webp",
  "/assets/banners/turco-confort-540w.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API, auth, cart, checkout, or admin endpoints
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/.netlify/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/checkout")
  ) {
    return;
  }

  // Immutable static assets & WebP product/banner media -> Cache-First for instant slow-3G/4G repeat loads
  const isImmutableMedia =
    url.pathname.startsWith("/assets/thumbs/") ||
    url.pathname.startsWith("/assets/brands/") ||
    url.pathname.startsWith("/assets/banners/") ||
    (url.pathname.startsWith("/assets/video/") && url.pathname.endsWith(".webp")) ||
    url.pathname === "/favicon.svg" ||
    ((url.pathname.endsWith(".css") || url.pathname.endsWith(".js")) && url.search.includes("v="));

  if (isImmutableMedia) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
  }
});
