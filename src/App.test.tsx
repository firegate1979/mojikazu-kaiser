// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { newSave, persist, readSave, saveKey } from './game/save';
import * as curriculum from './learning/curriculum';
import { sound } from './audio/sound';
import { voiceIds } from './audio/voice';

vi.mock('./audio/sound', () => ({ sound: {
  listen: vi.fn(), layer: vi.fn(), prefetch: vi.fn(), configure: vi.fn(), unlock: vi.fn(), say: vi.fn(), stopVoice: vi.fn(),
  stopLaser: vi.fn(), music: vi.fn(), effect: vi.fn(), chargePower: vi.fn(),
} }));
vi.mock('./ui/BattleMission', () => ({ BattleMission: ({ onSolve, next, finish, index }: {
  onSolve: (first: boolean, energy: 2) => void; next: () => void; finish: () => void; index: number;
}) => <button onClick={() => { onSolve(true, 2); if (index < 3) next(); else finish(); }}>テスト解答 {index + 1}</button> }));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  // Every line the app spoke during the flow has a neural recording.
  const spoken = vi.mocked(sound.say).mock.calls.map(([text]) => text);
  vi.mocked(sound.say).mockClear();
  expect(spoken.filter(text => !voiceIds(text))).toEqual([]);
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function click(text: string) {
  const button = [...container.querySelectorAll('button')].find(button => button.textContent?.includes(text) || button.getAttribute('aria-label') === text);
  expect(button, text).toBeDefined();
  act(() => button!.click());
}

function startApp() {
  act(() => root.render(<App />));
  click('はっしん！');
}

function reachMovie(mode = 'かず') {
  startApp();
  click(mode);
  for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
  expect(container.querySelector('[data-screen="theater"]')).toBeTruthy();
}

function reachCapsules(mode = 'かず') {
  reachMovie(mode);
  click('スキップ');
  if (mode.includes('しゅつどう')) click('カプセルへ');
  expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
}

function finish() {
  while (container.querySelector('[data-screen="capsule"]')) {
    act(() => vi.advanceTimersByTime(3000));
    click('つぎへ');
  }
}

describe('カプセルとフィニッシュ', () => {
  it('抽選を開封前に一度だけ保存し、同じモードで新しい4問を始める', () => {
    const createMission = vi.spyOn(curriculum, 'createMission');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    reachCapsules();
    expect(readSave().stars['head:0']).toBe(3);
    expect(readSave().stamps).toBe(1);
    finish();
    expect(readSave().stars['head:0']).toBe(3);
    click('もういっかい！');
    expect(container.querySelector('[data-screen="break"]')).toBeNull();
    expect(createMission.mock.calls.map(([mode, , play]) => [mode, play])).toEqual([['numbers', 0], ['numbers', 1]]);
    expect(container.textContent).toContain('テスト解答 1');
  });

  it('カプセルからパーツを装備し、最後に格納庫へ進める', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.93);
    reachCapsules();
    const drop = container.querySelector('.capsule-screen');
    for (let i = 0; i < 4; i++) click('トントン');
    expect(drop?.getAttribute('data-open')).toBe('true');
    click('そうび！');
    expect(readSave().robot).not.toEqual(newSave().robot);
    click('つぎへ');
    finish();
    if (container.querySelector('.reward-equip')) click('そうび！');
    click('ロボ');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
  });

  it('開封を進めた後でも最後のパーツをフィニッシュで装備できる', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.93);
    reachCapsules();
    finish();
    const before = readSave().robot;
    click('そうび！');
    expect(readSave().robot).not.toEqual(before);
    expect(container.querySelector('.reward-equip')).toBeNull();
    expect(container.querySelector('svg.robot')).toBeNull();
  });

  it('目安に達するとかずでも再出撃できず、格納庫とずかんは開ける', () => {
    persist({ ...newSave(), limit: 3, stamps: 2 });
    reachCapsules();
    finish();
    expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
    click('もういっかい！');
    expect(container.querySelector('[data-screen="dock"]')).toBeTruthy();
    click('🏠 きち');
    click('もじ');
    expect(container.querySelector('[data-screen="dock"]')).toBeTruthy();
    click('🏠 きち');
    click('ロボ');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    click('きち');
    click('ずかん');
    expect(container.querySelector('[data-screen="book"]')).toBeTruthy();
  });

  it('むせいげんならスタンプが多くてもパトロールを続けられる', () => {
    const { playSettingsVersion, ...legacy } = newSave();
    localStorage.setItem(saveKey, JSON.stringify({ ...legacy, limit: 5, stamps: 50, todayRuns: 50 }));
    reachCapsules('しゅつどう');
    finish();
    click('もういっかい！');
    expect(container.textContent).toContain('テスト解答 1');
    expect(readSave()).toMatchObject({ limit: 0, stamps: 51, todayRuns: 51 });
  });

  it('上限を有効にした場合は再出動前に10秒休憩する', () => {
    persist({ ...newSave(), limit: 10 });
    reachCapsules();
    finish();
    click('もういっかい！');
    act(() => vi.advanceTimersByTime(9999));
    expect(container.querySelector('[data-screen="break"]')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    expect(container.textContent).toContain('テスト解答 1');
  });
});

describe('そうじゅう', () => {
  const tick = (ms:number) => act(()=>vi.advanceTimersByTime(ms));
  it('連打した6回分を順番に再生し、変形で残りを取り消す', () => {
    reachMovie('しゅつどう');
    click('スキップ');
    const pilot = container.querySelector<HTMLElement>('.pilot')!;
    for (let i=0; i<6; i++) click('アタック');
    for (const move of ['high','axe','dive','rush','spin','weapon']) {
      expect(pilot.dataset.move).toBe(move);
      expect(pilot.dataset.action).toBe('attack');
      tick(780);
    }
    expect(pilot.dataset.action).toBe('idle');
    click('アタック');
    click('アタック');
    click('トレイン');
    tick(1000);
    expect(pilot.dataset.action).toBe('idle');
    expect(pilot.dataset.combo).toBe('7');
  });

  it('合体から変形・反射・連打・時間満了で1回だけカプセルへ', ()=>{
    reachMovie('しゅつどう');
    tick(8050);
    const pilot=container.querySelector('[data-screen="pilot"]')!;
    click('トレイン');
    tick(200);
    expect(pilot.getAttribute('data-form')).toBe('train');
    click('ロボ');
    expect(pilot.getAttribute('data-form')).toBe('robot');
    click('ガード');
    expect(pilot.getAttribute('data-action')).toBe('guard');
    tick(900);
    expect(pilot.getAttribute('data-ball')).toBe('return');
    tick(500);
    click('ビーム');
    click('ビーム');
    click('ビーム');
    expect(pilot.textContent).toContain('★★');
    tick(1500);
    expect(pilot.getAttribute('data-action')).toBe('beam');
    tick(980);
    tick(60000-4080);
    expect(pilot.getAttribute('data-action')).toBe('victory');
    tick(1250);
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
    expect(readSave()).toMatchObject({distance:1,stamps:1,plays:1});
  });
  it('テスト操縦は目安だけ消費し、スキップ後のタイマーを破棄する', ()=>{
    persist({...newSave(),limit:3,stamps:2});
    startApp();
    click('ロボ');
    click('そうじゅう');
    click('おわる');
    click('🏠 きち');
    click('ロボ');
    click('あした');
    tick(65000);
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    expect(readSave()).toMatchObject({distance:0,stamps:2,tests:1,plays:0,stampDays:0});
  });
});

describe('がったいシアター', () => {
  it('初回はフル再生で参加でき、スキップはカプセルに進む', () => {
    reachMovie();
    const movie = container.querySelector('[data-screen="theater"]');
    expect(movie?.getAttribute('data-full')).toBe('true');
    act(() => vi.advanceTimersByTime(1400));
    click('👆 ガッタイ！');
    expect(movie?.getAttribute('data-participated')).toBe('true');
    click('スキップ');
    act(() => vi.advanceTimersByTime(9000));
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
    expect(readSave().stampDays).toBe(1);
  });

  it('同日の次のミッションは短縮版で、放置するとカプセルに進む', () => {
    persist({ ...newSave(), stamps: 1, stampDays: 1 });
    reachMovie();
    expect(container.querySelector('[data-full="false"]')).toBeTruthy();
    act(() => vi.advanceTimersByTime(4350));
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
  });

  it('上限後も格納庫でフル再生し、再鑑賞とスキップができる', () => {
    persist({ ...newSave(), limit: 3, stamps: 3, stampDays: 1 });
    startApp();
    click('ロボ');
    click('ガッタイ');
    act(() => vi.advanceTimersByTime(8050));
    click('🔁 もういちど');
    expect(container.querySelector('[data-full="true"][data-phase="train"]')).toBeTruthy();
    click('スキップ');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    expect(readSave().stamps).toBe(3);
    expect(readSave().stampDays).toBe(1);
  });
});
describe('基地とシアターの描画機能が使えないとき', () => {
  for (const reducedFx of [false, true]) it('jsdomで進行を維持 reducedFx=' + reducedFx, () => {
    persist({ ...newSave(), reducedFx });
    startApp();
    expect(container.querySelector('.home-hero .render-retry')).toBeTruthy();
    act(() => container.querySelector<HTMLButtonElement>('.pose-trigger')!.click());
    click('しゅつどう');
    for (let i = 1; i <= 4; i++) click('テスト解答 ' + i);
    expect(container.querySelector('.movie-view .render-retry')).toBeTruthy();
    act(() => vi.advanceTimersByTime(3100));
    expect(container.querySelector('.movie-view .render-retry')).toBeTruthy();
    act(() => vi.advanceTimersByTime(4950));
    expect(container.querySelector('.pilot .render-retry')).toBeTruthy();
    expect(container.querySelector('.home-3d,.movie-3d,.pilot-3d')).toBeNull();
    click('カプセルへ');
    expect(readSave().stamps).toBe(1);
  });
  it('参加直後のスキップで操縦を二重開始しない', () => {
    reachMovie('しゅつどう');
    act(() => vi.advanceTimersByTime(1400));
    click('👆 ガッタイ！');
    click('スキップ');
    const pilot = container.querySelector('.pilot');
    expect(pilot).toBeTruthy();
    act(() => vi.advanceTimersByTime(8050));
    expect(container.querySelector('.pilot')).toBe(pilot);
    expect(readSave().plays).toBe(1);
  });
});

it('タイトルは一択、設定は長押しで開き、路線タブは10駅ずつ表示する', () => {
  act(() => root.render(<App />));
  expect(container.querySelectorAll('button:not(.render-retry)')).toHaveLength(1);
  click('はっしん！');
  const gear = container.querySelector('.gear')!;
  const press = (type: string) => act(() => { gear.dispatchEvent(new Event(type, { bubbles: true })); });
  press('pointerdown');
  act(() => vi.advanceTimersByTime(500));
  press('pointerup');
  act(() => vi.advanceTimersByTime(500));
  expect(container.querySelector('.gate')).toBeNull();
  press('pointerdown');
  act(() => vi.advanceTimersByTime(900));
  expect(container.querySelector('.gate')).toBeTruthy();
  click('きち');
  click('ろせん');
  click('うちゅう');
  expect(container.querySelectorAll('.stops button:disabled')).toHaveLength(10);
  click('ひかり');
  expect(container.querySelectorAll('.stops button:enabled')).toHaveLength(1);
});
