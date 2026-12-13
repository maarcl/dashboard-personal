/* Service worker: guarda la app dentro del iPhone para que abra al instante
   y funcione sin conexión. Los precios se piden siempre a internet primero. */
const VERSION = "dashboard-v2";   // súbelo (v2, v3…) cada vez que cambies la app
const ARCHIVOS = [
  "./", "index.html", "estilos.css", "app.js", "manifest.webmanifest",
  "iconos/icono-180.png", "iconos/icono-192.png",
  "fuentes/geist-latin-400-normal.woff2", "fuentes/geist-latin-500-normal.woff2", "fuentes/geist-latin-600-normal.woff2",
  "fuentes/geist-mono-latin-400-normal.woff2", "fuentes/geist-mono-latin-500-normal.woff2",
  "fuentes/instrument-serif-latin-400-normal.woff2", "fuentes/instrument-serif-latin-400-italic.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.endsWith("precios.json")) {
    // Precios: primero internet; si no hay, lo último guardado
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((x) => x.put("precios.json", c)); return r; })
      .catch(() => caches.match("precios.json")));
    return;
  }
  // Resto: primero lo guardado (rápido), y de fondo se actualiza
  e.respondWith(caches.match(e.request).then((guardado) => {
    const red = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); } return r; }).catch(() => guardado);
    return guardado || red;
  }));
});
