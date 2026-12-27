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
import { parentAnalyticsDayNumber, recordParentAnalyticsCompletion, recordParentAnalyticsObservation, type AnalyticsObservation } from '../game/parentAnalyticsV1';
import { commitFoundation, newFoundation, planLesson } from '../learning/foundation';
import { recordLearning } from '../learning/learningEngine';
import { themeInfo } from '../../workers/family-woff/src/viewer';
import { readCard } from '../../workers/family-woff/src/v2/report';
import { merge3 } from './merge3';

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
