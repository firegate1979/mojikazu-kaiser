// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { newSave, persist, readSave } from './game/save';
import * as curriculum from './learning/curriculum';

vi.mock('./audio/sound', () => ({ sound: {
  configure: vi.fn(), unlock: vi.fn(), say: vi.fn(), stopVoice: vi.fn(),
  stopLaser: vi.fn(), music: vi.fn(), effect: vi.fn(),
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
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function click(text: string) {
  const button = [...container.querySelectorAll('button')].find(button => button.textContent?.includes(text));
  expect(button, text).toBeDefined();
  act(() => button!.click());
}

function startApp() {
  act(() => root.render(<App />));
  click('はっしん！');
}

function reachMovie(mode = 'かず チャージ') {
  startApp();
  click(mode);
  for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
  expect(container.querySelector('[data-screen="theater"]')).toBeTruthy();
}

function reachCapsules(mode = 'かず チャージ') {
  reachMovie(mode);
  click('スキップ');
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
    expect(container.querySelector('[data-screen="break"]')).toBeTruthy();
    act(() => vi.advanceTimersByTime(9999));
    expect(container.querySelector('[data-screen="break"]')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    expect(createMission.mock.calls.map(([mode, , play]) => [mode, play])).toEqual([['numbers', 0], ['numbers', 1]]);
    expect(container.textContent).toContain('テスト解答 1');
  });

  it('カプセルからパーツを装備し、最後に格納庫へ進める', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.93);
    reachCapsules();
    const drop = container.querySelector('.capsule-screen');
    for (let i = 0; i < 4; i++) click('トントン');
    expect(drop?.getAttribute('data-open')).toBe('true');
    click('いま すぐ そうび');
    expect(readSave().robot).not.toEqual(newSave().robot);
    click('つぎへ');
    finish();
    click('ロボ かいぞう');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
  });

  it('目安に達するとかずでも再出撃できず、格納庫とずかんは開ける', () => {
    persist({ ...newSave(), stamps: 2 });
    reachCapsules();
    finish();
    expect(container.querySelector('[data-screen="dock"]')).toBeTruthy();
    click('きちに かえる');
    click('もじ レーザー');
    expect(container.querySelector('[data-screen="dock"]')).toBeTruthy();
    click('きちに かえる');
    click('ロボ かいぞう');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    click('‹ きち');
    click('ずかん');
    expect(container.querySelector('[data-screen="book"]')).toBeTruthy();
  });

  it('むせいげんならスタンプが多くてもパトロールを続けられる', () => {
    persist({ ...newSave(), limit: 0, stamps: 5, eyeBreak: false });
    reachCapsules('きょうの パトロール');
    finish();
    click('もういっかい！');
    expect(container.textContent).toContain('テスト解答 1');
    expect(readSave().stamps).toBe(6);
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
    persist({ ...newSave(), stamps: 3, stampDays: 1 });
    startApp();
    click('ロボ かいぞう');
    click('がったいムービー');
    act(() => vi.advanceTimersByTime(8050));
    click('もういちど みる');
    expect(container.querySelector('[data-full="true"][data-phase="train"]')).toBeTruthy();
    click('スキップ');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    expect(readSave().stamps).toBe(3);
    expect(readSave().stampDays).toBe(1);
  });
});