// Shared verbatim by モジカズ・カイザー / かけモン / いおくんのパンやさん.
// Family cloud save v2 client: LINE WORKS device login, pull → 3-way merge →
// push (revision CAS) on launch, foreground return, child selection/start and
// after every completed round. Local play never waits for the network for
// more than the short start-up budget, and a server without the v2 routes
// (HTTP 404) silently leaves the game on local saves.
import { deepEqual, dominates, merge3, stripLocal, type Rules } from './merge3';
import {cogReportPath,type CogReport} from '../cog/protocol';

export type CloudApp = 'kaiser'|'kake'|'io';
export type Doc = Record<string, unknown>;
export type Card = Record<string, unknown> & {day: string; events: number};
export interface CloudAdapter {
  app: CloudApp;
  slots: readonly string[];
  schemaV: number;
  rules: Rules;
  /** Canonicalize older encodings before comparing revisions or merging counters. */
  normalize?(slot: string, doc: Doc): Doc;
  /** Repair shared data an older local reader could not decode. */
  recoverLocal?(slot: string, local: Doc, shadow: Doc, normalizedShadow: Doc): Doc;
  applyPull?(slot: string, doc: Doc|null, metadata: unknown): Doc|null;
  /** Local save as a cloud document (device-only fields may remain; they are stripped). */
  read(slot: string): {doc: Doc|null; token: string|null};
  /** Persist a merged document; keep this device's local-only fields. False when `token` is stale. */
  write(slot: string, doc: Doc, token: string|null): boolean;
  epoch(doc: Doc): number;
  validate(slot: string, doc: Doc): boolean;
  manifest(doc: Doc): Record<string, number>;
  cards(slot: string, doc: Doc): Card[];
  view(slot: string, doc: Doc): unknown;
  /** Remote changes may only replace local state on a calm screen. */
  safe(slot: string): boolean;
  applied?(slot: string): void;
  afterSync?(slot:string):void;
  /** An already paired v1 device: its key upgrades to v2 without a new login. */
  legacy?(): Promise<{deviceId: string; slot: string; key: CryptoKey}|undefined>;
}

type Device = {state: 'pending'|'active'; origin: string; key: CryptoKey; deviceId?: string;
  requestId?: string; code?: string; expiresAt?: number; loginUrl?: string; legacy?: boolean};
// `stale`: the shadow is this device's own base (after a mid-round upload), not
// the server copy, so the next pull asks for the full document.
// `pending.base`: the local base of a mid-round upload (the shadow if it landed).
type SlotState = {resetEpoch: number; revision: number; shadow: Doc|null; opSeq: number; stale?: boolean;
  pending?: {opSeq: number; doc: Doc; base?: Doc}; localAt?: number; lastSync?: number; lastError?: string; deferred?: boolean};
export type CloudStatus = {
  configured: boolean; server: 'unknown'|'v2'|'missing'; device: 'none'|'pending'|'active';
  code?: string; loginUrl?: string; expiresAt?: number; devices?: number; busy: boolean; legacy?: boolean;
  error?: string; slots: Record<string, {revision: number; lastSync?: number; error?: string; deferred?: boolean}>;
};
export type SyncResult = {state: 'off'|'unlinked'|'missing'|'offline'|'synced'|'deferred'|'error'|'revoked'; changed: boolean};

const utf8 = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function configuredOrigin(input: unknown) {
  if (typeof input !== 'string' || !input) return;
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && (input === url.origin || input === url.origin + '/')) return url.origin;
  } catch { /* none */ }
}

// ------------------------------------------------------------------ storage
function idb<T>(factory: IDBFactory, name: string, mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest|void): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(Error('blocked'));
    open.onsuccess = () => {
      const db = open.result;
      db.onversionchange = () => db.close();
      let req: IDBRequest|void;
      try {
        const tx = db.transaction('kv', mode);
        req = fn(tx.objectStore('kv'));
        tx.oncomplete = () => { db.close(); resolve((req ? req.result : undefined) as T); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
      } catch (e) { db.close(); reject(e); }
    };
  });
}

class HttpError extends Error { constructor(readonly status: number, readonly code?: string) { super(code ?? String(status)); } }

export class CloudSave {
  readonly origin: string|undefined;
  private readonly dbName: string;
  private listeners = new Set<() => void>();
  private serverState: CloudStatus['server'] = 'unknown';
  private missingUntil = 0;
  private running = new Map<string, Promise<SyncResult>>();
  private again = new Set<string>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private poll?: ReturnType<typeof setTimeout>;
  private busyCount = 0;
  private devices?: number;
  private lastError?: string;
  private listening = false;

  private readonly io: {indexedDB?: IDBFactory; fetch?: typeof fetch};
  constructor(readonly adapter: CloudAdapter, origin: unknown, io: {indexedDB?: IDBFactory; fetch?: typeof fetch} = {}) {
    this.origin = configuredOrigin(origin);
    this.dbName = 'family-cloud-v2-' + adapter.app;
    this.io = io;
  }
  private get factory(): IDBFactory|undefined { return this.io.indexedDB ?? (typeof indexedDB === 'undefined' ? undefined : indexedDB); }
  get enabled() {
    return !!this.origin && !!this.factory && !!globalThis.crypto?.subtle && globalThis.isSecureContext !== false;
  }
  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private notify() { this.listeners.forEach(fn => { try { fn(); } catch { /* UI only */ } }); }

  private async get<T>(key: string) { return idb<T|undefined>(this.factory!, this.dbName, 'readonly', s => s.get(key)); }
  private async put(key: string, value: unknown) { await idb(this.factory!, this.dbName, 'readwrite', s => { s.put(value, key); }); }
  private async del(key: string) { await idb(this.factory!, this.dbName, 'readwrite', s => { s.delete(key); }); }
  private linkedHint = false;
  private gating = false;
  private async device() {
    const d = await this.get<Device>('device');
    this.linkedHint = d?.state === 'active' && d.origin === this.origin;
    return d;
  }
  /** Last known: this device is logged in (synchronous, for start buttons). */
  get linked() { return this.linkedHint; }
  /** Start gate for 「つづきから」 / pilot select / はっしん: on a logged-in device,
   * pull `slot` first while `show(true)` (0.3–1.5 s), then start; otherwise start now. */
  beforePlay(slot: string, then: () => void, show: (on: boolean) => void = () => {}) {
    if (!this.enabled || !this.linkedHint) { then(); return; }
    if (this.gating) return;
    this.gating = true;
    show(true);
    void Promise.all([this.syncBeforeStart(slot).catch(() => undefined), new Promise(r => setTimeout(r, 300))])
      .finally(() => { this.gating = false; show(false); then(); });
  }
  private async slotState(slot: string): Promise<SlotState> {
    return (await this.get<SlotState>('slot:' + slot)) ?? {resetEpoch: 0, revision: 0, shadow: null, opSeq: 0};
  }

  async status(): Promise<CloudStatus> {
    const base: CloudStatus = {configured: this.enabled, server: this.serverState, device: 'none', busy: this.busyCount > 0, slots: {}, error: this.lastError, devices: this.devices};
    if (!this.enabled) return base;
    try {
      const d = await this.device();
      if (d && d.origin === this.origin) Object.assign(base, {device: d.state, code: d.code, loginUrl: d.loginUrl, expiresAt: d.expiresAt, legacy: d.legacy});
      for (const slot of this.adapter.slots) {
        const s = await this.slotState(slot);
        base.slots[slot] = {revision: s.revision, lastSync: s.lastSync, error: s.lastError, deferred: s.deferred};
      }
    } catch { base.error = 'storage'; }
    return base;
  }

  // ---------------------------------------------------------- transport
  private async post(path: string, body: unknown, key: CryptoKey): Promise<Record<string, unknown>> {
    const isolated=path===cogReportPath;
    const raw = JSON.stringify(body);
    // Leaving the app (iPad lid, home button): small requests may outlive the page.
    const keepalive = typeof document !== 'undefined' && document.hidden && raw.length < 60000;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = b64(crypto.getRandomValues(new Uint8Array(18)));
    const sig = new Uint8Array(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key,
      utf8.encode(['POST', path, timestamp, nonce, raw].join('\n'))));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), path.endsWith('/push') ? 20000 : 10000);
    let response: Response;
    try {
      response = await (this.io.fetch ?? fetch)(this.origin + path, {method: 'POST', body: raw, signal: controller.signal,
        headers: {'Content-Type': 'application/json', 'X-Sync-Timestamp': timestamp, 'X-Sync-Nonce': nonce, 'X-Sync-Signature': b64(sig)},
        cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', ...(keepalive ? {keepalive} : {})});
    } catch { throw new HttpError(0, 'offline'); }
    finally { clearTimeout(timer); }
    if (response.status === 404 && !isolated) {
      // An older Worker without v2: stay local, retry later. No error screen.
      this.serverState = 'missing';
      this.missingUntil = Date.now() + 5 * 60 * 1000;
      throw new HttpError(404, 'missing');
    }
    let json: unknown = null;
    try { json = await response.json(); } catch { /* empty */ }
    if (!response.ok) {
      const code = json && typeof json === 'object' && typeof (json as {code?: unknown}).code === 'string' ? (json as {code: string}).code : undefined;
      throw new HttpError(response.status, code);
    }
    if (!isolated) this.serverState = 'v2';
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new HttpError(502, 'service');
    return json as Record<string, unknown>;
  }

  // ---------------------------------------------------------- login
  /** Parent pressed 「🔑 LINE WORKS で家族クラウドにログイン」. */
  async login(): Promise<{loginUrl: string; code: string}|undefined> {
    if (!this.enabled) return;
    this.busyCount++; this.notify();
    try {
      const existing = await this.device();
      if (existing?.state === 'active' && existing.origin === this.origin) return;
      if (existing?.state === 'pending' && existing.origin === this.origin && existing.requestId) {
        // A second tap must never throw away a request that may already be approved
        // in Safari / LINE WORKS: check it first, and reuse it while it has time left.
        if (await this.checkLogin()) return;
        const again = await this.device();
        if (again?.state === 'pending' && (again.expiresAt ?? 0) > Date.now() + 120000) {
          this.watchLogin();
          return {loginUrl: again.loginUrl!, code: again.code!};
        }
      }
      const keys = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify']) as CryptoKeyPair;
      const {kty, crv, x, y} = await crypto.subtle.exportKey('jwk', keys.publicKey);
      const r = await this.post('/sync/v2/login/start', {app: this.adapter.app, publicKey: {kty, crv, x, y}}, keys.privateKey);
      const {requestId, code, expiresAt, loginUrl} = r as {requestId: string; code: string; expiresAt: number; loginUrl: string};
      if (typeof requestId !== 'string' || !/^[\w-]{24}$/.test(requestId) || typeof code !== 'string' || !/^[A-HJ-NP-Z2-9]{8}$/.test(code) ||
          typeof loginUrl !== 'string' || !loginUrl.startsWith(this.origin + '/device-login/start?r=') || typeof expiresAt !== 'number') throw new HttpError(502, 'service');
      await this.put('device', {state: 'pending', origin: this.origin!, key: keys.privateKey, requestId, code, expiresAt, loginUrl} satisfies Device);
      this.lastError = undefined;
      this.watchLogin();
      return {loginUrl, code};
    } catch (e) {
      this.lastError = e instanceof HttpError ? e.code ?? String(e.status) : 'storage';
    } finally { this.busyCount--; this.notify(); }
  }
  private checking?: Promise<boolean>;
  /** Poll the approval while the parent is in LINE WORKS (one request at a time). */
  checkLogin(): Promise<boolean> {
    if (!this.enabled) return Promise.resolve(false);
    this.checking ??= this.checkLoginNow().finally(() => { this.checking = undefined; });
    return this.checking;
  }
  private async checkLoginNow(): Promise<boolean> {
    const d = await this.device().catch(() => undefined);
    if (!d || d.state !== 'pending' || d.origin !== this.origin || !d.requestId) return d?.state === 'active';
    try {
      const r = await this.post('/sync/v2/login/status', {app: this.adapter.app, requestId: d.requestId}, d.key);
      if (r.state === 'approved' && typeof r.deviceId === 'string' && /^[\w-]{24}$/.test(r.deviceId)) {
        await this.put('device', {state: 'active', origin: d.origin, key: d.key, deviceId: r.deviceId} satisfies Device);
        this.notify();
        void this.syncAll('login');
        return true;
      }
      if (r.state === 'denied' || r.state === 'expired') { await this.del('device'); this.lastError = String(r.state); this.notify(); }
    } catch (e) { if (e instanceof HttpError && e.status === 403) { await this.del('device'); this.notify(); } }
    return false;
  }
  /** Every 2 s while a login is pending, also after the app was in the background
   * (an iOS home-screen app opens LINE WORKS in Safari and is suspended meanwhile):
   * the moment it is approved this device turns active and uploads its play. */
  private watchLogin(delay = 2000) {
    clearTimeout(this.poll);
    if (typeof document === 'undefined') return;
    this.poll = setTimeout(async () => {
      const d = await this.device().catch(() => undefined);
      if (d?.state !== 'pending' || d.origin !== this.origin) return;
      if ((d.expiresAt ?? 0) < Date.now()) { void this.checkLogin(); return; }
      if (!document.hidden && await this.checkLogin()) return;
      this.watchLogin(2000);
    }, delay);
  }
  async cancelLogin() {
    const d = await this.device().catch(() => undefined);
    if (d?.state === 'pending') await this.del('device');
    clearTimeout(this.poll); this.notify();
  }
  /** This device leaves the family cloud. Its local save stays. */
  async logout() {
    const d = await this.device().catch(() => undefined);
    if (d?.state === 'active' && d.deviceId) {
      try { await this.post('/sync/v2/device/revoke', {app: this.adapter.app, deviceId: d.deviceId}, d.key); } catch { /* still forget locally */ }
    }
    await this.del('device');
    for (const slot of this.adapter.slots) await this.del('slot:' + slot);
    this.notify();
  }
  /** v1-paired devices continue automatically without a new login. */
  private async upgrade(): Promise<Device|undefined> {
    const v1 = await this.adapter.legacy?.().catch(() => undefined);
    if (!v1) return;
    try {
      const r = await this.post('/sync/v2/upgrade', {app: this.adapter.app, legacyDeviceId: v1.deviceId, legacySlot: v1.slot}, v1.key);
      if (r.deviceId !== v1.deviceId) return;
      const dev: Device = {state: 'active', origin: this.origin!, key: v1.key, deviceId: v1.deviceId, legacy: true};
      await this.put('device', dev);
      this.notify();
      return dev;
    } catch { return; }
  }
  private async activeDevice(): Promise<Device|undefined> {
    const d = await this.device();
    if (d?.state === 'active' && d.origin === this.origin && d.deviceId) return d;
    if (!d) return this.upgrade();
  }

  // ---------------------------------------------------------- sync
  /** Debounced push after a committed local save (1 round / battle / lap). */
  private dirty = new Set<string>();
  committed = (slot: string) => {
    if (!this.enabled || !this.adapter.slots.includes(slot)) return;
    this.dirty.add(slot);
    void this.slotStateTouch(slot);
    clearTimeout(this.timers.get(slot));
    this.timers.set(slot, setTimeout(() => { this.timers.delete(slot); void this.sync(slot, 'commit'); }, 400));
  };
  private async slotStateTouch(slot: string) {
    try { const s = await this.slotState(slot); await this.put('slot:' + slot, {...s, localAt: Date.now()}); } catch { /* best effort */ }
  }
  async syncAll(reason = 'resume') {
    const out: Record<string, SyncResult> = {};
    for (const slot of this.adapter.slots) out[slot] = await this.sync(slot, reason);
    return out;
  }
  /** Start-up gate: wait at most `budget` ms for the cloud, then continue locally. */
  async syncBeforeStart(slot: string, budget = 1500): Promise<SyncResult & {timedOut: boolean}> {
    let timer: ReturnType<typeof setTimeout>|undefined;
    const timeout = new Promise<'timeout'>(resolve => { timer = setTimeout(() => resolve('timeout'), budget); });
    const work = this.sync(slot, 'start');
    const r = await Promise.race([work, timeout]);
    clearTimeout(timer);
    return r === 'timeout' ? {state: 'offline', changed: false, timedOut: true} : {...r, timedOut: false};
  }
  sync(slot: string, reason = 'resume'): Promise<SyncResult> {
    if (!this.enabled || !this.adapter.slots.includes(slot)) return Promise.resolve({state: 'off', changed: false});
    const running = this.running.get(slot);
    if (running) { if (reason === 'commit') this.again.add(slot); return running; }
    const work = (async () => {
      this.busyCount++; this.notify();
      try {
        const locks = (globalThis.navigator as Navigator|undefined)?.locks;
        const r = locks?.request
          ? await locks.request('family-cloud-' + this.adapter.app + '-' + slot, () => this.syncNow(slot))
          : await this.syncNow(slot);
        // Uploaded (also mid-round, 'deferred'): nothing left to send until the next commit.
        if ((r.state === 'synced' || r.state === 'deferred') && !this.again.has(slot) && !this.timers.has(slot)) this.dirty.delete(slot);
        if (r.state==='synced'||r.state==='deferred') this.adapter.afterSync?.(slot);
        return r;
      } finally {
        this.busyCount--;
        this.running.delete(slot);
        this.notify();
        if (this.again.delete(slot)) void this.sync(slot, 'commit');
      }
    })();
    this.running.set(slot, work);
    return work;
  }

  /** Side-channel reports use the active device credential without altering save sync. */
  async sendCogReport(make:(deviceId:string)=>CogReport|undefined) {
    try {
      if (!this.enabled || globalThis.navigator?.onLine===false) return;
      const device=await this.activeDevice();
      if (!device?.deviceId) return;
      const report=make(device.deviceId);
      if (!report||!this.adapter.slots.includes(report.slot)) return;
      const response=await this.post(cogReportPath,{...report,app:this.adapter.app,deviceId:device.deviceId},device.key);
      if (response.ok===true && (response.state==='accepted'||response.state==='superseded')) return response.state;
    } catch { /* Retry on the next successful save sync. */ }
  }

  private async syncNow(slot: string): Promise<SyncResult> {
    let dev: Device|undefined;
    try { dev = await this.activeDevice(); } catch { return {state: 'error', changed: false}; }
    if (!dev) return {state: this.serverState === 'missing' ? 'missing' : 'unlinked', changed: false};
    if (this.serverState === 'missing' && Date.now() < this.missingUntil) return {state: 'missing', changed: false};
    if (globalThis.navigator?.onLine === false) return {state: 'offline', changed: false};
    const a = this.adapter;
    let changed = false;
    let st = await this.slotState(slot);
    const save = async (next: SlotState) => { st = next; await this.put('slot:' + slot, next); };
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await this.post('/sync/v2/save/pull', {app: a.app, deviceId: dev.deviceId, slot,
          have: st.stale ? {resetEpoch: 0, revision: 0} : {resetEpoch: st.resetEpoch, revision: st.revision}}, dev.key) as {
          resetEpoch: number; revision: number; schemaV: number; updatedAt: number|null; serverNow: number; applied: number; doc: Doc|null; foundation?:unknown};
        if (res.schemaV > a.schemaV) { await save({...st, lastError: 'update'}); this.lastError = 'update'; return {state: 'error', changed}; }
        const sameRev = !st.stale && res.resetEpoch === st.resetEpoch && res.revision === st.revision;
        const rawRemote = sameRev ? st.shadow : res.doc;
        if (!sameRev && res.revision > 0 && !rawRemote) throw new HttpError(502, 'service');
        const normalize = (doc: Doc) => a.normalize?.(slot, doc) ?? doc;
        const R = rawRemote && normalize(rawRemote);
        const rawShadow = st.pending && res.applied >= st.pending.opSeq
          ? st.pending.base ?? st.pending.doc // our earlier push landed (lost ACK)
          : st.shadow;
        const S = R && rawShadow === rawRemote ? R : rawShadow ? normalize(rawShadow) : undefined;
        const local = a.read(slot);
        const L = local.doc ? stripLocal(local.doc, a.rules) : null;
        const initial = !L && !R ? a.applyPull?.(slot,null,res.foundation) : null;
        if (!L && !R && !initial) { await save({...st, lastSync: Date.now(), lastError: undefined, deferred: false}); return {state: 'synced', changed}; }
        const offset = res.serverNow - Date.now();
        const preferLocal = !!L && (st.localAt ?? 0) + offset > (res.updatedAt ?? 0);
        let M: Doc;
        if (!R) M = (L ?? initial)!;
        else if (!L) M = R;
        else {
          const eL = a.epoch(L), eR = a.epoch(R);
          if (eL > eR) M = L;
          else if (eR > eL) M = R;
          else {
            const shadow = S && a.epoch(S) === eL ? S : undefined;
            const left = shadow && rawShadow ? a.recoverLocal?.(slot, L, rawShadow, shadow) ?? L : L;
            M = normalize(merge3(shadow, left, R, {rules: a.rules, preferLocal}));
            if (!a.validate(slot, M)) M = preferLocal ? L : R;
            if (!dominates(a.manifest(M), a.manifest(R))) {
              // Never regress the cloud, and never drop this device's play either:
              // fall back to the join of both histories (max / union, nothing counted twice).
              const J = normalize(merge3(undefined, left, R, {rules: a.rules, preferLocal}));
              M = a.validate(slot, J) && dominates(a.manifest(J), a.manifest(R)) ? J : R;
            }
          }
        }
        if (a.applyPull && !initial) M = a.applyPull(slot,M,res.foundation) ?? M;
        if (L && R && M === R && !deepEqual(L, R)) {
          // Local progress that could not be merged is kept on this device for recovery.
          await this.put('backup:' + slot, {savedAt: Date.now(), doc: L}).catch(() => undefined);
        }
        const upload = (opSeq: number) => this.post('/sync/v2/save/push', {app: a.app, deviceId: dev!.deviceId, slot,
          base: {resetEpoch: res.resetEpoch, revision: res.revision}, opSeq, resetEpoch: a.epoch(M), schemaV: a.schemaV,
          doc: M, manifest: a.manifest(M), cards: a.cards(slot, M), view: a.view(slot, M)}, dev!.key) as Promise<{revision: number; resetEpoch: number}>;
        if (!L || !deepEqual(M, L)) {
          if (!a.safe(slot)) {
            // Mid-round (battle / question): the remote change waits for a calm
            // screen, but this device's play is uploaded now (merged with the
            // cloud), so closing the iPad on a result or map screen loses nothing.
            if (!L || (R && deepEqual(M, R))) { await save({...st, deferred: true}); return {state: 'deferred', changed}; }
            const opSeq = st.opSeq + 1;
            await save({...st, opSeq, pending: {opSeq, doc: M, base: L}, deferred: true});
            try {
              const r = await upload(opSeq);
              // Local still equals L: L is the base for the next merge, the full cloud copy is fetched again.
              await save({...st, shadow: L, stale: true, revision: r.revision, resetEpoch: r.resetEpoch, pending: undefined,
                deferred: true, lastSync: Date.now(), lastError: undefined});
              this.lastError = undefined;
              return {state: 'deferred', changed};
            } catch (e) {
              const next = await this.refused(e, slot, L, st, save);
              if (next) return {...next, changed};
              continue;
            }
          }
          if (!a.write(slot, M, local.token)) continue; // the game saved meanwhile: merge again
          changed = true;
          a.applied?.(slot);
        }
        // M already contains R: R becomes the shadow before pushing, so a failed
        // push can never add the same remote delta twice on the next attempt.
        await save({...st, shadow: rawRemote, stale: false, resetEpoch: res.resetEpoch, revision: res.revision, deferred: false,
          pending: st.pending && res.applied >= st.pending.opSeq ? undefined : st.pending});
        if (rawRemote && deepEqual(M, rawRemote)) {
          await save({...st, pending: undefined, lastSync: Date.now(), lastError: undefined});
          return {state: 'synced', changed};
        }
        const opSeq = st.opSeq + 1;
        await save({...st, opSeq, pending: {opSeq, doc: M}});
        try {
          const r = await upload(opSeq);
          await save({...st, shadow: M, stale: false, revision: r.revision, resetEpoch: r.resetEpoch, pending: undefined, lastSync: Date.now(), lastError: undefined});
          this.lastError = undefined;
          return {state: 'synced', changed};
        } catch (e) {
          const next = await this.refused(e, slot, M, st, save);
          if (next) return {...next, changed};
        }
      }
      return {state: 'error', changed};
    } catch (e) {
      const code = e instanceof HttpError ? e.code ?? String(e.status) : 'error';
      if (e instanceof HttpError && e.status === 403) {
        await this.del('device'); this.lastError = 'revoked'; return {state: 'revoked', changed};
      }
      if (e instanceof HttpError && e.status === 404) return {state: 'missing', changed};
      await save({...st, lastError: code}).catch(() => undefined);
      return {state: code === 'offline' ? 'offline' : 'error', changed};
    }
  }

  /** A refused push: undefined = pull and merge again. Rethrows transport errors. */
  private async refused(e: unknown, slot: string, local: Doc, st: SlotState, save: (next: SlotState) => Promise<void>): Promise<SyncResult|undefined> {
    if (!(e instanceof HttpError) || e.status !== 409) throw e;
    if (e.code === 'E_REGRESS') {
      // The cloud holds progress this merge did not see. Never overwrite this
      // device's play with the cloud copy: keep a backup, re-pull the full
      // document and join both histories (first-join mode: max / union, no
      // double counting), which can only grow, then push again.
      await this.put('backup:' + slot, {savedAt: Date.now(), doc: local}).catch(() => undefined);
      await save({...st, shadow: null, stale: true, pending: undefined, lastError: 'E_REGRESS'});
      return;
    }
    if (e.code === 'E_SCHEMA') { await save({...st, lastError: 'update'}); return {state: 'error', changed: false}; }
    // E_CONFLICT / E_EPOCH: another device committed first. Pull and merge again.
  }

  /** Upload what is not sent yet (debounced commits, a deferred mid-round save). */
  flush(reason = 'hide') {
    for (const [slot, t] of this.timers) { clearTimeout(t); this.timers.delete(slot); this.dirty.add(slot); }
    for (const slot of this.dirty) void this.sync(slot, reason === 'hide' ? 'commit' : reason);
  }

  /** Launch, foreground return (visibilitychange / pageshow / focus), leaving (pagehide) and coming online. */
  listen() {
    if (!this.enabled || typeof window === 'undefined' || this.listening) return () => {};
    this.listening = true;
    const refresh = () => {
      if (document.hidden) { this.flush(); return; }
      void this.checkLogin().then(() => this.syncAll('resume'));
      void this.device().then(d => { if (d?.state === 'pending') this.watchLogin(); }).catch(() => undefined);
    };
    const focus = () => { void this.device().then(d => { if (d?.state === 'pending') void this.checkLogin(); }).catch(() => undefined); };
    const leave = () => this.flush();
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', focus);
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      this.listening = false;
      clearTimeout(this.poll);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', focus);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', refresh);
    };
  }
  async refreshDevices() {
    const d = await this.device().catch(() => undefined);
    if (d?.state !== 'active' || !d.deviceId) return;
    try {
      const r = await this.post('/sync/v2/device/status', {app: this.adapter.app, deviceId: d.deviceId}, d.key);
      if (typeof r.devices === 'number') this.devices = r.devices;
    } catch (e) { if (e instanceof HttpError && e.status === 403) await this.del('device'); }
    this.notify();
  }
}
