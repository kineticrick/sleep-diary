const CACHE = "sleepdiary-v3";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/app.css",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  "js/time.js", "js/night.js", "js/store.js", "js/backup.js", "js/layout.js", "js/draft.js",
  "js/app.js", "js/ui/dom.js", "js/ui/home.js",
  "js/ui/widgets.js", "js/ui/evening.js", "js/ui/morning.js",
  "js/ui/settings.js", "js/export.js",
  "vendor/jspdf.umd.min.js", "js/render.js", "js/ui/exportScreen.js",
];

// cache: "reload" skips the browser HTTP cache, so a new CACHE name never
// stores stale copies (GitHub Pages serves files with max-age=600).
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
