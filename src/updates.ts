// Register once, including in a standalone PWA restored from the background.
export function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Install in the background. Open games keep their document and controller.
  let pending = false;
  async function check() {
    if (pending || document.hidden || !navigator.onLine) return;
    pending = true;
    try {
      const reg = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' });
      await reg.update();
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
