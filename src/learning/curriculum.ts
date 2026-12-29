import { strokes } from './strokes';
import { createShape } from './shapes';
import { BOARD_SLOT_IDS, type BoardSlotId } from '../game/sugoroku';
import { foundationLines, lines, numberNames, sugorokuLines } from '../audio/lines';
import { progressLevel, type ProgressSettings } from '../game/progressSettings';
import type { Base, DotsRecord, LevelMap, Lv4, TangramRecord } from './brainTypes';
import { brainGames, brainKinds, brainLevel, brainProgressTheme, createForcedBrain, isBrainKind, labMix, patrolLevelCap, pickBrain, slowKinds, scanMix, type BrainKind, type BrainQuestion } from './brain';
import { cognitiveGames, type CognitiveDeck, type CognitiveQuestion } from './cognitive';
import { createBridgeQuestion, createCameraQuestion, createCargoQuestion, createTurntableQuestion, type SpatialQuestion } from './spatial';
import { createShareQuestion, type ShareQuestion } from './share';
import { createGridMapQuestion, type GridMapQuestion } from './gridMap';
import { createStoryQuestion, type StoryQuestion } from './story';
import { createBalanceQuestion, type BalanceQuestion } from './balance';
import { createFoldQuestion, type FoldQuestion } from './fold';
import type { LearningEngineV1 } from './learningEngine';
import { createCompose } from './compose';
export { numberNames };
export { brainKey, brainKinds, isBrain, type BrainKind, type BrainQuestion } from './brain';
export type { LevelMap } from './brainTypes';

export const kana = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'];
export const voiced = [...'がばだびずぱごど'];
export const digits = ['0','1','2','3','4','5','6','7','8','9','10'];
export const starterKana = [...'あいうえおかきくけこさしすせそたちつてと'];
export const ranks = [
  [...'しつくへてひそろ', '1','7'],
  [...'こいりうけとにらちさき', '4','2','3','5'],
  [...'たよはほまもせやゆわれねんえおかな', '6','9','0','10'],
  [...'あめぬむみすふるをの', '8'],
];
// Words for 🚄 ことば: things a four-year-old names from the picture alone (no abstract
// words, no picture used twice). 2 letters on the first lines, 3 and 4 later.
export const vocabulary = [
  ['ほし','⭐'],['つき','🌙'],['うみ','🌊'],['やま','⛰️'],['いし','🪨'],['くも','☁️'],['そら','🌤️'],['あめ','☔'],
  ['いぬ','🐶'],['ねこ','🐱'],['くま','🐻'],['とり','🐦'],['ふね','🚢'],['はな','🌷'],['すし','🍣'],
  ['いか','🦑'],['かさ','☂️'],['うし','🐮'],['かめ','🐢'],['あし','🦶'],['えき','🚉'],
  ['つばさ','🪽'],['かぶと','🪲'],['さかな','🐟'],['りんご','🍎'],['うさぎ','🐰'],['たまご','🥚'],['いちご','🍓'],['くるま','🚗'],
  ['かいざー','🤖'],['ろけっと','🚀'],['ひこうき','✈️'],['らいおん','🦁'],['おにぎり','🍙'],
] as const;

// よむ: one concrete picture per letter, every picture different (v6.7).
const pictures: Record<string, [string, string]> = {
  あ:['🐜','あり'],い:['🪨','いし'],う:['🌊','うみ'],え:['🚉','えき'],お:['👹','おに'],
  か:['🦀','かに'],き:['🌳','き'],く:['🐻','くま'],け:['🍰','けーき'],こ:['🐨','こあら'],
  さ:['🐟','さかな'],し:['🦌','しか'],す:['🍣','すし'],せ:['🧼','せっけん'],そ:['🌤️','そら'],
  た:['🐙','たこ'],ち:['🌏','ちきゅう'],つ:['🪽','つばさ'],て:['✋','て'],と:['🐦','とり'],
  な:['🍆','なす'],に:['🥕','にんじん'],ぬ:['🧸','ぬいぐるみ'],ね:['🐱','ねこ'],の:['📒','のーと'],
  は:['🌷','はな'],ひ:['🐤','ひよこ'],ふ:['🚢','ふね'],へ:['🚁','へり'],ほ:['⭐','ほし'],
  ま:['🪟','まど'],み:['💧','みず'],む:['🐛','むし'],め:['👀','め'],も:['🍑','もも'],
  や:['⛰️','やま'],ゆ:['⛄','ゆき'],よ:['🌃','よる'],ら:['🦁','らいおん'],り:['🍎','りんご'],
  る:['🔍','るーぺ'],れ:['🍋','れもん'],ろ:['🚀','ろけっと'],わ:['🐊','わに'],
  を:['🎈','ふうせんを もつ'],ん:['🍞','ぱん'],
  ご:['🍚','ごはん'],ど:['🍩','どーなつ'],が:['🏫','がっこう'],ば:['🚌','ばす'],だ:['🍡','だんご'],び:['🍾','びん'],ず:['📖','ずかん'],ぱ:['🐼','ぱんだ'],
};
export const picture = (char: string) => pictures[char] ?? ['✨', char];

/** 'brain' is the ひらめき おまかせ, 'scan' the 📡 スキャン menu (くらべる・なんばんめ・なかまはずれ). */
export type Mode = 'patrol' | 'numbers' | 'letters' | 'read' | 'word' | 'trace' | 'brain' | 'scan' | BrainKind;
type TraditionalQuestion =
  | BrainQuestion
  | (Base & { constellation?: boolean; kind: 'count' | 'pods' | 'load'; value: number; options: number[]; skin: 'belt' | 'bit' | 'train' })
  | (Base & { kind: 'complement'; value: number; options: number[] })
  | (Base & { kind: 'teens'; value: number; options: number[]; smallStepV133?: true; missingOnes?: true })
  | (Base & { kind: 'read'; value: string; options: string[]; support: boolean })
  | (Base & { kind: 'word'; value: string; icon: string; options: string[] })
  | (Base & { kind: 'trace'; value: string });
export type Question = TraditionalQuestion | CognitiveQuestion | SpatialQuestion | ShareQuestion | GridMapQuestion | StoryQuestion | BalanceQuestion | FoldQuestion;

export type Profile = {
  name: string; known: string[]; focus: 'patrol' | 'numbers' | 'read' | 'trace' | 'brain';
  numbers: LevelMap; read: LevelMap; trace: LevelMap;
  /** ひらめき mastery, `${kind}:${level}` → 0..2. Kept apart from numbers/read. */
  brain: LevelMap;
  /** ⭐ per figure (assist and best rank) and 🧩 per silhouette (guide stage), v6.8–6.9. */
  numeralDots?: boolean;
  traceNamePriority?: boolean;
  legacyCompose?: boolean;
  smallStepV133?: boolean;
  dotsProgress?: Record<string, DotsRecord>;
  tangramProgress?: Record<string, TangramRecord>;
  /** Parent selection; distinct from everything the child has earned. */
  progressSettings?: ProgressSettings;
};

export const frame = (n: number): [number, number] => [Math.min(n, 5), Math.max(n - 5, 0)];
export const numberFeedback = lines.numberFeedback;
export const connectCar = (word: string, position: number, char: string) =>
  word[position] === char ? position + 1 : position;

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function availableRank(trace: LevelMap) {
  const cleared = (rank: string[]) => rank.filter(char => (trace[char] ?? 0) > 0).length;
  let rank = 0;
  while (rank < ranks.length - 1 && cleared(ranks[rank]) >= 4) rank++;
  return rank;
}

const range = (start:number,end:number) => Array.from({length:end-start+1},(_,i)=>i+start);
const numericKind = (kind:TraditionalQuestion['kind']) =>
  kind==='count' || kind==='pods' || kind==='load' || kind==='teens' || kind==='complement';
const numberPools:Record<Lv4,readonly number[]> = {
  1:[1,2,3,4], 2:[1,2,3,4,5,6], 3:[0,5,6,7,8,9,10], 4:[7,8,9,10],
};
const complementPools:Record<Lv4,readonly number[]> = {
  1:[1,2,3,4], 2:range(1,6), 3:range(2,8), 4:range(3,7),
};
const teensPools:Record<Lv4,readonly number[]> = {
  1:[11,12,13,14], 2:range(11,16), 3:range(13,19), 4:range(15,20),
};
const smallStepTeensPools:Record<Lv4,readonly number[]> = {
  1:range(11,14), 2:range(11,15), 3:range(13,19), 4:range(15,20),
};
const closeKana:Readonly<Record<string,string>> = {が:'か',ば:'は',だ:'た',び:'ひ',ず:'す',ぱ:'は',ご:'こ',ど:'と'};

export function createMission(mode: Mode, profile: Profile, plays: number, rng = Math.random, line = 0, boss = false, requested?: readonly TraditionalQuestion['kind'][], legacy=false): TraditionalQuestion[] {
  const brain = profile.brain ?? {};
  const numberLevel=progressLevel(profile.progressSettings,'numbers');
  const letterLevel=progressLevel(profile.progressSettings,'letters');
  // Every patrol carries one ひらめき question in the last slot (and the boss scan as the fifth).
  // ひらめき中心 adds a second game: [かず, もじ, ひらめき, ひらめき].
  const spark: BrainKind = mode === 'patrol' ? pickBrain(brain, plays, rng) : 'shape';
  const spark2: BrainKind = mode === 'patrol' && profile.focus === 'brain' ? pickBrain(brain, plays + 1, rng, [spark]) : 'pattern';
  // 運筆: now and then the pen slot is a ⭐ てんつなぎ (straight strokes from dot to dot) instead of a letter.
  const pen = (turn: boolean): TraditionalQuestion['kind'] => mode === 'patrol' && turn && spark !== 'dots' ? 'dots' : 'trace';
  const plans: Record<Mode, TraditionalQuestion['kind'][]> = {
    patrol: profile.focus === 'numbers' ? ['count','load','read',spark]
      : profile.focus === 'read' ? ['count','read','word',spark]
      : profile.focus === 'trace' ? ['count','trace',pen(plays % 2 === 1),spark]
      : profile.focus === 'brain' ? ['count', plays % 2 ? 'trace' : 'read', spark, spark2]
      : plays % 2 ? ['count', plays % 4 === 1 ? 'pods' : 'load', 'read', spark] : ['count', 'read', pen(plays % 4 === 2), spark],
    numbers: ['count','pods','load',plays % 2 ? 'pods' : 'count'],
    letters: ['read','word','trace',plays % 2 ? 'word' : 'read'],
    read: ['read','read','read','read'],
    word: ['word','word','word','word'],
    trace: ['trace','trace','trace','trace'],
    brain: labMix(plays, rng),
    scan: scanMix(plays, rng),
    ...Object.fromEntries(brainKinds.map(kind => [kind, [kind, kind, kind, kind]])) as Record<BrainKind, BrainKind[]>,
  };
  const kinds = [...(requested ?? plans[mode])];
  if (!requested && line === 2 && mode === 'patrol' && profile.focus === 'patrol') {
    kinds[1] = plays % 3 === 2 ? 'load' : 'word';
  }
  if(!requested && numberLevel===4) {
    const indices=kinds.flatMap((kind,i)=>numericKind(kind) ? [i] : []);
    if(indices.length) kinds[indices[0]]=indices.length===1 && plays%2===1 ? 'teens' : 'complement';
    if(indices.length>1) kinds[indices[1]]='teens';
  }
  if (!requested && numberLevel===undefined && line === 3 && mode === 'patrol' && profile.focus === 'brain') kinds[0] = plays % 2 ? 'teens' : 'complement';
  else if (!requested && numberLevel===undefined && line === 3 && (mode === 'patrol' || mode === 'numbers')) {
    kinds[0] = 'complement';
    kinds[1] = 'teens';
    if (mode === 'patrol' && profile.focus === 'patrol') kinds[2] = plays % 3 ? 'word' : 'read';
  }
  // A patrol always keeps one letter question: the ⭐ pen slot gives way when a route took the other letter slot.
  const penAt = kinds.findIndex((kind, i) => mode === 'patrol' && i < 3 && kind === 'dots');
  if (penAt >= 0 && !kinds.some(kind => kind === 'read' || kind === 'word' || kind === 'trace')) kinds[penAt] = 'trace';
  // Any of the four may open a station patrol, not the counting question every time.
  if (!requested && mode === 'patrol') kinds.push(...kinds.splice(0, plays % kinds.length));
  const bossScan = boss && mode === 'patrol';
  if (boss) kinds.push(bossScan ? pickBrain(brain, plays + 1, rng, kinds.filter(isBrainKind)) : line === 2 ? 'word' : 'count');
  const used = new Set<string>();
  const nameKana = [...new Set(profile.name)];
  const known = new Set(profile.known);
  const pick = <T extends string | number>(pool: readonly T[], score: (value: T) => number): T => {
    const values = shuffle(pool, rng).sort((a, b) =>
      (score(b) - 40 * Number(used.has(String(b)))) -
      (score(a) - 40 * Number(used.has(String(a)))));
    const value = values[0];
    used.add(String(value));
    return value;
  };
  const brainUsed = new Set<string>();
  const ctx = { known: profile.known, dotsProgress: profile.dotsProgress, tangramProgress: profile.tangramProgress, numeralDots: profile.numeralDots, legacy };
  return kinds.map((kind, index): TraditionalQuestion => {
    if (isBrainKind(kind)) {
      const game = brainGames[kind];
      // ⭐ and 🧩 on their own menu climb Lv1 → Lv4 in one mission; a patrol keeps them at Lv1–2.
      const forced = progressLevel(profile.progressSettings,brainProgressTheme(kind));
      const ladder = mode === kind && game.levels === 4;
      const level = forced ?? (ladder ? Math.min(4, index + 1) as Lv4
        : Math.min(brainLevel(kind, brain, line, rng), (mode === 'patrol' && patrolLevelCap[kind]) || 4) as Lv4);
      const question = forced===undefined ? game.create(level,rng,brainUsed,ctx) : createForcedBrain(kind,forced,rng,brainUsed,ctx,legacy);
      brainUsed.add(game.signature(question));
      // 🌀 めいろ: the tap rings get quieter once this level has been cleared without a dead end.
      if (question.kind === 'maze') question.rings ??= (brain[`maze:${question.level}`] ?? 0) >= 1 ? 'soft' : 'bright';
      return bossScan && index === 4 ? { ...question, voice: lines.bossScan(question.voice) } : question;
    }
    if (kind === 'complement' || kind === 'teens') {
      const ten = kind === 'complement';
      if (!ten && profile.smallStepV133) {
        const level=numberLevel??1;
        const pool=smallStepTeensPools[level];
        const weighted=level===3?[...pool,16,17,18,19]:pool;
        const value=pick(weighted,n=>2-(profile.numbers[n]??0));
        const answers=level===4?range(5,10):pool;
        const answer=level===4?value-10:value;
        const options=shuffle([answer,...shuffle(answers.filter(n=>n!==answer),rng).slice(0,2)],rng);
        const prompt=level===4?'10 を とったら いくつ？':'10 と バラで いくつ？';
        return {kind,value,options,prompt,voice:level===4?foundationLines.hidden:prompt,
          adaptiveLevel:level,smallStepV133:true,...(level===4?{missingOnes:true as const}:{})};
      }
      const pool = numberLevel===undefined ? Array.from({ length: ten ? 9 : 10 }, (_, i) => i + (ten ? 1 : 11))
        : (ten ? complementPools : teensPools)[numberLevel];
      const value = pick(pool, n => 2 - (profile.numbers[ten ? 'to10-' + n : n] ?? 0));
      const options = shuffle([value, ...shuffle(pool.filter(n => n !== value), rng).slice(0, 2)], rng);
      const prompt = ten ? lines.complement(10 - value) : '10 と バラで いくつ？';
      return { kind, value, options, prompt, voice: prompt };
    }
    if (kind === 'count' || kind === 'pods' || kind === 'load') {
      const basics = [1,2,3,4,5];
      const advanced = [6,7,8,9,10];
      const review = numberLevel===undefined && index > 0 && basics.some(n => (profile.numbers[n] ?? 0) < 2) && rng() < .35;
      const pool = numberLevel!==undefined ? numberPools[numberLevel].filter(n=>kind!=='load' || n>0)
        : line === 0 ? (!plays && !index ? basics.slice(0,4) : basics)
        : line === 1 ? (review ? basics : advanced) : [0, ...basics, ...advanced];
      const value = pick(pool, n => 2 - (profile.numbers[n] ?? 0) + Number(numberLevel===undefined && line === 2 && n === 0 && !profile.numbers[0]));
      const options = shuffle([value, ...shuffle(pool.filter(n => n !== value), rng).slice(0, 2)], rng);
      const prompt = kind === 'count' ? 'ひかる コアは いくつ？'
        : kind === 'pods' ? lines.pods(value) : lines.load(value);
      return { kind, value, options, prompt, constellation: (numberLevel===undefined ? line===2 : numberLevel>=3) && kind === 'count', skin: (['belt','bit','train'] as const)[plays % 3],
        voice: kind === 'count' ? prompt : lines.counted(value, prompt) };
    }
    if (kind === 'read') {
      const preferred = line === 0 ? [...known] : line === 1 ? kana.filter(ch => !known.has(ch)) : voiced;
      const review = letterLevel===undefined && line > 0 && rng() < .25;
      const pool = letterLevel===undefined ? [...new Set([...(review || !preferred.length ? kana : preferred), ...nameKana])]
        : letterLevel===1 ? starterKana : letterLevel===2 ? kana : letterLevel===3 ? [...kana.slice(starterKana.length),...voiced] : voiced;
      const value = pick(pool, char => (nameKana.includes(char) && (line === 0 || review) && (plays === 0 || (profile.read[char] ?? 0) < 2) ? 6 : 0) + 3 -
        (profile.read[char] ?? (known.has(char) ? 1 : 0)) * 2);
      const support = letterLevel!==undefined ? letterLevel<=2 : (profile.read[value] ?? 0) < 2;
      const near = letterLevel===4 && closeKana[value] ? [closeKana[value]] : [];
      const alternatives=letterLevel===undefined ? [...new Set([...pool,...kana])] : pool;
      const options = shuffle([value,...near,...shuffle(alternatives.filter(ch=>ch!==value && !near.includes(ch)),rng)
        .slice(0,(support && letterLevel!==2 ? 2 : 3)-near.length)],rng);
      const [, clue] = picture(value);
      return { kind, value, options, support, prompt: support ? `「${value}」を つかまえよう！` : 'きこえた もじを つかまえよう！',
        voice: lines.read(value, clue) };
    }
    if (kind === 'word') {
      const length=letterLevel===undefined ? (line>=2 ? line+1 : 2) : Math.max(2,letterLevel);
      const words = vocabulary.map(([word]) => word).filter(word => word.length === length);
      const value = pick(words, word =>
        [...word].filter(char => known.has(char) || profile.read[char] > 0).length / word.length
        - (plays < 3 && word.length > 3 ? 2 : 0));
      const icon = vocabulary.find(([word]) => word === value)![1];
      const extra=letterLevel===1 ? 0 : letterLevel===4 ? Math.min(2,5-new Set(value).size) : 1;
      const options = shuffle([...new Set([...value, ...shuffle(kana.filter(ch => !value.includes(ch)), rng).slice(0, extra)])], rng);
      return { kind, value, icon, options, prompt: `「${value}」を れんけつ！`, voice: lines.word(value) };
    }
    const rank = letterLevel===undefined ? line : letterLevel-1;
    const pool = letterLevel===undefined
      ? [...new Set([...(rank > 0 && rng() < .25 ? ranks.slice(0, rank).flat() : ranks[rank]), ...(line === 3 ? digits : []), ...nameKana.filter(char => strokes[char])])]
      : ranks[rank].filter(char=>kana.includes(char));
    const value = pick(pool, char => (profile.traceNamePriority!==false && line === 0 && nameKana.includes(char) && (profile.trace[char] ?? 0) < 2 ? 8 : 0) + (known.has(char) ? 1 : 0)
      + (rank === 3 ? 0 : ranks.findIndex(group => group.includes(char))) - 2 * (profile.trace[char] ?? 0));
    const prompt = lines.trace(value);
    return { kind: 'trace', value, prompt, voice: prompt };
  });
}

/** The old board keeps its original ten prompts and RNG sequence. A v2
 * run consumes an 8–11 question prefix; slots 6 and 7 can be end-of-route
 * warmups, so both are short choices rather than timed or tracing games. */
export function createSugorokuDeck(profile: Profile, plays: number, rng: () => number, line: number, version:1|2=1,
  cognitive?:CognitiveDeck): Question[] {
  const picks: BrainKind[] = [];
  let slow = 0;
  for (let i = 0; i < 4; i++) {
    const excludes = slow >= (version===1 ? 2 : 1) ? [...picks, ...slowKinds] : picks;
    const kind = pickBrain(profile.brain, plays + i * 2, rng, excludes);
    picks.push(kind);
    if (slowKinds.includes(kind)) slow++;
  }
  const slots:TraditionalQuestion['kind'][] = version===1
    ? ['count', 'read', picks[0], 'pods', 'word', picks[1], 'load', picks[2], 'read', picks[3]]
    : ['count', 'read', picks[0], 'load', picks[1], 'pods', 'read', picks[2], 'word', picks[3], 'count'];
  const fixedProfile=profile.progressSettings ? {...profile,progressSettings:undefined} : profile;
  const legacy=createMission('patrol', fixedProfile, plays, rng, line, false, slots, true);
  // Snapshot the exact old RNG sequence first. An in-progress pre-v7.6
  // session has no marker and always gets its original questions verbatim.
  if(version!==2 || cognitive?.v!==1) return legacy;
  const mixed:Question[]=[...legacy];
  const short=[2,4,7,9].filter((_,i)=>!slowKinds.includes(picks[i]));
  mixed[short[0]]=cognitiveGames.compose.create(cognitive.compose,rng);
  if(cognitive.voice) mixed[short[1]]=cognitiveGames.mora.create(cognitive.mora,rng);
  return mixed;
}

/** Board v3 names questions by station, never by the number previously answered.
 * The three detour platforms can all be bypassed. Each slot has a private RNG
 * stream so muting the phonology station cannot change any later question. */
export type BoardV3Deck = Record<BoardSlotId, Question>;

function boardRng(rng:()=>number) {
  let state=(Math.floor(rng()*0x100000000)>>>0)^0x6d2b79f5;
  return () => {
    state=(state+0x6d2b79f5)|0;
    let t=Math.imul(state^(state>>>15),1|state);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/0x100000000;
  };
}

/** Picture plus a visible model kana; never an ear-only question with the
 * audio removed. It is a complete, single-selection exercise. */
export function boardV3SilentSwitch(profile:Profile,plays:number,rng:()=>number,line:number):Question {
  const read=createMission('patrol',profile,plays,rng,line,false,['read'])[0];
  return read.kind==='read' ? {...read,support:true,prompt:`「${read.value}」を つかまえよう！`} : read;
}

type BoardSpatialKind = 'bridge'|'camera'|'turntable'|'cargo';
type BoardStationKind = BoardSpatialKind|'share'|'gridMap'|'story'|'balance'|'fold';
export type BoardSpatialLevels = Readonly<Partial<Record<BoardStationKind,Lv4>>>;
export type BoardSpatialVersion = 1|2|3|4|5|6|7|8|9;
type FlexibleStation = 'power'|'rescue'|'outfit';
const expandedPairs = [
  ['power','rescue'], ['power','rescue'], ['power','outfit'], ['rescue','outfit'],
] as const satisfies readonly (readonly [FlexibleStation,FlexibleStation])[];

export function createBoardV3Deck(profile:Profile,plays:number,rng:()=>number,line:number,cognitive?:CognitiveDeck,
  spatialVersion:BoardSpatialVersion|boolean=false,spatialAuto?:BoardSpatialLevels,legacyRescue=true,done:BoardKinds={},
  scheduled?:Record<BoardSlotId,SlotKind>):BoardV3Deck {
  // `true` is the old in-process API for the v7.9 policy (marker 1).
  // Keep older policies' private streams and draws verbatim.
  if(spatialVersion===7 || spatialVersion===8 || spatialVersion===9) {
    const voice=cognitive?.voice===true;
    return createRotatingDeck(scheduled ?? (spatialVersion===7 ? rotatingKindsV7(plays,voice) : rotatingKinds(plays,voice,done)),
      profile,plays,rng,line,cognitive,spatialAuto,spatialVersion!==9);
  }
  const policy=spatialVersion===true ? 1 : spatialVersion===false ? 0 : spatialVersion;
  const spatialEnabled=policy>=1 && policy<=6;
  const random = Object.fromEntries(BOARD_SLOT_IDS.map(id=>[id,boardRng(rng)])) as Record<BoardSlotId,()=>number>;
  // This independent stream can change the modern flexible stations without
  // shifting questions, alternatives or rewards in any other slot.
  const flexible=spatialEnabled ? boardRng(rng) : undefined;
  const powerRoll=flexible?.() ?? 1, rescueRoll=flexible?.() ?? 0, scanRoll=flexible?.() ?? 0;
  const explicitly=(kind:'tangram'|'letters'|'shape'|'scan')=>
    typeof profile.progressSettings?.perTheme?.[kind]==='number';
  const theme=Math.max(0,Math.min(3,Math.trunc(line)||0));
  const solo=(slot:BoardSlotId,kind:TraditionalQuestion['kind'])=>
    createMission('patrol',profile,plays,random[slot],theme,false,[kind],true)[0];
  const brain=profile.brain ?? {};
  const ctx={known:profile.known,dotsProgress:profile.dotsProgress,tangramProgress:profile.tangramProgress,legacy:true};
  const useBrain=(kind:BrainKind,slot:BoardSlotId,cap:Lv4,avoid:ReadonlySet<string>=new Set())=>{
    const forced=progressLevel(profile.progressSettings,brainProgressTheme(kind));
    return forced===undefined
      ? brainGames[kind].create(Math.min(cap,brainLevel(kind,brain,theme,random[slot])) as Lv4,random[slot],avoid,ctx)
      : createForcedBrain(kind,forced,random[slot],avoid,ctx,true);
  };
  const composeLevel=progressLevel(profile.progressSettings,'compose');
  const moraLevel=progressLevel(profile.progressSettings,'mora');
  const stationLevel=(kind:BoardStationKind)=>progressLevel(profile.progressSettings,kind) ?? spatialAuto?.[kind] ?? 1;
  const expansion:Partial<Record<FlexibleStation|'detour-second',Question>>={};
  if(policy>=2 && flexible) {
    // Two required, non-boss gates always cover the new themes, even when
    // a run skips all detours. The frequent early/later pair gives room
    // between modalities; occasionally leave a different legacy task intact.
    const [a,b]=expandedPairs[Math.floor(flexible()*expandedPairs.length)];
    const [turntable,cargo]=flexible()<.5 ? [a,b] : [b,a];
    const seed=(slot:FlexibleStation)=>Math.floor(random[slot]()*0x100000000)>>>0;
    expansion[turntable]=createTurntableQuestion(stationLevel('turntable'),seed(turntable));
    expansion[cargo]=createCargoQuestion(stationLevel('cargo'),seed(cargo));
    if(policy>=3) {
      // Share is playable on an existing required gate without requiring a
      // lucky detour. Keep rescue after hands-on bridge work short whenever
      // it is still free, and leave some runs' tracing/dots intact.
      const spare=(['power','outfit'] as const).find(slot=>!expansion[slot]);
      if(spare && flexible()<2/3)
        expansion[spare]=createShareQuestion(stationLevel('share'),random[spare]);
    }
    if(policy>=4) {
      // Only fill the remaining required gate after preserving Share's draw.
      // Avoid power: without a detour it sits between two short choices.
      // Leave a share of legacy scan/dots questions in the rotation too.
      const spare=(['rescue','outfit'] as const).find(slot=>!expansion[slot]);
      if(spare && flexible()<2/3)
        expansion[spare]=createGridMapQuestion(stationLevel('gridMap'),random[spare]);
      // Never displace Share, Map, the maze or a 3D station. Story's visual
      // practice uses the same question even if sound changes mid-journey.
      else if(spare && policy>=5 && flexible()<2/3)
        expansion[spare]=createStoryQuestion(stationLevel('story'),random[spare]);
    }
    if(policy===6) {
      // The tier-one draws above always win. Only rescue/outfit can take
      // another tap choice: power would sit between departure and switch.
      const spare=(['rescue','outfit'] as const).find(slot=>!expansion[slot]);
      if(spare) {
        const draw=flexible();
        if(draw<.4) expansion[spare]=createBalanceQuestion(stationLevel('balance'),random[spare]);
        else if(draw<.8) expansion[spare]=createFoldQuestion(stationLevel('fold'),random[spare]);
      }
      // The second detour is already a short choice (between maze and
      // memory). Rotate in both themes without repeating the required gate
      // or affecting any of its private draws, even on a skipped detour.
      const used=spare && expansion[spare]?.kind;
      const choice=flexible();
      if(choice<1/3 && used!=='balance')
        expansion['detour-second']=createBalanceQuestion(stationLevel('balance'),random['detour-second']);
      else if(choice>=1/3 && choice<2/3 && used!=='fold')
        expansion['detour-second']=createFoldQuestion(stationLevel('fold'),random['detour-second']);
    }
  }
  const pickPower=()=>{
    // Keep bridge assembly away from tangram assembly even without detours.
    const useTangram=spatialEnabled && (explicitly('tangram') || (!explicitly('letters') && powerRoll<.24));
    return useTangram ? useBrain('tangram','power',1) : solo('power','trace');
  };
  const pickRescue=()=>{
    // A short choice here separates bridge building from drawing/sequence.
    const requested=(['shape','scan'] as const).filter(explicitly);
    const choices=requested.length ? requested : ['compose','shape','scan'] as const;
    const family=spatialEnabled ? choices[Math.floor(rescueRoll*choices.length)] : 'compose';
    if(family==='shape') return useBrain('shape','rescue',2);
    if(family==='scan') return useBrain((['compare','order','odd'] as const)[Math.floor(scanRoll*3)],'rescue',2);
    return cognitiveGames.compose.create(composeLevel ?? (legacyRescue ? 3 : cognitive?.compose ?? 1),random.rescue);
  };
  const maze=useBrain('maze','maze',(brain['maze:1'] ?? 0)>=2 ? 2 : 1);
  if(maze.kind==='maze') maze.rings??=(brain[`maze:${maze.level}`] ?? 0)>=1 ? 'soft' : 'bright';
  function finalScan():Question {
    const finalRng=random['final-scan'];
    if (spatialEnabled) return createCameraQuestion(stationLevel('camera'),finalRng);
    // Preserve the original gate and its seeded rotation, not a mirror.
    let rotation=createShape(3,finalRng);
    for(let i=0;i<8 && rotation.task!=='rotate';i++) rotation=createShape(3,finalRng);
    if(rotation.task!=='rotate') rotation=createShape(3,()=>.42);
    return {...rotation,voice:sugorokuLines.turntable};
  }
  return {
    departure:cognitiveGames.compose.create(composeLevel ?? cognitive?.compose ?? 1,random.departure),
    power:expansion.power ?? pickPower(),
    switch:cognitive?.voice
      ? cognitiveGames.mora.create(moraLevel ?? cognitive.mora,random.switch)
      : boardV3SilentSwitch(profile,plays,random.switch,theme),
    maze,
    // A required gate must remain playable if sound is turned off mid-run.
    'middle-scan':useBrain('memory','middle-scan',2,new Set(['heard'])),
    'middle-link':spatialEnabled ? createBridgeQuestion(stationLevel('bridge'),random['middle-link']) : useBrain('tangram','middle-link',2),
    rescue:expansion.rescue ?? pickRescue(),
    outfit:expansion.outfit ?? useBrain('dots','outfit',2),
    'final-scan':finalScan(),
    'final-charge':solo('final-charge','complement'),
    // Separate the single-choice stations with a sequence or a hands-on task.
    // Use a positive load so even the shortest task needs a core and a launch.
    'detour-first':solo('detour-first','word'),
    'detour-second':expansion['detour-second'] ?? useBrain('pattern','detour-second',2),
    'detour-third':createMission('patrol',profile,plays,random['detour-third'],Math.min(1,theme),false,['load'])[0],
  };
}

type SlotKind = Question['kind'];
export type BoardKinds = Partial<Record<BoardSlotId,SlotKind>>;

/** Policy 8: two rings of 13 themes, tap-a-choice and hands-on. A ride takes
 * the next five of each, so two rides in a row share no required theme, any
 * three in a row bring all of them round, and 26 rides open with 26 different
 * themes. The ring order keeps every ride at no more than two number, letter,
 * 3D or figure themes, with at least two constructions (patrolQuality). */
const choiceRing = ['complement','order','count','odd','story','compose','balance','read','pattern','compare','mora','gridMap','fold'] as const satisfies readonly SlotKind[];
const handsRing = ['camera','dots','word','maze','shape','bridge','turntable','tangram','load','share','memory','cargo','trace'] as const satisfies readonly SlotKind[];
const RING=13, STEP=5;
const boardKinds:readonly SlotKind[] = [...choiceRing,'pods',...handsRing];
export const isBoardKind=(k:unknown):k is SlotKind=>k==='teens'||boardKinds.some(kind=>kind===k);
const isHands=(k:SlotKind)=>handsRing.some(kind=>kind===k);
const gesture=(k:SlotKind)=>k==='trace'||k==='dots' ? 'draw' : k==='bridge'||k==='tangram' ? 'build'
  : k==='word'||k==='load' ? 'sequence' : isHands(k) ? k : 'choice';
const requiredRoute = ['departure','power','switch','maze','middle-scan','middle-link','rescue','outfit','final-scan','final-charge'] as const;
const detourRoute = [['detour-first','power','switch'],['detour-second','maze','middle-scan'],['detour-third','rescue','outfit']] as const;
// Every cycle (rings, first theme, count/pods, compose pictures) divides 52.
const ringTurn=(turn:number)=>turn%52_000;
/** How many times compose has come round, whichever ride asks. */
export const composeVisit=(turn:number)=>Math.floor((ringTurn(turn)*STEP+STEP-1-choiceRing.indexOf('compose'))/RING)+1;

/** `done` keeps the themes a Board had already asked before it changed to
 * this policy; they are not asked again on the stations still ahead. */
export function rotatingKinds(turn:number,voice:boolean,done:BoardKinds={}):Record<BoardSlotId,SlotKind> {
  const t=ringTurn(turn), rng=boardRng(()=>t/0x100000000);
  const at=(ring:readonly SlotKind[],i:number):SlotKind=>{
    const n=t*STEP+i, kind=ring[n%RING];
    // Both core-counting games share one place. A muted ride hears no mora.
    return kind==='mora' && !voice ? 'pods' : kind==='count' && voice && Math.floor(n/RING)%2 ? 'pods' : kind;
  };
  const five=(ring:readonly SlotKind[],first:boolean)=>{
    const [a,b,c,d,e]=[0,1,2,3,4].map(i=>at(ring,i));
    return first ? [a,...shuffle([b,c,d,e],rng)] : [...shuffle([a,b,d,e],rng),c];
  };
  // Hands-on themes alternate with choices, and rides take turns to open.
  const opens=t%2 ? handsRing : choiceRing, follows=t%2 ? choiceRing : handsRing;
  const odd=five(opens,true), even=five(follows,false);
  const kinds:BoardKinds={};
  requiredRoute.forEach((slot,i)=>{ kinds[slot]=(i%2 ? even : odd)[i>>1]; });
  const asked=new Set(Object.values(done));
  const used=()=>new Set([...asked,...Object.values(kinds)]);
  const spare=(fits:(kind:SlotKind)=>boolean)=>{
    const taken=used(), pool=shuffle(boardKinds.filter(k=>!taken.has(k) && (voice || k!=='mora')),rng);
    return pool.find(fits) ?? pool[0];
  };
  for(const slot of requiredRoute) {
    const kind=kinds[slot]!;
    if(done[slot]) kinds[slot]=done[slot];
    else if(asked.has(kind)) kinds[slot]=spare(k=>isHands(k)===isHands(kind));
  }
  // A detour is a third hands-on theme, unlike either neighbour.
  for(const [slot,before,after] of detourRoute) kinds[slot]=done[slot] ??
    spare(k=>isHands(k) && gesture(k)!==gesture(kinds[before]!) && gesture(k)!==gesture(kinds[after]!));
  return kinds as Record<BoardSlotId,SlotKind>;
}

export function adaptiveBoardKinds(turn:number, voice:boolean, engine:LearningEngineV1|undefined,smallStepV133=false) {
  const kinds=rotatingKinds(turn,voice);
  const skills=engine?.skills;
  const level=(k:SlotKind)=>skills?.[k]?.recommended??1;
  const teens=(level('count')>=3 && level('pods')>=3) || level('complement')>=3;
  const pool=[...boardKinds,...(teens?['teens' as const]:[])].filter(k=>voice||k!=='mora');
  const stable=pool.filter(k=>{
    const track=skills?.[k];
    return track?.recommended===4 && track.guide===0 && track.window.length===5 &&
      track.window.filter(e=>e.outcome==='independent').length>=4;
  });
  const due=new Set(stable.filter(k=>pool.indexOf(k)%3===turn%3));
  const replace=(kind:SlotKind, slots:readonly BoardSlotId[], required=false, sameGesture=true)=>{
    const current=BOARD_SLOT_IDS.find(id=>kinds[id]===kind);
    if(current && (!required || requiredRoute.some(id=>id===current)))return;
    const slot=slots.find(id=>(!sameGesture || isHands(kind)===isHands(kinds[id])) && !due.has(kinds[id]) && kinds[id]!=='teens');
    if(slot) {
      if(current) kinds[current]=kinds[slot];
      kinds[slot]=kind;
    }
  };
  // Stagger maintenance across rides. A stable theme gets a slot on its
  // own third ride even if the usual ring did not reach it that time.
  for(const kind of due) {
    replace(kind,[...requiredRoute.filter(id=>stable.includes(kinds[id])),...requiredRoute],true);
  }
  // A fully mature deck can have six choice themes due on a five-choice ride.
  for(const kind of due) replace(kind,requiredRoute,true,false);
  if(teens && !stable.includes('teens') && (turn%2===0 || (smallStepV133 && level('teens')<=2))) {
    const numberSlots=BOARD_SLOT_IDS.filter(id=>kinds[id]==='count'||kinds[id]==='pods'||kinds[id]==='complement');
    replace('teens',[...numberSlots,...BOARD_SLOT_IDS]);
  }
  const growth=shuffle(pool.filter(k=>!stable.includes(k) && k!=='teens'),boardRng(()=>ringTurn(turn)/0x100000000))
    .sort((a,b)=>Number(level(a)===4)-Number(level(b)===4));
  for(const id of BOARD_SLOT_IDS) {
    const old=kinds[id];
    if(!stable.includes(old)||due.has(old))continue;
    const next=growth.find(k=>isHands(k)===isHands(old)&&!Object.values(kinds).includes(k));
    if(next) kinds[id]=next;
  }
  return kinds;
}

/** Policy 7 (only to read a Board that has not moved to 8 yet): every station draws from its own family, and `turn` (the ride's
 * serial) walks each family in order, so a theme never fills two rides in a
 * row and all of them come round within a few. Tap-a-choice families sit at
 * the 1st, 3rd, 5th, 7th and 10th gates with hands-on ones between them. */
const rotation = {
  numbers:['compose','count','complement','pods'],
  words:['mora','read','story'],
  quiet:['read','story'],
  hands:['trace','shape','dots','share','tangram'],
  search:['maze','memory'],
  think:['compare','balance','order','gridMap','odd','fold','pattern'],
  space:['bridge','turntable','cargo','camera'],
} as const satisfies Record<string,readonly SlotKind[]>;

export function rotatingKindsV7(turn:number,voice:boolean):Record<BoardSlotId,SlotKind> {
  const at=<T>(family:readonly T[],i:number)=>family[i%family.length];
  const {numbers,hands,search,think,space}=rotation, words=voice ? rotation.words : rotation.quiet;
  const pair=turn*2;
  return {
    departure:at(numbers,pair), power:at(hands,pair), switch:at(words,turn), maze:at(search,turn),
    'middle-scan':at(think,pair), 'middle-link':at(space,pair), rescue:at(think,pair+1),
    outfit:at(hands,pair+1), 'final-scan':at(space,pair+1), 'final-charge':at(numbers,pair+1),
    'detour-first':'word', 'detour-second':'load', 'detour-third':at(hands,pair+2),
  };
}

function createRotatingDeck(kinds:Record<BoardSlotId,SlotKind>,profile:Profile,turn:number,rng:()=>number,line:number,cognitive?:CognitiveDeck,
  auto?:BoardSpatialLevels,legacyCompose=false):BoardV3Deck {
  const theme=Math.max(0,Math.min(3,Math.trunc(line)||0)), brain=profile.brain ?? {};
  const ctx={known:profile.known,dotsProgress:profile.dotsProgress,tangramProgress:profile.tangramProgress};
  const level=(kind:BoardStationKind|'compose'|'mora')=>progressLevel(profile.progressSettings,kind)
    ?? (kind==='compose'||kind==='mora' ? cognitive?.[kind] : auto?.[kind]) ?? 1;
  const create=(kind:SlotKind,random:()=>number):Question=>{
    if(isBrainKind(kind)) {
      const forced=progressLevel(profile.progressSettings,brainProgressTheme(kind));
      // A gate must stay playable if sound is turned off mid-run.
      const avoid=new Set(kind==='memory' ? ['heard'] : []);
      const q=createForcedBrain(kind,forced ?? Math.min(2,brainLevel(kind,brain,theme,random)) as Lv4,random,avoid,ctx);
      if(q.kind==='maze') q.rings??=(brain[`maze:${q.level}`] ?? 0)>=1 ? 'soft' : 'bright';
      return q;
    }
    const seed=()=>Math.floor(random()*0x100000000)>>>0;
    switch(kind) {
      case 'compose': return createCompose(level(kind),random,undefined,legacyCompose);
      case 'mora': return cognitiveGames[kind].create(level(kind),random);
      case 'bridge': return createBridgeQuestion(level(kind),random);
      case 'camera': return createCameraQuestion(level(kind),random);
      case 'turntable': return createTurntableQuestion(level(kind),seed(),profile.smallStepV133);
      case 'cargo': return createCargoQuestion(level(kind),seed());
      case 'share': return createShareQuestion(level(kind),random);
      case 'gridMap': return createGridMapQuestion(level(kind),random);
      case 'story': return createStoryQuestion(level(kind),random);
      case 'balance': return createBalanceQuestion(level(kind),random);
      case 'fold': return createFoldQuestion(level(kind),random,undefined,profile.smallStepV133);
      case 'read': if(!cognitive?.voice) return boardV3SilentSwitch(profile,turn,random,theme);
    }
    return createMission('patrol',profile,turn,random,kind==='load' ? Math.min(1,theme) : theme,false,[kind])[0];
  };
  // One private stream per station, as in the older policies.
  return Object.fromEntries(BOARD_SLOT_IDS.map(id=>[id,create(kinds[id],boardRng(rng))])) as BoardV3Deck;
}
