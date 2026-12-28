// Daily report v2: strict activity-card schemas (numbers and fixed IDs only)
// and the fixed Japanese templates that turn them into a LINE WORKS Flex bubble.
// No device-provided free text ever reaches the message.
import { readFoundationDay, type FoundationDay } from '../../../../src/learning/foundationReport';
import {kotobaTopicLines} from '../../../../src/learning/kotobaTopics';
import { themeInfo } from '../viewer';
import { ioCatalog, ioCategoryLabels, ioGameLabels, ioHomeIdeas } from './io-catalog';
import { ioCounts, ioDestinations, ioExact, ioGames, ioTrips, type IoDoc } from './io-schema';

export type SlotId = 'ao'|'riku'|'kake'|'io';
export const slotOrder: readonly SlotId[] = ['kake','ao','riku','io'];
export const childName: Record<SlotId,string> = {kake:'お姉ちゃん', ao:'あお', riku:'りく', io:'いおくん'};
const appName: Record<SlotId,string> = {kake:'かけモン', ao:'モジカズ・カイザー', riku:'モジカズ・カイザー', io:'いおくんのパンやさん'};
const icon: Record<SlotId,string> = {kake:'🗡️', ao:'🚀', riku:'🚀', io:'🍞'};
export const FLEX_LIMIT = 12000;
export const ALT_TEXT = 'きょうの まなびレポートが届きました';
export const WOFF_REPORT_URL_PREFIX = 'https://woff.worksmobile.com/woff/';

type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, max = 999999): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
function only(o: Obj, required: string[], optional: string[] = []) {
  const keys = Object.keys(o);
  return required.every(k => Object.hasOwn(o, k)) && keys.every(k => required.includes(k) || optional.includes(k));
}

export type FactOp = 'mul'|'div'|'add'|'sub';
const ops: readonly FactOp[] = ['mul','div','add','sub'];
type Fact = [FactOp, number, number];
type Pair = [number, number];
export type KakeCard = {
  v: 1; day: string; events: number; ind: number;
  ops: Partial<Record<FactOp, Pair>>;
  dan: number; clears: number[]; strong: Fact[]; weak: [FactOp, number, number, number][];
};
export type KaiserCard = {
  v: 1; day: string; events: number; plays: number;
  i: number; t: number; s: number; u: number; p: number;
  strong: string[]; weak: string[]; marks: string[]; foundation?:FoundationDay;
};
export const ioCats = ['animal','vehicle','food','color','feeling'] as const;
export type IoCard = {
  v: 1; day: string; events: number; sessions: number;
  word: number; feed: number; peek: number; words: number;
  cats: Partial<Record<typeof ioCats[number], number>>;
  feedMax: number; feedSmooth: number; prizes: number; found: number; repeats: number;
};
export type IoCard2 = {
  v:2; day:string; events:number; dom:Record<typeof ioGames[number],number>; words:number;
  cats:Partial<Record<keyof typeof ioCategoryLabels,number>>;
  trips:Partial<Record<keyof typeof ioDestinations,number>>; share:number; prizes:number; top:number[]; minutes:number;
};
export type Card = KakeCard|KaiserCard|IoCard|IoCard2;

const skillKinds = new Set(Object.keys(themeInfo));
const markKinds = new Set(['independent','transfer','stable','world','gate']);
function pair(v: unknown): v is Pair {
  return Array.isArray(v) && v.length === 2 && int(v[0]) && int(v[1]) && v[1] <= v[0];
}
function fact(v: unknown, extra = 0): boolean {
  return Array.isArray(v) && v.length === 3 + extra && ops.includes(v[0]) && int(v[1], 999) && int(v[2], 999) &&
    (extra === 0 || (int(v[3], 9999) && v[3] > 0));
}
function smallList(v: unknown, max: number, test: (x: unknown) => boolean) {
  return Array.isArray(v) && v.length <= max && v.every(test) && new Set(v.map(x => JSON.stringify(x))).size === v.length;
}

/** Validate a client card for one slot. Returns null for anything unexpected. */
export function readCard(slot: SlotId, v: unknown): Card|null {
  if (!obj(v) || (v.v !== 1 && !(slot === 'io' && v.v === 2)) || typeof v.day !== 'string' || !dayPattern.test(v.day) || !int(v.events)) return null;
  if (slot === 'kake') {
    if (!only(v, ['v','day','events','ind','ops','dan','clears','strong','weak']) || !int(v.ind) || v.ind > v.events ||
      !obj(v.ops) || !Object.entries(v.ops).every(([k, p]) => ops.includes(k as FactOp) && pair(p)) ||
      !int(v.dan, 19) || !smallList(v.clears, 19, x => int(x, 19) && x > 0) ||
      !smallList(v.strong, 4, x => fact(x)) || !smallList(v.weak, 4, x => fact(x, 1))) return null;
    return v as unknown as KakeCard;
  }
  if (slot === 'ao' || slot === 'riku') {
    if (!only(v, ['v','day','events','plays','i','t','s','u','p','strong','weak','marks'], ['foundation']) ||
      ('foundation' in v && !readFoundationDay(v.foundation)) ||
      !['plays','i','t','s','u','p'].every(k => int(v[k])) ||
      !smallList(v.strong, 3, x => typeof x === 'string' && skillKinds.has(x)) ||
      !smallList(v.weak, 3, x => typeof x === 'string' && skillKinds.has(x)) ||
      !smallList(v.marks, 4, x => typeof x === 'string' && markKinds.has(x))) return null;
    return v as unknown as KaiserCard;
  }
  if (v.v === 2) {
    if (!ioExact(v,['v','day','events','dom','words','cats','trips','share','prizes','top','minutes']) ||
        !ioCounts(v.dom,ioGames,999999) || !int(v.words,120) || !obj(v.cats) ||
        !ioCounts(v.cats,[],120,Object.keys(ioCategoryLabels)) ||
        !ioCounts(v.trips,['forest','harbor','camp'],999999) ||
        !int(v.share) || !int(v.prizes) || !smallList(v.top,2,x => int(x,119)) || !int(v.minutes,1440)) return null;
    return v as unknown as IoCard2;
  }
  if (!only(v, ['v','day','events','sessions','word','feed','peek','words','cats','feedMax','feedSmooth','prizes','found','repeats']) ||
    !['sessions','word','feed','peek','prizes','found','repeats'].every(k => int(v[k])) || !int(v.words, 40) ||
    !int(v.feedMax, 4) || !int(v.feedSmooth, 4) || !obj(v.cats) ||
    !Object.entries(v.cats).every(([k, n]) => (ioCats as readonly string[]).includes(k) && int(n))) return null;
  return v as unknown as IoCard;
}

export type Pending = {slot: SlotId; day: string; events: number; notified: number; card: Card; notifiedCard: Card|null; rawNotified?: number; rawNotifiedCard?: string|null};
export type Section = {slot: SlotId; title: string; lines: {kind: 'progress'|'strong'|'grow'|'night'; text: string}[]};
export type Report = {day: string; headline: string; sections: Section[]};

export const shortDay = (d: string) => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
const pct = (n: number, d: number) => d ? Math.round(100 * n / d) + '%' : '—';
const sym: Record<FactOp,string> = {mul:'×', div:'÷', add:'+', sub:'−'};
const factText = ([op, x, y]: Fact|[FactOp,number,number,number]) => x + sym[op] + y;
const opName: Record<FactOp,string> = {mul:'かけ算', div:'わり算', add:'たし算', sub:'ひき算'};
const kakeTip: Record<FactOp,string> = {
  mul: '「しち はち ごじゅうろく」のように、いっしょに声に出して となえてみましょう。',
  div: 'かけ算の 九九に もどして「いくつの だん？」と いっしょに考えてみましょう。',
  add: '「10の まとまり」を つくると かんたん。おはじきで 10を つくってみましょう。',
  sub: '10から ひく考え方（さくらんぼ計算）を、指や おはじきで ためしてみましょう。',
};

function kakeLines(c: KakeCard): Section['lines'] {
  const lines: Section['lines'] = [];
  const parts = [c.events + '問（自力 ' + pct(c.ind, c.events) + '）'];
  const opsDone = ops.filter(o => c.ops[o]?.[0]).map(o => opName[o]);
  if (opsDone.length > 1) parts.push(opsDone.join('・'));
  if (c.clears.length) parts.push(c.clears.map(d => d + 'のしま').join('・') + ' クリア');
  else if (c.dan) parts.push(c.dan + 'のしまで ぼうけん中');
  lines.push({kind: 'progress', text: '📈 きょうの進度：' + parts.join('・')});
  if (c.events >= 5) {
    if (c.strong.length) {
      const sameDan = c.strong.length >= 4 && c.strong.every(f => f[0] === 'mul' && f[1] === c.strong[0][1]);
      lines.push({kind: 'strong', text: '🌟 得意・よくできた点：' +
        (sameDan ? c.strong[0][1] + 'のだん' : c.strong.map(factText).join('・')) + ' を くり返し 自力で正解！'});
    } else if (c.ind / Math.max(1, c.events) >= 0.8) {
      lines.push({kind: 'strong', text: '🌟 得意・よくできた点：8割以上を 自力で正解できました！'});
    }
    if (c.weak.length) {
      const top = c.weak.slice(0, 3);
      lines.push({kind: 'grow', text: '🌱 のびしろ：' + top.map(f => factText(f) + '（' + f[3] + '回つまずき）').join('・') +
        '\n声かけ：' + kakeTip[top[0][0]]});
    } else {
      lines.push({kind: 'grow', text: '🌱 のびしろ：つまずきなし！ つぎの しまにも チャレンジしてみよう。'});
    }
  }
  return lines;
}
function kaiserLines(c: KaiserCard, ao:boolean): Section['lines'] {
  const lines: Section['lines'] = [];
  const assessed = c.i + c.t + c.s + c.u;
  const parts: string[] = [];
  if (c.plays) parts.push('すごろく・ミッション ' + c.plays + '回');
  const f = c.foundation;
  if (assessed || c.p || !f) parts.push(assessed + c.p + '問（自力 ' + c.i + '・別題で自力 ' + c.t + '）');
  if (f) parts.push('きそ ' + f.events + '問');
  lines.push({kind: 'progress', text: '📈 きょうの進度：' + parts.join('・')});
  if (f) {
    const n = f.independent.at(-1) ?? f.fills.at(-1);
    const count = f.numerals.slice(0,5).sort((a,b) => a-b).join('・');
    const kana = f.letters.slice(-5).join('・');
    const steps = [
      n ? (f.independent.includes(n) ? '空いたスロットを自分で埋めて「あと' + n + 'こ」をクリア' : '空いたスロットで「あと' + n + 'こ」を確認') : '',
      count ? '数と数字「' + count + '」を確認' : '',
      kana ? 'ひらがな「' + kana + '」を絵や音で練習' : '',
    ].filter(Boolean);
    if (steps.length) lines.push({kind:'progress',text:'📈 きその歩み：' + steps.join('。')});
    if (ao) for (const text of kotobaTopicLines(f.topics)) lines.push({kind:'progress',text});
  }
  const markText: Record<string,string> = {independent:'はじめての自力', transfer:'別の問題で自力', stable:'自力が安定', world:'冒険の印を獲得', gate:'新しい扉が開通'};
  if (assessed >= 3) {
    const strong = c.strong.map(k => themeInfo[k as keyof typeof themeInfo][1]);
    const marks = c.marks.map(m => markText[m]);
    if (strong.length || marks.length) lines.push({kind: 'strong', text: '🌟 得意・よくできた点：' +
      [...(strong.length ? [strong.join('・') + ' が 自力でよくできました'] : []), ...(marks.length ? ['（' + marks.join('・') + '）'] : [])].join('')});
    if (c.weak.length) {
      const k = c.weak[0] as keyof typeof themeInfo;
      lines.push({kind: 'grow', text: '🌱 のびしろ：' + c.weak.map(w => themeInfo[w as keyof typeof themeInfo][1]).join('・') +
        ' は 手がかりと いっしょに練習中\n声かけ：' + themeInfo[k][2]});
    } else if (assessed >= 5) {
      lines.push({kind: 'grow', text: '🌱 のびしろ：きょうは つまずきなし！ あしたも 楽しく つづけましょう。'});
    }
  } else if (c.marks.length) {
    lines.push({kind: 'strong', text: '🌟 よくできた点：' + c.marks.map(m => markText[m]).join('・')});
  }
  if (f?.independent.length && !lines.some(l => l.kind === 'strong')) {
    lines.push({kind:'strong',text:'🌟 よくできた点：空いたところを 一つずつ埋められました。'});
  }
  if (f && !f.topics?.length && !lines.some(l => l.kind === 'grow')) {
    const tip = f.letters.length ? '絵本で「' + f.letters.at(-1) + '」から始まるものを一緒にさがしてみましょう。'
      : f.fills.length ? 'お皿の空いたところに 一つずつ置いてみましょう。' : 'おやつを一つずつ指さして、数を声に出してみましょう。';
    lines.push({kind:'grow',text:'🌱 のびしろ：' + tip});
  }
  return lines;
}
const catLabel: Record<typeof ioCats[number], string> = {animal:'どうぶつ', vehicle:'のりもの', food:'たべもの', color:'いろ', feeling:'きもち'};
const ioIdea: Record<typeof ioCats[number], string> = {
  animal: '絵本やおさんぽで「わんわん、どこかな？」と指さし遊びをしてみましょう。',
  vehicle: '窓の外やおもちゃで「でんしゃ、どれかな？」と一緒にさがしてみましょう。',
  food: 'おやつのときに本物を指さして「これ、なあに？」と聞いてみましょう。',
  color: 'おうちで同じ いろの ものを 一緒に さがしてみましょう。',
  feeling: '絵本の表情を見て「うれしいかな？」と、大人が まねして見せてみましょう。',
};
export function makeIoCard2(doc: IoDoc, day: string): IoCard2|null {
  const d = doc.days[day];
  if (!d) return null;
  const dom = Object.fromEntries(ioGames.map(k => [k,Math.min(999999,d.rounds[k])])) as IoCard2['dom'];
  const events = Math.min(999999,Object.values(dom).reduce((a,b) => a+b,0));
  if (!events) return null;
  const cats: IoCard2['cats'] = {};
  const top: number[] = [];
  for (const id of d.words) {
    const index = ioCatalog.findIndex(w => w[0] === id);
    if (index < 0) continue;
    const cat = ioCatalog[index][1];
    cats[cat] = (cats[cat] ?? 0)+1;
    top.push(index);
  }
  return {v:2, day, events, dom, words:d.words.length, cats,
    trips:Object.fromEntries(ioTrips.map(k => [k,Math.min(999999,d.trips?.[k] ?? 0)])),
    share:d.counts.reduce((a,b) => a+b,0), prizes:Math.min(999999,d.prizes), top:top.slice(-2),
    minutes:Math.floor((d.usedSec ?? 0)/60)};
}

export function ioToday(c: IoCard2) {
  const delivered = ioTrips.filter(k => c.trips[k]).map(k => ioDestinations[k]);
  const games = (['match','word','wash','feed','peek'] as const).filter(k => c.dom[k]).map(k => ioGameLabels[k]);
  const story = [
    c.dom.bake ? '🥐 パンを焼いて' : '',
    delivered.length ? '🚂 ' + delivered.join('・') + 'へ届けて' : c.dom.ride ? '🚂 のりもので出かけて' : '',
    games.length ? games.join('・') + 'で遊びました' : 'ごっこ遊びを楽しみました',
  ].filter(Boolean).join(' → ');
  const categories = Object.entries(c.cats).filter(([,n]) => n > 0).sort((a,b) => b[1]-a[1])
    .map(([k]) => k as keyof typeof ioCategoryLabels);
  const fresh = (Object.keys(ioCategoryLabels) as (keyof typeof ioCategoryLabels)[]).find(k => !c.cats[k]);
  return {story, idea:ioHomeIdeas[categories[0] ?? fresh ?? 'animal'], categories:categories.map(k => ({label:ioCategoryLabels[k],words:c.cats[k]}))};
}

function ioLines(c: IoCard|IoCard2): Section['lines'] {
  if (c.v === 2) {
    const {story,idea} = ioToday(c);
    const words = c.top.flatMap(id => ioCatalog[id] ? [ioCatalog[id][2]] : []);
    const progress = [story, c.words ? 'ふれたことば ' + c.words + '語' : '',
      c.share ? 'パンを ' + c.share + 'こ おすそわけ' : '', c.prizes ? 'カプセル ' + c.prizes + 'こ' : ''].filter(Boolean);
    return [
      {kind:'progress', text:'📈 きょうの進度：' + progress.join('。')},
      ...(words.length ? [{kind:'strong' as const, text:'🌟 ふれたことば：「' + words.join('・') + '」'}] : []),
      {kind:'grow', text:'🌱 のびしろ：' + idea},
    ];
  }
  const lines: Section['lines'] = [];
  const parts: string[] = [];
  if (c.word) parts.push('ことば ' + (c.words || c.word) + 'ご');
  if (c.feed) parts.push('パンどうぞ ' + c.feed + 'かい');
  if (c.peek) parts.push('いないいないばあ ' + c.peek + 'かい');
  if (c.prizes) parts.push('あたらしい なかま・かざり ' + c.prizes + 'こ');
  if (!parts.length) parts.push(c.events + 'かい あそびました');
  lines.push({kind: 'progress', text: '📈 きょうの進度：' + parts.join('・')});
  if (c.events >= 4) {
    const cats = ioCats.filter(k => (c.cats[k] ?? 0) > 0).sort((a, b) => (c.cats[b] ?? 0) - (c.cats[a] ?? 0));
    const good: string[] = [];
    if (cats[0] && ((c.cats[cats[0]] ?? 0) >= 3 || c.repeats >= 2)) good.push(catLabel[cats[0]] + 'の ことばが すきみたい');
    if (c.feedSmooth) good.push('パン ' + c.feedSmooth + 'こ を スムーズに どうぞ');
    if (good.length) lines.push({kind: 'strong', text: '🌟 すき・よくできた点：' + good.join('・') + '！'});
    const fresh = ioCats.find(k => !(c.cats[k] ?? 0));
    const nextCount = c.feedMax && c.feedMax < 3 ? (c.feedMax + 1) + 'こ は これから' : '';
    const grow = [fresh ? catLabel[fresh] + 'の ことばは これから' : '', nextCount].filter(Boolean);
    lines.push({kind: 'grow', text: '🌱 のびしろ（これから）：' + (grow.length ? grow.join('・') : 'たくさん あそべました') +
      '\nおうちで：' + ioIdea[fresh ?? cats[0] ?? 'animal']});
  }
  return lines;
}
function nightLine(slot: SlotId, p: Pending, day: string): string {
  const delta = p.events - p.notified;
  const unit = slot === 'io' ? 'かい' : '問';
  let extra = '';
  if (slot === 'kake') {
    const c = p.card as KakeCard, n = p.notifiedCard as KakeCard|null;
    const ind = c.ind - (n?.ind ?? 0);
    if (ind >= 0) extra = '（自力 ' + ind + '）';
  } else if (slot === 'ao' || slot === 'riku') {
    const c = p.card as KaiserCard, n = p.notifiedCard as KaiserCard|null;
    const plays = c.plays - (n?.plays ?? 0);
    if (plays > 0) extra = '・すごろく ' + plays + '回';
  }
  const yesterday = new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0,10);
  const when = p.day === yesterday ? 'きのう（' + shortDay(p.day) + '）の' : shortDay(p.day) + ' の';
  return '🌙 ' + when + '夜のぶん：＋' + delta + unit + extra;
}

/** Build the report from unnotified cards. Today's numbers never mix with
 * earlier days: earlier days only appear as a dated "night" delta line. */
export function buildReport(day: string, pending: Pending[], enabled: (slot: SlotId) => boolean): Report {
  const sections: Section[] = [];
  for (const slot of slotOrder) {
    if (!enabled(slot)) continue;
    const mine = pending.filter(p => p.slot === slot && p.events > p.notified);
    if (!mine.length) continue;
    const lines: Section['lines'] = [];
    const today = mine.find(p => p.day === day);
    if (today) {
      const c = today.card;
      lines.push(...(slot === 'kake' ? kakeLines(c as KakeCard) : slot === 'io' ? ioLines(c as IoCard|IoCard2) : kaiserLines(c as KaiserCard,slot==='ao')));
    }
    for (const p of mine.filter(p => p.day < day).sort((a, b) => a.day < b.day ? -1 : 1)) {
      lines.push({kind: 'night', text: nightLine(slot, p, day)});
    }
    sections.push({slot, title: icon[slot] + ' ' + childName[slot] + '（' + appName[slot] + '）', lines});
  }
  const played = sections.filter(s => pending.some(p => p.slot === s.slot && p.day === day)).map(s => childName[s.slot]);
  const earlier = pending.filter(p => p.day < day && p.events > p.notified && enabled(p.slot));
  const yesterday = new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0,10);
  const night = earlier.length && earlier.every(p => p.day === yesterday) ? 'きのうの夜の ぶん' : '夜のぶん';
  const headline = played.length ? 'きょうは ' + played.join('・') + ' が がんばりました！' : night + 'を おとどけします。';
  return {day, headline, sections};
}

function bubble(report: Report, woffUrl: string, drop: Set<string>) {
  const contents: unknown[] = [
    {type: 'text', text: 'きょうの まなびレポート ' + shortDay(report.day), weight: 'bold', size: 'lg', color: '#102b46', wrap: true},
    {type: 'text', text: report.headline, size: 'sm', color: '#006b62', wrap: true, margin: 'sm'},
  ];
  for (const s of report.sections) {
    contents.push({type: 'separator', margin: 'lg'});
    contents.push({type: 'text', text: s.title, weight: 'bold', size: 'md', margin: 'md', wrap: true});
    for (const l of s.lines) {
      if (drop.has(l.kind) || !l.text.trim()) continue;
      contents.push({type: 'text', text: l.text, size: 'sm', wrap: true, margin: 'sm', color: l.kind === 'night' ? '#486076' : '#152f47'});
    }
  }
  return {
    type: 'bubble',
    body: {type: 'box', layout: 'vertical', spacing: 'sm', contents},
    footer: {type: 'box', layout: 'vertical', contents: [
      {type: 'button', style: 'primary', color: '#006b62', action: {type: 'uri', label: '📊 まなびの車窓を開く', uri: woffUrl}},
    ]},
  };
}
/** Serialized message body, capped at FLEX_LIMIT bytes by dropping the
 * のびしろ lines first, then the 得意 lines. */
export function flexMessage(report: Report, woffId: string) {
  const woffUrl = WOFF_REPORT_URL_PREFIX + woffId;
  const enc = new TextEncoder();
  for (const drop of [[], ['grow'], ['grow','strong'], ['grow','strong','night']]) {
    const body = JSON.stringify({content: {type: 'flex', altText: ALT_TEXT, contents: bubble(report, woffUrl, new Set(drop))}});
    if (enc.encode(body).byteLength < FLEX_LIMIT) return body;
  }
  return JSON.stringify({content: {type: 'flex', altText: ALT_TEXT, contents: bubble({...report, sections: []}, woffUrl, new Set())}});
}
