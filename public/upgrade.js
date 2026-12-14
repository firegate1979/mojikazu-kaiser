// Versions through 8406b67 precached registerSW.js but never listened for
// controllerchange. Refresh those already-open pages once during migration.
self.addEventListener('activate', event => {
  const scope = self.registration.scope;
  event.waitUntil((async () => {
    const legacy = await caches.match(new URL('registerSW.js', scope), { ignoreSearch: true });
    if (!legacy) return;
    await self.clients.claim();
    const pages = await self.clients.matchAll({ type: 'window' });
    for (const page of pages) {
      // Navigation must not block activation of the worker serving that navigation.
      if (page.url.startsWith(scope)) page.navigate(page.url).catch(() => {});
    }
  })().catch(() => {}));
});
