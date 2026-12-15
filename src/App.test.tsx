// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { makeSugorokuRun, newSave, saveKey as legacySingleSaveKey, type Save } from './game/save';
import { activePilotKey, newPilotSave, persistPilotSave, pilotSaveKey, readActivePilot, readPilotSave } from './game/pilotProfiles';
const persist=(save:Save) => persistPilotSave('ao',save);
const readSave=() => readPilotSave('ao');
import { boardReducer, currentBoardChallenge, newBoard, type BoardSlotId } from './game/sugoroku';
import * as curriculum from './learning/curriculum';
import { sound } from './audio/sound';
import { voiceIds } from './audio/voice';
import { Parent } from './ui/Parent';
import { SHARE_DEPOT, shareCarCapacity, shareClassification } from './learning/share';
import type { ShareInput } from './game/sharePractice';
import type { Tier2Input } from './game/tier2Practice';

vi.mock('./audio/sound', () => ({ sound: {
  listen: vi.fn(), layer: vi.fn(), prefetch: vi.fn(), configure: vi.fn(), unlock: vi.fn(), say: vi.fn(), stopVoice: vi.fn(), stop:vi.fn(),
  stopLaser: vi.fn(), music: vi.fn(), effect: vi.fn(), chargePower: vi.fn(),
  diceLanding: vi.fn(), diceResult: vi.fn(), diceCount: vi.fn(),
} }));
vi.mock('./ui/BattleMission', () => ({ BattleMission: ({ question, onShareProgress, onTier2Progress, onSolve, next, finish, index, segmentLength }: {
  question:curriculum.Question; onShareProgress?:(input:ShareInput)=>void; onTier2Progress?:(input:Tier2Input)=>void;
  onSolve: (first: boolean, energy: 2) => void; next: () => void; finish: () => void; index: number; segmentLength?: number;
}) => <button onClick={() => {
  if(question.kind==='share') {
    const q=question, capacity=shareCarCapacity(q)*q.carriages;
    onShareProgress?.({id:q.id,state:q.level===4?{kind:'cars',destinations:
      Array.from({length:q.passengers},(_,i)=>i<capacity?i%q.carriages:SHARE_DEPOT)}:
      {kind:'pairs',pairs:Array.from({length:Math.min(q.passengers,q.seats)},(_,i)=>[i,i] as const),
        ...(q.level>1?{classification:shareClassification(q)}:{})}});
  }
  if(question.kind==='balance'||question.kind==='fold') onTier2Progress?.({id:question.id,choice:question.answer});
  onSolve(true, 2); if (index + 1 < (segmentLength ?? 4)) next(); else finish();
}}>テスト解答 {index + 1}</button> }));

vi.mock('./ui/CognitivePuzzle', () => ({ CognitivePuzzle: ({question, voiceAllowed, onFirstAssist, onSolve, onPracticeComplete}: {
  question: {kind:string;id:string}; voiceAllowed:boolean; onFirstAssist:()=>void; onSolve:(first:boolean)=>void; onPracticeComplete:()=>void;
}) => <div data-cog-test-id={question.id}>
  <button onClick={onFirstAssist}>テスト ヒント</button>
  <button onClick={question.kind==='mora'&&!voiceAllowed ? onPracticeComplete : () => onSolve(true)}>テスト こたえる</button>
</div>}));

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
  vi.mocked(sound.diceCount).mockClear();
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
  if (mode.includes('しゅつどう')) click('ろせん'); // Legacy patrol remains in the route map.
  click(mode);
  if (mode === 'かず') click('おまかせ');
  for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
  expect(container.querySelector('[data-screen="theater"]')).toBeTruthy();
}

function reachCapsules(mode = 'かず') {
  reachMovie(mode);
  click('スキップ');
  if (mode.includes('しゅつどう')) click('カプセルへ');
  expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
}

function openReward() {
  const panel=container.querySelector('.capsule-screen')!;
  for (let i=0; i<9 && panel.getAttribute('data-open')!=='true'; i++) {
    const phase=panel.getAttribute('data-phase');
    if (phase==='ready') click('まわす');
    else if (phase==='unopened') click('あける');
    else act(() => vi.advanceTimersByTime(1050));
  }
  expect(panel.getAttribute('data-open')).toBe('true');
}
function finish() {
  for(let i=0;i<5 && container.querySelector('[data-screen="capsule"]');i++){
    openReward();
    click('つぎへ');
  }
  expect(container.querySelector('[data-screen="capsule"]')).toBeNull();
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
    openReward();
    expect(drop?.getAttribute('data-open')).toBe('true');
    click('そうび！');
    expect(readSave().robot).not.toEqual(newSave().robot);
    act(() => vi.advanceTimersByTime(1000));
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
    persist({ ...newPilotSave('ao'), limit: 0, stamps: 50, todayRuns: 50 });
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

  it('7秒目の必殺をガードではねかえし、ピヨリ中に連打、虹ビームでとどめ、1体で即カプセルへ', ()=>{
    reachMovie('しゅつどう');
    tick(8050);
    const pilot=container.querySelector<HTMLElement>('[data-screen="pilot"]')!;
    expect(pilot.dataset).toMatchObject({limit:'30', hp:'40'});
    expect(pilot.querySelector<HTMLElement>('.fuel')!.style.getPropertyValue('--battle')).toBe('30s');
    click('トレイン');
    tick(200);
    expect(pilot.getAttribute('data-form')).toBe('train');
    click('ロボ');
    expect(pilot.getAttribute('data-form')).toBe('robot');
    tick(6000);
    // Super armour: the special warning starts at 7 s even in the middle of a combo.
    click('アタック');
    click('アタック');
    tick(900);
    expect(pilot.dataset.cue).toBe('charge');
    expect(pilot.querySelector('.pilot-pad')!.hasAttribute('data-warn')).toBe(true);
    click('アタック');
    expect(pilot.dataset.cue).toBe('charge');
    click('ガード');
    tick(3000);
    expect(pilot.dataset.counters).toBe('1');
    tick(800);
    expect(pilot.dataset.enemy).toBe('stun');
    expect(Number(pilot.dataset.hp)).toBeLessThanOrEqual(40 - 12);
    for (let i=0;i<4;i++) { click('アタック'); tick(780); }
    // Second special around 18 s: this time it is not guarded.
    tick(18000 - 200 - 6000 - 900 - 3000 - 800 - 4*780);
    for (let i=0; i<40 && pilot.dataset.cue!=='charge'; i++) tick(100);
    expect(pilot.dataset.cue).toBe('charge');
    for (let i=0; i<60 && pilot.querySelector('.pilot-pad[data-warn]'); i++) tick(100);
    expect(pilot.dataset.enemy).not.toBe('down');
    // The beam lights up (HP 25% or less, or 20 s at the latest) with the call to finish.
    expect(pilot.dataset.ready).toBe('true');
    expect(vi.mocked(sound.say)).toHaveBeenCalledWith('いまだ！ ビームで とどめだ！');
    expect(pilot.querySelector('.pilot-pad .gold')!.classList.contains('charged')).toBe(true);
    click('ビーム');
    click('ビーム');
    expect(pilot.textContent).toContain('★');
    tick(1500);
    expect(pilot.getAttribute('data-action')).toBe('beam');
    tick(400);
    expect(pilot.dataset.enemy).toBe('down');
    expect(pilot.dataset.hp).toBe('0');
    // No second kaiju: the short knockout scene leads straight to the capsule.
    tick(4300);
    expect(pilot.getAttribute('data-action')).toBe('victory');
    expect(readSave().collected).toContain(Number(pilot.dataset.card));
    tick(900);
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
    expect(readSave()).toMatchObject({distance:1,stamps:1,plays:1});
  });
  it('30秒になるとカイザーが自動で虹ビームを撃って必ず勝つ', ()=>{
    reachMovie('しゅつどう');
    tick(8050);
    const pilot=container.querySelector<HTMLElement>('[data-screen="pilot"]')!;
    tick(27100);
    expect(pilot.dataset.last).toBe('true');
    expect(vi.mocked(sound.say)).toHaveBeenCalledWith('ラストチャンス！');
    tick(2500);
    expect(pilot.getAttribute('data-action')).toBe('beam');
    tick(500);
    expect(pilot.dataset.enemy).toBe('down');
    tick(4300);
    expect(pilot.getAttribute('data-action')).toBe('victory');
    tick(900);
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
    expect(readSave()).toMatchObject({stamps:1,plays:1});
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
    click('ろせん');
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

it('タイトルに出動と2つの切替、設定は長押しで開き、路線タブは10駅ずつ表示する', () => {
  act(() => root.render(<App />));
  expect(container.querySelectorAll('.title-screen .launch')).toHaveLength(1);
  expect(container.querySelectorAll('.title-screen [data-pilot-choice]')).toHaveLength(2);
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

describe('🔷 ひらめき', () => {
  it('ホームは6ボタン、ひらめきのサブ選択から すぐ遊べ、定着は save.brain だけに記録する', () => {
    startApp();
    const menu = container.querySelector('.home-actions .menu-grid')!;
    expect([...menu.querySelectorAll('button')].map(b => b.textContent)).toEqual(['🔢かず','✏️もじ','🔷ひらめき','🗺️ろせん','🔧ロボ','📖ずかん']);
    expect(container.textContent).toContain('3D v8.4');
    click('ひらめき');
    expect(container.querySelector('[data-screen="brain"]')).toBeTruthy();
    expect(vi.mocked(sound.say)).toHaveBeenCalledWith('ひらめきラボ！ すきな あそびを えらぼう！', false);
    expect([...container.querySelectorAll('[data-screen="brain"] button')].map(b => b.textContent))
      .toEqual(['🎲 おまかせ','🔷かたち','🚄パターン','📡スキャン','⚡メモリー','🌀めいろ','⭐てんつなぎ','🧩タングラム','🚃 れんけつ・しゃこ','🔤 えきめい・しりとり','🌉 3D はしを なおそう！','📷 3D えきの カメラ！','🔄 3D くるりん てんしゃだい！','🧱 3D かくれた にもつ ぶろっく！','🚃 わけっこ しゃこ','🗺️ しれい マップえき','📢 おはなし はいたつえき','⚖️ シーソー けいりょうじょ','🪞 かさね・かがみ・おりがみ']);
    click('かたち');
    for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
    const save = readSave();
    expect(save.brain).toEqual({'shape:1': 2});
    expect(save.brainStats).toEqual({ shape: { seen: 4, first: 4 } });
    expect(save.numbers).toEqual({});
    expect(save.read).toEqual({});
    expect(save.trace).toEqual({});
  });

  it('📡 スキャンは くらべる・なんばんめ・なかまはずれを、⚡ メモリーは ひかりメモリーを4問 出し、分野ごとに記録する', () => {
    const createMission = vi.spyOn(curriculum, 'createMission');
    startApp();
    click('ひらめき');
    click('スキャン');
    expect(vi.mocked(sound.say).mock.calls.at(-1)?.[0]).toMatch(/^スキャン！ /);
    const scan = createMission.mock.results.at(-1)!.value as curriculum.Question[];
    expect(new Set(scan.map(q => q.kind))).toEqual(new Set(['compare', 'order', 'odd']));
    for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
    let save = readSave();
    expect(Object.keys(save.brain).every(key => /^(compare|order|odd):1$/.test(key))).toBe(true);
    expect(Object.values(save.brainStats).reduce((sum, stat) => sum + stat!.seen, 0)).toBe(4);
    expect(save.numbers).toEqual({});
    expect(save.read).toEqual({});

    act(() => root.unmount());
    root = createRoot(container);
    startApp();
    click('ひらめき');
    click('メモリー');
    expect(vi.mocked(sound.say).mock.calls.at(-1)?.[0]).toBe('メモリー！ よく みててね！');
    const memory = createMission.mock.results.at(-1)!.value as curriculum.Question[];
    expect(memory.every(q => q.kind === 'memory')).toBe(true);
    for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
    save = readSave();
    expect(save.brain['memory:1']).toBe(2);
    expect(save.brainStats.memory).toEqual({ seen: 4, first: 4 });
  });

  it('おうちのひと：5分野の五角形レーダーと定着・初回正答率、ひらめき中心モードを表示する', () => {
    persist({ ...newSave(), numbers: { 1: 2, 2: 2, 3: 1 }, read: { あ: 2 }, focus: 'brain',
      brain: { 'shape:1': 2, 'pattern:1': 1, 'compare:1': 2, 'memory:1': 1 },
      brainStats: { shape: { seen: 4, first: 3 }, memory: { seen: 2, first: 1 } } });
    act(() => root.render(<Parent save={readSave()} update={() => {}}/>));
    const label = container.querySelector('label[for="gate-answer"]')!.textContent!;
    const [left, right] = label.match(/\d+/g)!.map(Number);
    const input = container.querySelector<HTMLInputElement>('#gate-answer')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(left * right));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => container.querySelector('form')!.requestSubmit());
    const panel = container.querySelector('[data-balance]')!;
    expect(panel.querySelector('h2')!.textContent).toBe('5分野のバランス');
    const radar = panel.querySelector('svg.balance-radar')!;
    // Five grid rings and the child's pentagon, five axes, five labels.
    expect(radar.querySelectorAll('polygon')).toHaveLength(5);
    expect(radar.querySelector('.radar-shape')!.getAttribute('points')!.split(' ')).toHaveLength(5);
    expect(radar.querySelectorAll('line')).toHaveLength(5);
    expect([...radar.querySelectorAll('text')].map(t => t.textContent!.replace(/\d+%/, '')))
      .toEqual(['かず', 'もじ', 'かたち・めいろ', 'きそく', 'スキャン・きおく']);
    // かたち, 🧩 タングラム (Lv1–4) and 🌀 めいろ share the space axis; ⭐ てんつなぎ (Lv1–4) counts with かず (v6.9).
    expect(radar.getAttribute('aria-label')).toBe('5分野のバランス：かず 17%、もじ 2%、かたち・めいろ 10%、きそく 17%、スキャン・きおく 13%');
    const bars = [...panel.querySelectorAll('.balance-bar')].map(bar => bar.textContent);
    expect(bars.slice(0, 5)).toEqual(['かず17%', 'もじ2%', 'かたち・めいろ10%', 'きそく17%', 'スキャン・きおく13%']);
    expect(bars).toContain('てんつなぎ—0 / 0');
    expect(bars).toContain('タングラム—0 / 0');
    expect(container.querySelector('.brain-map')!.textContent).toContain('てんつなぎ○○○○');
    expect(container.querySelector('[data-puzzle-progress]')!.textContent).toMatch(/金バッジ.*0 \/ 24.*ノーヒント達成 0 \/ 16/);
    expect(bars).toContain('めいろ—0 / 0');
    expect(bars).toContain('かたち75%3 / 4');
    expect(bars).toContain('きおく（メモリー）50%1 / 2');
    expect(bars).toContain('なかまはずれ—0 / 0');
    const focusPicker=[...container.querySelectorAll('select')]
      .find(control=>[...control.options].some(option=>option.value==='brain'));
    expect(focusPicker?.value).toBe('brain');
    expect([...container.querySelectorAll('option')].map(o => o.textContent)).toContain('ひらめき中心');
    expect(container.querySelector('.brain-map')!.textContent).toContain('かたち●○○');
  });

  it('しゅつどうは毎回ひらめきを1問まぜ、かず・もじの定着と分けて記録する', () => {
    const createMission = vi.spyOn(curriculum, 'createMission');
    reachMovie('しゅつどう');
    const questions = createMission.mock.results[0].value as curriculum.Question[];
    expect(questions.filter(curriculum.isBrain)).toHaveLength(1);
    const save = readSave();
    const spark = questions.find(curriculum.isBrain)!;
    expect(save.brain).toEqual({[`${spark.kind}:${spark.level}`]: 1});
    expect(Object.keys(save.numbers).length + Object.keys(save.read).length + Object.keys(save.trace).length).toBeGreaterThan(0);
    expect(Object.keys(save.numbers)).not.toContain(String(spark.value));
    expect(Object.keys(save.read)).not.toContain(String(spark.value));
  });
});


describe('てつどう すごろく', () => {
  it('v3の6連発で駅を飛ばさず、到着してから新しい問いを出す', () => {
    vi.spyOn(Math,'random').mockReturnValue(.99);
    persist({...newPilotSave('ao'),sound:false,reducedFx:true});
    startApp();
    click('しゅつどう');
    expect(container.querySelector('[data-screen="sugoroku"]')?.getAttribute('data-version')).toBe('3');
    const slots:BoardSlotId[]=[];
    const recorded=[];
    for(let steps=0;steps<180;steps++) {
      const state=readSave().sugoroku?.board;
      if(!state || state.phase==='complete') break;
      if(state.phase==='question') {
        const slot=currentBoardChallenge(state)!;
        expect(state.remaining).toBe(0);
        slots.push(slot.slotId);
        click(`テスト解答 ${slot.index+1}`);
      } else if (state.phase==='branch') click('どきどきせん');
      else if (state.phase==='idle') { recorded.push(state.pos); click('さいころを ふる'); }
      else act(()=>vi.advanceTimersByTime(2000));
    }
    expect(recorded).toEqual([0,6,12,18,24,30,36]);
    expect(slots).toEqual(['departure','power','switch','maze','middle-scan','middle-link','rescue','outfit','final-scan','final-charge']);
    expect(readSave().sugoroku?.board).toMatchObject({phase:'complete',pos:42,solved:10});
    expect(vi.mocked(sound.diceCount).mock.calls.map(([mark])=>mark)).toEqual(Array.from({length:7},()=>[1,2,3,4,5,6]).flat());
    click('ごほうびを もらう');
    expect(readSave()).toMatchObject({distance:1,plays:1,sugorokuReward:{phase:'theater'}});
    expect(readPilotSave('riku').sugoroku).toBeUndefined();
  });

  it('v2の出目6で終点を越えても6歩を完走し、補充と終点を別の問題として開く', () => {
    const original = newSave();
    let board = newBoard(2);
    // Six turns altogether: final landing is 33, with two supplemental questions.
    for (const value of [6,6,6,3,6]) {
      board = boardReducer(board,{type:'roll',value});
      while (board.phase === 'moving') board = boardReducer(board,{type:'step'});
      if (board.phase === 'branch') board = boardReducer(board,{type:'choose',branch:'reward'});
      if (board.phase === 'question') board = boardReducer(board,{type:'solve',index:board.solved});
    }
    persist({ ...original, sound:false, reducedFx:true,
      sugoroku:{ ...makeSugorokuRun(original,undefined,undefined,2), board } });
    vi.spyOn(Math,'random').mockReturnValue(.99);
    startApp();
    click('しゅつどう');
    click('さいころを ふる');
    for (let i=0; i<18 && readSave().sugoroku?.board.phase==='moving'; i++)
      act(() => vi.advanceTimersByTime(2000));
    expect(readSave().sugoroku?.board).toMatchObject({v:2,pos:33,phase:'question',solved:5,roll:6});
    expect(vi.mocked(sound.diceCount).mock.calls.map(([step])=>step)).toEqual([1,2,3,4,5,6]);
    click('テスト解答 1');
    click('テスト解答 2');
    click('テスト解答 1');
    expect(readSave().sugoroku?.board).toMatchObject({phase:'complete',solved:8});
  });
  it('ホームから折り返しを含む全10問を進め、賞品と長期駅を一度だけ保存する', () => {
    vi.spyOn(Math,'random').mockReturnValue(.92);
    const initial = newSave();
    persist({ ...initial, sugoroku: { ...makeSugorokuRun(initial,undefined,undefined,2), board: newBoard(1) } });
    startApp();
    click('しゅつどう');
    expect(container.querySelector('[data-screen="sugoroku"]')).toBeTruthy();
    for (let i = 0; i < 220; i++) {
      const state = readSave().sugoroku?.board;
      if (!state || state.phase === 'complete') break;
      if (state.phase === 'idle') click('さいころを ふる');
      else if (state.phase === 'branch') click('どきどきせん');
      else if (state.phase === 'question') click('テスト解答');
      else act(() => vi.advanceTimersByTime(2000));
    }
    expect(readSave().sugoroku?.board).toMatchObject({ pos:18, solved:10, phase:'complete', rockCleared:true });
    click('ごほうびを もらう');
    expect(container.querySelector('[data-screen="theater"]')).toBeTruthy();
    expect(readSave()).toMatchObject({ distance:1, todayRuns:1, stamps:1, sugorokuReward:{phase:'theater'} });
    click('スキップ');
    expect(container.querySelector('.pilot')).toBeTruthy();
    expect(readSave().sugorokuReward?.phase).toBe('pilot');
    click('カプセルへ');
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
    finish();
    expect(readSave().sugorokuReward).toBeUndefined();
    expect(readSave().distance).toBe(1);
  });
});


describe('v7.6の専用練習', () => {
  it('ヒントと同じ出題を再開、二重タップややり直しで記録を増やさない', () => {
    persist({...newSave(),sound:false});
    startApp();
    click('かず');
    click('れんけつ・しゃこ');
    const before=readSave().cognitiveRun!;
    expect(before.kind).toBe('compose');
    const item=container.querySelector('[data-cog-test-id]')!.getAttribute('data-cog-test-id');
    click('テスト ヒント');
    expect(readSave().cognitiveRun).toMatchObject({id:before.id,assisted:true});
    act(()=>root.unmount());
    root=createRoot(container);
    startApp();
    click('かず');
    click('れんけつ・しゃこ');
    expect(container.querySelector('[data-cog-test-id]')!.getAttribute('data-cog-test-id')).toBe(item);
    act(()=>{
      const answer=[...container.querySelectorAll('button')].find(b=>b.textContent==='テスト こたえる')!;
      answer.click(); answer.click();
    });
    let saved=readSave();
    expect(saved.cognitiveRun).toMatchObject({id:before.id,mode:'answered'});
    expect(saved.cognitiveProgress?.compose).toMatchObject({seen:1,first:0,window:[false]});
    click('おなじ もんだい');
    expect(readSave().cognitiveRun).toMatchObject({mode:'redo'});
    expect(container.querySelector('[data-cog-test-id]')!.getAttribute('data-cog-test-id')).toBe(item);
    click('テスト こたえる');
    saved=readSave();
    expect(saved.cognitiveProgress?.compose).toMatchObject({seen:1,first:0});
    expect(saved.cognitiveDaily).toBe(1);
    expect(saved.plays).toBe(0);
    click('つぎの もんだい');
    expect(readSave().cognitiveRun?.id).not.toBe(before.id);
  });
  it('音声を切った練習は体験だけを残し、判定数は増やさない', () => {
    persist({...newSave(),sound:false});
    startApp();
    click('もじ');
    click('えきめい・しりとり');
    click('テスト こたえる');
    expect(readSave().cognitiveProgress?.mora).toMatchObject({seen:0,first:0,exposed:true});
    expect(readSave().cognitiveRun).toMatchObject({mode:'answered'});
  });
});


describe('v7.7のパイロット', () => {
  it('旧単一セーブは untouched、ふたりはゼロで始まり選択・所持品・音量が独立', () => {
    const legacy=JSON.stringify({...newSave(),distance:9,plays:12,stamps:7});
    localStorage.setItem(legacySingleSaveKey,legacy);
    act(()=>root.render(<App/>));
    expect(localStorage.getItem(pilotSaveKey('ao'))).toBeNull();
    expect(localStorage.getItem(pilotSaveKey('riku'))).toBeNull();
    expect(container.querySelector('main')?.getAttribute('data-pilot')).toBe('ao');
    const choose=(id:'ao'|'riku')=>act(()=>container.querySelector<HTMLButtonElement>(`[data-pilot-choice="${id}"]`)!.click());
    const option=container.querySelector<HTMLButtonElement>('[data-pilot-choice="riku"]')!;
    option.focus();
    choose('riku');
    expect(document.activeElement).toBe(option);
    expect(readActivePilot()).toBe('riku');
    expect(localStorage.getItem(activePilotKey)).toBe('riku');
    expect(readPilotSave('riku')).toMatchObject({name:'りく',distance:0,plays:0,robot:{color:2,emblem:'り'}});
    click('はっしん！');
    click('おと');
    expect(readPilotSave('riku').sound).toBe(false);
    choose('ao');
    expect(readPilotSave('ao')).toMatchObject({name:'あお',distance:0,plays:0,sound:true,robot:{color:0,emblem:'あ'}});
    choose('riku');
    act(()=>root.unmount()); root=createRoot(container);
    act(()=>root.render(<App/>));
    expect(container.querySelector('main')?.getAttribute('data-pilot')).toBe('riku');
    expect(localStorage.getItem(legacySingleSaveKey)).toBe(legacy);
  });
  it('途中の盤と学びは交代の前後で混ざらず、同じ続きを開く', () => {
    const ao={...newPilotSave('ao'),sound:false,reducedFx:true};
    let run=makeSugorokuRun(ao,()=>.57,undefined,2);
    run={...run,board:boardReducer(run.board,{type:'roll',value:6})};
    persist({...ao,sugoroku:run});
    startApp();
    click('しゅつどう！');
    expect(container.querySelector('[data-screen=sugoroku]')?.getAttribute('data-version')).toBe('2');
    click('きち');
    const pick=(id:'ao'|'riku')=>act(()=>container.querySelector<HTMLButtonElement>(`[data-pilot-choice="${id}"]`)!.click());
    pick('riku');
    expect(readPilotSave('riku').sugoroku).toBeUndefined();
    pick('ao');
    click('しゅつどう！');
    expect(readPilotSave('ao').sugoroku?.board).toMatchObject({phase:'moving',roll:6,remaining:6});
  });
});
