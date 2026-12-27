const CACHE_NAME = 'cuestage-static-v4';
const STATIC_ASSETS = [
  '/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          STATIC_ASSETS.map((asset) => cache.add(asset).catch(() => null))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Manifest: red primero, respaldo en caché y fallback limpio si no existe
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request).catch(() => null);
          return cached || Response.error();
        })
    );
    return;
  }

  // Archivos estáticos e íconos: cache-first con respaldo de red y catch seguro
  if (
    url.pathname === '/icon.svg' ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/_next/static/')
  ) {
    event.respondWith(
      caches.match(request).then(async (cached) => {
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        } catch {
          const fallback = await caches.match(request).catch(() => null);
          return fallback || Response.error();
        }
      })
    );
    return;
  }

  // Navegación de páginas: red primero, con respuesta offline clara si no hay señal
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            `<!doctype html>
            <html lang="es">
              <head>
                <meta charset="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>CueStage — Sin conexión</title>
                <style>
                  body {
                    margin: 0;
                    font-family: system-ui, -apple-system, sans-serif;
                    background: #090d16;
                    color: #f8fafc;
                    display: grid;
                    place-items: center;
                    min-height: 100vh;
                    padding: 24px;
                  }
                  .card {
                    max-width: 420px;
                    background: #111827;
                    border: 1px solid #1f2937;
                    border-radius: 16px;
                    padding: 24px;
                    text-align: center;
                    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
                  }
                  h1 { margin: 0 0 8px; font-size: 1.25rem; }
                  p { margin: 0 0 18px; color: #94a3b8; line-height: 1.5; }
                  button {
                    background: #2563eb;
                    color: #ffffff;
                    border: 0;
                    border-radius: 10px;
                    padding: 10px 16px;
                    font-size: 0.95rem;
                    font-weight: 700;
                    cursor: pointer;
                  }
                </style>
              </head>
              <body>
                <div class="card">
                  <h1>Sin conexión a internet</h1>
                  <p>No se pudo cargar CueStage en este momento. Revisa tu conexión y vuelve a intentarlo.</p>
                  <button onclick="location.reload()">Reintentar</button>
                </div>
              </body>
            </html>`,
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          )
      )
    );
  }
});