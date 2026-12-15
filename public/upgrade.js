// v7.6 pages repeatedly ask a waiting worker to take over, then reload on
// controllerchange. This script runs before Workbox's message listener.
// Keep the update waiting until the last client of the old worker closes.
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.stopImmediatePropagation();
});
