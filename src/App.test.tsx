// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { sound } from './audio/sound';
import { completeMission, newSave, persist, readSave } from './game/save';
import * as curriculum from './learning/curriculum';

vi.mock('./audio/sound', () => ({ sound: {
  configure: vi.fn(), unlock: vi.fn(), say: vi.fn(), stopVoice: vi.fn(),
  stopLaser: vi.fn(), music: vi.fn(), effect: vi.fn(),
} }));
vi.mock('./ui/Mission', () => ({ Mission: ({ onSolve, next, index }: {
  onSolve: (first: boolean) => void; next: () => void; index: number;
}) => <button onClick={() => { onSolve(true); next(); }}>テスト解答 {index + 1}</button> }));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function click(text: string) {
  const button = [...container.querySelectorAll('button')].find(button => button.textContent?.includes(text));
  expect(button, text).toBeDefined();
  act(() => button!.click());
}

function finish(mode = 'かず チャージ') {
  act(() => root.render(<App />));
  click('はっしん！');
  click(mode);
  for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
  expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1600));
}

describe('フィニッシュ画面', () => {
  it('同じモードで新しい4問を最初から始める', () => {
    const createMission = vi.spyOn(curriculum, 'createMission');
    finish();
    click('もういっかい！');
    expect(createMission).toHaveBeenCalledTimes(2);
    expect(createMission.mock.calls.map(([mode, , play]) => [mode, play])).toEqual([['numbers', 0], ['numbers', 1]]);
    expect(createMission.mock.results[1].value).toHaveLength(4);
    expect(container.textContent).toContain('テスト解答 1');
    expect(sound.effect).toHaveBeenLastCalledWith('launch');
    expect(sound.say).toHaveBeenLastCalledWith(expect.stringContaining('よし！ つぎの パトロール、はっしん！'));
  });

  it('目安に達したパトロールの後はドックへ案内する', () => {
    persist({ ...newSave(), stamps: 2 });
    finish('きょうの パトロール');
    click('もういっかい！');
    expect(container.querySelector('[data-screen="dock"]')).toBeTruthy();
    expect(sound.say).toHaveBeenLastCalledWith(expect.stringContaining('きょうの パトロール まんたん！'));
  });

  it('むせいげんならスタンプが多くてもパトロールを続けられる', () => {
    persist({ ...newSave(), limit: 0, stamps: 5 });
    finish('きょうの パトロール');
    click('もういっかい！');
    expect(container.textContent).toContain('テスト解答 1');
    expect(readSave().stamps).toBe(6);
  });

  it('新しいパーツを装着して保存し、格納庫へ進む', () => {
    persist({ ...newSave(), energy: 5 });
    finish();
    expect(readSave().robot).toMatchObject({ head: 0, wing: 0 });
    click('ロボに そうび！');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    expect(readSave().robot).toMatchObject({ head: 2, wing: 2 });
    expect(sound.effect).toHaveBeenLastCalledWith('equip');
    expect(sound.say).toHaveBeenLastCalledWith('あたらしい パーツを そうび したぞ！');
  });

  it('報酬パーツがなくても格納庫へ進める', () => {
    const current = completeMission(newSave(), 180, false).save;
    persist(current);
    finish();
    click('ロボ かいぞう');
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    expect(readSave().robot).toEqual(current.robot);
  });

  it('基地へ直接戻る', () => {
    finish();
    click('きちへ もどる');
    expect(container.querySelector('[data-screen="home"]')).toBeTruthy();
    expect(readSave().robot.head).toBe(0);
  });
});
