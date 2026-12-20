import { ioCatalog } from './io-catalog';

export const IO_VIEW_MAX_BYTES = 16 * 1024;
export const IO_DOC_V2_MAX_BYTES = 48 * 1024;
export const ioOldGames = ['word','feed','peek'] as const;
export const ioGames = [...ioOldGames,'match','wash','bake','ride'] as const;
export const ioDestinations = {forest:'森のえき', harbor:'うみべのみなと', camp:'ほしぞらキャンプ'} as const;
export const ioTrips = Object.keys(ioDestinations) as (keyof typeof ioDestinations)[];
export const ioVisits = ['plaza', ...ioTrips] as const;
export const IO_WORD_IDS = ioCatalog.slice(0, 40).map(w => w[0]);
const oldIds = new Set<string>(IO_WORD_IDS);
const knownIds = new Set<string>(ioCatalog.map(w => w[0]));
// The append-only catalog may gain up to 40 more IDs. Future IDs are opaque
// until their display names are added to the server catalog.
const wordId = (k: string) => knownIds.has(k) || /^w_[a-z][a-z0-9_]{0,30}$/.test(k);

export type IoDay = {day:string; sessions:number; word:number; feed:number; peek:number; words:number; asleep:boolean};
type Counts = Record<string, number>;
type IoDay2 = {day:string; sessions:number; dom:Counts; words:number; asleep:boolean; visits:Counts; minutes:number};
type Common = {asOf:string; opened:number; words:Counts; feed:Counts; levels:Counts; kinds:Counts};
export type IoView = Common & ({version:1; days:IoDay[]} | {version:2; days:IoDay2[]});
export const ioObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const ioInt = (v: unknown, max = 1e7): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
const day = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export function ioExact(v: Record<string, unknown>, keys: readonly string[], optional: readonly string[] = []) {
  return keys.every(k => Object.hasOwn(v,k)) && Object.keys(v).every(k => keys.includes(k) || optional.includes(k));
}
export function ioCounts(v: unknown, keys: readonly string[], max = 1e7, optional: readonly string[] = []): v is Counts {
  return ioObject(v) && ioExact(v, keys, optional) && Object.values(v).every(n => ioInt(n, max));
}

export function isIoView(v: unknown): v is IoView {
  if (!ioObject(v) || !ioExact(v,['version','asOf','opened','words','feed','levels','kinds','days']) ||
      (v.version !== 1 && v.version !== 2) || !day(v.asOf) || !ioInt(v.opened,99999)) return false;
  const games = v.version === 2 ? ioGames : ioOldGames;
  if (!ioObject(v.words) || Object.keys(v.words).length > (v.version === 2 ? 120 : 40) ||
      !Object.entries(v.words).every(([k,n]) => (v.version === 2 ? wordId(k) : oldIds.has(k)) && ioInt(n))) return false;
  if (!ioCounts(v.feed,['1','2','3','4']) || !ioCounts(v.levels,games,4) || !ioCounts(v.kinds,games)) return false;
  if (!Array.isArray(v.days) || v.days.length > (v.version === 2 ? 15 : 14)) return false;
  let previous = '';
  for (const d of v.days) {
    if (!ioObject(d) || !day(d.day) || d.day <= previous || d.day > v.asOf ||
        !ioInt(d.sessions) || !ioInt(d.words,v.version === 2 ? 120 : 40) || typeof d.asleep !== 'boolean') return false;
    const common = ['day','sessions','words','asleep'];
    if (v.version === 2) {
      if (!ioExact(d,[...common,'dom','visits','minutes']) || !ioCounts(d.dom,ioGames) ||
          !ioCounts(d.visits,['plaza','forest','harbor'],1e7,['camp']) || !ioInt(d.minutes,1440)) return false;
    } else if (!ioExact(d,[...common,...ioOldGames]) || !ioOldGames.every(k => ioInt(d[k]))) return false;
    previous = d.day;
  }
  return new TextEncoder().encode(JSON.stringify(v)).byteLength <= IO_VIEW_MAX_BYTES;
}

type IoProgress = {
  day:string; sessions:number; asleep:boolean; plays:Counts; words:string[]; counts:number[];
  found:number; rounds:Counts; prizes:number; rep:number; ff:Counts;
  visits?:Counts; trips?:Counts; usedSec?:number; grant?:number; lockGen?:number;
};
export type IoDoc = {
  v:1|2; epoch:number; opened:number; zpd:Record<string, {level:number; hist:{day:string;firstTry:boolean}[]}>;
  recentWords:string[]; settings:Record<string,unknown>; days:Record<string,IoProgress>;
  stats:{words:Counts; kinds:Counts; feed:Counts; rounds:number; repeats:number};
  legacyBase?:number; v2Opened?:number;
};
const fields = ['v','epoch','opened','zpd','recentWords','settings','days','stats'];
const progressFields = ['day','sessions','asleep','plays','words','counts','found','rounds','prizes','rep','ff'];
const sums = ['1','2','3','4'];
const limits = {word:[0,3],feed:[1,4],peek:[0,3],match:[1,4],wash:[0,4],bake:[0,4],ride:[0,4]} as const;
const wordList = (v: unknown, cap: number) => Array.isArray(v) && v.length <= cap &&
  new Set(v).size === v.length && v.every(k => typeof k === 'string' && wordId(k));

export function isIoDoc2(v: unknown): v is IoDoc {
  if (!ioObject(v) || v.v !== 2 || !ioExact(v, [...fields,'legacyBase','v2Opened']) ||
      !ioInt(v.epoch,Number.MAX_SAFE_INTEGER) || !ioInt(v.opened,99999) ||
      !ioInt(v.legacyBase,99999) || !ioInt(v.v2Opened,63) || !wordList(v.recentWords,30)) return false;
  if (!ioObject(v.settings) || !ioExact(v.settings,['sessionsPerDay','level','nextUp']) ||
      ![0,1,2,3,5].includes(v.settings.sessionsPerDay as number) ||
      !['auto',0,1,2,3].includes(v.settings.level as string|number) ||
      !['none','bath','meal','bed'].includes(v.settings.nextUp as string)) return false;
  if (!ioObject(v.zpd) || !ioExact(v.zpd, ioGames) || !ioGames.every(k => {
    const z = (v.zpd as Record<string, unknown>)[k], [min,max] = limits[k];
    return ioObject(z) && ioExact(z,['level','hist']) && ioInt(z.level,max) && z.level >= min &&
      Array.isArray(z.hist) && z.hist.length <= 8 &&
      z.hist.every(h => ioObject(h) && ioExact(h,['day','firstTry']) && day(h.day) && typeof h.firstTry === 'boolean');
  })) return false;
  const s = v.stats;
  if (!ioObject(s) || !ioExact(s,['words','kinds','feed','rounds','repeats']) ||
      !ioObject(s.words) || Object.keys(s.words).length > 120 ||
      !Object.entries(s.words).every(([k,n]) => wordId(k) && ioInt(n)) ||
      !ioCounts(s.kinds,ioGames) || !ioCounts(s.feed,sums) || !ioInt(s.rounds,7e7) || !ioInt(s.repeats)) return false;
  return ioObject(v.days) && Object.keys(v.days).length <= 15 && Object.entries(v.days).every(([k,d]) =>
    day(k) && ioObject(d) && d.day === k &&
    ioExact(d,[...progressFields,'visits','trips','usedSec','grant','lockGen']) &&
    typeof d.asleep === 'boolean' && ['sessions','found','prizes','rep','grant'].every(key => ioInt(d[key])) &&
    (d.lockGen === -1 || ioInt(d.lockGen)) && ioInt(d.usedSec,86400) &&
    ioCounts(d.visits,['plaza','forest','harbor'],1e7,['camp']) && ioCounts(d.trips,['forest','harbor'],1e7,['camp']) &&
    ioCounts(d.plays,ioGames) && ioCounts(d.rounds,ioGames) && ioCounts(d.ff,sums) &&
    wordList(d.words,120) && Array.isArray(d.counts) && d.counts.length <= 50 && d.counts.every(n => ioInt(n,4) && n > 0));
}

const select = <V>(keys: readonly string[], fn: (key: string) => V) => Object.fromEntries(keys.map(k => [k,fn(k)]));
const oldWords = (counts: Counts) => Object.fromEntries(Object.entries(counts).filter(([k]) => oldIds.has(k)));
const oldCounts = (counts: Counts) => select(ioOldGames, k => counts[k] ?? 0);
const sum = (counts: Counts) => Object.values(counts).reduce((a,b) => a+b,0);

export function ioLegacyDoc(doc: IoDoc): IoDoc {
  return {v:1, epoch:doc.epoch, opened:doc.opened, zpd:select(ioOldGames,k => doc.zpd[k]),
    recentWords:doc.recentWords.filter(k => oldIds.has(k)), settings:doc.settings,
    days:select(Object.keys(doc.days), key => {
      const {visits,trips,usedSec,grant,lockGen,...d} = doc.days[key];
      return {...d, sessions:Math.max(0,d.sessions-d.plays.match-d.plays.wash),
        asleep:(lockGen ?? -1) >= (grant ?? 0), plays:oldCounts(d.plays), rounds:oldCounts(d.rounds),
        words:d.words.filter(k => oldIds.has(k))};
    }),
    stats:{...doc.stats, words:oldWords(doc.stats.words), kinds:oldCounts(doc.stats.kinds), rounds:sum(oldCounts(doc.stats.kinds))}};
}

export function isLegacyIoDoc(v: Record<string, unknown>): v is IoDoc & Record<string, unknown> {
  const s = v.stats;
  return v.v === 1 && ioInt(v.opened,99999) && ioInt(v.epoch,Number.MAX_SAFE_INTEGER) &&
    ioObject(v.zpd) && ioObject(v.days) && ioObject(v.settings) && wordList(v.recentWords,30) &&
    ioObject(s) && ioCounts(s.kinds,ioOldGames) && ioCounts(s.feed,sums) && ioObject(s.words) &&
    Object.entries(s.words).every(([k,n]) => oldIds.has(k) && ioInt(n)) && ioInt(s.repeats) &&
    Object.entries(v.days).every(([key,d]) => day(key) && ioObject(d) && d.day === key &&
      ['sessions','found','prizes','rep'].every(k => ioInt(d[k] ?? 0)) && typeof d.asleep === 'boolean' &&
      ioCounts(d.plays,ioOldGames) && (d.rounds === undefined || ioCounts(d.rounds,ioOldGames)) &&
      (d.ff === undefined || ioObject(d.ff) && Object.entries(d.ff).every(([k,n]) => sums.includes(k) && ioInt(n))) &&
      wordList(d.words,40) && Array.isArray(d.counts) && d.counts.length <= 50 && d.counts.every(n => ioInt(n,4) && n > 0));
}

// Overlay the legacy slice on the same CAS revision. A legacy bedtime cannot
// lock a newer grant, because the legacy client has never observed that grant.
export function updateIoLegacy(current: IoDoc, legacy: IoDoc): IoDoc {
  const stats = {...current.stats, kinds:{...current.stats.kinds,...legacy.stats.kinds},
    words:{...current.stats.words,...legacy.stats.words}, feed:legacy.stats.feed, repeats:legacy.stats.repeats};
  stats.rounds = sum(stats.kinds);
  const days = {...current.days};
  for (const [day,d] of Object.entries(legacy.days)) {
    const prior = days[day], grant = prior?.grant ?? 0;
    const games = (counts: Counts|undefined, previous: Counts|undefined) =>
      select(ioGames,k => ioOldGames.some(g => g === k) ? counts?.[k] ?? 0 : previous?.[k] ?? 0);
    const plays = games(d.plays,prior?.plays);
    days[day] = {day, sessions:d.sessions+plays.match+plays.wash, plays, rounds:games(d.rounds,prior?.rounds),
      counts:d.counts, found:d.found, prizes:d.prizes ?? 0, rep:d.rep ?? 0, ff:select(sums,k => d.ff?.[k] ?? 0),
      words:[...new Set([...d.words,...(prior?.words.filter(k => !oldIds.has(k)) ?? [])])],
      visits:prior?.visits ?? {plaza:0,forest:0,harbor:0}, trips:prior?.trips ?? {forest:0,harbor:0},
      usedSec:prior?.usedSec ?? 0, grant, lockGen:grant === 0 && d.asleep ? 0 : prior?.lockGen ?? -1,
      asleep:grant === 0 && d.asleep || (prior?.lockGen ?? -1) >= grant};
  }
  return {...current, opened:legacy.opened, stats, days:select(Object.keys(days).sort().slice(-15),k => days[k]),
    legacyBase:Math.min(99999,(current.legacyBase ?? 0)+Math.max(0,legacy.opened-current.opened)),
    recentWords:[...new Set([...current.recentWords.filter(k => !oldIds.has(k)),...legacy.recentWords])].slice(-30),
    zpd:{...current.zpd,...select(ioOldGames,k => legacy.zpd[k])}, settings:legacy.settings};
}

export function ioView2(doc: IoDoc, today: string): IoView {
  return {version:2, asOf:today, opened:doc.opened, words:Object.fromEntries(Object.entries(doc.stats.words).filter(([,n]) => n > 0)),
    feed:doc.stats.feed, levels:select(ioGames,k => doc.zpd[k].level), kinds:doc.stats.kinds,
    days:Object.keys(doc.days).sort().filter(k => k <= today).map(k => {
      const d = doc.days[k];
      return {day:k,sessions:d.sessions,dom:select(ioGames,g => d.rounds[g] || d.plays[g] || 0),
        words:d.words.length,asleep:d.asleep,visits:d.visits!,minutes:Math.floor((d.usedSec ?? 0)/60)};
    })};
}
