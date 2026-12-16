
const CACHE_NAME = "jarvis-mobile-v9";

const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./ai-core.js",
  "./ai-worker.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
];

// Uygulamayı önbelleğe al
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );

  self.skipWaiting();
});

// Eski önbellekleri temizle
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) =>
            key.startsWith("jarvis-mobile-") &&
            key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      );
    })
  );

  self.clients.claim();
});

// Ağ ve önbellek yönetimi
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET") return;

  // Harici CDN isteklerine müdahale etme
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;

      try {
        const response = await fetch(request);

        if (response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, copy);
          });
        }

        return response;

      } catch (error) {
        if (request.mode === "navigate") {
          const fallback = await caches.match("./index.html");

          if (fallback) return fallback;
        }

        throw error;
      }
    })
  );
});
