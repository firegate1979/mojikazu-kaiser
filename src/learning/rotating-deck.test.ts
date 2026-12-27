import { expect, it } from 'vitest';
import { newPilotSave, pilotSaveKey, readPilotSave } from '../game/pilotProfiles';
import { commitSugorokuAnswer, currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy, questionsForSugoroku,
  readSugorokuRun, startJourney, type Save, type SugorokuRun } from '../game/save';
import { BOARD_SLOT_IDS, boardReducer, currentBoardChallenge, type BoardSlotId } from '../game/sugoroku';
import { commitStudy, studyOffer } from '../game/studyV90';
import { rotatingKinds, type Question } from './curriculum';
import { newFoundation } from './foundation';
import { readLearningEngine } from './learningEngine';

const required = BOARD_SLOT_IDS.filter(id => !id.startsWith('detour-'));
const lap = (save: Save, i: number, voice: boolean): SugorokuRun =>
  ({...makeSugorokuRun(save, () => (i * .6180339887) % 1, voice), atPlay: i});
const themes = ['compose','complement','count','pods','share','mora','read','trace','story','dots','shape','tangram','fold',
  'bridge','camera','turntable','cargo','gridMap','maze','memory','compare','order','odd','balance','pattern'] as const;

it.each(['ao','riku'] as const)('100周で25ジャンルすべてが必須10枠だけでも15%%以上出て、前の周と重ならない（%s）', id => {
  const save = newPilotSave(id), seen: Record<string, number> = {};
  let before = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const deck = questionsForSugoroku(lap(save, i, true));
    expect(deck).toHaveLength(13);
    expect(new Set(deck.map(q => q.kind)).size).toBe(13);
    const now = new Set<string>(deck.slice(0, required.length).map(q => q.kind));
    expect([...now].filter(kind => before.has(kind))).toEqual([]);
    for (const kind of now) seen[kind] = (seen[kind] ?? 0) + 1;
    before = now;
  }
  expect(Object.keys(seen).sort()).toEqual([...themes].sort());
  for (const kind of themes) {
    expect(seen[kind], kind).toBeGreaterThanOrEqual(15);
    expect(seen[kind], kind).toBeLessThanOrEqual(50);
  }
  if (process.env.SHOW_ROTATION) console.log(id, JSON.stringify(seen));
});

const action = (kind: Question['kind']) => ['trace','dots'].includes(kind) ? 'draw' : ['bridge','tangram'].includes(kind) ? 'build'
  : ['word','load'].includes(kind) ? 'sequence'
  : ['share','shape','camera','turntable','cargo','maze','memory'].includes(kind) ? kind : 'choice';
it('寄り道の有無によらず、同じ操作を続けず、迷路は必ず迷路の駅に出る', () => {
  const route: BoardSlotId[] = ['departure','power','detour-first','switch','maze','detour-second','middle-scan','middle-link',
    'rescue','detour-third','outfit','final-scan','final-charge'];
  for (let turn = 0; turn < 420; turn++) for (const voice of [true, false]) {
    const kinds = rotatingKinds(turn, voice);
    expect(voice || !Object.values(kinds).includes('mora')).toBe(true);
    for (const slot of BOARD_SLOT_IDS) if (kinds[slot] === 'maze') expect(slot).toBe('maze');
    for (let mask = 0; mask < 8; mask++) {
      const path = route.filter(slot => !slot.startsWith('detour-') ||
        mask & 1 << ['detour-first','detour-second','detour-third'].indexOf(slot)).map(slot => action(kinds[slot]));
      // Two camera-style rounds never meet either: each 3D theme has its own action.
      expect(path.every((a, i) => !i || a !== path[i - 1]), turn + ':' + path).toBe(true);
    }
  }
});

/** Every one of the 13 stations, through the real reducer (all ones). */
function tour(save: Save, run: SugorokuRun, visit: (s: Save) => void) {
  let board = run.board;
  for (let i = 0; i < 250 && board.phase !== 'complete'; i++) {
    if (board.v !== 3) throw Error('Expected Board v3');
    const slotId = currentBoardChallenge(board)?.slotId;
    if (slotId) visit(prepareBoardStudy({...save, sugoroku: {...run, board}}));
    board = boardReducer(board, slotId ? {type: 'solve', index: board.solved, slotId}
      : board.phase === 'idle' ? {type: 'roll', value: 1}
      : board.phase === 'branch' ? {type: 'choose', branch: 'reward'}
      : {type: 'step', turn: board.turn, pos: board.pos});
  }
  expect(board.solved).toBe(13);
}
it.each(['auto','on'] as const)('きそモード %s の置き換えは13枠中3枠まで・各分野1枠まで', mode => {
  const save = {...newPilotSave('ao'), foundationV1: {...newFoundation('ao'), policy: {numbers: mode, kana: mode}}};
  const total = {fill: 0, quantity: 0, kana: 0};
  for (let i = 0; i < 24; i++) {
    const got = {fill: 0, quantity: 0, kana: 0};
    tour(save, {...lap(save, i, true), learningVersion: 1}, s => {
      const kind = s.foundationV1!.lessons.board?.plan.kind;
      if (kind) got[kind === 'quantity' || kind === 'kana' ? kind : 'fill']++;
    });
    for (const k of ['fill','quantity','kana'] as const) { expect(got[k]).toBeLessThanOrEqual(1); total[k] += got[k]; }
  }
  expect(total).toEqual({fill: 24, quantity: 24, kana: 8});
});

const engine = (recommended: number, owner: 'ao'|'riku' = 'riku') => readLearningEngine({v: 1, owner, recent: [], skills: Object.fromEntries(
  themes.map(kind => [kind, {recommended, autoInitialized: true, independent: 20}]))}, owner)!;
it('推奨レベルが下がれば、別系統の古い高スコアが残っていても盤の出題は易しくなる', () => {
  const stale: Save = {...newPilotSave('riku'), cognitiveProgress: {compose: {level: 4, seen: 30, first: 28, window: [], mastered: true, exposed: true}},
    spatialScores: Object.fromEntries((['bridge','camera','turntable','cargo'] as const).map(k => [k, {level: 4, seen: 30, first: 28, recent: []}])),
    brain: {'memory:1': 2, 'memory:2': 2, 'shape:1': 2, 'shape:2': 2}, learningEngineV1: engine(1)};
  expect(makeSugorokuRun(stale).spatialAuto).toMatchObject({bridge: 1, camera: 1, turntable: 1, cargo: 1});
  for (let i = 0; i < 12; i++) for (const base of questionsForSugoroku(lap(stale, i, true))) {
    if (base.kind === 'word' || base.kind === 'load') continue;
    expect(studyOffer(stale, base)).toMatchObject({level: 1, recommended: 1});
  }
});

it('compose Lv4では、見た目の違うLv2・Lv3も順番に混ぜる。保護者の固定Lvは変えない', () => {
  const save = {...newPilotSave('riku'), learningEngineV1: engine(4)};
  const level = (s: Save, i: number) => prepareBoardStudy({...s, sugoroku: {...lap(s, i, true), learningVersion: 1}}).sugoroku!.study!.level;
  expect([0, 2, 4, 6].map(i => level(save, i))).toEqual([4, 3, 4, 2]);
  expect(questionsForSugoroku(lap(save, 0, true))[0].kind).toBe('compose');
  const fixed: Save = {...save, progressSettings: {preset: 'auto', perTheme: {compose: 4}}};
  expect([0, 2, 4, 6].map(i => level(fixed, i))).toEqual([4, 4, 4, 4]);
});

it('実際の旅の通し番号で巡回し、再読み込みしても同じ出題を続ける。途中の旧盤は旧デッキのまま', () => {
  let s = startJourney(newPilotSave('riku'), 'riku', () => .37);
  const run = s.sugoroku!;
  expect(run).toMatchObject({spatialVersion: 7, journeyRide: {serial: 1}});
  const deck = questionsForSugoroku(run);
  expect(BOARD_SLOT_IDS.map(id => rotatingKinds(1, true)[id])).toEqual(deck.map(q => q.kind));
  const reloaded = readSugorokuRun(JSON.parse(JSON.stringify(run)))!;
  expect(questionsForSugoroku(reloaded)).toEqual(deck);
  s = prepareBoardStudy(s);
  const board = s.sugoroku!.board;
  const next = commitSugorokuAnswer({...s, sugoroku: {...s.sugoroku!, pending: {index: 0, slotId: 'departure', first: true, charge: 2}}});
  expect(next.sugoroku?.board.solved).toBe(board.solved + 1);
  const old = {...makeSugorokuRun(newPilotSave('riku'), () => .37, true, 3, 6), learningVersion: 1 as const};
  expect(readSugorokuRun(JSON.parse(JSON.stringify(old)))?.spatialVersion).toBe(6);
  expect(currentSugorokuQuestion(old)?.kind).toBe('compose');
});

it.each(['ao','riku'] as const)('当てずっぽうが続けば、実際に出る問題がLv4からLv1まで下がる（%s）', id => {
  let s: Save = {...newPilotSave(id), learningEngineV1: engine(4, id)};
  const asked: number[] = [];
  for (let i = 0; i < 10; i++) {
    s = prepareBoardStudy({...s, sugoroku: {...lap(s, 1, true), learningVersion: 1}}); // departs with `complement`
    const run = s.sugoroku!, q = currentSugorokuQuestion(run)!;
    asked.push(run.study!.level);
    // Every third guess is lucky; the other two miss first.
    s = commitStudy(s, id, 'guess:' + i, 'session:' + i, q, i % 3 === 0, true, run.study!.level, run.study!.fixed);
  }
  expect(asked).toEqual([4, 4, 4, 3, 3, 3, 2, 2, 2, 1]);
  // Nothing brings the old level back after leaving and coming home.
  const home = readPilotSave(id, {getItem: k => k === pilotSaveKey(id) ? JSON.stringify(s) : null});
  expect(home.learningEngineV1!.skills.complement.recommended).toBe(1);
});

it('保存データの校正は読み込み時に一度きり。書き戻して何度読んでも同じ', () => {
  const read = (s: unknown) => readPilotSave('riku', {getItem: k => k === pilotSaveKey('riku') ? JSON.stringify(s) : null});
  const old = JSON.parse(JSON.stringify(newPilotSave('riku')));
  const counts = {recoveredTransfer: 0, supported: 0, unresolved: 0, practiceOnly: 0, guide: 0, byMode: {}, window: [], autoInitialized: true};
  old.learningEngineV1 = {v: 1, owner: 'riku', recent: [], skills: {
    memory: {...counts, recommended: 4, independent: 12, supported: 8}, cargo: {...counts, recommended: 4, independent: 19, supported: 1}}};
  const once = read(old), twice = read(once);
  expect(once.learningEngineV1!.skills).toMatchObject({memory: {recommended: 3, independent: 12, supported: 8}, cargo: {recommended: 4}});
  expect(twice.learningEngineV1).toEqual(once.learningEngineV1);
  expect(read(twice).learningEngineV1).toEqual(once.learningEngineV1);
});
