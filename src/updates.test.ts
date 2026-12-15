import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, test, vi } from 'vitest';
import { watchUpdates } from './updates';

afterEach(() => vi.unstubAllGlobals());

test('出動後に SW が交代してもゲームを再読み込みせず、更新は次回起動に任せる', async () => {
  const reload = vi.fn();
  const postMessage = vi.fn();
  const update = vi.fn();
  const sw = Object.assign(new EventTarget(), {
    controller: {},
    register: vi.fn().mockResolvedValue({ waiting: { postMessage }, update }),
  });
  const location = { reload };
  const win = Object.assign(new EventTarget(), { location, setInterval: vi.fn() });
  const doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('navigator', { serviceWorker: sw, onLine: true });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', location);

  watchUpdates();
  await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
  doc.dispatchEvent(new Event('pointerdown'));
  sw.controller = {};
  sw.dispatchEvent(new Event('controllerchange'));
  win.dispatchEvent(new Event('pageshow'));
  await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2));
  expect(postMessage).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

test('旧版が即時切替を要求しても Workbox に渡さず、他のメッセージは通す', () => {
  const worker = new EventTarget();
  runInNewContext(readFileSync('public/upgrade.js', 'utf8'), { self: worker });
  const workbox = vi.fn();
  worker.addEventListener('message', workbox);
  worker.dispatchEvent(new MessageEvent('message', { data: { type: 'SKIP_WAITING' } }));
  expect(workbox).not.toHaveBeenCalled();
  worker.dispatchEvent(new MessageEvent('message', { data: { type: 'OTHER' } }));
  expect(workbox).toHaveBeenCalledOnce();
});
