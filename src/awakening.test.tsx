// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { kaiserCloud } from './cloud/kaiserCloud';
import { giantTicketState } from './game/giantTicket';
import { newPilotSave, persistPilotSave, pilotSaveKey, readPilotSave } from './game/pilotProfiles';
import { progression } from './game/progressionV91';
import type { Save } from './game/save';
import { newFoundation } from './learning/foundation';

vi.mock('./audio/sound', () => ({ sound: new Proxy({}, { get: (cache: Record<string, unknown>, key: string) => cache[key] ??= vi.fn() }) }));
// Real battle rules, saves and navigation; only the pictures are replaced.
vi.mock('./three/View', () => ({
  View: ({ children }: { children: ReactNode }) => <>{children}</>,
  Pilot3D: () => null, HomeRobo3D: () => null, Hangar3D: () => null, Zukan3D: () => null, Theater3D: () => null,
  GiantBattle3D: ({ card, onWin, onExit }: { card: number; onWin: () => void; onExit: () => void }) => <div data-giant-card={card}>
    <button onClick={onWin}>きょじんの かち</button><button onClick={onExit}>きょじんを でる</button>
  </div>,
}));

let root: Root, host: HTMLDivElement;
const q = (selector: string) => host.querySelector<HTMLElement>(selector);
const read = () => readPilotSave('ao');
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
function click(text: string) {
  const button = [...host.querySelectorAll('button')].find(b => b.textContent?.includes(text) || b.getAttribute('aria-label') === text);
  expect(button, text).toBeDefined();
  act(() => button!.click());
}
function start(save: Partial<Save>) {
  const base = newPilotSave('ao');
  persistPilotSave('ao', { ...base, foundationV1: { ...newFoundation('ao'), policy: { numbers: 'off', kana: 'off' } }, reducedFx: true, sound: false, ...save });
  act(() => root.render(<App/>));
  click('はっしん！');
}
const reload = () => { act(() => root.unmount()); root = createRoot(host); act(() => root.render(<App/>)); click('はっしん！'); click('しゅつどう'); };
const noTicket = { charge: 0, bonus: 0, used: 1 }, oneTicket = { charge: 0, bonus: 0, used: 0 };
const board = (bits: number, giantEnergy: Save['giantEnergy']) => {
  const s = newPilotSave('ao');
  start({ giantEnergy, wanted: { ...s.wanted, hp: 1, partBreakBits: bits, breached: bits > 0, reflected: bits > 0 } as Save['wanted'], progressionV91: { ...progression(s), xp: 4, patrols: 1 },
    sugorokuReward: { v: 1, phase: 'pilot', qualityTier: 2, drops: [], theme: 1, atDistance: 0, tripDistance: 0, fullMovie: false,
      ownedBefore: s.owned, card: null, capsuleIndex: 0, wantedBossId: 1 } });
  click('しゅつどう');
};
const punch = () => { act(() => { for (const type of ['pointerdown', 'pointerup']) q('.pilot-stage')!.dispatchEvent(new MouseEvent(type, { bubbles: true, clientY: -10 })); }); tick(600); };
function win() {
  for (let i = 0; i < 120 && q('.pilot')!.dataset.v90Phase === 'fight'; i++) {
    const star = q('.pilot-special');
    if (star) { act(() => star.click()); tick(2900); } else punch();
  }
  expect(q('.pilot')!.dataset.v90Phase).toBe('won');
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('board boss', () => {
  it.each([
    ['perfect, ticket kept', 7, oneTicket, 'perfect', true, 1],
    ['perfect without any ticket', 7, noTicket, 'perfect', true, 0],
    ['ticket spent by the win', 0, oneTicket, 'ticket', true, 0],
    ['ticket kept when leaving early', 0, oneTicket, 'ticket', false, 1],
  ] as const)('%s, then exactly one capsule', (_, bits, energy, awakening, wins, left) => {
    board(bits, energy);
    const card = q('.pilot')!.dataset.card;
    win();
    // The prize is already safe on disk before the bonus round begins.
    const paid = read();
    expect(paid.sugorokuReward).toMatchObject({ phase: 'capsule' });
    expect(paid.autoGachaV100?.count).toBe(1);
    tick(20000); // The offer waits for the child.
    expect(q('.wanted-summary')!.dataset.awakening).toBe(awakening);
    expect(q('.wanted-summary')!.textContent).toContain(awakening === 'perfect' ? '✨ パーフェクト かくせい！' : '🌟 ひかりの チケットで へんしん！');
    expect(q('[data-v90-exit]')!.textContent).toContain('🎁 つぎへ');
    click('カイザーマンに へんしん');
    expect(q('[data-screen=giant]')!.dataset.awakening).toBe(awakening);
    expect(q('[data-giant-card]')!.dataset.giantCard).toBe(card);
    if (wins) { click('きょじんの かち'); click('きょじんの かち'); }
    expect(giantTicketState(read()).tickets).toBe(left);
    click('きょじんを でる');
    expect(q('[data-automatic=true]')).toBeTruthy();
    expect(q('[data-screen=giant]')).toBeNull();
    expect(read().autoGachaV100).toEqual(paid.autoGachaV100);
    expect(read().owned).toEqual(paid.owned);
    expect(read().sugorokuReward).toEqual(paid.sugorokuReward);
  });

  it('a reload in the middle of the giant battle resumes the same capsule and keeps the ticket', () => {
    board(0, oneTicket);
    win();
    click('カイザーマンに へんしん');
    const paid = read();
    reload();
    expect(q('[data-item]')?.dataset.item).toBe(paid.sugorokuReward!.drops[0].key);
    expect(read().autoGachaV100).toEqual(paid.autoGachaV100);
    expect(giantTicketState(read()).tickets).toBe(1);
  });

  it('goes straight to the capsule as before when neither condition is met, or with つぎへ', () => {
    board(0, noTicket);
    win();
    expect(q('.giant-awaken')).toBeNull();
    tick(4000);
    expect(q('[data-automatic=true]')).toBeTruthy();
    act(() => root.unmount());
    root = createRoot(host);
    localStorage.clear();
    board(7, oneTicket);
    win();
    act(() => q('[data-v90-exit]')!.click());
    expect(q('[data-automatic=true]')).toBeTruthy();
    expect(read().autoGachaV100?.count).toBe(1);
    expect(giantTicketState(read()).tickets).toBe(1);
  });
});

it('a hangar test battle awakens too and returns to the hangar without a reward', () => {
  start({ giantEnergy: oneTicket });
  click('ロボ');
  click('ためして みる');
  click('おためし バトル');
  win();
  const before = read();
  click('カイザーマンに へんしん');
  click('きょじんを でる');
  expect(q('[data-screen=hangar]')).toBeTruthy();
  expect(read().autoGachaV100).toEqual(before.autoGachaV100);
  expect(giantTicketState(read()).tickets).toBe(1);
});

it('the badge only explains: it never opens the giant by itself', () => {
  start({ giantEnergy: oneTicket });
  expect(q('.giant-trigger')!.getAttribute('aria-label')).toBe('へんしん きっぷ ×1');
  for (const place of ['home', 'hangar']) {
    if (place === 'hangar') click('ロボ');
    act(() => q('.giant-trigger')!.click());
    expect(q('[data-screen=giant]')).toBeNull();
    expect(q('.giant-ticket-modal')!.querySelector('.ticket-story')?.getAttribute('aria-label')).toContain('ロボバトルで カイザーマンにへんしん できるよ！');
    click('とじる');
  }
  act(() => root.unmount());
  root = createRoot(host);
  start({ giantEnergy: { charge: 4, bonus: 0, used: 1 } });
  expect(q('.giant-trigger')!.textContent).toContain('4/10');
  act(() => q('.giant-trigger')!.click());
  expect(q('.giant-ticket-modal')!.textContent).toContain('あと 6もんでパワーまんたん！');
  expect(q('.giant-ticket-modal')!.textContent).toContain('⚡ 4/10');
  act(() => q('.giant-ticket-modal .gold')!.click());
  expect(q('.giant-ticket-modal')).toBeNull();
  expect(q('[data-screen=home]')).toBeNull();
});

it('a ticket spent in a robot battle is an ordinary counter for the cloud, never a refund', () => {
  board(0, oneTicket);
  win();
  click('カイザーマンに へんしん');
  click('きょじんの かち');
  const token = localStorage.getItem(pilotSaveKey('ao'));
  expect(JSON.parse(token!).giantEnergy.used).toBe(1);
  // The adapter still accepts the record as is, with the same schema.
  act(() => { expect(kaiserCloud.adapter.write('ao', JSON.parse(token!), token)).toBe(true); });
  expect(giantTicketState(read()).tickets).toBe(0);
});

it('a wanted battle from the hangar awakens and goes back to the hangar', () => {
  const s = newPilotSave('ao');
  start({ giantEnergy: noTicket, wanted: { ...s.wanted, hp: 1, partBreakBits: 7, breached: true, reflected: true } as Save['wanted'] });
  click('ロボ');
  click('ためして みる');
  click('こうてつアームに いく');
  for (let i = 0; i < 60 && q('.pilot')!.dataset.v90Phase === 'fight' && Number(q('.pilot')!.dataset.hp) > 0; i++) punch();
  expect(q('.pilot')!.dataset.v90Phase).toBe('won');
  // All plates off, but neither a finisher nor a counter: no awakening yet.
  expect(q('.giant-awaken')).toBeNull();
  act(() => q('[data-v90-exit]')!.click());
  expect(q('[data-screen=hangar]')).toBeTruthy();
});
