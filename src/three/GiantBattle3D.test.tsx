// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DirectionalLight, PerspectiveCamera, PointLight, Scene } from 'three';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { mount, surface } = vi.hoisted(() => ({ mount: vi.fn(), surface: { current: null as unknown } }));
vi.mock('./Stage3D', () => ({
  useSurface: () => ({ host: { current: null }, canvas: surface, id: 'giant', recovery: { attempt: 0, retry: () => {} } }), mount,
}));
vi.mock('../audio/sound', () => ({ sound: { unlock: vi.fn(), effect: vi.fn(), say: vi.fn() } }));
import { sound } from '../audio/sound';
import GiantBattle3D from './GiantBattle3D';

let root: Root, container: HTMLDivElement, frame: (time: number, dt: number) => void, time = 0, scene: Scene;
const screen = () => (surface.current as HTMLCanvasElement).dataset;
const draw = (ms: number) => act(() => { for (let t = 0; t < ms; t += 40) frame(time += .04, .04); });
const field = () => container.querySelector('.giant-battle')!;
const pointer = (type: string, x: number, y: number, target: Element = container.querySelector('.giant-zone')!) => act(() => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  target.dispatchEvent(e);
});
const tap = () => { pointer('pointerdown', 50, 50); pointer('pointerup', 50, 50); };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? new Proxy({}, { get: () => () => {}, set: () => true }) : null) as never);
  surface.current = document.createElement('canvas');
  mount.mockReset();
  vi.mocked(sound.effect).mockClear();
  time = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('the same rival by touch alone: skip, tap, swipe, finisher, win once, on to the reward', () => {
  const onExit = vi.fn();
  const onWin = vi.fn();
  act(() => root.render(<GiantBattle3D card={10} reduced onWin={onWin} onExit={onExit}/>));
  expect(mount.mock.calls[0][5]).toBe('town');
  scene = new Scene();
  frame = mount.mock.calls[0][2]({ scene, camera: new PerspectiveCamera(40, 1.33, .1, 2000), key: new DirectionalLight(), pink: new PointLight(), cleanup: () => {} });
  field().getBoundingClientRect = () => ({ top: 0, left: 0, width: 400, height: 300 }) as DOMRect;
  draw(120);
  expect(screen().entrance).toBe('tunnel');
  tap();
  draw(80);
  expect(screen().phase).toBe('fight');
  expect(scene.getObjectByName('giant')).toBeTruthy();
  expect(scene.getObjectByName('kaiju')).toBeTruthy();
  // No attack buttons: the only control on the picture is the way back.
  expect(container.querySelectorAll('.giant-ui')).toHaveLength(1);

  tap();
  draw(200);
  expect(screen().hits).toBe('1');
  expect(container.querySelector('.giant-call')?.textContent).toBe('チョップ！');
  draw(400);
  pointer('pointerdown', 50, 50);
  pointer('pointermove', 140, 50);
  draw(40);
  expect(screen().strike).toBe('flight');
  pointer('pointerup', 140, 50);
  draw(900);

  for (let i = 0; i < 700 && screen().phase !== 'won'; i++) {
    const special = container.querySelector<HTMLElement>('.giant-special');
    if (special) act(() => special.click()); else tap();
    draw(160);
  }
  expect(screen().phase).toBe('won');
  expect(onWin).toHaveBeenCalledTimes(1);
  expect(sound.effect).toHaveBeenCalledWith('cannon');
  expect(sound.say).toHaveBeenCalledWith('だいしょうり！');
  draw(2600);
  // Still only 1 onWin call after victory animation frames.
  expect(onWin).toHaveBeenCalledTimes(1);
  // A bonus round has no rematch: the reward is the only way on, and it opens once.
  expect(container.querySelector('[aria-label="つぎの かいじゅう"]')).toBeNull();
  const next = container.querySelector<HTMLElement>('[aria-label="つぎへ"]')!;
  act(() => { next.click(); next.click(); container.querySelector<HTMLElement>('.giant-back')!.click(); });
  expect(onExit).toHaveBeenCalledOnce();
});

test('rapid taps stay light: a dry swish per swing, one impact per contact and no native switch', () => {
  // The iPad: HapticButton would draw a label with a native switch here.
  vi.stubGlobal('navigator', { maxTouchPoints: 5, platform: 'MacIntel', userAgent: 'AppleWebKit Safari iPad' });
  act(() => root.render(<GiantBattle3D card={4} reduced onExit={() => {}}/>));
  frame = mount.mock.calls[0][2]({ scene: new Scene(), camera: new PerspectiveCamera(40, 1.33, .1, 2000), key: new DirectionalLight(), pink: new PointLight(), cleanup: () => {} });
  field().getBoundingClientRect = () => ({ top: 0, left: 0, width: 400, height: 300 }) as DOMRect;
  const zone = container.querySelector('.giant-zone')!;
  expect(zone.tagName).toBe('BUTTON');
  expect(zone.querySelector('input')).toBeNull();
  expect(container.querySelector('.giant-back input')).not.toBeNull();
  draw(120);
  tap();
  draw(80);
  vi.mocked(sound.effect).mockClear();
  for (let i = 0; i < 40; i++) { tap(); draw(120); }
  const calls = vi.mocked(sound.effect).mock.calls.map(([id]) => id);
  const hits = Number(screen().hits);
  expect(hits).toBeGreaterThan(8);
  expect(calls.filter(id => id === 'fightHit')).toHaveLength(hits);
  expect(calls.filter(id => id === 'swish').length).toBeGreaterThanOrEqual(hits);
  for (const heavy of ['sky', 'kick', 'crack']) expect(calls).not.toContain(heavy);
});
