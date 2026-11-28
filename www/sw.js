/* Kreuzdame – Offline-Unterstützung im Browser. Version erhöhen, wenn sich Dateien ändern. */
const CACHE = "kreuzdame-v3.2.1";
const FILES = ["./", "index.html", "styles.css", "logic.js", "skat.js", "schnell.js", "lizenz.js", "hilfe.js", "app.js", "manifest.webmanifest", "datenschutz.html", "impressum.html",
  "fonts/bricolage.woff2", "fonts/inter.woff2", "fonts/jetbrainsmono.woff2",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Erst aus dem Netz (damit Updates ankommen), ohne Netz aus dem Zwischenspeicher.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // Nur gute Antworten zwischenspeichern, sonst überschreibt eine Fehlerseite die funktionierende Datei
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
