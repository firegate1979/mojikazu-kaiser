// @vitest-environment node
// モジカズ・カイザー ⇄ family cloud: per-pilot hand-off between iPads, offline
// convergence, CAS loser, slot isolation (ao / riku), v1 upgrade and the
// numbers-only daily card that the Worker's report accepts.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { CloudSave } from './client';
import { fakeCloud } from './fakeServer';
import { kaiserAdapter, kaiserCard, kaiserRules, REPORT_SKILLS } from './kaiserCloud';
import { committedPilot, newPilotSave, pilotSaveKey, readPilotSave, type PilotId } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import { analyticsCellKey, emptyAnalyticsCounts, parentAnalyticsDayLabel, parentAnalyticsDayNumber, readParentAnalytics, recordParentAnalyticsCompletion, recordParentAnalyticsObservation, type AnalyticsObservation } from '../game/parentAnalyticsV1';
import { projectFamily } from '../family/project';
import { FAMILY_DOMAIN_IDS, FAMILY_SKILL_IDS, isSnapshot } from '../familyProjection';
import { selectParentDashboard } from '../learning/parentDashboardV101';
import { commitFoundation, newFoundation, planLesson } from '../learning/foundation';
import { recordLearning } from '../learning/learningEngine';
import { themeInfo } from '../../workers/family-woff/src/viewer';
import { readCard } from '../../workers/family-woff/src/v2/report';
import { merge3, stripLocal } from './merge3';

const ORIGIN = 'https://family.test';
function ipad(cloud: ReturnType<typeof fakeCloud>, calm: (id: PilotId) => boolean = () => true) {
  const rows = new Map<string, string>();
  const storage = {getItem: (k: string) => rows.get(k) ?? null};
  const applied: PilotId[] = [];
  const adapter = kaiserAdapter({safe: calm, apply: (id, s) => { rows.set(pilotSaveKey(id), JSON.stringify(s)); applied.push(id); return true; }}, storage, ORIGIN);
  const client = new CloudSave(adapter, cloud.origin, {indexedDB: new IDBFactory(), fetch: cloud.fetch});
  return {
    client, adapter, rows, applied,
    save(id: PilotId) { const raw = rows.get(pilotSaveKey(id)); return raw ? committedPilot(id, raw) : newPilotSave(id); },
    play(id: PilotId, fn: (s: Save) => Save) { rows.set(pilotSaveKey(id), JSON.stringify(fn(this.save(id)))); client.committed(id); },
    async login() { await client.login(); cloud.approveAll(); expect(await client.checkLogin()).toBe(true); },
  };
}
const today = new Date();
const label = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const obs = (x: Partial<AnalyticsObservation>): AnalyticsObservation =>
  ({kind: 'compose', outcome: 'independent', day: label(today), source: 'board', level: 2, lane: 'auto', mode: 'compose', fact: 'f', session: 's', guide: 0, ...x});

describe('モジカズ・カイザー family cloud', () => {
  it('continues あお on iPad B after playing on iPad A; りく stays separate; sound and name stay per iPad', async () => {
    const cloud = fakeCloud(ORIGIN);
    const a = ipad(cloud), b = ipad(cloud);
    await a.login(); await b.login();
    a.play('ao', s => ({...s, plays: 4, distance: 120, totalTests: 9, bgm: 0.1, name: 'あお',
      owned: [...s.owned, 'head:2'], seenStages: [...s.seenStages, 'hira-1' as Save['seenStages'][number]]}));
    expect((await a.client.sync('ao')).state).toBe('synced');
    b.play('ao', s => ({...s, bgm: 0.9}));
    b.play('riku', s => ({...s, plays: 1}));
    expect(await b.client.syncBeforeStart('ao', 1500)).toMatchObject({state: 'synced', changed: true});
    await b.client.sync('riku');
    expect(b.save('ao')).toMatchObject({plays: 4, distance: 120, totalTests: 9, bgm: 0.9});
    expect(b.save('ao').owned).toContain('head:2');
    expect(b.save('riku').plays).toBe(1);
    expect(cloud.slots.get('ao')?.doc).toMatchObject({plays: 4});
    expect(cloud.slots.get('riku')?.doc).toMatchObject({plays: 1});
    for (const p of cloud.pushes) for (const k of ['bgm', 'se', 'sound', 'voice', 'name', 'parentPilotLabel']) expect(p.doc).not.toHaveProperty(k);
  });

  it('offline on both iPads: laps, tests and analytics add up; unlocks union; energy is a ledger', async () => {
    const cloud = fakeCloud(ORIGIN);
    const a = ipad(cloud), b = ipad(cloud);
    await a.login(); await b.login();
    a.play('ao', s => ({...s, plays: 2, energy: 5}));
    await a.client.sync('ao'); await b.client.sync('ao');
    cloud.setMode('offline');
    a.play('ao', s => recordParentAnalyticsObservation({...s, plays: s.plays + 1, energy: s.energy - 3, owned: [...s.owned, 'wing:2']}, 'ao', obs({})));
    b.play('ao', s => recordParentAnalyticsObservation({...s, plays: s.plays + 2, energy: s.energy + 4, owned: [...s.owned, 'aura:1']}, 'ao', obs({outcome: 'supported'})));
    expect((await a.client.sync('ao')).state).toBe('offline');
    cloud.setMode('v2');
    await a.client.sync('ao'); await b.client.sync('ao'); await a.client.sync('ao');
    const day = parentAnalyticsDayNumber(today)!;
    for (const d of [a, b]) {
      const s = d.save('ao');
      expect(s.plays).toBe(5);                 // 2 + 1 + 2
      expect(s.energy).toBe(6);                // 5 − 3 + 4
      expect(s.owned).toEqual(expect.arrayContaining(['wing:2', 'aura:1']));
      const counts = (s.parentAnalyticsV1 as {days: Record<number, {counts: Record<string, number>}>}).days[day].counts;
      expect(counts).toMatchObject({independent: 1, supported: 1});
    }
  });

  it.each(['riku', 'ao'] as const)('recovers all eight domains for %s from the legacy D1 document shape', async slot => {
    const asOf = parentAnalyticsDayLabel(20817);
    const cell = (i: number, t: number, s: number, p: number, last: number) =>
      ({counts: {i, t, s, u: 0, p}, last});
    const assessed = ['count', 'word', 'compare', 'pattern', 'shape', 'order', 'memory', 'dots'] as const;
    const cells = {
      'order|3|auto|right': cell(1, 0, 0, 0, 537),
      'camera|2|auto|front': cell(0, 2, 0, 0, 569),
      'teens|3|auto|teens': cell(3, 0, 0, 0, 576),
      ...Object.fromEntries(assessed.map((kind, i) =>
        [analyticsCellKey(kind, 2, 'auto'), cell(7, 2, Number(i < 5), 0, 590+i)])),
      ...Object.fromEntries(Array.from({length: 36}, (_, i) =>
        [analyticsCellKey(FAMILY_SKILL_IDS[i % FAMILY_SKILL_IDS.length], i < FAMILY_SKILL_IDS.length ? 1 : 2, 'fixed'),
          cell(i < 18 ? 2 : 1, Number(i < 19), 0, Number(i === 35), 600+i)])),
    };
    const todayCells = Object.fromEntries(FAMILY_SKILL_IDS.slice(0, 12).map((kind, i) =>
      [analyticsCellKey(kind, 2, 'fixed'), cell(1, 0, 0, 0, 636+i)]));
    const legacy = {v: 1, owner: slot, seq: 647, startedDay: 20806, latestDay: 20817,
      lifetime: cells, evidence: {'count|2|auto|count': [
        {day: 20816, outcome: 'independent', fact: 'a', session: 'b', guide: 0, reasons: 0},
      ]}, days: {
        ...Object.fromEntries(Array.from({length: 10}, (_, i) =>
          [20806+i, {partial: true, cells: {}, counts: cell(1, 0, 0, 0, 0).counts}])),
        20816: {partial: true, cells, counts: {i: 115, t: 37, s: 5, u: 0, p: 1}},
        20817: {cells: todayCells, counts: {independent: 12, t: 0, supported: 0, u: 0, practiceOnly: 0}},
      }};
    const doc = {...newPilotSave(slot), parentAnalyticsV1: legacy};
    const committed = committedPilot(slot, JSON.stringify(doc));
    const analytics = readParentAnalytics(committed.parentAnalyticsV1, slot)!;
    expect(Object.keys(analytics.days[20816].cells)).toHaveLength(47);
    expect(Object.keys(analytics.days[20817].cells)).toHaveLength(12);
    expect(analytics.days[20816].partial).toBe(true);
    expect(analytics.days[20817].partial).toBeUndefined();
    const complete = structuredClone(legacy);
    complete.days[20816].counts.i--;
    expect(readParentAnalytics(complete, slot)?.days[20816].partial).toBeUndefined();

    const cloud = fakeCloud(ORIGIN), a = ipad(cloud);
    cloud.slots.set(slot, {resetEpoch: 0, revision: 3280, doc: stripLocal(doc,kaiserRules), manifest: {}, applied: {}, updatedAt: Date.now()});
    await a.login();
    if (slot === 'riku') {
      // A device that already persisted an incomplete day still holds the
      // legacy cloud document as its shadow for the same revision.
      const normalize = a.adapter.normalize;
      a.adapter.normalize = undefined;
      expect((await a.client.sync(slot)).state).toBe('synced');
      expect(cloud.pushes).toHaveLength(0);
      a.adapter.normalize = normalize;
      const incomplete = {...analytics, days: {
        20816: {...analytics.days[20816], cells: {}},
        20817: {...analytics.days[20817], board: 1, counts: emptyAnalyticsCounts(), cells: {}},
      }};
      a.rows.set(pilotSaveKey(slot), JSON.stringify({...committed,parentAnalyticsV1:incomplete}));
    }
    expect(await a.client.sync(slot)).toMatchObject({state: 'synced', changed: true});
    const saved = a.save(slot);
    const dashboard = selectParentDashboard(saved, slot, 14, 'auto', asOf);
    expect(dashboard.status).toBe('partial');
    expect(dashboard.days.at(-1)?.plays).toBe(slot === 'riku' ? 1 : 0);
    expect(dashboard.totals).toMatchObject({i: 60, t: 18, s: 5, n: 83});
    expect(dashboard.skills.find(s => s.kind === 'count')?.representative).toMatchObject({observationDays: 1, evidence: {i: 1}});
    const snapshot = projectFamily(saved, slot, asOf);
    expect(isSnapshot(snapshot)).toBe(true);
    expect(snapshot.views.find(v => v.period === 14 && v.lane === 'auto')?.domains).toEqual(
      FAMILY_DOMAIN_IDS.map((id, i) => ({id, rate: 7/(i < 5 ? 10 : 9), level: 2, observed: 1, n: i < 5 ? 10 : 9, i: 7})),
    );
    expect(cloud.slots.get(slot)?.doc?.parentAnalyticsV1).toEqual(saved.parentAnalyticsV1);
    expect(cloud.pushes).toHaveLength(1);
    expect((await a.client.sync(slot)).state).toBe('synced');
    expect(cloud.pushes).toHaveLength(1);
  });

  it('adds both iPads’ same-cell deltas against a legacy shadow and mixed-key remote', async () => {
    const cloud = fakeCloud(ORIGIN), a = ipad(cloud), b = ipad(cloud);
    const legacy = (save: Save) => {
      const a = readParentAnalytics(save.parentAnalyticsV1, 'riku')!;
      const day = a.latestDay, row = a.days[day];
      const key = analyticsCellKey('compose', 2, 'auto');
      const short = ({independent: i, recoveredTransfer: t, supported: s, unresolved: u, practiceOnly: p}: typeof row.counts) =>
        ({i, t, s, u, p});
      return {...save, parentAnalyticsV1: {...a, days: {...a.days, [day]: {...row,
        counts: short(row.counts), cells: {...row.cells, [key]: {...row.cells[key], counts: short(row.cells[key].counts)}},
      }}}};
    };
    const play = (s: Save) => recordParentAnalyticsObservation(s, 'riku', obs({}));
    const base = play(newPilotSave('riku'));
    cloud.slots.set('riku', {resetEpoch: 0, revision: 1, doc: legacy(base), manifest: {}, applied: {}, updatedAt: Date.now()});
    await a.login(); await b.login();
    for (const ipad of [a, b]) {
      const normalize = ipad.adapter.normalize;
      ipad.adapter.normalize = undefined;
      expect((await ipad.client.sync('riku')).state).toBe('synced');
      ipad.adapter.normalize = normalize;
      ipad.play('riku', s => recordParentAnalyticsObservation(play(s), 'riku', obs({kind: 'mora', mode: 'first'})));
    }
    expect((await a.client.sync('riku')).state).toBe('synced');
    cloud.slots.get('riku')!.doc = legacy(a.save('riku'));
    expect((await b.client.sync('riku')).state).toBe('synced');
    expect((await a.client.sync('riku')).state).toBe('synced');
    for (const ipad of [a, b]) {
      const a = readParentAnalytics(ipad.save('riku').parentAnalyticsV1, 'riku')!;
      expect(a.days[a.latestDay]).toMatchObject({counts: {independent: 5}, cells: {
        'compose|2|auto|compose': {counts: {independent: 3}},
        'mora|2|auto|first': {counts: {independent: 2}},
      }});
      expect(a.days[a.latestDay].partial).toBeUndefined();
    }
  });

  it('rejects another pilot’s document and never overwrites a save that changed meanwhile', async () => {
    const cloud = fakeCloud(ORIGIN);
    const a = ipad(cloud);
    await a.login();
    a.play('riku', s => ({...s, plays: 3}));
    const riku = a.adapter.read('riku');
    expect(a.adapter.validate('ao', riku.doc!)).toBe(false);
    a.play('ao', s => ({...s, plays: 1}));
    const stale = a.adapter.read('ao');
    a.play('ao', s => ({...s, plays: 2}));
    expect(a.adapter.write('ao', stale.doc!, stale.token)).toBe(false);
    expect(a.applied).toEqual([]);
    expect(a.save('ao').plays).toBe(2);
  });

  it('keeps the pilot being played untouched until its title / home screen', async () => {
    const cloud = fakeCloud(ORIGIN);
    let calm = false;
    const a = ipad(cloud, () => calm), b = ipad(cloud);
    await a.login(); await b.login();
    b.play('ao', s => ({...s, plays: 7}));
    await b.client.sync('ao');
    a.play('ao', s => s);
    expect((await a.client.sync('ao')).state).toBe('deferred');
    calm = true;
    await a.client.sync('ao');
    expect(a.save('ao').plays).toBe(7);
  });

  it('upgrades a device paired with the v1 family link without a new login', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    const {device} = await import('../family/store');
    const keys = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify']) as CryptoKeyPair;
    await device('riku', () => ({slot: 'riku', origin: ORIGIN, deviceId: 'W'.repeat(24), key: keys.privateKey, state: 'active', pairEpoch: 1, resetEpoch: 0, revision: 2}));
    const cloud = fakeCloud(ORIGIN);
    const a = ipad(cloud);
    a.play('riku', s => ({...s, plays: 2}));
    expect((await a.client.sync('riku')).state).toBe('synced');
    expect(await a.client.status()).toMatchObject({device: 'active', legacy: true});
    vi.unstubAllGlobals();
  });

  it('syncs quantity and kana observations between devices and merges concurrent settings and progress', async () => {
    const cloud = fakeCloud(ORIGIN);
    const a = ipad(cloud), b = ipad(cloud);
    await a.login(); await b.login();
    const quantity = commitFoundation(newFoundation('ao'), {
      id: 'count:1', source: 'count', plan: {kind: 'quantity', task: 'count', value: 4, choices: [3,4,5], dots: 2},
    }, 'ow-session', 'quantity-counted');
    const foundationV1 = commitFoundation(quantity, {
      id: 'read:1', source: 'switch', plan: {kind:'kana',stage:'K0',letter:'あ',choices:[],level:0},
    }, 'ow-session', 'kana-explored');
    a.play('ao', s => recordParentAnalyticsObservation({...s, foundationV1, plays: 1}, 'ao', obs({})));
    expect((await a.client.sync('ao')).state).toBe('synced');
    expect((await b.client.sync('ao')).state).toBe('synced');
    const doc = cloud.slots.get('ao')?.doc;
    expect(doc).toMatchObject({plays: 1});
    expect(doc?.foundationV1).toMatchObject({quantity:foundationV1.quantity});
    expect(b.save('ao').foundationV1?.quantity).toEqual(foundationV1.quantity);
    expect(a.save('ao').foundationV1?.quantity).toEqual(foundationV1.quantity);
    expect(a.save('ao').foundationV1?.kanaProgress?.letters.あ).toEqual({level:1});
    expect(b.save('ao').foundationV1?.kanaProgress?.letters.あ).toEqual({level:1});
    a.play('ao',s => ({...s,foundationV1:{...s.foundationV1!,policy:{...s.foundationV1!.policy,kana:'on'}}}));
    b.play('ao',s => ({...s,foundationV1:commitFoundation(s.foundationV1!,{
      id:'count:2',source:'count',plan:{kind:'quantity',task:'count',value:5,choices:[3,4,5],dots:2},
    },'other-session','quantity-counted')}));
    await a.client.sync('ao'); await b.client.sync('ao'); await a.client.sync('ao');
    for (const d of [a,b]) {
      expect(d.save('ao').foundationV1?.policy.kana).toBe('on');
      expect(d.save('ao').foundationV1?.quantity?.dots).toBe(1);
      expect(d.save('riku').foundationV1).toBeUndefined();
    }
    const card = kaiserCard(a.save('ao'), 'ao', parentAnalyticsDayNumber(today)!)!;
    expect(readCard('ao', card)).not.toBeNull();
  });

  it('checks a disputed number progression once at the next eligible question', () => {
    const foundationV1 = newFoundation('ao');
    const shadow = {foundationV1};
    const local = {foundationV1:{...foundationV1,total:5}};
    const remote = {foundationV1:{...foundationV1,total:4}};
    const merged = merge3(shadow,local,remote,{rules:kaiserRules,preferLocal:false}).foundationV1;
    expect(merged.total).toBe(4);
    const check = planLesson('ao',merged,{kind:'compose'},100);
    expect(check).toMatchObject({kind:'probe',check:true});
    const completed = commitFoundation(merged,{id:'confirmation',source:'board',plan:check!},'session','probe-correct');
    expect(planLesson('ao',completed,{kind:'compose'},100)).toMatchObject({kind:'fill'});
  });

  it('builds a daily card the Worker report accepts (skills, marks, no names)', () => {
    let s = newPilotSave('ao');
    for (const o of [obs({}), obs({fact: 'g'}), obs({fact: 'h'}), obs({kind: 'teens', mode: 'teens', outcome: 'unresolved'}),
      obs({kind: 'teens', mode: 'teens', outcome: 'supported', fact: 'k'}), obs({kind: 'read', mode: 'visual', outcome: 'practiceOnly', lane: 'focus'})]) {
      s = recordParentAnalyticsObservation(s, 'ao', o);
    }
    s = recordParentAnalyticsCompletion(s, 'ao', label(today), 'board');
    const card = kaiserCard(s, 'ao', parentAnalyticsDayNumber(today)!)!;
    expect(card).toMatchObject({v: 1, day: label(today), plays: 1, i: 3, s: 1, u: 1, p: 1, strong: ['compose'], weak: ['teens']});
    expect(card.events).toBe(6);
    expect(readCard('ao', card)).not.toBeNull();
    expect(JSON.stringify(card)).not.toMatch(/あお|りく/);
    // every analytics skill the app can record is known to the report
    for (const k of REPORT_SKILLS) expect(Object.keys(themeInfo)).toContain(k);
  });

  it('sends the cards of today, yesterday and the day before (play synced two days late still reaches the report)', () => {
    const back = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - n, 12);
    let s = newPilotSave('ao');
    for (const n of [3, 2, 1, 0]) s = recordParentAnalyticsObservation(s, 'ao', obs({day: label(back(n)), session: 's' + n}));
    const adapter = kaiserAdapter({safe: () => true, apply: () => true}, {getItem: () => null} as never);
    const cards = adapter.cards('ao', s as never);
    expect(cards.map(c => c.day)).toEqual([label(back(2)), label(back(1)), label(back(0))]);   // ≤ 3: the Worker's limit and window
    for (const c of cards) expect(readCard('ao', c)).not.toBeNull();
  });
  it('a lowered level survives the merge: the other iPad gets it, and an un-calibrated copy cannot raise it again', async () => {
    const cloud = fakeCloud(ORIGIN), a = ipad(cloud), b = ipad(cloud);
    await a.login(); await b.login();
    const track = {recommended: 4, autoInitialized: true, guide: 0, independent: 12, recoveredTransfer: 0, supported: 8,
      unresolved: 0, practiceOnly: 0, byMode: {}, window: []};
    const old = JSON.stringify({...newPilotSave('riku'), learningEngineV1: {v: 1, owner: 'riku', recent: [], skills: {memory: track}}});
    for (const pad of [a, b]) pad.rows.set(pilotSaveKey('riku'), old);
    const read = (pad: typeof a) => readPilotSave('riku', {getItem: k => pad.rows.get(k) ?? null}); // what the app opens
    const level = (pad: typeof a) => read(pad).learningEngineV1!.skills.memory.recommended;
    a.play('riku', () => ({...read(a), plays: 1}));
    expect((await a.client.sync('riku')).state).toBe('synced');
    expect((await b.client.sync('riku')).state).toBe('synced');
    expect([level(a), level(b)]).toEqual([3, 3]);
    // B struggles twice more; A only collects a part at the same time.
    const s0 = read(b).learningEngineV1;
    b.play('riku', () => ({...read(b), learningEngineV1: ['x', 'y'].reduce((e, id) => recordLearning(e, {owner: 'riku', skill: 'memory', mode: 'memory',
      id, session: id, fact: id, level: 3, outcome: 'supported'}), s0)}));
    a.play('riku', () => ({...read(a), owned: [...read(a).owned, 'head:2']}));
    for (const pad of [b, a, b]) expect((await pad.client.sync('riku')).state).toBe('synced');
    for (const pad of [a, b]) {
      expect(level(pad)).toBe(2);
      expect(pad.save('riku').owned).toContain('head:2');
    }
  });
});
