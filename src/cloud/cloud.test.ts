// @vitest-environment node
// Shared cloud-save engine tests (identical in the three apps).
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { CloudSave, type CloudAdapter } from './client';
import { fakeCloud } from './fakeServer';
import { deepEqual, merge3, stripLocal, type Rules } from './merge3';

const rules: Rules = [
  ['volume', 'local'], ['owned', 'union'], ['best', 'max'], ['plays', 'add'], ['coins', 'add'], ['flags.*', 'or'],
  ['log', {by: 'at', limit: 5, sort: true}], ['level', 'lww'], ['days.*.n', 'add'], ['epoch', 'max'],
];
describe('merge3', () => {
  const S = {owned: ['a'], best: 3, plays: 10, coins: 5, flags: {x: false}, level: 2, days: {d1: {n: 1}}, log: [{at: 1}], epoch: 0};
  it('takes the only side that changed (device hand-off)', () => {
    const R = {...S, plays: 14, owned: ['a', 'b'], level: 3};
    expect(merge3(S, S, R, {rules, preferLocal: true})).toEqual(R);
    expect(merge3(S, R, S, {rules, preferLocal: false})).toEqual(R);
  });
  it('keeps both devices’ offline progress: union, max, add, ledger, keyed logs', () => {
    const L = {...S, owned: ['a', 'b'], best: 5, plays: 12, coins: 2, flags: {x: true}, level: 1, days: {d1: {n: 3}, d2: {n: 1}}, log: [{at: 1}, {at: 3}]};
    const R = {...S, owned: ['a', 'c'], best: 4, plays: 13, coins: 9, level: 4, days: {d1: {n: 2}}, log: [{at: 1}, {at: 2}]};
    const M = merge3(S, L, R, {rules, preferLocal: false});
    expect(M.owned.sort()).toEqual(['a', 'b', 'c']);
    expect(M.best).toBe(5);
    expect(M.plays).toBe(15);            // 10 + 2 (L) + 3 (R)
    expect(M.coins).toBe(6);             // 5 − 3 spent on L + 4 earned on R
    expect(M.flags.x).toBe(true);
    expect(M.level).toBe(4);             // newer activity side (R)
    expect(M.days).toEqual({d1: {n: 4}, d2: {n: 1}});
    expect(M.log.map(e => e.at)).toEqual([1, 2, 3]);
    expect(merge3(S, L, R, {rules, preferLocal: true}).level).toBe(1);
  });
  it('counts the same offline change made on both devices twice (both played a round)', () => {
    const L = {...S, plays: 11, days: {d1: {n: 2}}, best: 4, owned: ['a', 'b']};
    const R = {...S, plays: 11, days: {d1: {n: 2}}, best: 4, owned: ['a', 'b']};
    const M = merge3(S, L, R, {rules, preferLocal: false});
    expect(M.plays).toBe(12);
    expect(M.days).toEqual({d1: {n: 3}});
    expect(M.best).toBe(4);
    expect(M.owned).toEqual(['a', 'b']);
    expect(merge3(S, S, S, {rules, preferLocal: false})).toEqual(S);
  });
  it('first join without a shadow never double-counts a copied history', () => {
    const L = {...S, plays: 12}, R = {...S, plays: 14};
    expect(merge3(undefined, L, R, {rules, preferLocal: false}).plays).toBe(14);
  });
  it('leaves device-only fields alone and strips them for upload', () => {
    const L = {...S, volume: 0.2}, R = {...S, volume: 0.9, plays: 11};
    expect((merge3(S, L, R, {rules, preferLocal: false}) as Record<string, unknown>).volume).toBe(0.2);
    expect(stripLocal(L, rules)).not.toHaveProperty('volume');
  });
});

type Toy = {epoch: number; plays: number; coins: number; owned: string[]; volume?: number; photo?: string};
function toyDevice(cloud: ReturnType<typeof fakeCloud>, fetchImpl = cloud.fetch) {
  let save: Toy|null = null;
  let token = 0;
  let calm = true;
  const adapter: CloudAdapter = {
    app: 'io', slots: ['io'], schemaV: 1, rules,
    read: () => ({doc: save && {epoch: save.epoch, plays: save.plays, coins: save.coins, owned: save.owned, volume: save.volume}, token: String(token)}),
    write: (_slot, doc, t) => {
      if (t !== String(token)) return false;
      save = {...(doc as Toy), volume: save?.volume, photo: save?.photo};
      token++;
      return true;
    },
    epoch: d => (d as Toy).epoch, validate: () => true,
    manifest: d => ({plays: (d as Toy).plays, owned: (d as Toy).owned.length}),
    cards: (_s, d) => [{v: 1, day: '2028-01-01', events: (d as Toy).plays}],
    view: () => null, safe: () => calm,
  };
  const client = new CloudSave(adapter, cloud.origin, {indexedDB: new IDBFactory(), fetch: fetchImpl});
  return {
    client,
    get save() { return save; },
    set(next: Toy) { save = next; token++; client.committed('io'); },
    calm(v: boolean) { calm = v; },
    async login() { await client.login(); cloud.approveAll(); expect(await client.checkLogin()).toBe(true); },
  };
}

describe('CloudSave client (fake Worker)', () => {
  it('hands play from iPad A to iPad B on start, and converges after offline play on both', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud), b = toyDevice(cloud);
    await a.login(); await b.login();
    a.set({epoch: 0, plays: 3, coins: 5, owned: ['x'], volume: 0.1, photo: 'JPEG-BYTES'});
    expect((await a.client.sync('io')).state).toBe('synced');
    // Device B opens: the cloud progress is applied before play starts.
    const started = await b.client.syncBeforeStart('io');
    expect(started).toMatchObject({state: 'synced', changed: true, timedOut: false});
    expect(b.save).toMatchObject({plays: 3, coins: 5, owned: ['x']});
    // Both play offline.
    cloud.setMode('offline');
    a.set({...a.save!, plays: 5, coins: 2, owned: ['x', 'y']});
    b.set({...b.save!, plays: 4, coins: 9, owned: ['x', 'z']});
    expect((await a.client.sync('io')).state).toBe('offline');
    cloud.setMode('v2');
    await a.client.sync('io'); await b.client.sync('io'); await a.client.sync('io');
    for (const d of [a, b]) {
      expect(d.save!.plays).toBe(6);       // 3 + 2 + 1
      expect(d.save!.coins).toBe(6);       // 5 − 3 + 4
      expect(d.save!.owned.sort()).toEqual(['x', 'y', 'z']);
    }
    expect(a.save!.volume).toBe(0.1);      // device-local setting kept
    // Photos and device-only values never leave the device.
    for (const p of cloud.pushes) {
      expect(p.bytes).not.toContain('JPEG-BYTES');
      expect(p.doc).not.toHaveProperty('volume');
    }
  });
  it('does not double count after a lost ACK (applied opSeq receipt)', async () => {
    const cloud = fakeCloud();
    const lossy = cloud.dropNextAck();
    const a = toyDevice(cloud, lossy), b = toyDevice(cloud);
    await a.login(); await b.login();
    a.set({epoch: 0, plays: 1, coins: 0, owned: []});
    await a.client.sync('io');            // first push stored, ACK lost
    expect(cloud.slots.get('io')!.doc).toMatchObject({plays: 1});
    b.set({epoch: 0, plays: 0, coins: 0, owned: []});
    await b.client.sync('io');
    b.set({...b.save!, plays: b.save!.plays + 2});
    await b.client.sync('io');
    a.set({...a.save!, plays: a.save!.plays + 1});
    await a.client.sync('io');
    await b.client.sync('io');
    expect(a.save!.plays).toBe(4);
    expect(b.save!.plays).toBe(4);
  });
  it('defers remote changes during play and applies them on the next calm screen', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud), b = toyDevice(cloud);
    await a.login(); await b.login();
    b.set({epoch: 0, plays: 1, coins: 0, owned: []});
    await b.client.sync('io');
    a.calm(false);
    expect((await a.client.sync('io')).state).toBe('deferred');
    expect(a.save).toBeNull();
    a.calm(true);
    expect((await a.client.sync('io')).changed).toBe(true);
    expect(a.save!.plays).toBe(1);
  });
  it('uploads play made mid-round even while a remote change waits for a calm screen', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud), b = toyDevice(cloud);
    await a.login(); await b.login();
    a.set({epoch: 0, plays: 0, coins: 0, owned: []});
    await a.client.sync('io'); await b.client.sync('io');
    b.set({...b.save!, plays: 1, owned: ['b']});
    await b.client.sync('io');
    // A stays on a result / map screen and the iPad is closed there: still uploaded.
    a.calm(false);
    a.set({...a.save!, plays: 2, owned: ['a']});
    expect((await a.client.sync('io')).state).toBe('deferred');
    expect(a.save).toMatchObject({plays: 2, owned: ['a']});          // local state untouched mid-round
    expect(cloud.slots.get('io')!.doc).toMatchObject({plays: 3});
    expect((cloud.slots.get('io')!.doc as Toy).owned.sort()).toEqual(['a', 'b']);
    a.set({...a.save!, plays: 4});
    expect((await a.client.sync('io')).state).toBe('deferred');
    expect(cloud.slots.get('io')!.doc).toMatchObject({plays: 5});    // 1 (B) + 4 (A), nothing counted twice
    a.calm(true);
    expect((await a.client.sync('io')).changed).toBe(true);
    expect(a.save!.plays).toBe(5);
    expect(a.save!.owned.sort()).toEqual(['a', 'b']);
    await b.client.sync('io');
    expect(b.save!.plays).toBe(5);
    expect(cloud.slots.get('io')!.doc).toMatchObject({plays: 5});
  });
  it('flushes unsent play when the app is hidden', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud);
    await a.login();
    a.set({epoch: 0, plays: 3, coins: 0, owned: []});            // debounced commit, not sent yet
    a.client.flush();
    await new Promise(r => setTimeout(r, 50));
    await a.client.sync('io');
    expect(cloud.slots.get('io')!.doc).toMatchObject({plays: 3});
  });
  it('E_REGRESS never overwrites local play: re-pull and join both histories, then push', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud);
    await a.login();
    a.set({epoch: 0, plays: 1, coins: 0, owned: ['x']});
    await a.client.sync('io');
    // The cloud holds progress this device's shadow does not show (same revision).
    let armed = true;
    cloud.onPush(slot => {
      if (!armed) return;
      armed = false;
      Object.assign(cloud.slots.get(slot)!, {doc: {epoch: 0, plays: 5, coins: 0, owned: ['x', 'y', 'z']}, manifest: {plays: 5, owned: 3}});
    });
    a.set({...a.save!, plays: 2, owned: ['x', 'local']});
    expect((await a.client.sync('io')).state).toBe('synced');
    expect(a.save!.owned.sort()).toEqual(['local', 'x', 'y', 'z']);
    expect(a.save!.plays).toBe(5);
    expect((cloud.slots.get('io')!.doc as Toy).owned.sort()).toEqual(['local', 'x', 'y', 'z']);
  });
  it('a second login tap keeps the pending request (approved meanwhile in Safari / LINE WORKS)', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud);
    const first = await a.client.login();
    const again = await a.client.login();
    expect(again).toEqual(first);                                   // same request, same code
    cloud.approveAll();
    expect(await a.client.login()).toBeUndefined();                 // a tap after approval finishes the login
    expect((await a.client.status()).device).toBe('active');
  });
  it('lets a parent reset win, and never lets an old device resurrect it', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud), b = toyDevice(cloud);
    await a.login(); await b.login();
    a.set({epoch: 0, plays: 9, coins: 9, owned: ['x']});
    await a.client.sync('io'); await b.client.sync('io');
    b.set({epoch: 1, plays: 0, coins: 0, owned: []});
    await b.client.sync('io');
    a.set({...a.save!, plays: 10});         // stale generation offline play
    await a.client.sync('io');
    expect(a.save).toMatchObject({epoch: 1, plays: 0});
    expect(cloud.slots.get('io')!.doc).toMatchObject({epoch: 1, plays: 0});
  });
  it('never pushes a document that would lose progress (client and server guard)', async () => {
    const cloud = fakeCloud();
    const a = toyDevice(cloud), b = toyDevice(cloud);
    await a.login(); await b.login();
    a.set({epoch: 0, plays: 7, coins: 0, owned: ['x', 'y']});
    await a.client.sync('io');
    await b.client.sync('io');
    // A buggy save that dropped unlocks must not overwrite the cloud.
    b.set({epoch: 0, plays: 8, coins: 0, owned: []});
    await b.client.sync('io');
    expect(cloud.slots.get('io')!.doc).toMatchObject({owned: ['x', 'y']});
  });
  it('stays local and quiet when the Worker has no v2 routes yet (HTTP 404)', async () => {
    const cloud = fakeCloud();
    cloud.setMode('missing');
    const a = toyDevice(cloud);
    a.set({epoch: 0, plays: 1, coins: 0, owned: []});
    expect(await a.client.login()).toBeUndefined();
    expect((await a.client.status()).server).toBe('missing');
    expect(await a.client.syncBeforeStart('io')).toMatchObject({changed: false});
    expect(a.save!.plays).toBe(1);
    expect(deepEqual(a.save, {epoch: 0, plays: 1, coins: 0, owned: [], volume: undefined, photo: undefined})).toBe(true);
  });
  it('does not wait longer than the start budget', async () => {
    const cloud = fakeCloud();
    const slow = (input: RequestInfo|URL, init?: RequestInit) => new Promise<Response>(r => setTimeout(() => r(cloud.fetch(input, init)), 400));
    const a = toyDevice(cloud, slow as typeof fetch);
    await a.client.login(); cloud.approveAll(); await a.client.checkLogin();
    const t = Date.now();
    const r = await a.client.syncBeforeStart('io', 150);
    expect(r.timedOut).toBe(true);
    expect(Date.now() - t).toBeLessThan(400);
  });
});
