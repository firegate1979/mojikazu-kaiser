// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { supports3D } from './View';

test('機能検査はWebGLコンテキストを余分に作らない', () => {
  const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
  try {
    expect(supports3D()).toBe(false);
    vi.stubGlobal('WebGL2RenderingContext', class {});
    expect(supports3D()).toBe(true);
    expect(get).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    get.mockRestore();
  }
});
