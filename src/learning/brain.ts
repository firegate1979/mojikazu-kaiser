// 🔷 ひらめき: registry of the non-number, non-letter thinking games.
// A game is one entry here, one generator, one view in BrainMission.tsx and its lines
// in lines.ts; patrol mixing, mastery keys (`${kind}:${level}`), the home sub-menu,
// the parent radar and the voice pack follow from it.
import type { BrainContext, LevelMap, Lv, Lv4 } from './brainTypes';
import { createShape, parsePart, type ShapeQuestion } from './shapes';
import { createPattern, patternBadge, type PatternQuestion } from './patterns';
import { cargoIcons, createCompare, createOdd, createOrder, familyOf, type ScanQuestion } from './scan';
import { createMemory, type MemoryQuestion } from './memory';
import { createMaze, mazeVoices, type MazeQuestion } from './maze';
import { createDots, dotsVoices, type DotsQuestion } from './dots';
import { createTangram, tangramVoices, type TangramQuestion } from './tangram';
import { brainLines } from '../audio/lines';

export type BrainQuestion = (ShapeQuestion | PatternQuestion | ScanQuestion | MemoryQuestion | MazeQuestion | DotsQuestion | TangramQuestion)
  & { requestedLevel?:4 };
export type BrainKind = BrainQuestion['kind'];

type Game = {
  create: (level: Lv4, rng: () => number, avoid: ReadonlySet<string>, ctx: BrainContext) => BrainQuestion;
  /** What makes two questions of this game "the same" within one mission. */
  signature: (q: BrainQuestion) => string;
  /** ⭐ and 🧩 have a fourth level. */
  levels?: 4;
};
/** The three-level games ignore a fourth level and the profile. */
const three = (create: (level: Lv, rng: () => number, avoid: ReadonlySet<string>) => BrainQuestion) =>
  (level: Lv4, rng: () => number, avoid: ReadonlySet<string>) => create(Math.min(3, level) as Lv, rng, avoid);
export const brainGames: Record<BrainKind, Game> = {
  shape: { create: three(createShape), signature: q => q.kind === 'shape' ? q.target.replace(/[@~|].*$/, '') : '' },
  pattern: { create: three(createPattern), signature: q => q.kind === 'pattern' ? q.rule : '' },
  compare: { create: three(createCompare), signature: q => q.kind === 'compare' ? q.axis : '' },
  order: { create: (level,rng,avoid,ctx) => createOrder(Math.min(3,level) as Lv,rng,avoid,ctx.legacy), signature: q => q.kind === 'order' ? q.from : '' },
  odd: { create: three(createOdd), signature: q => q.kind === 'odd' ? (q.task === 'category' ? familyOf(q.items[q.value === '0' ? 1 : 0].slice(6)) ?? '' : q.task) : '' },
  memory: { create: three(createMemory), signature: q => q.kind === 'memory' ? q.task : '' },
  maze: { create: three(createMaze), signature: q => q.kind === 'maze' ? `maze:${q.level}:${q.seed}` : '' },
  dots: { create: createDots, signature: q => q.kind === 'dots' ? `dots:${q.figure}` : '', levels: 4 },
  tangram: { create: createTangram, signature: q => q.kind === 'tangram' ? `tangram:${q.puzzle}` : '', levels: 4 },
};
/** Scan's three games share one difficulty setting. */
export const brainProgressTheme = (kind:BrainKind) =>
  kind==='compare' || kind==='order' || kind==='odd' ? 'scan' : kind;

/**
 * Manual difficulty does not consult unlocked levels or consume the automatic
 * review roll. Keep the original three-level mastery keys for legacy games:
 * the manual fourth variants deepen the same skills instead of adding a radar
 * row or inventing an unlock. The harder fourth variants have real play
 * differences without changing the stable legacy question/save schema.
 */
export function createForcedBrain(kind:BrainKind,level:Lv4,rng:()=>number,avoid:ReadonlySet<string>,ctx:BrainContext,legacy=ctx.legacy??false):BrainQuestion {
  if(level!==4) return brainGames[kind].create(level,rng,avoid,{...ctx,legacy});
  const grade={requestedLevel:4} as const;
  if(kind==='maze') {
    // Even seeds are order mazes. Keep normal Lv3 graph/restore semantics
    // while forcing both side trips and the three numerals, with quieter rings.
    const start=Math.floor(rng()*50000)%50000;
    let seed=(start+1)*2;
    for(let tried=0;tried<20 && avoid.has(`maze:3:${seed}`);tried++) {
      seed=((seed/2)%50000+1)*2;
    }
    return {...createMaze(3,()=> (seed-.5)/100000),...grade,rings:'soft'};
  }
  if (kind==='shape') {
    let first=true;
    const skip=avoid.has('L') && avoid.has('flag') ? new Set(['zig']) : new Set([...avoid,'zig']);
    const q=createShape(3,()=>{
      if(first) {first=false; return 0;} // rotate, not mirror
      return rng();
    },skip);
    const {shape}=parsePart(q.target);
    // An additional turn of a chiral part, still with one matching rotation.
    // L and flag only ever had this one turn, so every visit looked alike. The
    // practice dial has 45° detents; the diagonals are the harder ones.
    const turn=legacy ? 270 : [270,135,225,315][Math.floor(rng()*4)%4];
    return {...q,...grade,target:`${shape}@${turn}`};
  }
  if(kind==='order') {
    // Five cars from the nose in either direction. Ask a pre-recorded ordinal
    // (2–4) rather than introducing an untested voice or an extra tall stack.
    const opening=[.9,0]; // "front" in the existing Lv3 generator
    const q=createOrder(3,()=>opening.shift() ?? rng(),new Set());
    const extra=cargoIcons.filter(icon=>!q.items.includes(icon));
    const items=[...q.items];
    items.splice(Math.floor(rng()*5),0,extra[Math.floor(rng()*extra.length)%extra.length]);
    const options=items.map((_,i)=>String(i));
    const count=items.map((_,i)=>q.facing==='right' ? items.length-1-i : i);
    return {...q,...grade,items,options,count,value:String(count[q.nth-1])};
  }
  const q=brainGames[kind].create(level,rng,avoid,ctx);
  if(q.kind==='compare') {
    // Four offset trains, not just three. A shorter train can stop at the
    // very same endpoint as the longest; a longer one can stop first.
    const sizes=[2,3,4,5];
    for(let i=sizes.length-1;i>0;i--) {
      const j=Math.floor(rng()*(i+1));
      [sizes[i],sizes[j]]=[sizes[j],sizes[i]];
    }
    const far=rng()<.5 ? 5 : 6;
    const long=q.axis==='long';
    const offsets=sizes.map(size=>long && size>=4 ? far-size
      : !long && size===2 ? 2 : !long && size===3 ? 0 : Math.floor(rng()*3));
    return {...q,...grade,sizes,offsets,options:sizes.map((_,i)=>String(i)),value:String(sizes.indexOf(long?5:2))};
  }
  if(q.kind==='odd') {
    // A quarter turn is closer than the half-turn normally offered.
    const chosen=Number(q.value);
    const normal=Number(q.items[chosen===0?1:0].slice(6));
    const odd=(normal+(rng()<.5?90:270))%360;
    return {...q,...grade,items:q.items.map((item,i)=>i===chosen ? `arrow:${odd}` : item)};
  }
  if(q.kind==='memory' && q.task==='order') {
    const unused=Array.from({length:q.grid},(_,i)=>i).filter(i=>!q.lit.includes(i));
    const lit=[...q.lit,unused[Math.floor(rng()*unused.length) % unused.length]];
    return {...q,...grade,lit,value:lit.join(),badge:{...q.badge,text:'じゅんばん 1→2→3→4'}};
  }
  if(q.kind==='pattern') {
    // The rule is still visible once in full but now a later interior car
    // must be repaired, rather than simply continuing the train at the end.
    const unit=q.sequence.slice(0,q.unit) as string[];
    // A complete first block is visible even before the hint. The repair
    // can be at ANY phase of block two, never at the very end. Vary the
    // correct button separately: the hole is not an option index.
    const slot=q.unit+(legacy ? 0 : Math.floor(rng()*q.unit));
    const value=unit[slot % q.unit];
    const sequence=Array.from({length:legacy?q.sequence.length:2*q.unit+1},(_,i)=>i===slot ? null : unit[i % q.unit]);
    const options=q.options.includes(value) ? q.options : [...q.options.slice(0,-1),value];
    const shift=Math.floor(rng()*options.length)%options.length;
    return {...q,...grade,value,sequence,options:[...options.slice(shift),...options.slice(0,shift)],badge:patternBadge.hole,voice:brainLines.hole};
  }
  return {...q,...grade};
}

export const brainKinds = Object.keys(brainGames) as BrainKind[];
export const brainLabel = 'ひらめき';

/**
 * The ひらめき sub-menu (📡 スキャン holds くらべる / なんばんめ / なかまはずれ). New games are one
 * more entry here: the menu grid, おまかせ and the parents' page grow with it.
 */
export type BrainMenuId = 'shape' | 'pattern' | 'scan' | 'memory' | 'maze' | 'dots' | 'tangram';
export const brainMenu: Record<BrainMenuId, { icon: string; label: string; className: string; kinds: BrainKind[] }> = {
  shape: { icon: '🔷', label: 'かたち', className: 'blue', kinds: ['shape'] },
  pattern: { icon: '🚄', label: 'パターン', className: 'purple', kinds: ['pattern'] },
  scan: { icon: '📡', label: 'スキャン', className: 'green', kinds: ['compare', 'order', 'odd'] },
  memory: { icon: '⚡', label: 'メモリー', className: 'gold-lite', kinds: ['memory'] },
  maze: { icon: '🌀', label: 'めいろ', className: 'teal', kinds: ['maze'] },
  dots: { icon: '⭐', label: 'てんつなぎ', className: 'star', kinds: ['dots'] },
  tangram: { icon: '🧩', label: 'タングラム', className: 'orange', kinds: ['tangram'] },
};
export const brainMenuIds = Object.keys(brainMenu) as BrainMenuId[];
export const menuOf = (kind: BrainKind) => brainMenuIds.find(id => brainMenu[id].kinds.includes(kind))!;

export const isBrainKind = (kind: string): kind is BrainKind => kind in brainGames;
export const isBrain = (q: { kind: string }): q is BrainQuestion => isBrainKind(q.kind);
export const brainKey = (q: BrainQuestion) => `${q.kind}:${q.level}`;

/** Every line a question may say, for prefetching. */
export const brainVoices = (q: BrainQuestion) =>
  [q.voice, q.hint, q.win, brainLines.glow, ...(q.kind === 'memory' ? [q.go] : q.kind === 'maze' ? mazeVoices() : [])];

/**
 * Highest unlocked level: by route (ひかり=1, ごのせ=2, だくてん=2, うちゅう=3) or by mastery of the level below.
 * ⭐ and 🧩 open their fourth level once the third is mastered.
 */
export function brainMaxLevel(kind: BrainKind, brain: LevelMap, line: number): Lv4 {
  const mastered = (level: number) => (brain[`${kind}:${level}`] ?? 0) >= 2;
  if (!(line >= 1 || mastered(1))) return 1;
  if (!(line >= 3 || mastered(2))) return 2;
  return brainGames[kind].levels === 4 && mastered(3) ? 4 : 3;
}
export function brainLevel(kind: BrainKind, brain: LevelMap, line: number, rng: () => number): Lv4 {
  const max = brainMaxLevel(kind, brain, line);
  // Mostly the newest level, sometimes a quick review of an easier one.
  return max === 1 || rng() < 0.65 ? max : ((1 + Math.floor(rng() * (max - 1))) as Lv4);
}
/** The levels a game has (1–3, or 1–4 for ⭐ and 🧩). */
export const brainLevels = (kind: BrainKind): Lv4[] => brainGames[kind].levels === 4 ? [1, 2, 3, 4] : [1, 2, 3];
/** In a patrol the long ⭐ and 🧩 stay at Lv1–2 so one patrol stays quick. */
export const patrolLevelCap: Partial<Record<BrainKind, Lv4>> = { dots: 2, tangram: 2 };

/**
 * Patrol rotation (twelve patrols): かたち and パターン twice, スキャン three times (one of each kind),
 * and the slow games — メモリー twice, めいろ, てんつなぎ and タングラム once each — so a patrol stays short.
 */
export const patrolCycle: BrainKind[] = ['shape', 'compare', 'memory', 'dots', 'pattern', 'maze', 'order', 'shape', 'tangram', 'memory', 'odd', 'pattern'];
/** Games that take 20–40 s: they keep their own share of the rotation and are never favoured. */
export const slowKinds: readonly BrainKind[] = ['memory', 'maze', 'dots', 'tangram'];
/** The ひらめき game for a patrol slot: rotate through games, sometimes favouring the least practised. */
export function pickBrain(brain: LevelMap, plays: number, rng: () => number, exclude: readonly BrainKind[] = []): BrainKind {
  const practice = (kind: BrainKind) => brainLevels(kind).reduce((sum, level) => sum + (brain[`${kind}:${level}`] ?? 0), 0);
  const roll = rng();
  if (roll < 0.3) {
    // Never favour the slow games: they keep their own share of the rotation.
    const quick = brainKinds.filter(kind => !slowKinds.includes(kind) && !exclude.includes(kind));
    if (quick.length) return [...quick].sort((a, b) => practice(a) - practice(b))[0];
  }
  for (let step = 0; step < patrolCycle.length; step++) {
    const kind = patrolCycle[(plays + step) % patrolCycle.length];
    if (!exclude.includes(kind)) return kind;
  }
  return brainKinds[0];
}
/**
 * おまかせ in the ひらめき lab: four different menu games (a random スキャン kind for 📡),
 * rotating through all of them so every game comes round.
 */
export function labMix(plays: number, rng: () => number): BrainKind[] {
  const games = brainMenuIds.map(id => brainMenu[id].kinds[Math.floor(rng() * brainMenu[id].kinds.length) % brainMenu[id].kinds.length]);
  return Array.from({ length: 4 }, (_, i) => games[(plays + i) % games.length]);
}
/** 📡 スキャン mode: all three scan kinds, plus one more. */
export function scanMix(plays: number, rng: () => number): BrainKind[] {
  const kinds = brainMenu.scan.kinds;
  const start = plays % 3;
  return [0, 1, 2, 3].map(i => i < 3 ? kinds[(start + i) % 3] : kinds[Math.floor(rng() * 3) % 3]);
}
