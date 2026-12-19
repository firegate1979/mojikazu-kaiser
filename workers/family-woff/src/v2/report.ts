// Daily report v2: strict activity-card schemas (numbers and fixed IDs only)
// and the fixed Japanese templates that turn them into a LINE WORKS Flex bubble.
// No device-provided free text ever reaches the message.
import { themeInfo } from '../viewer';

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
  strong: string[]; weak: string[]; marks: string[];
};
export const ioCats = ['animal','vehicle','food','color','feeling'] as const;
export type IoCard = {
  v: 1; day: string; events: number; sessions: number;
  word: number; feed: number; peek: number; words: number;
  cats: Partial<Record<typeof ioCats[number], number>>;
  feedMax: number; feedSmooth: number; prizes: number; found: number; repeats: number;
};
export type Card = KakeCard|KaiserCard|IoCard;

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
  if (!obj(v) || v.v !== 1 || typeof v.day !== 'string' || !dayPattern.test(v.day) || !int(v.events)) return null;
  if (slot === 'kake') {
    if (!only(v, ['v','day','events','ind','ops','dan','clears','strong','weak']) || !int(v.ind) || v.ind > v.events ||
      !obj(v.ops) || !Object.entries(v.ops).every(([k, p]) => ops.includes(k as FactOp) && pair(p)) ||
      !int(v.dan, 19) || !smallList(v.clears, 19, x => int(x, 19) && x > 0) ||
      !smallList(v.strong, 4, x => fact(x)) || !smallList(v.weak, 4, x => fact(x, 1))) return null;
    return v as unknown as KakeCard;
  }
  if (slot === 'ao' || slot === 'riku') {
    if (!only(v, ['v','day','events','plays','i','t','s','u','p','strong','weak','marks']) ||
      !['plays','i','t','s','u','p'].every(k => int(v[k])) ||
      !smallList(v.strong, 3, x => typeof x === 'string' && skillKinds.has(x)) ||
      !smallList(v.weak, 3, x => typeof x === 'string' && skillKinds.has(x)) ||
      !smallList(v.marks, 4, x => typeof x === 'string' && markKinds.has(x))) return null;
    return v as unknown as KaiserCard;
  }
  if (!only(v, ['v','day','events','sessions','word','feed','peek','words','cats','feedMax','feedSmooth','prizes','found','repeats']) ||
    !['sessions','word','feed','peek','prizes','found','repeats'].every(k => int(v[k])) || !int(v.words, 40) ||
    !int(v.feedMax, 4) || !int(v.feedSmooth, 4) || !obj(v.cats) ||
    !Object.entries(v.cats).every(([k, n]) => (ioCats as readonly string[]).includes(k) && int(n))) return null;
  return v as unknown as IoCard;
}

export type Pending = {slot: SlotId; day: string; events: number; notified: number; card: Card; notifiedCard: Card|null};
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
function kaiserLines(c: KaiserCard): Section['lines'] {
  const lines: Section['lines'] = [];
  const assessed = c.i + c.t + c.s + c.u;
  const parts: string[] = [];
  if (c.plays) parts.push('すごろく・ミッション ' + c.plays + '回');
  parts.push(assessed + c.p + '問（自力 ' + c.i + '・別題で自力 ' + c.t + '）');
  lines.push({kind: 'progress', text: '📈 きょうの進度：' + parts.join('・')});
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
function ioLines(c: IoCard): Section['lines'] {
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
function nightLine(slot: SlotId, p: Pending): string {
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
  return '🌙 きのう（' + shortDay(p.day) + '）の夜のぶん：＋' + delta + unit + extra;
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
      lines.push(...(slot === 'kake' ? kakeLines(c as KakeCard) : slot === 'io' ? ioLines(c as IoCard) : kaiserLines(c as KaiserCard)));
    }
    for (const p of mine.filter(p => p.day < day).sort((a, b) => a.day < b.day ? -1 : 1)) {
      lines.push({kind: 'night', text: nightLine(slot, p)});
    }
    sections.push({slot, title: icon[slot] + ' ' + childName[slot] + '（' + appName[slot] + '）', lines});
  }
  const played = sections.filter(s => pending.some(p => p.slot === s.slot && p.day === day)).map(s => childName[s.slot]);
  const headline = played.length ? 'きょうは ' + played.join('・') + ' が がんばりました！' : 'きのうの夜の ぶんを おとどけします。';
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
      if (drop.has(l.kind)) continue;
      contents.push({type: 'text', text: l.text, size: 'sm', wrap: true, margin: 'sm', color: l.kind === 'night' ? '#486076' : '#152f47'});
    }
  }
  return {
    type: 'bubble', size: 'mega',
    body: {type: 'box', layout: 'vertical', spacing: 'sm', contents},
    footer: {type: 'box', layout: 'vertical', contents: [
      {type: 'button', style: 'primary', color: '#006b62', action: {type: 'uri', label: '📊 まなびの車窓（4人の詳細グラフ）を開く', uri: woffUrl}},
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
    if (enc.encode(body).byteLength <= FLEX_LIMIT) return body;
  }
  return JSON.stringify({content: {type: 'flex', altText: ALT_TEXT, contents: bubble({...report, sections: []}, woffUrl, new Set())}});
}
