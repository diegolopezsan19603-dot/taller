/* Service worker de la app del taller.
   - Guarda en el móvil la app y sus librerías (React, Babel, Tailwind, Firebase)
     para que abra rápido y también sin cobertura.
   - NO toca las llamadas de datos a Firebase (Firestore/Auth): esas siguen
     yendo directas a internet, el motor "local primero" ya gestiona el offline.
   - Para publicar una versión nueva de la app, sube el index.html a GitHub y,
     si quieres forzar la limpieza de la caché, cambia el número de VERSION. */
const VERSION = "taller-v3";
const SHELL = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

// Dominios de librerías con versión fija: se sirven de caché y no se vuelven a pedir.
const LIB_HOSTS = ["cdn.tailwindcss.com", "unpkg.com", "esm.sh", "www.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 1) Archivos propios (index.html, manifest, iconos): primero caché y se
  //    actualiza en segundo plano. La versión nueva se ve en la siguiente apertura.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(VERSION).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        const network = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => null);
        if (cached) {
          network; // actualiza en segundo plano
          return cached;
        }
        const res = await network;
        if (res) return res;
        // Sin red y sin caché: al abrir la app se devuelve el index.
        if (req.mode === "navigate") return cache.match("./index.html");
        return Response.error();
      })
    );
    return;
  }

  // 2) Librerías externas con versión fija: caché primero.
  if (LIB_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(VERSION).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        } catch (err) {
          return Response.error();
        }
      })
    );
    return;
  }
  // 3) Todo lo demás (Firebase, etc.): sin intervenir.
});
