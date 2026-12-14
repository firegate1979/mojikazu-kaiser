// @vitest-environment jsdom
import { expect, test, vi, afterEach } from 'vitest';
import { supports3D } from './View';
afterEach(() => vi.restoreAllMocks());
test('jsdom・軽量設定はコンテキストを作成しない', () => {
  const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
  expect(supports3D()).toBe(false);
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Safari');
  expect(supports3D(true)).toBe(false);
  expect(get).not.toHaveBeenCalled();
});
test('WebGL2無効・取得例外では2D', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Safari');
  const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  expect(supports3D()).toBe(false);
  get.mockImplementation(() => {
    throw Error();
  });
  expect(supports3D()).toBe(false);
});
