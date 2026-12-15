import { dotFigures, recordDots } from '../learning/dots';
import { tangramPuzzles, recordTangram } from '../learning/tangram';
import type { DotsRecord, TangramRecord } from '../learning/brainTypes';
import { dayKey, isStage, stageForSugoroku, visit, type StageId } from './stages';
import { brainKey, brainKinds, createSugorokuDeck, isBrain, kana, starterKana, type BrainKind, type Profile } from '../learning/curriculum';
import { cards, bossCard, station, type Station } from './routes';
export { cards } from './routes';
import { drawCapsule, type CapsuleDrop, type PartStars, type SetPity } from './gacha';
import { categories, partCatalog, partKey, type Category, type Robot } from './parts';
import { awakenedSet, recommendedSet, sets, type Series } from './sets';
export { parts, type Category, type Robot } from './parts';
import { boardReducer, diceOrigin, newBoard, readBoard, type BoardState } from './sugoroku';

export type Save = Profile & {
  sugoroku?: SugorokuRun;
  sugorokuReward?: SugorokuReward;
  stagePick?: {id: StageId; day: string};
  seenStages: StageId[];
  rival?: boolean; distance: number; collected: number[]; tests: number; totalTests: number;
  quick: Record<string, { seen: number; fast: number }>;
  /** ひらめき questions answered and answered on the first try, per game. */
  brainStats: Partial<Record<BrainKind, BrainStat>>;
  sound: boolean; voice: boolean; bgmOn: boolean; seOn: boolean; bgm: number; se: number;
  playSettingsVersion: 2;
  limit: 0 | 3 | 5 | 10; day: string; stamps: number; todayRuns: number; plays: number;
  eyeBreak: boolean; featured?: Series['id']; stampDays: number; setPity: SetPity;
  energy: number; capsuleGauge: number; duplicateStreak: number;
  stars: Record<string, PartStars>; reducedFx: boolean; owned: string[]; robot: Robot; cardCount: number;
  /** ⭐ てんつなぎ per figure and 🧩 タングラム per silhouette (v6.8–6.9; old saves load empty). */
  dotsProgress: Record<string, DotsRecord>; tangramProgress: Record<string, TangramRecord>;
};
export type BrainStat = { seen: number; first: number };
type DeckProfile = Pick<Profile, 'known' | 'numbers' | 'read' | 'trace' | 'brain' | 'dotsProgress' | 'tangramProgress'>;
type BoardAnswer = { index: number; first: boolean; charge: 1 | 2 | 4; slips?: number };
export type SugorokuRun = {
  v: 1; theme: number; seed: number; atDistance: number; atPlay: number;
  profile: DeckProfile; board: BoardState; earned: number; pending?: BoardAnswer;
  diceOrigin?: number; // optional presentation only; never changes rewards, movement or questions
};
type BoardRewardResult = { fullMovie: boolean; drops: CapsuleDrop[]; ownedBefore: string[]; card: string | null };
export type SugorokuReward = BoardRewardResult & {
  v: 1; theme: number; atDistance: number; tripDistance: number;
  phase: 'theater' | 'pilot' | 'capsule'; capsuleIndex: number;
};
export const saveKey = 'mojikazu-kaiser:4';
const focuses: Profile['focus'][] = ['patrol', 'numbers', 'read', 'trace', 'brain'];
export const phase3SaveKey = 'mojikazu-kaiser:3';
export const phase2SaveKey = 'mojikazu-kaiser:2';
export const legacySaveKey = 'mojikazu-kaiser:1';
export const initialRobot: Robot = { head: 0, wing: 0, weapon: 0, shield: 0, color: 0, emblem: '★' };
const initialOwned = categories.flatMap(category => [0, 1].map(index => partKey(category, index)));
const validParts = new Set(partCatalog.map(part => part.key));

const nonnegativeInt = (n?: number) => Number.isFinite(n) ? Math.max(0, Math.floor(n!)) : 0;

export { dayKey } from './stages';
export function newSave(): Save {
  return {
    seenStages: [], distance: 0, collected: [0], tests: 0, totalTests: 0, quick: {}, brainStats: {},
    name: '', known: [...starterKana], focus: 'patrol', numbers: {}, read: {}, trace: {}, brain: {},
    sound: true, voice: true, bgmOn: true, seOn: true, bgm: 0.6, se: 0.8, playSettingsVersion: 2, limit: 0, day: dayKey(), stamps: 0, todayRuns: 0,
    eyeBreak: true, stampDays: 0, setPity: {}, plays: 0, energy: 0, capsuleGauge: 0, duplicateStreak: 0, stars: {}, reducedFx: false, owned: [...initialOwned], robot: { ...initialRobot }, cardCount: 1,
    dotsProgress: {}, tangramProgress: {},
  };
}
const clampInt = (n: unknown, max: number) => Math.min(max, nonnegativeInt(typeof n === 'number' ? n : undefined));
/** Keeps only known figures with sane numbers (an edited or corrupted save never breaks the game). */
export function cleanDots(value: unknown): Record<string, DotsRecord> {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, Partial<DotsRecord>>;
  return Object.fromEntries(dotFigures.flatMap(f => {
    const r = raw[f.id];
    if (!r || typeof r !== 'object') return [];
    return [[f.id, { assist: clampInt(r.assist, 2) as DotsRecord['assist'], rank: clampInt(r.rank, 3) as DotsRecord['rank'], plays: nonnegativeInt(r.plays) }]];
  }));
}
export function cleanTangram(value: unknown): Record<string, TangramRecord> {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, Partial<TangramRecord>>;
  return Object.fromEntries(tangramPuzzles.flatMap(p => {
    const r = raw[p.id];
    if (!r || typeof r !== 'object') return [];
    return [[p.id, { stage: clampInt(r.stage, 3) as TangramRecord['stage'], plays: nonnegativeInt(r.plays) }]];
  }));
}
export function sanitizeName(name: string) {
  return [...name.normalize('NFC')].filter(char => /^[ぁ-ゖ]$/.test(char)).slice(0, 12).join('');
}
export function withToday(save: Save, day = dayKey()): Save {
  return save.day === day ? save : { ...save, day, stagePick: undefined, stamps: 0, todayRuns: 0, tests: 0, featured: undefined };
}
export function readSave(storage: Pick<Storage, 'getItem'> = localStorage): Save {
  try {
    const current = storage.getItem(saveKey) ?? storage.getItem('mojikazu-kaiser:5') ?? storage.getItem(phase3SaveKey) ?? storage.getItem(phase2SaveKey);
    const value = JSON.parse(current ?? storage.getItem(legacySaveKey) ?? 'null') as (Partial<Omit<Save, 'playSettingsVersion'>> & { playSettingsVersion?: number }) | null;
    if (!value) return newSave();
    const defaults = newSave();
    const robot = { ...defaults.robot, ...value.robot };
    const name = sanitizeName(typeof value.name === 'string' ? value.name : '');
    const owned = [...new Set([...initialOwned, ...(Array.isArray(value.owned) ? value.owned.filter(key => validParts.has(key)) : [])])];
    for (const category of categories) {
      if (!owned.includes(partKey(category, robot[category]))) robot[category] = 0;
    }
    if (!emblems(name).includes(robot.emblem)) robot.emblem = '★';
    const collected = Array.isArray(value.collected) ? value.collected :
      Array.from({ length: Math.min(8, value.cardCount ?? 1) }, (_, i) => i);
    const form = awakenedSet(robot);
    if (form && !collected.includes(28 + sets.indexOf(form))) collected.push(28 + sets.indexOf(form));
    const { limit } = value;
    const oldMix = value.playSettingsVersion !== 2 && value.bgm === .35 && value.se === .7;
    const volume = (v: number | undefined, fallback: number) =>
      oldMix || typeof v !== 'number' || !Number.isFinite(v) ? fallback : Math.max(0, Math.min(1, v));
    return withToday({
      ...defaults, ...value, name, robot, owned,
      sugoroku: readSugorokuRun(value.sugoroku),
      sugorokuReward: readSugorokuReward(value.sugorokuReward),
      stagePick: value.stagePick?.day === dayKey() && isStage(value.stagePick.id)
        ? {day: value.stagePick.day, id: value.stagePick.id} : undefined,
      seenStages: Array.isArray(value.seenStages) ? [...new Set(value.seenStages.filter(isStage))] : [],
      playSettingsVersion: 2,
      bgmOn: value.bgmOn !== false, seOn: value.seOn !== false,
      bgm: volume(value.bgm, defaults.bgm), se: volume(value.se, defaults.se),
      limit: (value.playSettingsVersion === 1 || value.playSettingsVersion === 2) && (limit === 3 || limit === 5 || limit === 10) ? limit : 0,
      todayRuns: nonnegativeInt(value.todayRuns),
      distance: nonnegativeInt(value.distance), quick: value.quick ?? {},
      focus: focuses.includes(value.focus as Profile['focus']) ? value.focus! : defaults.focus,
      brainStats: Object.fromEntries(brainKinds.flatMap(kind => {
        const stat = value.brainStats?.[kind];
        if (!stat) return [];
        const seen = nonnegativeInt(stat.seen);
        return [[kind, { seen, first: Math.min(seen, nonnegativeInt(stat.first)) }]];
      })),
      collected, cardCount: collected.length,
      capsuleGauge: current ? nonnegativeInt(value.capsuleGauge) : nonnegativeInt(value.energy) % 8,
      eyeBreak: value.eyeBreak !== false,
      stampDays: nonnegativeInt(value.stampDays),
      setPity: Object.fromEntries(sets.map(series => [series.id, Math.min(5, nonnegativeInt(value.setPity?.[series.id]))])),
      duplicateStreak: Math.min(4, nonnegativeInt(value.duplicateStreak)),
      stars: Object.fromEntries(owned.map(key => [key, Math.max(1, Math.min(4, nonnegativeInt(value.stars?.[key]))) as PartStars])),
      known: Array.isArray(value.known) ? value.known.filter(char => kana.includes(char)) : defaults.known,
      numbers: value.numbers ?? {}, read: value.read ?? {}, trace: value.trace ?? {}, brain: value.brain ?? {},
      dotsProgress: cleanDots(value.dotsProgress), tangramProgress: cleanTangram(value.tangramProgress),
    });
  } catch {
    return newSave();
  }
}
/** Counts one answered ひらめき question (first = solved without a wrong tap). */
export function recordBrain(save: Save, kind: BrainKind, first: boolean): Save {
  const stat = save.brainStats[kind] ?? { seen: 0, first: 0 };
  return { ...save, brainStats: { ...save.brainStats, [kind]: { seen: stat.seen + 1, first: stat.first + Number(first) } } };
}
export function persist(save: Save, storage: Pick<Storage, 'setItem'> = localStorage) {
  try { storage.setItem(saveKey, JSON.stringify(save)); } catch { /* Play remains available in memory. */ }
}
export const owns = (save: Save, category: Category, index: number) =>
  save.owned.includes(partKey(category, index));
export function emblems(name: string) {
  return [...new Set(['★', ...Array.from({ length: 11 }, (_, index) => String(index)), ...name.slice(0, 1)])];
}
export function updateName(save: Save, raw: string): Save {
  const name = sanitizeName(raw);
  const emblem = emblems(name).includes(save.robot.emblem) ? save.robot.emblem : '★';
  return { ...save, name, robot: { ...save.robot, emblem } };
}

export function dailyLimitReached(save: Save, day = dayKey()) {
  const today = withToday(save, day);
  return today.limit !== 0 && today.stamps + today.tests >= today.limit;
}

export const partStars = (save: Save, category: Category, index: number) =>
  save.stars[partKey(category, index)] ?? 1;

export const equippedStars = (save: Save) =>
  Math.max(...categories.map(category => partStars(save, category, save.robot[category])));

export function tomorrowKey(now = new Date()) {
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
}

export const todaySeries = (save: Save, day = dayKey()) =>
  (day === save.day ? sets.find(series => series.id === save.featured) : undefined) ?? recommendedSet(save.owned, day);

export function collect(save: Save, ...ids: number[]): Save {
  const form = awakenedSet(save.robot);
  if (form) ids.push(28 + sets.indexOf(form));
  const collected = [...new Set([...save.collected, ...ids])];
  return { ...save, collected, cardCount: collected.length };
}

export function completeMission(previous: Save, energy: number, random = Math.random, day = dayKey(), trip?: Station) {
  const save = withToday(previous, day);
  const featured = todaySeries(save, day);
  const fullMovie = save.stamps === 0;
  const stampDays = save.stampDays + Number(fullMovie);
  const gauge = save.capsuleGauge + energy;
  const bonus = gauge >= 8;
  const firstBoss = trip?.boss && !save.collected.includes(trip.enemy);
  const kinds = [
    ...(firstBoss ? ['boss'] as const : []),
    'standard', ...(bonus ? ['standard'] as const : []),
    ...(fullMovie ? ['express'] as const : []),
    ...(fullMovie && stampDays % 7 === 0 ? ['legend'] as const : []),
  ] as const;
  const drops = [];
  let inventory = save;
  for (const kind of kinds) {
    const result = drawCapsule(inventory, random, kind, kind === 'boss' && trip ? sets[trip.line] : featured);
    inventory = { ...inventory, ...result.inventory };
    drops.push(result.drop);
  }
  const ids = trip?.enemy === 32 ? [32] : trip ? [trip.enemy, 1, 3, ...(trip.boss ? [12 + trip.line * 5] : []),
    ...(trip.line === 1 ? [5] : []), ...(trip.line === 3 ? [7] : [])] : [1, 3];
  const fresh = ids.find(id => !save.collected.includes(id));
  inventory = collect(inventory, ...ids);
  return {
    save: { ...inventory, featured: featured.id, energy: save.energy + energy,
      capsuleGauge: gauge - (bonus ? 8 : 0), distance: save.distance + Number(trip?.distance === save.distance),
      plays: save.plays + 1, stamps: save.stamps + 1, todayRuns: save.todayRuns + Number(!!trip), stampDays },
    fullMovie, drops, ownedBefore: save.owned,
    card: fresh === undefined ? null : cards[fresh][1],
  };
}

function copyLevels(input: unknown): Record<string, number> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  return Object.fromEntries(Object.entries(input)
    .filter(([key, value]) => /^(?:[ぁ-ゖ]|\d{1,2}|to10-[1-9]|(?:shape|pattern|compare|order|odd|memory|maze):[123]|(?:dots|tangram):[1234])$/.test(key)
      && typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2));
}
function boardProfile(value: unknown): DeckProfile {
  const data = value && typeof value === 'object' ? value as Partial<DeckProfile> : {};
  return {
    known: Array.isArray(data.known) ? [...new Set(data.known.filter(ch => kana.includes(ch)))].slice(0, kana.length) : [...starterKana],
    numbers: copyLevels(data.numbers), read: copyLevels(data.read), trace: copyLevels(data.trace), brain: copyLevels(data.brain),
    dotsProgress: cleanDots(data.dotsProgress), tangramProgress: cleanTangram(data.tangramProgress),
  };
}
function boardTheme(n: unknown): number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 4 ? n : 0;
}
export function readSugorokuRun(value: unknown): SugorokuRun | undefined {
  if (!value || typeof value !== 'object') return;
  const s = value as Partial<SugorokuRun>;
  const board = readBoard(s.board);
  if (s.v !== 1 || !board || typeof s.seed !== 'number' || !Number.isInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff) return;
  const a = s.pending;
  const pending = board.phase === 'question' && a && a.index === board.solved && typeof a.first === 'boolean' &&
    (a.charge === 1 || a.charge === 2 || a.charge === 4) ? { index: a.index, first: a.first, charge: a.charge, slips: nonnegativeInt(a.slips) } : undefined;
  const origin = diceOrigin(s.diceOrigin, board);
  return { v:1, theme:boardTheme(s.theme), seed:s.seed, atDistance:nonnegativeInt(s.atDistance),
    atPlay:nonnegativeInt(s.atPlay), profile:boardProfile(s.profile), board, earned:Math.min(board.v===1?40:4*board.solved, nonnegativeInt(s.earned)), pending,
    ...(origin === undefined ? {} : { diceOrigin:origin }) };
}
function readSugorokuReward(value: unknown): SugorokuReward | undefined {
  if (!value || typeof value !== 'object') return;
  const r = value as Partial<SugorokuReward>;
  if (r.v !== 1 || !Array.isArray(r.drops) || !r.drops.length || !['theater','pilot','capsule'].includes(r.phase ?? '')) return;
  const drops = r.drops.slice(0, 5).flatMap(raw => {
    const p = raw && partCatalog.find(q => q.key === raw.key);
    if (!p) return [];
    const bonusColor = raw.bonusColor && partCatalog.find(q => q.key === raw.bonusColor?.key && q.category === 'color');
    const kind = (['standard','boss','express','legend'] as const).find(x => raw.kind === x) ?? 'standard';
    const rarity = kind === 'legend' ? 'rainbow' : kind === 'express' && (raw.rarity === 'gold' || raw.rarity === 'rainbow') ? raw.rarity : p.rarity;
    return [{ ...p, kind, rarity, bonusColor, stars:Math.max(1, Math.min(4,nonnegativeInt(raw.stars))) as PartStars, isNew:raw.isNew === true, upgraded:raw.upgraded === true }];
  });
  if (!drops.length) return;
  return { v:1, theme:boardTheme(r.theme), atDistance:nonnegativeInt(r.atDistance), tripDistance:nonnegativeInt(r.tripDistance),
    phase:r.phase!, capsuleIndex:Math.min(drops.length-1,nonnegativeInt(r.capsuleIndex)), fullMovie:r.fullMovie === true, drops,
    ownedBefore:Array.isArray(r.ownedBefore) ? r.ownedBefore.filter(key => validParts.has(key)) : [],
    card:typeof r.card === 'string' && cards.some(c => c[1] === r.card) ? r.card : null };
}
export function makeSugorokuRun(save: Save, random = Math.random): SugorokuRun {
  return { v:1, theme:1, seed:Math.floor(random()*0x100000000) >>> 0,
    atPlay:save.plays, atDistance:save.distance, profile:boardProfile(save), board:newBoard(), earned:0 };
}
export function questionsForSugoroku(run: SugorokuRun) {
  let s = run.seed >>> 0;
  const rng = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  return createSugorokuDeck({ ...run.profile, name:'', focus:'patrol' }, run.atPlay, rng, station(run.atDistance).line,run.board.v);
}
/** Advances the question and learning statistics in a single saved transition. */
export function commitSugorokuAnswer(save: Save): Save {
  const run = save.sugoroku;
  if (!run || !run.pending) return save;
  const a = run.pending;
  const board = boardReducer(run.board, { type:'solve', index:a.index });
  if (board === run.board) return { ...save, sugoroku:{ ...run, pending:undefined } };
  const question = questionsForSugoroku(run)[a.index];
  let next = { ...withToday(save) };
  if (isBrain(question)) {
    const key = brainKey(question);
    if (question.kind === 'dots') next.dotsProgress = recordDots(next.dotsProgress, question.figure, question.assist, a.slips ?? 0);
    if (question.kind === 'tangram') next.tangramProgress = recordTangram(next.tangramProgress, question.puzzle, question.guide, a.slips ?? 0);
    const mastery = next.brain[key] ?? 0;
    next = recordBrain({ ...next, brain:{ ...next.brain, [key]:Math.min(2, mastery + Number(a.first || !mastery)) } }, question.kind, a.first);
  } else if (question.kind !== 'word') {
    const field = question.kind === 'trace' ? 'trace' : typeof question.value === 'number' ? 'numbers' : 'read';
    const key = question.kind === 'complement' ? 'to10-' + question.value : String(question.value);
    const map = next[field], mastery = map[key] ?? 0;
    next = { ...next, [field]:{ ...map, [key]:Math.min(2, mastery + Number(a.first || !mastery)) } };
    if ((question.kind === 'count' || question.kind === 'pods') && question.value > 0) {
      const q = next.quick[key] ?? { seen:0, fast:0 };
      next = { ...next, quick:{ ...next.quick, [key]:{ seen:q.seen+1, fast:q.fast+Number(a.charge===4) } } };
    }
  }
  return { ...next, sugoroku:{ ...run, board, earned:Math.min(board.v===1?40:4*board.solved,run.earned+a.charge), pending:undefined,
    diceOrigin:diceOrigin(run.diceOrigin,board) } };
}
/** Award once to the true long-route station, never to the optional visual boss. */
export function completeSugoroku(save: Save, random = Math.random, day = dayKey()): Save {
  const run = save.sugoroku;
  if (!run || run.board.phase !== 'complete' || save.sugorokuReward || dailyLimitReached(save, day)) return save;
  // Only a reachable post-boss state is eligible, including the variable
  // question count and the five platform extensions. Never reward a crossing.
  if (!readBoard(run.board)) return save;
  const trip = station(save.distance);
  const arena = stageForSugoroku(run.theme, run.atDistance);
  // A long route has a variable number of questions. Neither more rolls nor
  // faster answers can buy a better completion reward; the branch still counts.
  const base = run.board.v===1 ? Math.ceil(run.earned/3) : 5;
  const { save: next, ...reward } = completeMission(visit(save, arena),
    Math.min(8, base + run.board.energy + run.board.shards), random, day, trip);
  return { ...next, sugoroku:undefined, sugorokuReward:{ ...reward, v:1, theme:run.theme,
    atDistance:run.atDistance, tripDistance:trip.distance, phase:'theater', capsuleIndex:0 } };
}
export function visualSugorokuBoss(reward: SugorokuReward): Station {
  const original = station(reward.tripDistance);
  return original.boss ? original : { ...original, boss:true, enemy:bossCard(original.line, false) };
}
