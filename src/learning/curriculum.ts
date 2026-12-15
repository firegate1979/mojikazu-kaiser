import { strokes } from './strokes';
import { createShape } from './shapes';
import { BOARD_SLOT_IDS, type BoardSlotId } from '../game/sugoroku';
import { lines, numberNames, sugorokuLines } from '../audio/lines';
import type { Base, DotsRecord, LevelMap, Lv4, TangramRecord } from './brainTypes';
import { brainGames, brainKinds, brainLevel, isBrainKind, labMix, patrolLevelCap, pickBrain, slowKinds, scanMix, type BrainKind, type BrainQuestion } from './brain';
import { cognitiveGames, type CognitiveDeck, type CognitiveQuestion } from './cognitive';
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
  | (Base & { kind: 'complement' | 'teens'; value: number; options: number[] })
  | (Base & { kind: 'read'; value: string; options: string[]; support: boolean })
  | (Base & { kind: 'word'; value: string; icon: string; options: string[] })
  | (Base & { kind: 'trace'; value: string });
export type Question = TraditionalQuestion | CognitiveQuestion;

export type Profile = {
  name: string; known: string[]; focus: 'patrol' | 'numbers' | 'read' | 'trace' | 'brain';
  numbers: LevelMap; read: LevelMap; trace: LevelMap;
  /** ひらめき mastery, `${kind}:${level}` → 0..2. Kept apart from numbers/read. */
  brain: LevelMap;
  /** ⭐ per figure (assist and best rank) and 🧩 per silhouette (guide stage), v6.8–6.9. */
  dotsProgress?: Record<string, DotsRecord>;
  tangramProgress?: Record<string, TangramRecord>;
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

export function createMission(mode: Mode, profile: Profile, plays: number, rng = Math.random, line = 0, boss = false, requested?: readonly TraditionalQuestion['kind'][]): TraditionalQuestion[] {
  const brain = profile.brain ?? {};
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
  if (!requested && line === 3 && mode === 'patrol' && profile.focus === 'brain') kinds[0] = plays % 2 ? 'teens' : 'complement';
  else if (!requested && line === 3 && (mode === 'patrol' || mode === 'numbers')) {
    kinds[0] = 'complement';
    kinds[1] = 'teens';
    if (mode === 'patrol' && profile.focus === 'patrol') kinds[2] = plays % 3 ? 'word' : 'read';
  }
  // A patrol always keeps one letter question: the ⭐ pen slot gives way when a route took the other letter slot.
  const penAt = kinds.findIndex((kind, i) => mode === 'patrol' && i < 3 && kind === 'dots');
  if (penAt >= 0 && !kinds.some(kind => kind === 'read' || kind === 'word' || kind === 'trace')) kinds[penAt] = 'trace';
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
  const ctx = { known: profile.known, dotsProgress: profile.dotsProgress, tangramProgress: profile.tangramProgress };
  return kinds.map((kind, index): TraditionalQuestion => {
    if (isBrainKind(kind)) {
      const game = brainGames[kind];
      // ⭐ and 🧩 on their own menu climb Lv1 → Lv4 in one mission; a patrol keeps them at Lv1–2.
      const ladder = mode === kind && game.levels === 4;
      const level = ladder ? Math.min(4, index + 1) as Lv4
        : Math.min(brainLevel(kind, brain, line, rng), (mode === 'patrol' && patrolLevelCap[kind]) || 4) as Lv4;
      const question = game.create(level, rng, brainUsed, ctx);
      brainUsed.add(game.signature(question));
      // 🌀 めいろ: the tap rings get quieter once this level has been cleared without a dead end.
      if (question.kind === 'maze') question.rings = (brain[`maze:${question.level}`] ?? 0) >= 1 ? 'soft' : 'bright';
      return bossScan && index === 4 ? { ...question, voice: lines.bossScan(question.voice) } : question;
    }
    if (kind === 'complement' || kind === 'teens') {
      const ten = kind === 'complement';
      const pool = Array.from({ length: ten ? 9 : 10 }, (_, i) => i + (ten ? 1 : 11));
      const value = pick(pool, n => 2 - (profile.numbers[ten ? 'to10-' + n : n] ?? 0));
      const options = shuffle([value, ...shuffle(pool.filter(n => n !== value), rng).slice(0, 2)], rng);
      const prompt = ten ? lines.complement(10 - value) : '10 と バラで いくつ？';
      return { kind, value, options, prompt, voice: prompt };
    }
    if (kind === 'count' || kind === 'pods' || kind === 'load') {
      const basics = [1,2,3,4,5];
      const advanced = [6,7,8,9,10];
      const review = index > 0 && basics.some(n => (profile.numbers[n] ?? 0) < 2) && rng() < .35;
      const pool = line === 0 ? (!plays && !index ? basics.slice(0,4) : basics)
        : line === 1 ? (review ? basics : advanced) : [0, ...basics, ...advanced];
      const value = pick(pool, n => 2 - (profile.numbers[n] ?? 0) + Number(line === 2 && n === 0 && !profile.numbers[0]));
      const options = shuffle([value, ...shuffle(pool.filter(n => n !== value), rng).slice(0, 2)], rng);
      const prompt = kind === 'count' ? 'ひかる コアは いくつ？'
        : kind === 'pods' ? lines.pods(value) : lines.load(value);
      return { kind, value, options, prompt, constellation: line === 2 && kind === 'count', skin: (['belt','bit','train'] as const)[plays % 3],
        voice: kind === 'count' ? prompt : lines.counted(value, prompt) };
    }
    if (kind === 'read') {
      const preferred = line === 0 ? [...known] : line === 1 ? kana.filter(ch => !known.has(ch)) : voiced;
      const review = line > 0 && rng() < .25;
      const pool = [...new Set([...(review || !preferred.length ? kana : preferred), ...nameKana])];
      const value = pick(pool, char => (nameKana.includes(char) && (line === 0 || review) && (plays === 0 || (profile.read[char] ?? 0) < 2) ? 6 : 0) + 3 -
        (profile.read[char] ?? (known.has(char) ? 1 : 0)) * 2);
      const support = (profile.read[value] ?? (known.has(value) ? 1 : 0)) < 2;
      const options = shuffle([value, ...shuffle([...new Set([...pool, ...kana])].filter(ch => ch !== value), rng).slice(0, support ? 2 : 3)], rng);
      const [, clue] = picture(value);
      return { kind, value, options, support, prompt: support ? `「${value}」を つかまえよう！` : 'きこえた もじを つかまえよう！',
        voice: lines.read(value, clue) };
    }
    if (kind === 'word') {
      const words = vocabulary.map(([word]) => word).filter(word => word.length === (line >= 2 ? line + 1 : 2));
      const value = pick(words, word =>
        [...word].filter(char => known.has(char) || profile.read[char] > 0).length / word.length
        - (plays < 3 && word.length > 3 ? 2 : 0));
      const icon = vocabulary.find(([word]) => word === value)![1];
      const options = shuffle([...new Set([...value, ...shuffle(kana.filter(ch => !value.includes(ch)), rng).slice(0, 1)])], rng);
      return { kind, value, icon, options, prompt: `「${value}」を れんけつ！`, voice: lines.word(value) };
    }
    const rank = line;
    const pool = [...new Set([...(rank > 0 && rng() < .25 ? ranks.slice(0, rank).flat() : ranks[rank]), ...(line === 3 ? digits : []), ...nameKana.filter(char => strokes[char])])];
    const value = pick(pool, char => (line === 0 && nameKana.includes(char) && (profile.trace[char] ?? 0) < 2 ? 8 : 0) + (known.has(char) ? 1 : 0)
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
  const legacy=createMission('patrol', profile, plays, rng, line, false, slots);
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

export function createBoardV3Deck(profile:Profile,plays:number,rng:()=>number,line:number,cognitive?:CognitiveDeck):BoardV3Deck {
  const random = Object.fromEntries(BOARD_SLOT_IDS.map(id=>[id,boardRng(rng)])) as Record<BoardSlotId,()=>number>;
  const theme=Math.max(0,Math.min(3,Math.trunc(line)||0));
  const solo=(slot:BoardSlotId,kind:TraditionalQuestion['kind'])=>
    createMission('patrol',profile,plays,random[slot],theme,false,[kind])[0];
  const brain=profile.brain ?? {};
  const level=(kind:BrainKind,slot:BoardSlotId,cap:Lv4):Lv4=>
    Math.min(cap,brainLevel(kind,brain,theme,random[slot])) as Lv4;
  const ctx={known:profile.known,dotsProgress:profile.dotsProgress,tangramProgress:profile.tangramProgress};
  const useBrain=(kind:BrainKind,slot:BoardSlotId,cap:Lv4,avoid?:ReadonlySet<string>)=>
    brainGames[kind].create(level(kind,slot,cap),random[slot],avoid ?? new Set(),ctx);
  const maze=useBrain('maze','maze',(brain['maze:1'] ?? 0)>=2 ? 2 : 1);
  if(maze.kind==='maze') maze.rings=(brain[`maze:${maze.level}`] ?? 0)>=1 ? 'soft' : 'bright';
  const finalRng=random['final-scan'];
  // In the normal Lv3 shape menu either rotate or mirror is possible. This
  // story gate is about rotation, deliberately not a coin flip into a mirror.
  let rotation=createShape(3,finalRng);
  for(let i=0;i<8 && rotation.task!=='rotate';i++) rotation=createShape(3,finalRng);
  if(rotation.task!=='rotate') rotation=createShape(3,()=>.42);
  return {
    departure:cognitiveGames.compose.create(cognitive?.compose ?? 1,random.departure),
    power:solo('power','trace'),
    switch:cognitive?.voice
      ? cognitiveGames.mora.create(cognitive.mora,random.switch)
      : boardV3SilentSwitch(profile,plays,random.switch,theme),
    maze,
    // A required gate must remain playable if sound is turned off mid-run.
    'middle-scan':useBrain('memory','middle-scan',2,new Set(['heard'])),
    'middle-link':useBrain('tangram','middle-link',2),
    rescue:cognitiveGames.compose.create(3,random.rescue),
    outfit:useBrain('dots','outfit',2),
    'final-scan':{...rotation,voice:sugorokuLines.turntable},
    'final-charge':solo('final-charge','complement'),
    // Separate the single-choice stations with a sequence or a hands-on task.
    // Use a positive load so even the shortest task needs a core and a launch.
    'detour-first':solo('detour-first','word'),
    'detour-second':useBrain('pattern','detour-second',2),
    'detour-third':createMission('patrol',profile,plays,random['detour-third'],Math.min(1,theme),false,['load'])[0],
  };
}
