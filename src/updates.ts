// A new version installs and takes over in the background at any time. The page
// reloads onto it once, and only on the title or home screen: never in the
// middle of a question or a battle, and never over an unsaved record.
let ready = false;
let reloading = false;
let check: () => void = () => {};
const listeners = new Set<() => void>();
export const updateReady = () => ready;
export function subscribeUpdate(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const calm = () => !document.hidden && !!document.querySelector('[data-screen="home"], [data-screen="title"]') &&
  !document.querySelector('.pilot-save-notice');

/** Also the home screen's button, should the automatic reload not have run. */
export function applyUpdate() {
  if (!ready || reloading || !calm()) return;
  reloading = true;
  location.reload();
}
/** The app calls this whenever the title or home screen appears. */
export function calmForUpdate() {
  applyUpdate();
  check();
}

// Register once, including in a standalone PWA restored from the background.
export function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // The very first worker claims a page that is already the newest version.
  let controlled = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (!controlled) { controlled = true; return; }
    ready = true;
    listeners.forEach(listener => listener());
    applyUpdate();
  });
  let pending = false;
  async function update() {
    if (pending || document.hidden || !navigator.onLine) return;
    pending = true;
    try {
      const reg = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' });
      await reg.update();
      // Taking over never disturbs the open game; only the reload has to wait.
      reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
    } catch { /* Keep offline play available and retry on resume. */ }
    finally { pending = false; }
  }
  check = () => { void update(); };
  const resume = () => { applyUpdate(); check(); };
  check();
  window.addEventListener('pageshow', resume);
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', resume);
  window.setInterval(() => { if (calm()) resume(); }, 60_000);
}
