import { expect, it } from 'vitest';
import { newPilotSave, pilotSaveKey, readPilotSave } from '../game/pilotProfiles';
import { boardTurn, commitSugorokuAnswer, currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy, questionsForSugoroku,
  readSugorokuRun, startJourney, upgradeSugorokuDeck, type Save, type SugorokuRun } from '../game/save';
import { BOARD_SLOT_IDS, boardReducer, currentBoardChallenge, type BoardSlotId } from '../game/sugoroku';
import { commitStudy, studyOffer } from '../game/studyV90';
import { adaptiveBoardKinds, rotatingKinds, type Question } from './curriculum';
import { boardFoundationId, boardStudySession, settleFoundation } from '../game/foundationSlots';
import {giantEnergyOf} from '../game/giantTicket';
import { newFoundation, planLesson } from './foundation';
import { learningFact, readLearningEngine } from './learningEngine';

const route = BOARD_SLOT_IDS;
const lap = (save: Save, i: number, voice: boolean): SugorokuRun =>
  ({...makeSugorokuRun(save, () => (i * .6180339887) % 1, voice), atPlay: i});
const themes = ['compose','complement','count','pods','share','mora','read','trace','story','dots','shape','tangram','fold',
  'bridge','camera','turntable','cargo','gridMap','maze','memory','compare','order','odd','balance','pattern'] as const;

const theme = ['word','load',...themes];
const kindsOf = (turn: number, voice = true) => { const k = rotatingKinds(turn, voice); return route.map(slot => k[slot]); };
/** Ten real rides in a row for one twin, through startJourney and prepareBoardStudy. */
function rides(id: 'ao'|'riku', from: number, laps = 10) {
  const decks: Question['kind'][][] = [];
  const save = newPilotSave(id);
  for (let i = 0; i < laps; i++) {
    const serial = from+i;
    const s = startJourney({...save,plays:serial-1,journeyV1:{...save.journeyV1!,serial:serial-1,lastSettledSerial:serial-1,
      daySeals:serial>1?['ocean']:[]}},
      id, () => (i * .6180339887) % 1);
    const run = s.sugoroku!;
    decks.push(questionsForSugoroku(run).map(q => q.kind).slice(0, 10));
  }
  return decks;
}

it.each(['ao','riku'] as const)('%s: 連続10周の1問目がすべて違い、3周で25ジャンル以上、前の周とは1つも重ならない', id => {
  for (const from of [1, 34, 45, 200]) {
    const decks = rides(id, from);
    expect(new Set(decks.map(d => d[0])).size).toBe(10);
    expect(new Set(decks.map(d => d[9])).size).toBe(10);
    decks.forEach((deck, i) => {
      expect(new Set(deck).size).toBe(10);
      if (i) expect(deck.filter(kind => decks[i - 1].includes(kind))).toEqual([]);
      if (i > 1) expect(new Set(decks.slice(i - 2, i + 1).flat()).size).toBeGreaterThanOrEqual(25);
    });
    if (process.env.SHOW_ROTATION) console.log(decks.slice(0, 5).map((d, i) => id + ' ' + (from + i) + '周目: ' + d.join(' → ')).join('\n'));
  }
});

it('1周13枠は全部ちがうジャンルで、系統も固まらず、100周ならどのジャンルも偏らない', () => {
  const families = [['compose','complement','count','pods','load'], ['mora','read','story','word','trace'],
    ['bridge','camera','turntable','cargo'], ['dots','shape','tangram','fold','share'], ['compare','order','odd']];
  for (const voice of [true, false]) {
    const seen: Record<string, number> = {}, opening: Record<string, number> = {};
    for (let turn = 0; turn < 104; turn++) {
      const kinds = kindsOf(turn, voice), required = kinds.slice(0, 10);
      expect(new Set(kinds).size).toBe(13);
      expect(voice || !kinds.includes('mora')).toBe(true);
      for (const family of families) expect(required.filter(k => family.includes(k)).length, turn + ':' + required).toBeLessThanOrEqual(2);
      expect(required.filter(k => ['trace','dots','bridge','tangram','maze','memory','word'].includes(k)).length).toBeGreaterThanOrEqual(2);
      for (const kind of required) seen[kind] = (seen[kind] ?? 0) + 1;
      opening[required[0]] = (opening[required[0]] ?? 0) + 1;
    }
    expect(Object.keys(seen).sort()).toEqual(theme.filter(k => voice || k !== 'mora').sort());
    // The two core-counting games share one place while the ride has sound.
    for (const [kind, n] of Object.entries(seen)) expect(n, kind).toBe(voice && (kind === 'count' || kind === 'pods') ? 20 : 40);
    expect(Math.max(...Object.values(opening))).toBeLessThanOrEqual(4);
  }
});

it('駅の並びも毎周まざる。どの駅も特定のジャンルに固定されない', () => {
  for (const slot of BOARD_SLOT_IDS) {
    const got = Array.from({length: 26}, (_, turn) => rotatingKinds(turn, true)[slot]);
    expect(new Set(got).size, slot).toBeGreaterThanOrEqual(8);
  }
  expect(rotatingKinds(52_000 * 3 + 7, true)).toEqual(rotatingKinds(7, true));
  expect(() => rotatingKinds(Number.MAX_SAFE_INTEGER, true)).not.toThrow();
});

const action = (kind: Question['kind']) => ['trace','dots'].includes(kind) ? 'draw' : ['bridge','tangram'].includes(kind) ? 'build'
  : ['word','load'].includes(kind) ? 'sequence'
  : ['share','shape','camera','turntable','cargo','maze','memory'].includes(kind) ? kind : 'choice';
it('寄り道の有無によらず、同じ操作を続けない', () => {
  const path: BoardSlotId[] = ['departure','power','detour-first','switch','maze','detour-second','middle-scan','middle-link',
    'rescue','detour-third','outfit','final-scan','final-charge'];
  for (let turn = 0; turn < 420; turn++) for (const voice of [true, false]) {
    const kinds = rotatingKinds(turn, voice);
    for (let mask = 0; mask < 8; mask++) {
      const actions = path.filter(slot => !slot.startsWith('detour-') ||
        mask & 1 << ['detour-first','detour-second','detour-third'].indexOf(slot)).map(slot => action(kinds[slot]));
      expect(actions.every((a, i) => !i || a !== actions[i - 1]), turn + ':' + actions).toBe(true);
    }
  }
});

/** Every one of the 13 stations, through the real reducer (all ones). */
function tour(save: Save, run: SugorokuRun, visit: (s: Save) => void, latest = () => save) {
  let board = run.board;
  for (let i = 0; i < 250 && board.phase !== 'complete'; i++) {
    if (board.v !== 3) throw Error('Expected Board v3');
    const slotId = currentBoardChallenge(board)?.slotId;
    if (slotId) visit(prepareBoardStudy({...latest(), sugoroku: {...run, board}}));
    board = boardReducer(board, slotId ? {type: 'solve', index: board.solved, slotId}
      : board.phase === 'idle' ? {type: 'roll', value: 1}
      : board.phase === 'branch' ? {type: 'choose', branch: 'reward'}
      : board.phase === 'event' ? {type:'event',turn:board.turn,pos:board.pos}
      : board.phase === 'lucky' ? {type:'lucky',turn:board.turn,pos:board.pos,value:0}
      : {type: 'step', turn: board.turn, pos: board.pos, segment:board.events?.segment});
  }
  expect(board.solved).toBe(13);
}
it.each(['auto','on'] as const)('きそモード %s の置き換えは1周2枠まで。1問目に固定されず、普通の問題から始まる周が大半', mode => {
  const save = {...newPilotSave('ao'), foundationV1: {...newFoundation('ao'), policy: {numbers: mode, kana: mode}}};
  const total = {fill: 0, numeral: 0, kana: 0}, slots = new Set<string>();
  let opened = 0;
  for (let i = 0; i < 26; i++) {
    let count = 0;
    tour(save, {...lap(save, i, true), learningVersion: 1}, s => {
      const kind = s.foundationV1!.lessons.board?.plan.kind;
      if (!kind || kind==='kotoba') return;
      const slot = currentBoardChallenge(s.sugoroku!.board)!.slotId;
      count++; slots.add(slot);
      if (slot === 'departure') opened++;
      total[kind === 'numeral' || kind === 'kana' ? kind : 'fill']++;
    });
    expect(count).toBeLessThanOrEqual(2);
  }
  // compose + complement, count/pods and read each keep coming round.
  expect(total.kana).toBe(10);
  expect(total.numeral + total.fill).toBe(30);
  expect(total.numeral).toBeGreaterThan(10);
  expect(total.fill).toBeGreaterThan(0);
  expect(slots.size).toBeGreaterThanOrEqual(6);
  expect(opened).toBeLessThanOrEqual(4);
});

it.each(['word','trace','story'] as const)('前進・記録・チケット充電を保って %s 駅を差し替える', kind=>{
  const save=newPilotSave('ao');
  let first:Save|undefined;
  for(let i=0;i<26&&!first;i++) {
    tour(save,{...lap(save,i,true),learningVersion:1},s=>{
      if(!first && currentSugorokuQuestion(s.sugoroku!)?.kind===kind)first=s;
    });
  }
  let s=first!;
  const run=s.sugoroku!;
  const lesson=s.foundationV1?.lessons.board!;
  expect(lesson).toMatchObject({id:boardFoundationId(run),plan:{kind:'kotoba',domain:kind==='word'?'reading':kind==='story'?'listen':'writing'}});
  s=settleFoundation(s,'ao',lesson,boardStudySession(run),'kotoba-independent');
  const charge=giantEnergyOf(s).charge;
  const pending={index:run.board.solved,slotId:currentBoardChallenge(run.board)!.slotId,first:false,eligible:false,kotoba:true as const,charge:1 as const};
  const restored=readSugorokuRun(JSON.parse(JSON.stringify({...run,pending})))!;
  expect(restored.pending).toMatchObject(pending);
  const settled=commitSugorokuAnswer({...s,sugoroku:restored});
  expect(settled.sugoroku?.board.solved).toBe(run.board.solved+1);
  expect(settled.storyProgress).toBe(s.storyProgress);
  expect(giantEnergyOf(settled).charge).toBe(charge+1);
  expect(settled.kotobaV1?.domains).toEqual(s.kotobaV1?.domains);
  expect(commitSugorokuAnswer(settled)).toBe(settled);
  expect(planLesson('riku',newFoundation('riku'),{kind},5,{kotobaBoard:true})).toBeUndefined();
  expect(planLesson('ao',{...newFoundation('ao'),policy:{kana:'off',numbers:'auto'}},{kind},5,{kotobaBoard:true})).toBeUndefined();
  if(kind!=='trace') {
    const next=planLesson('ao',settled.foundationV1,{kind},5,{kotobaBoard:true,kotoba:settled.kotobaV1});
    if(kind==='word')expect(next).toBeUndefined();
    else expect(next).toMatchObject({kind:'kotoba',domain:'dialogue'});
  }
});

it('きそを卒業（legacy）したら、コア数えも普通の問題に戻る', () => {
  const state = {...newFoundation('ao'), stage: 'legacy' as const};
  for (const kind of ['count','pods','load','compose','complement'] as const) {
    expect(planLesson('ao', state, {kind}, 1)).toBeUndefined();
    expect(planLesson('ao', newFoundation('ao'), {kind}, 1)).toBeDefined();
  }
});

const engine = (recommended: number, owner: 'ao'|'riku' = 'riku') => readLearningEngine({v: 1, owner, recent: [], skills: Object.fromEntries(
  theme.map(kind => [kind, {recommended, autoInitialized: true, independent: 20}]))}, owner)!;

it('空いた枠を伸びしろに回し、安定Lv4は3周に1回、十進位取りは準備ができてから出す', () => {
  const ready=engine(1);
  const window=Array.from({length:5},(_,i)=>({fact:'fact:'+i,session:'ride:'+i,outcome:i===4?'supported' as const:'independent' as const}));
  for(const kind of ['compose','complement','word']) {
    Object.assign(ready.skills[kind],{recommended:4,guide:0,window});
  }
  Object.assign(ready.skills.bridge,{recommended:4,guide:1,window});
  const early=engine(1,'ao');
  early.skills.count.recommended=3;
  const laps=Array.from({length:12},(_,turn)=>Object.values(adaptiveBoardKinds(turn,true,ready)));
  for(const k of ['compose','complement','word'] as const) expect(laps.filter(lap=>lap.includes(k))).toHaveLength(4);
  expect(laps.filter(lap=>lap.includes('bridge')).length).toBeGreaterThan(4);
  expect(laps.filter(lap=>lap.includes('teens'))).toHaveLength(6);
  expect(laps.every(lap=>new Set(lap).size===13)).toBe(true);
  for(let turn=0;turn<12;turn++) expect(Object.values(adaptiveBoardKinds(turn,true,early))).not.toContain('teens');
  early.skills.pods.recommended=3;
  expect(Object.values(adaptiveBoardKinds(0,true,early))).toContain('teens');
});

it.each([true,false])('moves the due bridge from a detour to a required station (voice %s)',voice=>{
  const ready=engine(1);
  const window=Array.from({length:5},(_,i)=>({fact:'fact:'+i,session:'ride:'+i,outcome:'independent' as const}));
  Object.assign(ready.skills.bridge,{recommended:4,guide:0,window});
  const turn=Array.from({length:156},(_,i)=>i).find(i=>i%3===(voice?1:0) &&
    route.slice(10).some(slot=>rotatingKinds(i,voice)[slot]==='bridge'))!;
  expect(turn).toBeDefined();
  const kinds=adaptiveBoardKinds(turn,voice,ready);
  expect(route.slice(0,10).map(slot=>kinds[slot])).toContain('bridge');
  expect(new Set(Object.values(kinds)).size).toBe(route.length);
});

it('fits every due theme into required stations even when six choice themes are due',()=>{
  const stable=['complement','order','count','odd','story','compose','balance','read','pattern','compare','mora','gridMap','fold',
    'pods','camera','dots','word','maze','shape','bridge','turntable','tangram','load','share','memory','cargo','trace','teens'] as const;
  const ready=engine(4);
  ready.skills.teens={...ready.skills.count};
  const window=Array.from({length:5},(_,i)=>({fact:'fact:'+i,session:'ride:'+i,outcome:'independent' as const}));
  for(const kind of stable)Object.assign(ready.skills[kind],{guide:0,window});
  for(const voice of [true,false]){
    const pool=stable.filter(kind=>voice||kind!=='mora');
    for(let turn=0;turn<156;turn++){
      const kinds=adaptiveBoardKinds(turn,voice,ready);
      const required=route.slice(0,10).map(slot=>kinds[slot]);
      expect(required).toEqual(expect.arrayContaining(pool.filter((_,i)=>i%3===turn%3)));
      expect(new Set(Object.values(kinds)).size).toBe(route.length);
    }
  }
});

it('きそoffの先行児は word 駅で単語読み、綴り、短文読み、綴りを交互に遊べる', () => {
  const base=newPilotSave('riku');
  let save={...base,learningEngineV1:engine(4)};
  for (const [index,stage] of [1,undefined,3,undefined].entries()) {
    const start=startJourney({...save,plays:index,sugoroku:undefined,journeyV1:base.journeyV1},'riku',()=>.37);
    let word:Save|undefined;
    tour(start,start.sugoroku!,s=>{if (currentSugorokuQuestion(s.sugoroku!)?.kind==='word')word=s;});
    expect(word,'word station '+index).toBeDefined();
    const station=word!, run=station.sugoroku!;
    const frozen=station.foundationV1?.lessons.board;
    const lesson=frozen?.id===boardFoundationId(run)?frozen:undefined;
    expect(lesson?.plan).toEqual(stage===undefined ? undefined : expect.objectContaining({kind:'kotoba',domain:'reading',stage}));
    const settled=lesson ? settleFoundation(station,'riku',lesson,boardStudySession(run),'kotoba-independent') : station;
    const pending={index:run.board.solved,slotId:currentBoardChallenge(run.board)!.slotId,first:true,charge:1 as const,
      ...(lesson ? {eligible:false,kotoba:true as const} : {})};
    save=commitSugorokuAnswer({...settled,sugoroku:readSugorokuRun({...run,pending})}) as typeof save;
    expect(save.sugoroku?.board.solved).toBe(run.board.solved+1);
    expect(save.kotobaV1?.boardWord).toBe(index+1);
  }
});
it('推奨レベルが下がれば、別系統の古い高スコアが残っていても盤の出題は易しくなる', () => {
  const stale: Save = {...newPilotSave('riku'), cognitiveProgress: {compose: {level: 4, seen: 30, first: 28, window: [], mastered: true, exposed: true}},
    spatialScores: Object.fromEntries((['bridge','camera','turntable','cargo'] as const).map(k => [k, {level: 4, seen: 30, first: 28, recent: []}])),
    brain: {'memory:1': 2, 'memory:2': 2, 'shape:1': 2, 'shape:2': 2}, learningEngineV1: engine(1)};
  expect(makeSugorokuRun(stale).spatialAuto).toMatchObject({bridge: 1, camera: 1, turntable: 1, cargo: 1});
  for (let i = 0; i < 12; i++) for (const base of questionsForSugoroku(lap(stale, i, true))) {
    if (!themes.some(kind => kind === base.kind)) continue;
    expect(studyOffer(stale, base)).toMatchObject({level: 1, recommended: 1});
  }
});

it('compose Lv4では、見た目の違うLv2・Lv3も順番に混ぜる。保護者の固定Lvは変えない', () => {
  const save = {...newPilotSave('riku'), learningEngineV1: engine(4)};
  const levels = (s: Save) => Array.from({length: 26}, (_, i) => {
    let level: number|undefined;
    tour(s, {...lap(s, i, true), learningVersion: 1}, x => {
      if (currentSugorokuQuestion(x.sugoroku!)?.kind === 'compose') level = x.sugoroku!.study!.level;
    });
    return level ?? [];
  }).flat();
  const mixed = levels(save), twice = [4, 3, 4, 2, 4, 3, 4, 2, 4, 3, 4, 2, 4, 3];
  expect(mixed).toHaveLength(10);
  expect(twice.join()).toContain(mixed.join());
  expect(new Set(levels({...save, progressSettings: {preset: 'auto', perTheme: {compose: 4}}}))).toEqual(new Set([4]));
});

it('実際の旅の通し番号で巡回し、再読み込みしても同じ出題を続ける', () => {
  let s = startJourney(newPilotSave('riku'), 'riku', () => .37);
  const run = s.sugoroku!;
  expect(run).toMatchObject({spatialVersion: 9, journeyRide: {serial: 1}});
  const deck = questionsForSugoroku(run);
  expect(BOARD_SLOT_IDS.map(id => rotatingKinds(boardTurn(run), true)[id])).toEqual(deck.map(q => q.kind));
  const ao = startJourney(newPilotSave('ao'), 'ao', () => .37).sugoroku!;
  expect(questionsForSugoroku(ao)[0].kind).not.toBe(deck[0].kind);
  s = prepareBoardStudy(s);
  const reloaded = readSugorokuRun(JSON.parse(JSON.stringify(s.sugoroku)))!;
  expect(questionsForSugoroku(reloaded)).toEqual(deck);
  expect(currentSugorokuQuestion(reloaded)).toEqual(currentSugorokuQuestion(s.sugoroku!));
  const next = commitSugorokuAnswer({...s, sugoroku: {...s.sugoroku!, pending: {index: 0, slotId: 'departure', first: true, charge: 2}}});
  expect(next.sugoroku?.board.solved).toBe(1);
});

/** Play an older ride up to the station at tile 26, as on the twins' iPad. */
function oldRide(version: 6|7, id: 'ao'|'riku') {
  const start = startJourney({...newPilotSave(id), plays: 34}, id, () => .37);
  const fresh = makeSugorokuRun(start, () => .37, true, 3, version);
  let s: Save = prepareBoardStudy({...start, sugoroku: {...start.sugoroku!, ...fresh, board: start.sugoroku!.board,
    learningVersion: 1, scheduledKinds:undefined, smallStepV133:undefined, journeyRide: {...start.sugoroku!.journeyRide!}}});
  for (let i = 0; i < 200; i++) {
    const run = s.sugoroku!, board = run.board;
    if (board.v !== 3) throw Error('Expected Board v3');
    const slotId = currentBoardChallenge(board)?.slotId;
    if (slotId === 'rescue') return s; // the gate at tile 26
    if (slotId) {
      const q = currentSugorokuQuestion(run)!, session = boardStudySession(run), key = session + ':' + board.solved;
      const learned = commitStudy(s, id, key, session, q, true, true, run.study!.level, run.study!.fixed);
      const proof = {owner: id, session, ordinal: board.solved, slot: slotId, kind: q.kind, outcome: 'independent' as const};
      const quality = {v: 1 as const, entries: [...run.patrolQuality!.entries, ...(slotId.startsWith('detour-') ? [] : [proof])]};
      s = {...learned, sugoroku: {...run, study: undefined, earned: run.earned + 2, patrolQuality: quality,
        board: boardReducer(board, {type: 'solve', index: board.solved, slotId})}};
    } else s = {...s, sugoroku: {...run, board: boardReducer(board, board.phase === 'idle' ? {type: 'roll', value: 6}
      : board.phase === 'branch' ? {type: 'choose', branch: 'reward'}
      : board.phase === 'event' ? {type: 'event', turn: board.turn, pos: board.pos}
      : board.phase === 'lucky' ? {type: 'lucky', turn: board.turn, pos: board.pos, value: 0}
      : {type: 'step', turn: board.turn, pos: board.pos, segment: board.events?.segment})}};
    s = prepareBoardStudy(s);
  }
  throw Error('The gate at tile 26 was not reached');
}
it.each([[6,'riku'],[6,'ao'],[7,'riku'],[7,'ao']] as const)('途中の旧盤（v%s・%s）は、進み・ごほうびをそのままに、残りの駅だけ新しいデッキへ替わる', (version, id) => {
  const s = oldRide(version, id), before = s.sugoroku!, solved = before.board.solved;
  // Reading alone keeps the old deck, so its proofs can still be checked.
  expect(readSugorokuRun(JSON.parse(JSON.stringify(before)))).toMatchObject({spatialVersion: version, board: before.board});
  const upgraded = prepareBoardStudy(upgradeSugorokuDeck(s)), run = upgraded.sugoroku!;
  expect(run.spatialVersion).toBe(8);
  for (const key of ['v','seed','atPlay','atDistance','theme','board','earned','journeyRide','patrolQuality'] as const)
    expect(run[key], key).toEqual(before[key]);
  expect(run.patrolQuality!.entries.length).toBe(before.patrolQuality!.entries.length);
  expect(run.patrolQuality!.entries.length).toBeGreaterThanOrEqual(5);
  const oldKinds = questionsForSugoroku(before).map(q => q.kind), kinds = questionsForSugoroku(run).map(q => q.kind);
  if (before.board.v !== 3) throw Error();
  const done = before.board.completedSlots;
  BOARD_SLOT_IDS.forEach((slot, i) => { if (done.includes(slot)) expect(kinds[i]).toBe(oldKinds[i]); });
  expect(new Set(kinds).size).toBe(13);
  expect(run.carried).toHaveLength(solved);
  // The half-open old question is gone; a fresh one waits at the same station.
  expect(currentSugorokuQuestion(run)!.kind).toBe(kinds[BOARD_SLOT_IDS.indexOf('rescue')]);
  expect(run.study).toMatchObject({ordinal: solved, revision: 0});
  // It survives a reload with every proof, and is upgraded only once.
  const reread = readSugorokuRun(JSON.parse(JSON.stringify(run)))!;
  expect(reread).toMatchObject(JSON.parse(JSON.stringify(run)));
  expect(questionsForSugoroku(reread)).toEqual(questionsForSugoroku(run));
  expect(upgradeSugorokuDeck(upgraded)).toBe(upgraded);
  // The answer to the new question is recorded for the new theme.
  const q = currentSugorokuQuestion(run)!, key = boardStudySession(run) + ':' + solved;
  const answered = commitStudy(upgraded, id, key, boardStudySession(run), q, true, true, run.study!.level, run.study!.fixed);
  expect(answered.learningEngineV1!.recent.at(-1)).toBe(key);
  expect(answered.learningEngineV1!.skills[q.kind].lastOutcome).toBe('independent');
});

it('答えた直後の旧盤と、壊れた引き継ぎ記録でも進行を失わない', () => {
  const s = oldRide(6, 'riku');
  const pending = {...s, sugoroku: {...s.sugoroku!, pending: {index: s.sugoroku!.board.solved, slotId: 'rescue' as const, first: true, charge: 2 as const}}};
  expect(upgradeSugorokuDeck(pending)).toBe(pending);
  expect(upgradeSugorokuDeck({...newPilotSave('riku')}).sugoroku).toBeUndefined();
  const run = upgradeSugorokuDeck(s).sugoroku!;
  for (const carried of [['nope'], Array(40).fill('dots'), 'dots', null])
    expect(readSugorokuRun(JSON.parse(JSON.stringify({...run, carried})))).toMatchObject({spatialVersion: 8, board: run.board, earned: run.earned});
});

it.each([1, 2, 3, 4] as const)('同じジャンルがまた来ても、前回・前々回と同じ問題は出さない（Lv%i）', level => {
  const save: Save = {...newPilotSave('riku'), learningEngineV1: engine(level)};
  let state = save;
  const last: Record<string, string[]> = {}, repeats: string[] = [];
  for (let i = 0; i < 26; i++) {
    tour(state, {...lap(state, i, true), learningVersion: 1}, x => {
      const run = x.sugoroku!, q = currentSugorokuQuestion(run)!, fact = learningFact(q), before = (last[q.kind] ??= []);
      if (before.slice(-2).includes(fact)) repeats.push(q.kind + '@' + i + ':' + fact);
      before.push(fact);
      const session = boardStudySession(run);
      state = commitStudy({...x, sugoroku: undefined}, 'riku', session + ':' + run.board.solved, session, q, true, true, level, true);
    }, () => state);
  }
  expect(repeats).toEqual([]);
});

it.each(['ao','riku'] as const)('当てずっぽうが続けば、実際に出る問題がLv4からLv1まで下がる（%s）', id => {
  let s: Save = {...newPilotSave(id), learningEngineV1: engine(4, id)};
  const asked: number[] = [];
  for (let i = 0; i < 10; i++) {
    s = prepareBoardStudy({...s, sugoroku: {...lap(s, 0, true), learningVersion: 1}}); // departs with `complement`
    const run = s.sugoroku!, q = currentSugorokuQuestion(run)!;
    expect(q.kind).toBe('complement');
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
