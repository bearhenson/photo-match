// Keeps the game working offline after it's added to the Home Screen.
// Online, every file comes fresh from the site (so an update shows up straight
// away, and old and new files are never mixed); a copy is kept, and used when
// there's no connection or the network is very slow.
const CACHE = "photo-match-v23";
const FILES = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "sliding-engine.js",
  "solitaire.css",
  "solitaire-engine.js",
  "solitaire.js",
  "zen-sound.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png"
];
const SLOW = 4000; // ms to wait for the network before using the saved copy

self.addEventListener("install", (event) => {
  // "reload" skips the browser's own short-term cache, so the saved copies
  // are the new version's files.
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(req, { cache: "no-cache" }).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    const saved = await cache.match(req, { ignoreSearch: true });
    if (!saved) return network;
    // Fresh when the network answers in time; otherwise the saved copy.
    const slow = new Promise((resolve) => setTimeout(() => resolve(saved), SLOW));
    return Promise.race([network.catch(() => saved), slow]);
  })());
});
