// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { mount } from './Stage3D';

test('コンテキスト取得は実際の描画面だけで再試行し、描画不可を通知する', () => {
  const canvas = document.createElement('canvas');
  const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const retry = vi.fn();
  try {
    const dispose = mount(canvas, {attempt:0, retry}, () => () => {});
    expect(get.mock.contexts.every(element => element === canvas)).toBe(true);
    expect(get.mock.calls.map(call => call[0])).toEqual(['webgl2','webgl2','2d']);
    expect(retry).toHaveBeenCalledOnce();
    dispose();
  } finally {
    get.mockRestore();
  }
});
