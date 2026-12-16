import type { Station } from './routes';
import type { Save } from './save';

export const stageIds = ['sky','ocean','city','volcano','glacier','canyon','galaxy'] as const;
export type StageId = typeof stageIds[number];
export const journeyArenas = ['dino','abyss','toy','desert','skyrail','moon'] as const;
export type JourneyArena = typeof journeyArenas[number];
export const isJourneyArena = (arena: unknown):arena is JourneyArena => journeyArenas.some(id=>id===arena);
export type Arena = StageId | 'dark-orbit' | JourneyArena;
export const isStage = (id: unknown): id is StageId => stageIds.some(stage => stage === id);
const week: StageId[] = ['sky','city','volcano','ocean','glacier','galaxy','canyon'];
export const todayStage = (now = new Date()) => week[now.getDay()];
export const bossHome: Partial<Record<number,StageId>> = {
  10:'ocean', 11:'sky', 15:'canyon', 16:'city', 20:'volcano', 21:'glacier', 25:'galaxy', 26:'galaxy', 32:'galaxy',
};
export function dayKey(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}
export function stageFor(save: Pick<Save,'stagePick'>, trip?: Station, now = new Date()): Arena {
  if (trip?.enemy === 32) return 'dark-orbit';
  if (save.stagePick?.day === dayKey(now) && isStage(save.stagePick.id)) return save.stagePick.id;
  return (trip?.boss && bossHome[trip.enemy]) || todayStage(now);
}
export function visit(save: Save, arena: Arena): Save {
  // Discovery belongs to this pilot's journey, not the daily stage picker.
  if (isJourneyArena(arena)) return save;
  const id = arena === 'dark-orbit' ? 'galaxy' : arena;
  return save.seenStages.includes(id) ? save : {...save, seenStages: [...save.seenStages,id]};
}
export const places = {
  sky: ['🌤️','そら','あおぞら くうちゅうせん','#2276c8','#b6eaff'],
  ocean: ['🌊','うみ','きらきら おおうなばら','#017ba9','#42ffe7'],
  city: ['🌃','まち','よるの ビルがい','#241559','#f272dd'],
  volcano: ['🌋','かざん','しゃくねつ かざん','#6c1928','#ffa437'],
  glacier: ['❄️','こおり','オーロラひょうげん','#184392','#67ffd2'],
  canyon: ['🏜️','ゆうやけ','ゆうやけの ダム','#703776','#ffae50'],
  galaxy: ['🌌','うちゅう','ちきゅう きどう','#161040','#9875ff'],
  dino: ['🌿','もり','きょうりゅうの もり','#165541','#f9cf66'],
  abyss: ['🐠','しんかい','しんかいトンネル','#065673','#66f5e1'],
  toy: ['🎪','おもちゃ','おもちゃこうじょう','#674483','#ffd65d'],
  desert: ['🏜️','さばく','さばくのピラミッド','#824825','#ffe18b'],
  skyrail:['☁️','てっきょう','くものうえのてっきょう','#36689f','#fff2cd'],
  moon:['🌕','つき','つきのきち','#223060','#99edff'],
  'dark-orbit': ['🌑','やみ','ダーク・オービット','#13051e','#ed1852'],
};

/** Legacy saves retain the original two alternating stages. */
export function stageForSugoroku(theme: number, cycle: number): StageId {
  const alt = cycle % 2 === 1;
  return (['city', alt ? 'sky' : 'ocean', alt ? 'canyon' : 'volcano', 'glacier', 'galaxy'] as const)[theme] ?? 'city';
}
