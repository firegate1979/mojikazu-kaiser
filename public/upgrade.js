// Workbox already skips waiting at install. Some iPadOS versions still leave a
// worker waiting, so the page may ask again (src/updates.ts).
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
