// モジカズ・カイザー ⇄ family cloud (slots "ao" and "riku", one document each).
// The document is the pilot save minus this device's sound / name settings.
// Rules: collections and records only grow, counters / analytics evidence add
// each device's own change, coupled game state (journey, auto-gacha, learning
// engine, in-progress run) follows the side with the newer activity as one
// whole, so the existing consistency checks keep holding. A merged document
// that fails those checks is never applied (the client then keeps a side and
// backs up the other). Remote changes for the pilot being played are applied
// only on the title / home screens.
import { CloudSave, type CloudAdapter, type Doc } from './client';
import {flushCogReports} from '../cog/localReport';
import { deepEqual, merge3, stripLocal, type Rules } from './merge3';
import { newFoundation, readFoundation, unlockedQuantity, type FoundationV1 } from '../learning/foundation';
import type {DigitProgress} from '../learning/numeralFoundation';
import {quantityStart} from '../learning/quantity';
import { kanaLetters } from '../learning/kanaDictionary';
import { readFoundationDays } from '../learning/foundationReport';
import { foundationDomains, readFoundationCommands, type FoundationCommands } from '../learning/foundationRemote';
import { committedPilot, newPilotSave, isPilotId, pilotIds, pilotSaveKey, type PilotId } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import { parentAnalyticsDayLabel, parentAnalyticsDayNumber, parseAnalyticsCellKey, readParentAnalytics, recoverParentAnalyticsBase, type AnalyticsCounts } from '../game/parentAnalyticsV1';
import { projectFamily } from '../family/project';
import { device } from '../family/store';

export const FAMILY_ORIGIN = 'https://mojikazu-family-woff.kichijoji-osaki-clinic.workers.dev';
const ORIGIN = (import.meta as {env?: Record<string, string|undefined>}).env?.VITE_FAMILY_SYNC_ORIGIN ?? FAMILY_ORIGIN;
/** Device-only (never uploaded, never overwritten): sound, the kana name, the parent's label. */
export const KAISER_LOCAL = ['sound', 'voice', 'bgmOn', 'seOn', 'bgm', 'se', 'reducedFx', 'name', 'parentPilotLabel', 'journeyReadOnly'] as const;

const cell = (base: string): Rules => [
  ...(['independent', 'recoveredTransfer', 'supported', 'unresolved', 'practiceOnly'] as const).map(k => [base + '.counts.' + k, 'add'] as const),
  [base + '.last', 'max'],
];
const numberState = ({stage,total,window,recovery,coverage,quantity,last}: FoundationV1) =>
  ({stage,total,window,recovery,coverage,quantity,last});
const numberRules: Rules = [['state','lww']];
const mergeNumeralDigit: Extract<Rules[number][1], Function> = (_shadow, local, remote, preferLocal) => {
  const l = local as DigitProgress, r = remote as DigitProgress;
  if (l.mastered || r.mastered) return l.mastered ? l : r;
  if (l.level === 3 && r.level === 3 && l.session && r.session && l.session !== r.session)
    return {level: 3, session: preferLocal ? l.session : r.session, mastered: true};
  return preferLocal ? l : r;
};
const foundationRules: Rules = [
  ['policy.*','lww'], ['kanaProgress.letters.*','lww'], ['kanaProgress.priority','lww'],
  ['kanaProgress.recent','lww'], ['kanaProgress.turn','lww'], ['kanaProgress.lastReview','lww'], ['lastKana','lww'],
  ['numerals.digits.*',mergeNumeralDigit], ['numerals.recent','lww'], ['lastNumeral','lww'],
  ['remote.*','max'], ['review.*','lww'], ['days.*.events','add'],
  ['days.*.topics',(_base,local,remote,preferLocal) => {
    const l=Array.isArray(local)?local:[], r=Array.isArray(remote)?remote:[];
    return [...new Set(preferLocal?[...r,...l]:[...l,...r])].slice(-3);
  }], ['days.*.*','union'],
];
function mergeFoundation(shadow:unknown, local:unknown, remote:unknown, preferLocal:boolean) {
  const id = (local as FoundationV1).owner;
  const l = readFoundation(local,id), r = readFoundation(remote,id), s = readFoundation(shadow,id);
  if (!l || !r) return l ?? r;
  const numeric = merge3(s && {state:numberState(s)}, {state:numberState(l)}, {state:numberState(r)},
    {rules:numberRules,preferLocal}).state;
  const next = merge3(s,l,r,{rules:foundationRules,preferLocal});
  next.policy = {...next.policy};
  for (const domain of foundationDomains) {
    const a = l.remote?.[domain] ?? 0, b = r.remote?.[domain] ?? 0;
    if (a !== b) next.policy[domain] = a > b ? l.policy[domain] : r.policy[domain];
  }
  const conflict = (base:unknown, a:unknown, b:unknown) =>
    !deepEqual(a,b) && !deepEqual(base,a) && !deepEqual(base,b);
  const numbers = !!s && conflict(numberState(s),numberState(l),numberState(r));
  const kana = s && kanaLetters.find(k => conflict(s.kanaProgress?.letters[k],l.kanaProgress?.letters[k],r.kanaProgress?.letters[k]));
  const review = numbers || kana ? {...next.review,...(numbers ? {numbers:true} : {}),...(kana ? {kana} : {})} : next.review;
  if (next.numerals) {
    const quantity = numeric.quantity ?? quantityStart;
    numeric.quantity = l.quantity?.max === 10 || r.quantity?.max === 10
      ? {...quantity, max: 10} : unlockedQuantity(quantity, next.numerals);
  }
  return {...next,...numeric,review,days:readFoundationDays(next.days),lessons:undefined};
}

export const kaiserRules: Rules = [
  ['foundationV1',mergeFoundation], ['foundationV1.lessons','local'],
  ['kotobaV1.domains.*','lww'], ['kotobaV1.boardWord','add'], ['kotobaV1.boardStory','add'],
  ['foundationV1.days.*.events','add'],
  ...KAISER_LOCAL.map(k => [k, 'local'] as const), ['energyCheckV1','local'],
  ['familyResetV102', 'max'], ['playSettingsVersion', 'max'],
  ['owned', 'union'], ['collected', 'union'], ['seenStages', 'union'], ['known', 'union'],
  ['stars.*', 'max'], ['numbers.*', 'max'], ['read.*', 'max'], ['trace.*', 'max'], ['brain.*', 'max'],
  ['cardCount', 'max'], ['stampDays', 'max'], ['moraCourse', 'max'],
  ['plays', 'add'], ['distance', 'add'], ['totalTests', 'add'], ['energy', 'add'], ['capsuleGauge', 'add'], ['stamps', 'add'],
  ['titanV1.met.*','add'], ['titanV1.lost.*','add'], ['titanV1.won.*','add'], ['titanV1.from.*','min'],
  ['giantEnergy.charge', 'add'], ['giantEnergy.bonus', 'add'], ['giantEnergy.used', 'add'],
  ['brainStats.*.seen', 'add'], ['brainStats.*.first', 'add'], ['quick.*.seen', 'add'], ['quick.*.fast', 'add'],
  ['todayRuns', 'max'], ['cognitiveDaily', 'max'], ['day', 'lww'], ['tests', 'lww'],
  // parent analytics: evidence of both iPads adds up, calendar bits OR, milestones union
  ['parentAnalyticsV1.v', 'max'], ['parentAnalyticsV1.owner', 'lww'], ['parentAnalyticsV1.seq', 'max'],
  ['parentAnalyticsV1.startedDay', 'min'], ['parentAnalyticsV1.latestDay', 'max'],
  ['parentAnalyticsV1.days.*.mission', 'add'], ['parentAnalyticsV1.days.*.board', 'add'], ['parentAnalyticsV1.days.*.practice', 'add'],
  ...cell('parentAnalyticsV1.days.*'), ...cell('parentAnalyticsV1.days.*.cells.*'), ...cell('parentAnalyticsV1.lifetime.*'),
  ['parentAnalyticsV1.days.*.partial', 'or'], ['parentAnalyticsV1.limited', 'or'],
  ['parentAnalyticsV1.activeBits.*', 'bitor'], ['parentAnalyticsV1.practiceBits.*', 'bitor'],
  ['parentAnalyticsV1.stable.*', 'or'], ['parentAnalyticsV1.milestones', 'union'], ['parentAnalyticsV1.evidence', 'lww'],
  // coupled state: one side as a whole (newer activity), never field-by-field
  ...(['journeyV1', 'autoGachaV100', 'progressionV91', 'wanted', 'learningEngineV1', 'parentFocusV101', 'robot', 'progressSettings',
    'sugoroku', 'sugorokuReward', 'voucherRevealV91', 'stagePick', 'cognitiveProgress', 'cognitiveRun', 'cognitiveResume', 'cognitiveSerial',
    'spatialExercises', 'spatialScores', 'shareExercise', 'shareProgress', 'gridMapExercise', 'gridMapProgress', 'storyExercise',
    'storyProgress', 'balanceExercise', 'balanceProgress', 'foldExercise', 'foldProgress', 'setPity', 'duplicateStreak', 'limit',
    'focus', 'featured', 'eyeBreak', 'rival', 'dotsProgress', 'tangramProgress', 'parentAnalyticsLimitedV1'] as const)
    .map(k => [k, 'lww'] as const),
];

function readDoc(id: PilotId, doc: Doc): Save|null {
  try { return committedPilot(id, JSON.stringify(doc)); } catch { return null; }
}
/** Monotone totals: the Worker refuses a document that would make one smaller. */
export function kaiserManifest(save: Save): Record<string, number> {
  return {plays: save.plays ?? 0, totalTests: save.totalTests ?? 0, distance: save.distance ?? 0};
}

const outcomes: (keyof AnalyticsCounts)[] = ['independent', 'recoveredTransfer', 'supported', 'unresolved', 'practiceOnly'];
const marks = new Set(['independent', 'transfer', 'stable', 'world', 'gate']);
/** Skill kinds the family report knows (kept equal to the Worker's list by a test). */
export const REPORT_SKILLS = new Set(['count', 'pods', 'load', 'complement', 'teens', 'read', 'word', 'trace', 'shape', 'pattern', 'compare',
  'order', 'odd', 'memory', 'maze', 'dots', 'tangram', 'compose', 'mora', 'bridge', 'camera', 'turntable', 'cargo', 'share', 'gridMap',
  'story', 'balance', 'fold']);

/** One day for the 21:00 report: numbers and fixed skill IDs only. */
export function kaiserCard(save: Save, id: PilotId, dayNumber: number) {
  const a = readParentAnalytics(save.parentAnalyticsV1, id);
  const d = a?.days[dayNumber];
  const [i, t, s, u, p] = outcomes.map(k => d?.counts[k] ?? 0);
  const day = parentAnalyticsDayLabel(dayNumber);
  const foundation = save.foundationV1?.days?.[day];
  const events = i + t + s + u + p + (foundation?.events ?? 0);
  if (!events) return null;
  const bySkill = new Map<string, AnalyticsCounts>();
  for (const [key, c] of Object.entries(d?.cells ?? {})) {
    const k = parseAnalyticsCellKey(key);
    if (!k || k.lane !== 'auto' || !REPORT_SKILLS.has(k.kind)) continue;
    const sum = bySkill.get(k.kind) ?? {independent: 0, recoveredTransfer: 0, supported: 0, unresolved: 0, practiceOnly: 0};
    for (const o of outcomes) sum[o] += c.counts[o] ?? 0;
    bySkill.set(k.kind, sum);
  }
  const rows = [...bySkill.entries()].map(([kind, c]) => ({kind, ...c, done: c.independent + c.recoveredTransfer + c.supported + c.unresolved}));
  const strong = rows.filter(r => r.independent >= 2 && (r.independent + r.recoveredTransfer) / Math.max(1, r.done) >= 0.8)
    .sort((x, y) => y.independent - x.independent || (x.kind < y.kind ? -1 : 1)).slice(0, 3).map(r => r.kind);
  const weak = rows.filter(r => !strong.includes(r.kind) && (r.unresolved >= 1 || r.supported + r.unresolved >= 2))
    .sort((x, y) => y.unresolved - x.unresolved || (y.supported + y.unresolved) - (x.supported + x.unresolved) || (x.kind < y.kind ? -1 : 1))
    .slice(0, 2).map(r => r.kind);
  const got = [...new Set((a?.milestones ?? []).filter(m => m.day === dayNumber && marks.has(m.kind)).map(m => m.kind))].slice(0, 4);
  return {v: 1, day, events, plays: (d?.mission ?? 0) + (d?.board ?? 0),
    i, t, s, u, p, strong, weak, marks: got, ...(foundation ? {foundation} : {})};
}

const kaiserEpoch = (d: {familyResetV102?:unknown}) => Number(d.familyResetV102) || 0;
type Hooks = {safe: (id: PilotId) => boolean; apply: (id: PilotId, save: Save, token: string|null) => boolean};
function applyCommands(save: Save, id: PilotId, commands: FoundationCommands): Save {
  const current = save.foundationV1;
  const remote = {...current?.remote};
  const policy = {...(current ?? newFoundation(id)).policy};
  let changed = false;
  for (const domain of foundationDomains) {
    const command = commands[domain];
    if (!command || command.revision <= (remote[domain] ?? 0)) continue;
    remote[domain] = command.revision;
    policy[domain] = command.mode;
    changed = true;
  }
  return changed ? {...save, foundationV1:{...(current ?? newFoundation(id)),policy,remote}} : save;
}

const pendingCommands: Partial<Record<PilotId,FoundationCommands>> = {};
export const applyKaiserFoundationCommands = (save: Save, id: PilotId) =>
  pendingCommands[id] ? applyCommands(save,id,pendingCommands[id]) : save;

export function kaiserAdapter(hooks: Hooks, storage: Pick<Storage, 'getItem'> = globalThis.localStorage, origin = ORIGIN,
  received?: (id:PilotId, commands:FoundationCommands) => void): CloudAdapter {
  return {
    app: 'kaiser', slots: pilotIds, schemaV: 1, rules: kaiserRules,
    normalize(slot, doc) {
      const analytics = isPilotId(slot) && readParentAnalytics(doc.parentAnalyticsV1,slot);
      return analytics && analytics!==doc.parentAnalyticsV1 ? {...doc,parentAnalyticsV1:analytics} : doc;
    },
    recoverLocal(slot, local, shadow, normalizedShadow) {
      const analytics = isPilotId(slot) && recoverParentAnalyticsBase(
        local.parentAnalyticsV1,shadow.parentAnalyticsV1,normalizedShadow.parentAnalyticsV1,slot);
      return analytics ? {...local,parentAnalyticsV1:analytics} : local;
    },
    read(slot) {
      const id = slot as PilotId;
      const raw = storage.getItem(pilotSaveKey(id));
      if (raw === null) return {doc: null, token: null};
      try {
        const doc = committedPilot(id, raw);
        return {doc: doc as unknown as Doc, token: raw};
      } catch { return {doc: null, token: raw}; }
    },
    write(slot, doc, token) {
      const id = slot as PilotId;
      if (!isPilotId(id) || storage.getItem(pilotSaveKey(id)) !== token) return false;
      const merged = readDoc(id, doc);
      if (!merged) return false;
      let local: Save|undefined;
      try { local = token === null ? undefined : committedPilot(id, token); } catch { return false; }
      const next = {...merged} as Record<string, unknown>;
      for (const k of KAISER_LOCAL) {
        if (local && (local as Record<string, unknown>)[k] !== undefined) next[k] = (local as Record<string, unknown>)[k];
        else if (!local) delete next[k];
      }
      if (merged.foundationV1 && local?.foundationV1 && kaiserEpoch(merged) === kaiserEpoch(local)) {
        next.foundationV1 = {...merged.foundationV1,lessons:local.foundationV1.lessons};
      }
      if (local?.energyCheckV1 && kaiserEpoch(merged)===kaiserEpoch(local)) next.energyCheckV1=local.energyCheckV1;
      else delete next.energyCheckV1;
      return hooks.apply(id, next as Save, token);
    },
    applyPull(slot, doc, metadata) {
      if (!isPilotId(slot)) return doc;
      const commands = readFoundationCommands(metadata);
      received?.(slot,commands);
      if (!Object.keys(commands).length) return doc;
      const source = doc ?? newPilotSave(slot) as unknown as Doc;
      const changed = applyCommands(source as Save,slot,commands);
      if (changed === source) return doc;
      return stripLocal(changed as unknown as Doc,kaiserRules);
    },
    epoch: kaiserEpoch,
    validate: (slot, d) => isPilotId(slot) && readDoc(slot, d) !== null,
    manifest: d => {
      const s = d as unknown as Save;
      return {plays: Number(s.plays) || 0, totalTests: Number(s.totalTests) || 0, distance: Number(s.distance) || 0};
    },
    cards(slot, d) {
      const save = readDoc(slot as PilotId, d);
      const today = parentAnalyticsDayNumber(new Date());
      if (!save || today === undefined) return [];
      // today, yesterday and the day before (the Worker accepts ≤ 3 cards from
      // that window): play synced a day or two late still reaches the report.
      return [today - 2, today - 1, today].map(n => kaiserCard(save, slot as PilotId, n)).filter(Boolean) as never;
    },
    view(slot, d) {
      const save = readDoc(slot as PilotId, d);
      try { return save ? projectFamily(save, slot as PilotId) : null; } catch { return null; }
    },
    safe: slot => isPilotId(slot) && hooks.safe(slot),
    async legacy() {
      // A device already paired (v1, per child) keeps its key: no new login.
      for (const id of pilotIds) {
        const link = await device(id).catch(() => undefined);
        if (link && link.state === 'active' && link.origin === new URL(origin).origin) return {deviceId: link.deviceId, slot: id, key: link.key};
      }
    },
  };
}

let hooks: Hooks = {safe: () => false, apply: () => false};
const adapter=kaiserAdapter({safe: id => hooks.safe(id), apply: (id, s, t) => hooks.apply(id, s, t)}, globalThis.localStorage, ORIGIN,
  (id,commands) => { pendingCommands[id] = commands; });
adapter.afterSync=id=>{if(isPilotId(id))void flushCogReports(id,kaiserCloud)};
export const kaiserCloud = new CloudSave(adapter, ORIGIN);
export function bindKaiserCloud(next: Hooks) { hooks = next; }

// ---------------------------------------------------------------- start gate
let loading = false;
const fans = new Set<() => void>();
export const cloudLoading = {
  get: () => loading,
  subscribe(fn: () => void) { fans.add(fn); return () => { fans.delete(fn); }; },
};
const setLoading = (v: boolean) => { loading = v; fans.forEach(fn => fn()); };
/** Pilot select / はっしん: pull this pilot's cloud progress first (0.3–1.5 s), then start. */
export function beforePlay(id: PilotId, then: () => void) { kaiserCloud.beforePlay(id, then, setLoading); }
