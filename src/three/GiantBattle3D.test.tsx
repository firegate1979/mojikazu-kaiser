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

test('one battle by touch alone: skip, tap, swipe, finisher, win, next rival, leave', () => {
  const onExit = vi.fn();
  const onWin = vi.fn();
  act(() => root.render(<GiantBattle3D reduced tickets={2} gauge={3} onWin={onWin} onExit={onExit}/>));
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
  act(() => container.querySelector<HTMLElement>('[aria-label="つぎの かいじゅう"]')!.click());
  draw(80);
  expect(screen().phase).toBe('entrance');
  expect(screen().foeHp).toBe('320');
  act(() => container.querySelector<HTMLElement>('.giant-back')!.click());
  expect(onExit).toHaveBeenCalledOnce();
});

test('shows study prompt and blocks rematch when tickets drop to 0 after winning', () => {
  const onExit = vi.fn();
  const onStudy = vi.fn();
  act(() => root.render(<GiantBattle3D reduced tickets={0} gauge={4} goal={10} onStudy={onStudy} onExit={onExit}/>));
  scene = new Scene();
  frame = mount.mock.calls[0][2]({ scene, camera: new PerspectiveCamera(40, 1.33, .1, 2000), key: new DirectionalLight(), pink: new PointLight(), cleanup: () => {} });
  field().getBoundingClientRect = () => ({ top: 0, left: 0, width: 400, height: 300 }) as DOMRect;
  draw(120);
  tap();
  draw(80);
  for (let i = 0; i < 700 && screen().phase !== 'won'; i++) {
    const special = container.querySelector<HTMLElement>('.giant-special');
    if (special) act(() => special.click()); else tap();
    draw(160);
  }
  expect(screen().phase).toBe('won');
  draw(2600);
  expect(container.querySelector('[aria-label="つぎの かいじゅう"]')).toBeNull();
  expect(container.textContent).toContain('あと 6もんで へんしん！');
  expect(container.textContent).toContain('4/10');
  act(() => container.querySelector<HTMLElement>('[aria-label="パワーを ためる"]')!.click());
  expect(onStudy).toHaveBeenCalledOnce();
});
