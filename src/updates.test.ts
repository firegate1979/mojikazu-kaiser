import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => vi.resetModules());

/** One open page: which screen it shows, and the browser's side of the worker. */
async function open(screen: string, { controlled = true, waiting = false } = {}) {
  const page = { screen, notice: false };
  const reload = vi.fn(), postMessage = vi.fn(), update = vi.fn();
  const sw = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn().mockResolvedValue({ waiting: waiting ? { postMessage } : null, update }),
  });
  let minute = () => {};
  const win = Object.assign(new EventTarget(), { setInterval: (f: () => void) => { minute = f; } });
  const doc = Object.assign(new EventTarget(), { hidden: false, querySelector: (selector: string) =>
    selector.includes('notice') ? page.notice || null : selector.includes('"' + page.screen + '"') || null });
  vi.stubGlobal('navigator', { serviceWorker: sw, onLine: true });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', { reload });
  const updates = await import('./updates');
  updates.watchUpdates();
  await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
  return { page, reload, postMessage, update, updates, doc, win, minute: () => minute(),
    takeOver: () => { sw.controller = {}; sw.dispatchEvent(new Event('controllerchange')); } };
}

test.each(['title', 'home'])('%s にいる時に新しい版へ替わったら、1回だけ自動で読み込み直す', async screen => {
  const app = await open(screen);
  expect(app.reload).not.toHaveBeenCalled();
  app.takeOver();
  app.takeOver();
  app.updates.calmForUpdate();
  app.win.dispatchEvent(new Event('pageshow'));
  expect(app.reload).toHaveBeenCalledOnce();
});

test.each(['sugoroku', 'pilot', 'dots', 'theater', 'capsule', 'settings'])('%s の途中では読み込み直さず、ホームに戻った瞬間に切り替える', async screen => {
  const app = await open(screen), seen = vi.fn();
  app.updates.subscribeUpdate(seen);
  expect(app.updates.updateReady()).toBe(false);
  app.takeOver();
  app.win.dispatchEvent(new Event('pageshow'));
  app.doc.dispatchEvent(new Event('visibilitychange'));
  app.minute();
  app.updates.applyUpdate();
  expect(app.reload).not.toHaveBeenCalled();
  expect(app.updates.updateReady()).toBe(true);
  expect(seen).toHaveBeenCalled();
  app.page.screen = 'home';
  app.updates.calmForUpdate();
  expect(app.reload).toHaveBeenCalledOnce();
});

test('保存できていない記録がある間と、画面が裏にある間は待つ', async () => {
  const app = await open('home');
  app.page.notice = true;
  app.takeOver();
  expect(app.reload).not.toHaveBeenCalled();
  app.page.notice = false;
  app.doc.hidden = true;
  app.updates.applyUpdate();
  expect(app.reload).not.toHaveBeenCalled();
  app.doc.hidden = false;
  app.doc.dispatchEvent(new Event('visibilitychange'));
  expect(app.reload).toHaveBeenCalledOnce();
});

test('はじめて入れた時（まだ古い版がない時）は読み込み直さない', async () => {
  const app = await open('title', { controlled: false });
  app.takeOver();
  expect(app.reload).not.toHaveBeenCalled();
  app.takeOver();
  expect(app.reload).toHaveBeenCalledOnce();
});

test('ホームに戻るたびに新しい版を確かめ、待っている Service Worker には交代を頼む', async () => {
  const app = await open('home', { waiting: true });
  await vi.waitFor(() => expect(app.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' }));
  app.updates.calmForUpdate();
  await vi.waitFor(() => expect(app.update).toHaveBeenCalledTimes(2));
});

test('Service Worker は交代の依頼だけを受けて、すぐ有効になる', () => {
  const skipWaiting = vi.fn(), worker = Object.assign(new EventTarget(), { skipWaiting });
  runInNewContext(readFileSync('public/upgrade.js', 'utf8'), { self: worker });
  worker.dispatchEvent(new MessageEvent('message', { data: { type: 'OTHER' } }));
  expect(skipWaiting).not.toHaveBeenCalled();
  worker.dispatchEvent(new MessageEvent('message', { data: { type: 'SKIP_WAITING' } }));
  expect(skipWaiting).toHaveBeenCalledOnce();
});
