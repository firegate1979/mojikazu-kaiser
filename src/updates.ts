// Register once, including in a standalone PWA restored from the background.
export function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let controller = sw.controller;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    const previous = controller;
    controller = sw.controller;
    // The first install also claims this page. Only reload on a replacement.
    if (!previous || !controller || previous === controller || reloading) return;
    const key = 'kaiser-sw-reload';
    try {
      if (Date.now() - Number(sessionStorage.getItem(key)) < 15000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch { /* storage may be blocked */ }
    reloading = true;
    location.reload();
  });

  let pending = false;
  async function check() {
    if (pending || document.hidden || !navigator.onLine) return;
    pending = true;
    try {
      const reg = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' });
      reg.waiting?.postMessage({type: 'SKIP_WAITING'});
      await reg.update();
      reg.waiting?.postMessage({type: 'SKIP_WAITING'});
    } catch { /* Keep offline play available and retry on resume. */ }
    finally { pending = false; }
  }
  void check();
  window.addEventListener('pageshow', check);
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
  window.setInterval(() => {
    if (document.querySelector('[data-screen="home"], [data-screen="title"]')) void check();
  }, 60_000);
}
