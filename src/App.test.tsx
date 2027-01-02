// @vitest-environment jsdom
import {enterGateDigits} from './ui/testGateKeys';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { completeMission, makeSugorokuRun, newSave, prepareBoardStudy, saveKey as legacySingleSaveKey, startJourney, type Save } from './game/save';
import { activePilotKey, newPilotSave, persistPilotSave, pilotSaveKey, readActivePilot, readPilotSave } from './game/pilotProfiles';
import { analyticsCellKey, parentAnalyticsDayNumber, readParentAnalytics } from './game/parentAnalyticsV1';
import { reserveFocus } from './game/parentFocusV101';
import { newFoundation } from './learning/foundation';
// These historical flows exercise the legacy answer widget mocked below.
const legacyFoundation={...newFoundation('ao'),policy:{numbers:'off',kana:'off'} as const};
const persist=(save:Save) => persistPilotSave('ao',{...save,foundationV1:save.foundationV1??legacyFoundation});
const readSave=() => readPilotSave('ao');
import { kaiserCloud } from './cloud/kaiserCloud';
import { worldOrder } from './game/worlds';
import { progression } from './game/progressionV91';
import { boardReducer, currentBoardChallenge, newBoard, type BoardSlotId } from './game/sugoroku';
import * as curriculum from './learning/curriculum';
import { sound } from './audio/sound';
import { voiceIds } from './audio/voice';
import { Parent } from './ui/Parent';
import { SHARE_DEPOT, shareCarCapacity, shareClassification } from './learning/share';
import type { ShareInput } from './game/sharePractice';
import type { Tier2Input } from './game/tier2Practice';
import type { StoryInput } from './game/storyPractice';
import type { GridMapInput } from './game/gridMapPractice';

vi.mock('./audio/sound', () => ({ sound: {
  listen: vi.fn(), layer: vi.fn(), prefetch: vi.fn(), configure: vi.fn(), unlock: vi.fn(), say: vi.fn(), stopVoice: vi.fn(), stop:vi.fn(),
  stopLaser: vi.fn(), music: vi.fn(), effect: vi.fn(), chargePower: vi.fn(),
  diceLanding: vi.fn(), diceResult: vi.fn(), diceCount: vi.fn(),
} }));
vi.mock('./ui/BattleMission', () => ({ BattleMission: ({ question, onShareProgress, onTier2Progress, onStoryProgress, onGridMapProgress, onSolve, next, finish, index, segmentLength }: {
  question:curriculum.Question; onShareProgress?:(input:ShareInput)=>void; onTier2Progress?:(input:Tier2Input)=>void;
  onStoryProgress?:(input:StoryInput)=>void; onGridMapProgress?:(input:GridMapInput)=>void;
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
  if(question.kind==='story') onStoryProgress?.({id:question.id,exposure:'visual',answers:[...question.answer]});
  if(question.kind==='gridMap') onGridMapProgress?.({id:question.id,choice:question.answer});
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

function openStationPractice() {
  click('ぼうけん ちず');
  click('えきで れんしゅう');
}

function click(text: string) {
  const button = [...container.querySelectorAll('button')].find(button => button.textContent?.includes(text) || button.getAttribute('aria-label') === text);
  expect(button, text).toBeDefined();
  act(() => button!.click());
}

function startApp() {
  if(localStorage.getItem(pilotSaveKey('ao'))===null)persist(newPilotSave('ao'));
  act(() => root.render(<App />));
  click('はっしん！');
}

const observations=()=>readParentAnalytics(readSave().parentAnalyticsV1,'ao')!;
const observedToday=()=>observations().days[parentAnalyticsDayNumber()!];

// A full disk stays full for the entire action, including the v10.1 bounded
// smaller analytics payloads. Restoring capacity is a separate user retry.
function capacityFixture() {
  const original=Storage.prototype.setItem;
  const writes=vi.spyOn(Storage.prototype,'setItem');
  function blockedClick(text:string) {
    const before=writes.mock.calls.length;
    writes.mockImplementation(()=>{throw new DOMException('test','QuotaExceededError');});
    try { click(text); } finally { writes.mockImplementation(original); }
    const count=writes.mock.calls.length-before;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(3);
  }
  return {writes,blockedClick};
}

function reachMovie(mode = 'かず') {
  startApp();
  if (mode.includes('しゅつどう')) openStationPractice(); // Legacy patrol remains in the route map.
  click(mode);
  if (mode === 'かず') click('おまかせ');
  for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
  expect(container.querySelector('[data-screen="theater"]')).toBeTruthy();
}

function reachFinish(mode = 'かず') {
  reachMovie(mode);
  click('スキップ');
  if (mode.includes('しゅつどう')) { click('もどる'); click('おわる？'); }
  expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
}

function reachLegacyCapsules() {
  const before=newPilotSave('ao');
  const {save,...reward}=completeMission(before,8,()=>.93);
  persist({...save,sugorokuReward:{...reward,v:1,theme:1,atDistance:0,tripDistance:0,phase:'capsule',capsuleIndex:0}});
  startApp();
  click('しゅつどう');
  expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
}

function openReward() {
  const panel=container.querySelector('.capsule-screen')!;
  for (let i=0; i<9 && panel.getAttribute('data-open')!=='true'; i++) {
    const phase=panel.getAttribute('data-phase');
    if (phase==='ready') click('ハンドルを まわす');
    else if (phase==='unopened') click('カプセルを あける');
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

describe('旧カプセルと新しいフィニッシュ', () => {
  it('練習に新しい抽選を発行せず、同じモードで新しい4問を始める', () => {
    const createMission = vi.spyOn(curriculum, 'createMission');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    reachFinish();
    expect(readSave().stars['head:0']).toBe(1);
    expect(readSave().stamps).toBe(1);
    expect(observedToday()).toMatchObject({board:0,mission:1,practice:0});
    expect(observations().seq).toBe(4);
    expect(readSave().sugorokuReward).toBeUndefined();
    expect(progression(readSave())).toMatchObject({xp:0,patrols:0,vouchers:0});
    click('もういっかい！');
    expect(container.querySelector('[data-screen="break"]')).toBeNull();
    expect(createMission.mock.calls.filter(call=>call[6]===undefined).map(([mode, , play]) => [mode, play])).toEqual([['numbers', 0], ['numbers', 1]]);
    expect(container.textContent).toContain('テスト解答 1');
  });

  it('カプセルからパーツを装備し、最後に格納庫へ進める', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.93);
    reachLegacyCapsules();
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
    reachLegacyCapsules();
    finish();
    const before = readSave().robot;
    click('そうび！');
    expect(readSave().robot).not.toEqual(before);
    expect(container.querySelector('.reward-equip')).toBeNull();
    expect(container.querySelector('svg.robot')).toBeNull();
  });

  it('目安に達するとかずでも再出撃できず、格納庫とずかんは開ける', () => {
    persist({ ...newSave(), limit: 3, stamps: 2 });
    reachFinish();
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
    reachFinish('しゅつどう');
    click('もういっかい！');
    expect(container.textContent).toContain('テスト解答 1');
    expect(readSave()).toMatchObject({ limit: 0, stamps: 51, todayRuns: 51 });
  });

  it('上限を有効にした場合は再出動前に10秒休憩する', () => {
    persist({ ...newSave(), limit: 10 });
    reachFinish();
    click('もういっかい！');
    act(() => vi.advanceTimersByTime(9999));
    expect(container.querySelector('[data-screen="break"]')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    expect(container.textContent).toContain('テスト解答 1');
  });
});

describe('そうじゅう', () => {
  const tick = (ms:number) => act(()=>vi.advanceTimersByTime(ms));
  it('ステージ端の複数指タップが即座に始まり、先行入力が次段につながる', () => {
    reachMovie('しゅつどう');
    click('スキップ');
    const pilot = container.querySelector<HTMLElement>('.pilot')!;
    const stage=pilot.querySelector('.pilot-stage')!;
    for (let i=0;i<6;i++) act(()=>stage.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,clientY:-10})));
    expect(pilot.dataset).toMatchObject({zone:'high',action:'attack',combo:'1',hp:'62'});
    tick(320);
    expect(pilot.dataset).toMatchObject({combo:'2',hp:'61'});
    expect(pilot.querySelector('.pilot-pad,.pilot-ring')).toBeNull();
  });

  it('怪獣の予告後にダメージを受け、長期路線の記録は残る', ()=>{
    reachMovie('しゅつどう');
    click('スキップ');
    const pilot=container.querySelector<HTMLElement>('[data-screen="pilot"]')!;
    expect(pilot.dataset).toMatchObject({limit:'60',hp:'62'});
    tick(4520);
    expect(pilot.dataset.foe).toBe('tele');
    tick(1920);
    expect(pilot.dataset).toMatchObject({foe:'strike',hp:'62'});
    act(()=>pilot.querySelector('.pilot-stage')!.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,clientY:-10})));
    tick(300);
    expect(Number(pilot.dataset.hp)).toBeLessThan(62);
    click('もどる');
    expect(pilot.querySelector('[data-confirm-skip]')).toBeTruthy();
    click('おわる？');
    expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
    expect(readSave()).toMatchObject({distance:1,stamps:1,plays:1});
  });

  it('60秒放置は自動勝利にならず、すぐ基地へ戻れる', ()=>{
    reachMovie('しゅつどう');
    click('スキップ');
    const pilot=container.querySelector<HTMLElement>('[data-screen="pilot"]')!;
    tick(60100);
    expect(pilot.dataset).toMatchObject({v90Phase:'escaped',hp:'62'});
    expect(pilot.dataset.enemy).not.toBe('down');
    expect(pilot.dataset.action).not.toBe('beam');
    click('もどる');
    click('おわる？');
    expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
    expect(readSave()).toMatchObject({stamps:1,plays:1});
  });
  it('テスト操縦は目安だけ消費し、スキップ後のタイマーを破棄する', ()=>{
    persist({...newSave(),limit:3,stamps:2});
    startApp();
    click('ロボ');
    click('ためして みる');
    click('おためし バトル');
    click('もどる');
    click('おわる？');
    click('🏠 きち');
    click('ロボ');
    click('ためして みる');
    click('あした');
    tick(65000);
    expect(container.querySelector('[data-screen="hangar"]')).toBeTruthy();
    expect(readSave()).toMatchObject({distance:0,stamps:2,tests:1,plays:0,stampDays:0});
  });
});

describe('がったいシアター', () => {
  it('初回はフル再生で参加でき、スキップはフィニッシュに進む', () => {
    reachMovie();
    const movie = container.querySelector('[data-screen="theater"]');
    expect(movie?.getAttribute('data-full')).toBe('true');
    act(() => vi.advanceTimersByTime(1400));
    click('👆 ガッタイ！');
    expect(movie?.getAttribute('data-participated')).toBe('true');
    click('スキップ');
    act(() => vi.advanceTimersByTime(9000));
    expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
    expect(readSave().stampDays).toBe(1);
  });

  it('同日の次のミッションは短縮版で、放置するとフィニッシュに進む', () => {
    persist({ ...newSave(), stamps: 1, stampDays: 1 });
    reachMovie();
    expect(container.querySelector('[data-full="false"]')).toBeTruthy();
    act(() => vi.advanceTimersByTime(4350));
    expect(container.querySelector('[data-screen="finish"]')).toBeTruthy();
  });

  it('上限後も格納庫でフル再生し、再鑑賞とスキップができる', () => {
    persist({ ...newSave(), limit: 3, stamps: 3, stampDays: 1 });
    startApp();
    click('ロボ');
    click('ためして みる');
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
    openStationPractice();
    click('しゅつどう');
    for (let i = 1; i <= 4; i++) click('テスト解答 ' + i);
    expect(container.querySelector('.movie-view .render-retry')).toBeTruthy();
    act(() => vi.advanceTimersByTime(3100));
    expect(container.querySelector('.movie-view .render-retry')).toBeTruthy();
    act(() => vi.advanceTimersByTime(4950));
    expect(container.querySelector('.pilot .render-retry')).toBeTruthy();
    expect(container.querySelector('.home-3d,.movie-3d,.pilot-3d')).toBeNull();
    click('もどる');
    click('おわる？');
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
  const press = (type: string) => act(() => { gear.dispatchEvent(new MouseEvent(type, { bubbles: true })); });
  press('pointerdown');
  expect(gear.hasAttribute('data-holding')).toBe(true);
  act(() => vi.advanceTimersByTime(500));
  press('pointerup');
  expect(gear.hasAttribute('data-holding')).toBe(false);
  act(() => vi.advanceTimersByTime(500));
  expect(container.querySelector('.gate')).toBeNull();
  press('pointerdown');
  act(() => vi.advanceTimersByTime(900));
  expect(container.querySelector('.gate')).toBeTruthy();
  click('きち');
  openStationPractice();
  click('うちゅう');
  expect(container.querySelectorAll('.stops button:disabled')).toHaveLength(10);
  click('ひかり');
  expect(container.querySelectorAll('.stops button:enabled')).toHaveLength(1);
});

it('地図はメニューから開き、未解放パーツを試しても装備は変わらない', () => {
  startApp();
  act(() => container.querySelector<HTMLButtonElement>('button.journey-ticket')!.click());
  expect(container.querySelector('[data-screen="adventure-map"]')).toBeTruthy();
  click('きち');
  click('ロボ');
  const locked = () => container.querySelectorAll<HTMLButtonElement>('[data-part-locked]');
  const robot = readSave().robot;
  expect(locked()).toHaveLength(0);
  click('もっとみる');
  act(() => locked()[0].click());
  expect(readSave().robot).toEqual(robot);
  expect(locked().length).toBeGreaterThan(1);
  click('とじる');
  expect(locked()).toHaveLength(0);
});

describe('🔷 ひらめき', () => {
  it('ホームは6ボタン、ひらめきのサブ選択から すぐ遊べ、定着は save.brain だけに記録する', () => {
    startApp();
    const menu = container.querySelector('.home-actions .menu-grid')!;
    expect([...menu.querySelectorAll('button')].map(b => b.textContent)).toEqual(['かず','もじ','ひらめき','ぼうけん ちず','ロボ','ずかん']);
    expect(container.textContent).toContain('v14.0.1');
    click('ひらめき');
    expect(container.querySelector('[data-screen="brain"]')).toBeTruthy();
    expect(vi.mocked(sound.say)).toHaveBeenCalledWith('ひらめきラボ！ すきな あそびを えらぼう！', false);
    const lab=container.querySelector('[data-screen="brain"]')!;
    const more=lab.querySelector<HTMLDetailsElement>('details')!;
    expect(more.open).toBe(false);
    expect(lab.querySelectorAll('button')).toHaveLength(19);
    expect(lab.querySelectorAll('button.gold')).toHaveLength(1);
    expect(lab.querySelectorAll('[data-spatial-launch]')).toHaveLength(4);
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
    expect(vi.mocked(sound.say).mock.calls.some(([line])=>line.startsWith('スキャン！'))).toBe(true);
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
    expect(vi.mocked(sound.say).mock.calls.some(([line])=>line.startsWith('メモリー！'))).toBe(true);
    const memory = createMission.mock.results.at(-1)!.value as curriculum.Question[];
    expect(memory.every(q => q.kind === 'memory')).toBe(true);
    for (let i = 1; i <= 4; i++) click(`テスト解答 ${i}`);
    save = readSave();
    expect(save.brain['memory:1']).toBe(2);
    expect(save.brainStats.memory).toEqual({ seen: 4, first: 4 });
  });

  it('おうちのひと：定着とひらめき中心モードを表示し、正答率を表示しない', () => {
    persist({ ...newSave(), numbers: { 1: 2, 2: 2, 3: 1 }, read: { あ: 2 }, focus: 'brain',
      brain: { 'shape:1': 2, 'pattern:1': 1, 'compare:1': 2, 'memory:1': 1 },
      brainStats: { shape: { seen: 4, first: 3 }, memory: { seen: 2, first: 1 } } });
    act(() => root.render(<Parent save={readSave()} update={() => {}}/>));
    const label = container.querySelector('label[for="gate-answer"]')!.textContent!;
    const [left, right] = label.match(/\d+/g)!.map(Number);
    enterGateDigits(container,left * right);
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
    expect(bars).toHaveLength(5);
    expect(container.querySelector('.brain-map')!.textContent).toContain('てんつなぎ○○○○');
    expect(container.querySelector('[data-puzzle-progress]')!.textContent).toMatch(/金バッジ.*0 \/ 24.*ノーヒント達成 0 \/ 16/);
    expect(panel.textContent).not.toMatch(/正答率|75%|50%/);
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
  it('保存を拒否したら止まり、再試行でも目を引き直さず同じ列車を動かす',()=>{
    const random=vi.spyOn(Math,'random').mockReturnValue(.99);
    persist({...newPilotSave('ao'),sound:false,reducedFx:true});
    startApp();
    click('しゅつどう');
    click('テスト解答');
    const {blockedClick}=capacityFixture();
    blockedClick('さいころを ふる');
    expect(container.querySelector('[data-board-retry]')).toBeTruthy();
    act(()=>vi.advanceTimersByTime(5000));
    expect(readSave().sugoroku?.board).toMatchObject({phase:'idle',turn:0});
    random.mockReturnValue(.01);
    blockedClick('もういちど');
    expect(readSave().sugoroku?.board).toMatchObject({phase:'idle',turn:0});
    click('もういちど');
    expect(readSave().sugoroku?.board).toMatchObject({phase:'moving',rolls:[6],remaining:6});
    expect(readPilotSave('riku').sugoroku).toBeUndefined();
    act(()=>root.unmount());
    root=createRoot(container);
    startApp();
    const calls=vi.mocked(sound.say).mock.calls.length;
    click('しゅつどう');
    click('おと');
    expect(sound.say).toHaveBeenCalledTimes(calls); // no launch chatter over the remaining counts
    expect(readSave().sugoroku?.board).toMatchObject({phase:'moving',rolls:[6],remaining:6});
  });

  it.each(['beam','starOnlyRetry','exit','escape'])('乗車スターは品質と別の一灯。同一戦の未使用分だけ再開し、%s 後に残らない',mode=>{
    const initial=newPilotSave('ao');
    const charge=mode==='starOnlyRetry'?0:2, weakBonus=charge===2;
    persist({...initial,sound:false,reducedFx:true,progressionV91:{...progression(initial),boost:charge},
      journeyV1:{...initial.journeyV1!,routeVersion:1,daySeals:['ocean'],serial:1,lastSettledSerial:1,
        pendingGate:{owner:'ao',serial:1,from:'ocean',to:'dino',kind:'next'}},
      sugorokuReward:{v:1,phase:'theater',qualityTier:0,drops:[],theme:1,atDistance:0,tripDistance:0,
        fullMovie:false,ownedBefore:[],card:null,capsuleIndex:0,rideStar:true,
        journeyRide:{v:1,routeVersion:1,eventVersion:1,mode:'frontier',worldId:'ocean',owner:'ao',serial:1}}});
    const hud=()=>container.querySelector<HTMLElement>('[data-screen=pilot]')!.dataset;
    function reloadPilot() {
      act(()=>root.unmount());
      root=createRoot(container);
      startApp();
      click('しゅつどう');
    }
    startApp();
    click('しゅつどう');
    click('スキップ');
    expect(readSave().sugorokuReward).toMatchObject({phase:'pilot',rideStar:true,boost:{charge,weakBonus}});
    const ledger=progression(readSave());
    expect(hud()).toMatchObject({charge:String(charge+3),rideStar:'true'});
    reloadPilot();
    expect(hud()).toMatchObject({charge:String(charge+3),rideStar:'true'});
    if(mode==='beam'||mode==='starOnlyRetry') {
      for(let i=0;i<12 && hud().charge!=='5';i++) {act(()=>container.querySelector('.pilot-stage')!.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true})));act(()=>vi.advanceTimersByTime(820));}
      expect(hud().charge).toBe('5');
      const writes=vi.spyOn(Storage.prototype,'setItem');
      if(!charge)writes.mockImplementationOnce(()=>{throw Error('quota')});
      click('ひっさつわざ');
      if (!charge) {
        expect(readSave().sugorokuReward?.rideStar).toBe(true);
        expect(container.querySelector('[data-board-retry]')).toBeTruthy();
        writes.mockClear();
        click('もういちど');
      }
      expect(writes).toHaveBeenCalledTimes(1);
      expect(readSave().sugorokuReward?.boost).toEqual({charge:0,weakBonus});
      const hp=hud().hp;
      reloadPilot();
      expect(hud()).toMatchObject({charge:'2',weakBonus:String(weakBonus),hp});
    } else if(mode==='escape') {
      click('いっしょに');
      act(()=>vi.advanceTimersByTime(75100));
      expect(hud().v90Phase).toBe('escaped');
    } else { click('もどる'); click('おわる？'); }
    expect(readSave().sugorokuReward?.rideStar).toBeUndefined();
    if (mode==='escape'||mode==='exit') {
      expect(readSave().autoGachaV100).toMatchObject({owner:'ao',count:1,lastId:'j1'});
      expect(progression(readSave())).toMatchObject({xp:ledger.xp,patrols:ledger.patrols,stamps:ledger.stamps,boost:ledger.boost});
    } else expect(progression(readSave())).toEqual(ledger);
    expect(readPilotSave('riku').sugorokuReward).toBeUndefined();
  });

  it('v3の6連発で駅を飛ばさず、到着してから新しい問いを出す', () => {
    vi.spyOn(Math,'random').mockReturnValue(.99);
    const initial=newPilotSave('ao');
    persist({...initial,sound:false,reducedFx:true,progressionV91:{...progression(initial),boost:2}});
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
    expect(recorded).toEqual([0,6,11,17,21,27,33]);
    expect(slots).toEqual(['departure','power','switch','maze','middle-scan','middle-link','rescue','outfit','final-scan','final-charge']);
    expect(readSave().sugoroku?.board).toMatchObject({phase:'complete',pos:39,solved:10});
    expect(readSave().journeyV1).toMatchObject({serial:1,lastSettledSerial:0,daySeals:[]});
    // Settlement must be a single durable write, not a provisional gate
    // that can be left through the top bar before the actual save works.
    expect(observations().seq).toBe(slots.length);
    const {writes,blockedClick}=capacityFixture();
    blockedClick('ごほうびを もらう');
    expect(container.querySelector('.sg-goal')).toBeTruthy();
    expect(readSave().sugorokuReward).toBeUndefined();
    expect(progression(readSave()).patrols).toBe(0);
    expect(readSave().journeyV1?.pendingGate).toBeUndefined();
    expect(observedToday().board).toBe(0);
    writes.mockClear();
    expect(vi.mocked(sound.diceCount).mock.calls.map(([mark])=>mark)).toEqual(Array.from({length:7},()=>[1,2,3,4,5,6]).flat());
    click('ごほうびを もらう');
    expect(writes.mock.calls.filter(([key])=>key===pilotSaveKey('ao'))).toHaveLength(1);
    const pendingGate={owner:'ao',serial:1,kind:'next',from:'ocean',to:'dino'};
    expect(readSave()).toMatchObject({distance:1,plays:1,
      journeyV1:{serial:1,lastSettledSerial:1,daySeals:['ocean'],pendingGate},
      // This ride's constructions are the bridge, which the answer stub never builds, and the tangram.
      sugorokuReward:{phase:'theater',qualityTier:0,drops:[],journeyRide:{worldId:'ocean',serial:1,owner:'ao'}}});
    expect(progression(readSave())).toMatchObject({xp:4,cores:0,stamps:0,vouchers:0});
    expect(observedToday()).toMatchObject({board:1,mission:0,practice:0});
    blockedClick('スキップ');
    expect(readSave().sugorokuReward?.phase).toBe('theater');
    expect(progression(readSave()).boost).toBe(2);
    expect(container.querySelector('[data-receipt-retry]')).toBeTruthy();
    click('もういちど');
    expect(progression(readSave()).boost).toBe(0);
    expect(readSave().sugorokuReward).toMatchObject({phase:'pilot',boost:{charge:2,weakBonus:true}});
    click('もどる');
    blockedClick('おわる？');
    expect(readSave().sugorokuReward?.phase).toBe('pilot');
    expect(container.querySelector('[data-receipt-retry]')).toBeTruthy();
    click('もういちど');
    expect(container.querySelector('[data-screen="capsule"][data-automatic]')).toBeTruthy();
    expect(container.querySelector('[data-screen="journey-gate"]')).toBeNull();
    const paid=readSave();
    expect(paid.sugorokuReward?.drops).toHaveLength(1);
    expect(paid.autoGachaV100).toMatchObject({count:1,lastId:'j1'});
    click('すぐに みる');
    blockedClick('つぎへ');
    expect(readSave().sugorokuReward).toEqual(paid.sugorokuReward);
    expect(container.querySelector('[data-screen="capsule"]')).toBeTruthy();
    click('つぎへ');
    expect(readSave().sugorokuReward).toBeUndefined();
    expect(readSave().journeyV1?.pendingGate).toEqual(pendingGate);
    expect(container.querySelector('[data-screen="journey-gate"]')).toBeTruthy();
    act(()=>vi.advanceTimersByTime(7000));
    expect(readSave().sugoroku).toBeUndefined();
    blockedClick('つぎへ');
    expect(container.querySelector('[data-gate-error]')).toBeTruthy();
    expect(readSave().journeyV1?.pendingGate).toEqual(pendingGate);
    writes.mockClear();
    click('つぎへ');
    expect(writes).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.sg-board[data-world=dino]')).toBeTruthy();
    expect(readSave().journeyV1?.pendingGate).toBeUndefined();
    expect(readSave().sugoroku?.journeyRide).toMatchObject({worldId:'dino',serial:2,owner:'ao'});
    expect(observations().seq).toBe(slots.length);
    expect(observedToday()).toMatchObject({board:1,mission:0,practice:0});
    expect(observations().milestones.filter(m=>m.kind==='gate')).toHaveLength(1);
    expect(progression(readSave())).toMatchObject({xp:4,cores:0,stamps:0,vouchers:0});
    expect(readPilotSave('riku').sugoroku).toBeUndefined();
  });

  it.each([false,true])('再開した予告も休憩を飛ばさず、保存できない時は基地で再試行できる（保存失敗: %s）',failure=>{
    const initial=newPilotSave('ao');
    persist({...initial,limit:3,stamps:1,eyeBreak:true,reducedFx:true,sound:false,journeyV1:{
      ...initial.journeyV1!,routeVersion:1,serial:1,lastSettledSerial:1,daySeals:['ocean'],
      pendingGate:{owner:'ao',serial:1,kind:'next',from:'ocean',to:'dino'},
    }});
    startApp();
    expect(container.querySelector('.journey-ticket[data-journey=gate][data-world=ocean]')).toBeTruthy();
    expect(container.textContent).not.toContain('きょうりゅう');
    click('しゅつどう');
    click('つぎへ');
    expect(container.querySelector('[data-screen="break"]')).toBeTruthy();
    expect(readSave().journeyV1?.pendingGate).toBeUndefined();
    expect(readSave().sugoroku).toBeUndefined();
    if (failure) vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw new Error('storage full');});
    act(()=>vi.advanceTimersByTime(10000));
    if (failure) {
      expect(container.querySelector('.journey-ticket[data-journey=frontier][data-world=dino]')).toBeTruthy();
      expect(readSave().sugoroku).toBeUndefined();
      click('しゅつどう');
    }
    expect(readSave().sugoroku?.journeyRide).toMatchObject({worldId:'dino',serial:2});
  });

  it('格納庫の練習用背景が本線を選択・変更することはない',()=>{
    startApp();
    expect(container.querySelector('.stage-picker')).toBeNull();
    click('ロボ');
    click('ためして みる');
    click('れんしゅうの はいけい');
    click('かざん');
    expect(readSave().stagePick?.id).toBe('volcano');
    expect(container.textContent).not.toContain('きょうりゅう');
    click('とじる'); click('きち'); click('しゅつどう');
    expect(container.querySelector('.sg-board[data-world=ocean]')).toBeTruthy();
    click('テスト解答 1');
    expect(container.querySelector('.sg-tabs,.stage-picker')).toBeNull();
    expect(readSave().sugoroku?.journeyRide?.worldId).toBe('ocean');
  });

  it('未知の旅のデータがあるときは空の盤でスロットを上書きしない',()=>{
    const initial=newPilotSave('ao');
    const raw=JSON.stringify({...initial,journeyV1:{...initial.journeyV1,v:2}});
    localStorage.setItem(pilotSaveKey('ao'),raw);
    startApp(); click('しゅつどう');
    expect(container.textContent).toContain('おうちの ひとと よみなおしてね');
    expect(localStorage.getItem(pilotSaveKey('ao'))).toBe(raw);
    expect(container.querySelector('.sg-board')).toBeNull();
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
    click('もどる');
    click('おわる？');
    expect(container.querySelector('[data-screen="capsule"][data-automatic]')).toBeTruthy();
    expect(readSave().sugorokuReward?.drops).toHaveLength(1);
    click('すぐに みる');
    click('つぎへ');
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
    expect(observedToday()).toMatchObject({practice:1,counts:{practiceOnly:1,independent:0,supported:0}});
  });
});

describe('v10.1 integrated evidence',()=>{
  it('reports the actual hand-picked glyph rank, not the fixed global letter level',()=>{
    persist({...newPilotSave('ao'),progressSettings:{preset:'auto',perTheme:{letters:4}}});
    startApp();
    click('もじ'); click('えらぶ'); click('し');
    click('テスト解答 1');
    expect(observations().lifetime[analyticsCellKey('trace',1,'fixed')].counts.independent).toBe(1);
    expect(observations().lifetime[analyticsCellKey('trace',4,'fixed')]).toBeUndefined();
  });

  it('consumes one matched question across reload without awarding a legacy Auto promotion, moving a Board or counting redo',()=>{
    const prior:Save={...newPilotSave('ao'),cognitiveProgress:{compose:{
      seen:4,first:4,level:1,window:[true,true,true,true],exposed:true,mastered:false,
    }}};
    const queued=reserveFocus({...prior,sugoroku:makeSugorokuRun(prior,()=>.32)},'ao','compose',1);
    expect(persist(queued)).toBe(true);
    const board=readSave().sugoroku;
    const open=()=>{startApp();click('かず');click('れんけつ・しゃこ');};
    open();
    const active=readSave().cognitiveRun!;
    expect(active.forcedLevel).toBe(1);
    expect(readSave().parentFocusV101?.attempt).toBe(active.id);
    act(()=>root.unmount()); root=createRoot(container);
    open();
    expect(readSave().cognitiveRun).toEqual(active);
    click('テスト こたえる');
    const saved=readSave();
    expect(saved.parentFocusV101).toBeUndefined();
    expect(saved.cognitiveProgress).toEqual(prior.cognitiveProgress);
    expect(saved.learningEngineV1?.skills.compose).toMatchObject({autoInitialized:false,window:[]});
    expect(saved.cognitiveDaily).toBe(1);
    expect(saved.sugoroku).toEqual(board);
    expect(observations().lifetime[analyticsCellKey('compose',1,'focus')].counts.independent).toBe(1);
    click('おなじ もんだい'); click('テスト こたえる'); click('つぎの もんだい');
    expect(readSave().cognitiveRun?.forcedLevel).toBeUndefined();
    expect(readSave().cognitiveRun?.level).toBe(1);
    expect(observations().seq).toBe(1);
    expect(observedToday()).toMatchObject({board:0,mission:0,practice:1});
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

describe('v9.6 ぼうけん ちず',()=>{
  const afterCoast=(owner:'ao'|'riku'):Save=>{
    const initial=newPilotSave(owner);
    return {...initial,sound:false,reducedFx:true,journeyV1:{...initial.journeyV1!,
      serial:1,lastSettledSerial:1,daySeals:['ocean']}};
  };
  const tap=(selector:string)=>act(()=>container.querySelector<HTMLButtonElement>(selector)!.click());
  const choose=(attribute:string,value:string)=>act(()=>{
    const select=container.querySelector<HTMLSelectElement>('['+attribute+']')!;
    select.value=value;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  function parent(settings=true){
    click('おうちのひと');
    expect(container.querySelector('.topbar .audio,[data-parent-sound],[data-pilot-choice]')).toBeNull();
    const [left,right]=container.querySelector('label[for=gate-answer]')!.textContent!.match(/\d+/g)!.map(Number);
    enterGateDigits(container,left*right);
    act(()=>container.querySelector('form')!.requestSubmit());
    expect(container.querySelector('[data-parent-together]')).toBeTruthy();
    expect(container.querySelector('.topbar .audio,[data-parent-sound]')).toBeNull();
    if (settings) {
      tap('[data-pilot-choice='+readActivePilot()+']');
      tap('[data-parent-tab=settings]');
    }
  }

  it('keeps viewing separate from play, rejects stale sibling settings, re-locks and restores focus',()=>{
    persist(afterCoast('ao'));
    persistPilotSave('riku',afterCoast('riku'));
    const bytes=localStorage.getItem(pilotSaveKey('ao'));
    startApp();
    const writes=vi.spyOn(Storage.prototype,'setItem');
    parent(false);
    tap('[data-pilot-choice=riku]'); tap('[data-parent-tab=settings]');
    expect(writes).not.toHaveBeenCalled();
    expect(container.querySelector('main')?.dataset.pilot).toBe('ao');
    expect(readActivePilot()).toBe('ao');
    const newer={...readPilotSave('riku'),plays:9};
    expect(persistPilotSave('riku',newer)).toBe(true);
    const latest=localStorage.getItem(pilotSaveKey('riku'));
    writes.mockClear();
    tap('[data-parent-sound]');
    expect(container.querySelector('[data-parent-sound]')?.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('.pilot-save-notice')?.textContent).toContain('再読み込み');
    expect(localStorage.getItem(pilotSaveKey('riku'))).toBe(latest);
    act(()=>{window.dispatchEvent(new Event('pagehide')); vi.advanceTimersByTime(120001);});
    expect(container.querySelector('[data-screen=gate]')).toBeTruthy();
    expect(container.querySelector('[data-parent-sound],[data-pilot-choice]')).toBeNull();
    act(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));});
    expect(document.activeElement).toBe(container.querySelector('.topbar .gear'));
    expect(writes).not.toHaveBeenCalled();
    expect(localStorage.getItem(pilotSaveKey('ao'))).toBe(bytes);
  });

  it('confirms, persists and cancels a sibling reservation without touching the active pilot',()=>{
    persist(afterCoast('ao'));
    const bytes=localStorage.getItem(pilotSaveKey('ao'));
    startApp();parent(false);
    tap('[data-pilot-choice=riku]');tap('[data-parent-tab=learn]');tap('[data-parent-expand]');
    tap('[data-parent-cell=compose][data-level="2"]');
    tap('[data-parent-reserve=compose]');
    expect(container.querySelector('[data-parent-reserve-for=riku]')).toBeTruthy();
    expect(localStorage.getItem(pilotSaveKey('riku'))).toBeNull();
    tap('[data-parent-reserve-confirm]');
    expect(readPilotSave('riku').parentFocusV101).toEqual({v:1,owner:'riku',lane:'focus',kind:'compose',level:2});
    tap('[data-parent-reserve-cancel]');
    expect(readPilotSave('riku').parentFocusV101).toBeUndefined();
    expect(localStorage.getItem(pilotSaveKey('ao'))).toBe(bytes);
    expect(readActivePilot()).toBe('ao');
  });

  function finale(night=false):Save {
    const initial=newPilotSave('ao'), serial=worldOrder.length*(night?2:1);
    const tag=night?{tour:'night' as const}:{};
    return {...initial,reducedFx:true,journeyV1:{...initial.journeyV1!,routeVersion:3,
      serial,lastSettledSerial:serial,daySeals:[...worldOrder],
      ...(night?{nightUnlocked:true,nightSeals:[...worldOrder]}:{}),
      ticket:{v:1,owner:'ao',serial,routeVersion:3,mode:'frontier',worldId:'moon',eventVersion:1,...tag},
      pendingGate:{owner:'ao',serial,from:'moon',kind:'finale',...tag}}};
  }
  function encore(owner:'ao'|'riku',cleared:number):Save {
    const initial=newPilotSave(owner), serial=worldOrder.length+cleared;
    return {...initial,reducedFx:true,journeyV1:{...initial.journeyV1!,routeVersion:3,
      serial,lastSettledSerial:serial,daySeals:[...worldOrder],
      nightUnlocked:true,nightSeals:worldOrder.slice(0,cleared)}};
  }

  it('昼の月で特別切符を受け取っても強制発車しない。地図から夜を選び、走行中も再開できる',()=>{
    expect(persist(finale())).toBe(true);
    startApp();
    click('ぼうけん ちず');
    expect(container.querySelector('[data-tour-switch]')).toBeNull();
    tap('[data-map-resume]');
    expect(container.querySelector('[data-lunar-finale] h1')?.textContent).toBe('ほしぞらごうの きっぷだよ！');
    act(()=>vi.advanceTimersByTime(9000));
    expect(readSave().journeyV1?.nightUnlocked).toBeUndefined();
    expect(readSave().sugoroku).toBeUndefined();
    tap('[data-gate-home]');
    expect(readSave().journeyV1).toMatchObject({nightUnlocked:true,nightSeals:[],serial:11});
    expect(readSave().sugoroku).toBeUndefined();
    tap('[data-adventure-map]');
    expect(container.querySelectorAll('[data-journey-stamp]')).toHaveLength(11);
    const writes=vi.spyOn(Storage.prototype,'setItem');
    tap('[data-tour-switch=night]');
    expect(container.querySelectorAll('[data-map-cloud]')).toHaveLength(10);
    expect(container.querySelector('[data-map-tour=night] [data-map-world=ocean]')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/dino|きょうりゅう|skyrail|moon|つきのきち/);
    tap('[data-tour-switch=day]');
    tap('[data-map-world=moon]');
    tap('[data-map-replay]');
    tap('[data-gate-next]');
    expect(container.querySelector('[data-map-tour=day]')).toBeTruthy();
    tap('[data-tour-switch=night]');
    expect(writes).not.toHaveBeenCalled();
    tap('[data-map-depart]');
    const ticket=readSave().sugoroku?.journeyRide;
    expect(ticket).toMatchObject({mode:'frontier',serial:12,worldId:'ocean',tour:'night'});
    expect(container.querySelector('.sg-board[data-tour=night]')).toBeTruthy();
    click('きち');
    expect(container.querySelector('[data-ticket-night]')).toBeTruthy();
    tap('[data-pilot-choice=riku]');
    tap('[data-adventure-map]');
    expect(container.querySelector('[data-tour-switch], [data-map-tour=night]')).toBeNull();
    click('きち');
    tap('[data-pilot-choice=ao]');
    tap('[data-adventure-map]');
    expect(container.querySelector('[data-tour-switch]')).toBeNull();
    tap('[data-map-tour=night] [data-map-resume]');
    expect(readSave().sugoroku?.journeyRide).toEqual(ticket);
  });

  it('特別切符と初回乗車を同時に保存。保存失敗なら月の扉に戻り、一回だけ再試行',()=>{
    expect(persist(finale())).toBe(true);
    startApp(); click('しゅつどう');
    const writes=vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw new Error('full');});
    click('ほしぞらごうへ');
    expect(container.querySelector('[data-gate-error]')).toBeTruthy();
    expect(readSave().journeyV1?.nightUnlocked).toBeUndefined();
    expect(readSave().sugoroku).toBeUndefined();
    writes.mockClear();
    tap('[data-gate-next]');
    expect(writes).toHaveBeenCalledTimes(1);
    expect(readSave().journeyV1).toMatchObject({serial:12,lastSettledSerial:11,nightUnlocked:true,nightSeals:[]});
    expect(readSave().sugoroku?.journeyRide).toMatchObject({tour:'night',mode:'frontier',worldId:'ocean'});
  });

  it.each([1,3])('夜行への乗換えでも休憩と上限を守る（きょうのスタンプ %s）',stamps=>{
    expect(persist({...finale(),limit:3,stamps,eyeBreak:true})).toBe(true);
    startApp(); click('しゅつどう'); tap('[data-gate-next]');
    expect(readSave().sugoroku).toBeUndefined();
    expect(readSave().journeyV1?.nightUnlocked).toBe(true);
    if (stamps===3) {
      expect(container.querySelector('[data-screen=dock]')).toBeTruthy();
      return;
    }
    expect(container.querySelector('[data-screen=break]')).toBeTruthy();
    act(()=>vi.advanceTimersByTime(10000));
    expect(readSave().sugoroku?.journeyRide).toMatchObject({tour:'night',serial:12});
  });

  it('夜の別の扉を再上映しても固定切符を上書きせず、乗れる駅を正しく案内する',()=>{
    const prior=encore('ao',2);
    expect(persist({...prior,journeyV1:{...prior.journeyV1!,nightOverride:{worldId:'ocean',kind:'fixed'}}})).toBe(true);
    startApp(); tap('[data-adventure-map]'); tap('[data-tour-switch=night]');
    tap('[data-map-world=dino]'); tap('[data-map-replay]'); tap('[data-gate-next]');
    expect(container.querySelector('[data-map-world=dino][aria-pressed=true]')).toBeTruthy();
    expect(container.querySelector('[data-map-depart]:disabled')).toBeTruthy();
    expect(container.querySelector('.atlas-menu p')?.textContent).toContain('うみべと おおはし');
    tap('[data-map-world=ocean]'); tap('[data-map-depart]');
    expect(readSave().sugoroku?.journeyRide).toMatchObject({tour:'night',worldId:'ocean',source:'fixed',mode:'revisit'});
  });

  it('夜の完走は昼へ強制遷移しない。三日月と昼の印を保ったまま昼の再訪を選べる',()=>{
    expect(persist(finale(true))).toBe(true);
    startApp(); click('しゅつどう');
    expect(container.querySelector('[data-gate-tour=night] h1')?.textContent).toBe('ほしぞらを たびしたよ！');
    click('ほしぞらの ちずへ');
    expect(readSave().sugoroku).toBeUndefined();
    expect(container.querySelectorAll('[data-crescent-stamp]')).toHaveLength(11);
    tap('[data-map-world=ocean]'); tap('[data-map-replay]');
    expect(container.querySelector('[data-gate-replay][data-gate-tour=night]')).toBeTruthy();
    tap('[data-gate-next]'); tap('[data-tour-switch=day]');
    tap('[data-map-world=skyrail]'); tap('[data-map-depart]');
    const save=readSave();
    expect(save.sugoroku?.journeyRide).toMatchObject({worldId:'skyrail',mode:'revisit',serial:23});
    expect(save.sugoroku?.journeyRide?.tour).toBeUndefined();
    expect(save.journeyV1?.nightSeals).toEqual(worldOrder);
    expect(container.querySelector('.sg-board[data-tour=night]')).toBeNull();
  });

  it('保護者の夜見学は未開通でも記録なし。指定は開通後に本人・路線ごとに分離',()=>{
    persist(afterCoast('ao'));
    expect(persistPilotSave('riku',encore('riku',1))).toBe(true);
    startApp(); parent();
    const writes=vi.spyOn(Storage.prototype,'setItem');
    tap('[data-parent-tour=night]');
    expect(container.querySelector('[data-journey-mode]:disabled')).toBeTruthy();
    choose('data-preview-world','moon');
    tap('[data-journey-preview]');
    expect(container.querySelector('[data-preview-tour=night][data-world-preview=moon]')).toBeTruthy();
    tap('[data-close-preview]');
    expect(writes).not.toHaveBeenCalled();
    tap('[data-pilot-choice=riku]');
    choose('data-journey-world','skyrail');
    choose('data-journey-mode','fixed');
    tap('[data-parent-tour=night]');
    expect(container.querySelectorAll('[data-journey-world] option')).toHaveLength(2);
    choose('data-journey-world','ocean'); choose('data-journey-mode','once');
    const planned=readPilotSave('riku').journeyV1!;
    expect(planned.override).toEqual({worldId:'skyrail',kind:'fixed'});
    expect(planned.nightOverride).toEqual({worldId:'ocean',kind:'once'});
    click('きち'); tap('[data-pilot-choice=riku]'); tap('[data-adventure-map]'); tap('[data-tour-switch=night]');
    tap('[data-map-world=dino]');
    expect(container.querySelector('[data-map-depart]:disabled')).toBeTruthy();
    tap('[data-map-world=ocean]'); tap('[data-map-depart]');
    const now=readPilotSave('riku');
    expect(now.sugoroku?.journeyRide).toMatchObject({owner:'riku',tour:'night',worldId:'ocean',mode:'revisit',source:'once'});
    expect(now.journeyV1?.override).toEqual(planned.override);
    expect(now.journeyV1?.nightOverride).toBeUndefined();
    expect(readSave().journeyV1?.nightUnlocked).toBeUndefined();
  });

  it('雲の絵は異なっても行き先は非開示で、再上映は無記録。再訪中は別の駅から新規乗車できない',()=>{
    persist(afterCoast('ao'));
    startApp();
    click('ぼうけん ちず');
    const clouds=container.querySelectorAll('[data-map-cloud]');
    expect(clouds).toHaveLength(9);
    expect(clouds[0].getAttribute('aria-label')).toBe('このさきは おたのしみ');
    expect(new Set([...clouds].map(el=>el.outerHTML)).size).toBeGreaterThan(1);
    expect(container.innerHTML).not.toMatch(/volcano|かざん|しんかい|abyss|おもちゃ|さばく|ピラミッド|さくらまち|ゆきやま|ほしの わっか|skyrail|くものうえ|moon|つきのきち|ほしぞらごう/);
    expect(container.querySelector('[data-map-cloud] :is(button,input,a,title,[aria-label],[tabindex])')).toBeNull();
    const writes=vi.spyOn(Storage.prototype,'setItem');
    tap('[data-map-world=ocean]');
    click('とびらを みる');
    expect(container.querySelector('[data-gate-replay=true]')).toBeTruthy();
    click('ちずに もどる');
    expect(writes).not.toHaveBeenCalled();
    click('ここへ もういちど');
    const ticket=readSave().sugoroku?.journeyRide;
    expect(ticket).toMatchObject({mode:'revisit',owner:'ao',worldId:'ocean',serial:2});
    click('きち');
    click('ぼうけん ちず');
    tap('[data-map-world=dino]');
    expect(container.querySelector('[data-map-depart],[data-map-replay]')).toBeNull();
    expect(container.querySelector('[data-map-resume]')?.textContent).toContain('うみべと おおはし');
    click('つづきから');
    expect(readSave().sugoroku?.journeyRide).toEqual(ticket);
  });

  it('旧予告の行き先と新本線が異なる場合は基地に戻す。旧予告は新規乗車にならない',()=>{
    const save=afterCoast('ao');
    persist({...save,journeyV1:{...save.journeyV1!,routeVersion:1,daySeals:['ocean','dino','volcano'],
      serial:3,lastSettledSerial:3,pendingGate:{kind:'next',from:'volcano',to:'city',owner:'ao',serial:3}}});
    startApp();
    click('ぼうけん ちず');
    expect(container.innerHTML).not.toMatch(/さくらまち|しんかい|abyss|data-map-world="city"/);
    click('とびらへ');
    expect(container.textContent).toContain('さくらまち');
    expect(container.querySelector('[data-gate-next]')).toBeNull();
    click('きちにかえる');
    expect(container.querySelector('[data-journey=frontier][data-world=abyss]')).toBeTruthy();
    expect(readSave().sugoroku).toBeUndefined();
    expect(readSave().journeyV1?.pendingGate).toBeUndefined();
  });

  it('見学は無記録で、もう一人の次回固定は保存成功時のみ反映。乗車後の解除は走行中の列車を変えない',()=>{
    persist(afterCoast('ao'));
    persistPilotSave('riku',afterCoast('riku'));
    startApp();
    parent();
    tap('[data-pilot-choice=riku]');
    expect([...container.querySelectorAll<HTMLOptionElement>('[data-journey-world] option')].map(o=>o.value))
      .toEqual(['ocean','dino']);
    const writes=vi.spyOn(Storage.prototype,'setItem');
    choose('data-preview-world','desert');
    click('確認して見学する');
    expect(container.querySelector('[data-world-preview=desert] [data-rail-stage=fallback]')).toBeTruthy();
    click('分岐 ◆');
    expect(container.querySelector('[data-world-preview=desert] [data-rail-branch=thrill]')).toBeTruthy();
    click('終点');
    expect(container.querySelector('[data-world-preview=desert] svg[aria-label="れっしゃは 38 ますめ"]')).toBeTruthy();
    tap('[data-close-preview]');
    choose('data-journey-world','ocean');
    expect(writes).not.toHaveBeenCalled();
    writes.mockImplementationOnce(()=>{throw new Error('storage full');});
    choose('data-journey-mode','fixed');
    expect(container.querySelector('[data-journey-setting=auto]')).toBeTruthy();
    expect(readPilotSave('riku').journeyV1?.override).toBeUndefined();
    choose('data-journey-mode','fixed');
    expect(readSave().journeyV1?.override).toBeUndefined();
    expect(readPilotSave('riku').journeyV1?.override).toEqual({kind:'fixed',worldId:'ocean'});
    click('きち');
    tap('[data-pilot-choice=riku]');
    click('ぼうけん ちず');
    tap('[data-map-world=dino]');
    expect(container.querySelector<HTMLButtonElement>('[data-map-depart]')!.disabled).toBe(true);
    tap('[data-map-world=ocean]');
    click('ここへ もういちど');
    const pinned=readPilotSave('riku');
    expect(pinned.sugoroku?.journeyRide).toMatchObject({mode:'revisit',source:'fixed',worldId:'ocean'});
    expect(pinned.journeyV1?.override?.kind).toBe('fixed');
    click('きち');
    parent();
    tap('[data-journey-auto]');
    expect(readPilotSave('riku').journeyV1?.override).toBeUndefined();
    expect(readPilotSave('riku').sugoroku).toEqual(pinned.sugoroku);
    expect(readSave().sugoroku).toBeUndefined();
  });
});

describe('v10: one completed Board, one presentation',()=>{
  function resume(phase:'pilot'|'patrol-rewards'='pilot',used=false,giantEnergy?:Save['giantEnergy']) {
    const s=newPilotSave('ao');
    persist({...s,giantEnergy,limit:3,stamps:3,reducedFx:true,sound:false,
      progressionV91:{...progression(s),xp:4,patrols:1},
      sugorokuReward:{v:1,phase,qualityTier:2,drops:[],theme:1,atDistance:0,tripDistance:0,
        fullMovie:false,ownedBefore:s.owned,card:null,capsuleIndex:0,...(used?{receipt:'used'}:{})}});
    startApp();
    click('しゅつどう');
  }
  function untilRetreat() {
    const phase=()=>container.querySelector<HTMLElement>('[data-screen=pilot]')?.dataset.v90Phase;
    for(let i=0;i<800 && phase()!=='lost';i++) act(()=>vi.advanceTimersByTime(100));
    expect(phase()).toBe('lost');
  }
  // v14.0.1: the movie's cast is always a boss. Only each fifth station may fight like one.
  it.each([[0,'60','62'],[2,'60','62'],[4,'75','74'],[9,'75','74']] as const)(
    'station %i fights by its real rank, not by the boss cast of every movie',(tripDistance,limit,hp)=>{
      const s=newPilotSave('ao');
      persist({...s,reducedFx:true,sound:false,distance:tripDistance+1,progressionV91:{...progression(s),xp:4,patrols:1},
        sugorokuReward:{v:1,phase:'pilot',qualityTier:0,wantedBossId:0,drops:[],theme:1,atDistance:tripDistance,tripDistance,
          fullMovie:false,ownedBefore:s.owned,card:null,capsuleIndex:0}});
      startApp(); click('しゅつどう');
      expect(container.querySelector<HTMLElement>('[data-screen=pilot]')!.dataset).toMatchObject({limit,hp});
    });
  it.each([['with a ticket',0,10000],['without a ticket',1,2000]] as const)(
    'a retreat %s reaches the capsule without a single tap',(_,used,wait)=>{
      resume('pilot',false,{charge:0,bonus:0,used});
      const pilot=()=>container.querySelector<HTMLElement>('[data-screen=pilot]');
      untilRetreat();
      act(()=>vi.advanceTimersByTime(900));
      expect(pilot()).toBeTruthy();
      expect(!!container.querySelector('.giant-awaken')).toBe(!used);
      expect(container.querySelector('.strengthen')).toBeNull();
      expect(container.querySelector('[data-v90-exit]')?.textContent).toContain('🎁');
      act(()=>vi.advanceTimersByTime(wait));
      expect(container.querySelector('[data-screen=capsule][data-automatic=true]')).toBeTruthy();
      expect(readSave().autoGachaV100?.count).toBe(1);
      expect(readSave().giantEnergy?.used??0).toBe(used);
    });
  it('the gift button after a retreat opens the same single capsule at once',()=>{
    resume();
    untilRetreat();
    act(()=>vi.advanceTimersByTime(900));
    act(()=>container.querySelector<HTMLButtonElement>('[data-v90-exit]')!.click());
    expect(container.querySelector('[data-screen=capsule][data-automatic=true]')).toBeTruthy();
    expect(readSave().autoGachaV100?.count).toBe(1);
  });
  it('a robot retreat keeps the ticket and pays exactly one capsule across reload',()=>{
    resume();
    const initial=readSave();
    untilRetreat();
    const paid=readSave();
    expect(paid.sugorokuReward?.phase).toBe('capsule');
    expect(paid.sugorokuReward?.drops).toHaveLength(1);
    expect(paid.autoGachaV100?.count).toBe(1);
    expect(paid.giantEnergy).toEqual(initial.giantEnergy);
    expect(paid.distance).toBe(initial.distance);
    expect(paid.stamps).toBe(initial.stamps);
    act(()=>root.unmount()); root=createRoot(container);
    startApp(); click('しゅつどう');
    expect(readSave().sugorokuReward?.drops).toEqual(paid.sugorokuReward?.drops);
    expect(readSave().autoGachaV100).toEqual(paid.autoGachaV100);
  });
  it('escape pays once before the animation, auto-launches, and survives cap, reload and failed equip',()=>{
    resume();
    expect(container.querySelector('[data-screen=pilot]')).toBeTruthy();
    click('いっしょに');
    act(()=>vi.advanceTimersByTime(75300));
    const earned=readSave(), drop=earned.sugorokuReward!.drops[0];
    expect(drop).toMatchObject({category:'weapon',isNew:true,rarity:'rainbow'});
    expect(earned.owned).toContain(drop.key);
    expect(earned.autoGachaV100).toMatchObject({count:1,lastKey:drop.key});
    expect(container.querySelector('[data-screen=pilot]')).toBeTruthy();
    act(()=>vi.advanceTimersByTime(1300));
    expect(container.querySelector('[data-automatic=true]')).toBeTruthy();
    act(()=>root.unmount()); root=createRoot(container);
    startApp(); click('しゅつどう');
    expect(container.querySelector('[data-item]')?.getAttribute('data-item')).toBe(drop.key);
    click('すぐに みる');
    vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw Error('quota')});
    click('そうび！');
    expect(readSave().robot.weapon).toBe(0);
    click('そうび！');
    expect(readSave().robot.weapon).toBe(drop.index);
    act(()=>vi.advanceTimersByTime(1500));
    click('つぎへ');
    expect(container.querySelector('[data-screen=finish]')).toBeTruthy();
    expect(readSave().sugorokuReward).toBeUndefined();
    expect(readSave().autoGachaV100).toEqual(earned.autoGachaV100);
    expect(readSave().stars).toEqual(earned.stars);
    expect(readPilotSave('riku').autoGachaV100).toBeUndefined();
    click('もういっかい！');
    expect(container.querySelector('[data-screen=dock]')).toBeTruthy();
  });
  it('upgrades an unclaimed tray once and bypasses the old picker',()=>{
    resume('patrol-rewards');
    expect(container.querySelector('[data-automatic=true]')).toBeTruthy();
    expect(readSave().autoGachaV100?.count).toBe(1);
    click('きち');click('しゅつどう');
    expect(readSave().autoGachaV100?.count).toBe(1);
    expect(container.querySelector('[data-reward-voucher],[data-screen=voucher-picker]')).toBeNull();
  });
  it('never pays again for a used legacy tray',()=>{
    resume('patrol-rewards',true);
    expect(readSave().autoGachaV100).toBeUndefined();
    expect(readSave().sugorokuReward).toBeUndefined();
    expect(container.querySelector('[data-screen=finish]')).toBeTruthy();
  });
  it('旧デッキの盤の途中から「しゅつどう」すると、同じマスのまま新しいデッキへ替わる', () => {
    const start=startJourney({...newPilotSave('ao'),foundationV1:legacyFoundation},'ao',()=>.37);
    const old=start.sugoroku!, board=boardReducer(old.board,{type:'solve',index:0,slotId:'departure'});
    persist(prepareBoardStudy({...start,sugoroku:{...old,spatialVersion:6,board,earned:2}}));
    startApp();
    expect(readSave().sugoroku?.spatialVersion).toBe(6);
    click('しゅつどう');
    expect(readSave().sugoroku).toMatchObject({spatialVersion:8,carried:['compose'],board,earned:2,seed:old.seed,journeyRide:old.journeyRide});
  });
  it('ホームで旧版の端末の記録を受け取っても、再読み込みを待たずに校正済みのLvで出発する', () => {
    startApp();
    const track={recommended:4,autoInitialized:true,guide:0,independent:12,recoveredTransfer:0,supported:8,
      unresolved:0,practiceOnly:0,byMode:{},window:[]};
    const token=localStorage.getItem(pilotSaveKey('ao'));
    const doc={...JSON.parse(token!),learningEngineV1:{v:1,owner:'ao',recent:[],skills:{memory:track}}};
    act(()=>{ expect(kaiserCloud.adapter.write('ao',doc,token)).toBe(true); });
    click('しゅつどう');
    const disk=JSON.parse(localStorage.getItem(pilotSaveKey('ao'))!) as Save;
    expect(disk.sugoroku?.spatialVersion).toBe(9);
    expect(disk.learningEngineV1?.skills.memory.recommended).toBe(3);
  });
});
