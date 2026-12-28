const CACHE_NAME = 'superagents-shell-v3';
const SHELL_FILES = ['./index.html', './icons/app-icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(SHELL_FILES);

    // Pre-cache the entry bundles referenced by Vite's generated HTML so the
    // first installed visit can reopen the shell offline after installation.
    const htmlResponse = await cache.match('./index.html');
    const html = htmlResponse ? await htmlResponse.text() : '';
    const assetPaths = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)]
      .map((match) => match[1])
      .filter((path) => new URL(path, self.location.origin).origin === self.location.origin);

    await Promise.all(assetPaths.map(async (path) => {
      try {
        const response = await fetch(path);
        if (response.ok && response.type === 'basic') await cache.put(path, response);
      } catch {
        // A failed optional bundle fetch should not prevent installation.
      }
    }));

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('superagents-') && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache IndexedDB, provider APIs, credentials, sync endpoints or user data.
  if (request.mode === 'navigate') {
    const isDemoDocument = url.pathname.endsWith('/demo.html');
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            // Cache each document by its own URL. Demo must never replace the Admin shell.
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cachedDocument = await caches.match(request);
          if (cachedDocument) return cachedDocument;
          // The Admin SPA may use its cached shell for deep links; Demo must not.
          if (!isDemoDocument) {
            return (await caches.match('./index.html')) || Response.error();
          }
          return Response.error();
        }),
    );
    return;
  }

  // Cache only same-origin Vite JS/CSS assets; never cache API or model traffic.
  const scopePath = new URL(self.registration.scope).pathname;
  const relativePath = url.pathname.startsWith(scopePath)
    ? url.pathname.slice(scopePath.length)
    : '';
  if (!/^assets\/[^?]+\.(?:js|css)$/.test(relativePath)) return;

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    }),
  );
});
