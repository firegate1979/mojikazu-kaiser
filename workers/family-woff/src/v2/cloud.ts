// v2 cloud save: multi-device login (LINE WORKS parent approval through the
// already registered /parent/ endpoint), per-child merged save documents with
// revision CAS, regression guard, history, daily activity cards and views.
// The server never knows game rules; merging happens in each PWA.
import { base64url } from '../auth';
import { bodyOf, counter, hash, importPublicKey, object, reject } from '../sync';
import { FAMILY_SNAPSHOT_MAX_BYTES, isSnapshot as isKaiserView } from '../../../../src/familyProjection';
import { isSnapshot as isKakeView, SNAPSHOT_MAX_BYTES as KAKE_VIEW_MAX } from '../kakemon-schema';
import { isIoView, IO_VIEW_MAX_BYTES, IO_DOC_V2_MAX_BYTES, isIoDoc2, isLegacyIoDoc, ioLegacyDoc,
  ioView2, updateIoLegacy, type IoDoc } from './io-schema';
import { readCard, makeIoCard2, ioToday, type SlotId } from './report';
import { homeBridge } from './home-bridge';
import type { DB, Env } from '../types';
import { foundationOverview, loadFoundationCommands, saveFoundationCommand } from './foundation';
import { readFoundation } from '../../../../src/learning/foundation';
import { cogReportPath } from '../../../../src/cog/protocol';
import { maxCogReportBytes, storeCogReport } from './cog-report';

export type App = 'kaiser'|'kake'|'io';
export const apps: readonly App[] = ['kaiser','kake','io'];
export const appSlots: Record<App, readonly SlotId[]> = {kaiser:['ao','riku'], kake:['kake'], io:['io']};
export const slotApp: Record<SlotId, App> = {ao:'kaiser', riku:'kaiser', kake:'kake', io:'io'};
export const MAX_DEVICES = 16;
const MAX_PENDING_LOGINS = 8;
const LOGIN_MS = 10 * 60 * 1000;
const SKEW = 300;
const docLimit: Record<App, number> = {kaiser: 640 * 1024, kake: 320 * 1024, io: 24 * 1024};
const viewLimit: Record<App, number> = {kaiser: FAMILY_SNAPSHOT_MAX_BYTES, kake: KAKE_VIEW_MAX, io: IO_VIEW_MAX_BYTES};
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const idPattern = /^[\w-]{24}$/;
const utf8 = new TextEncoder();
const dayMs = 86400000;
const jstDay = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);

export const v2DevicePaths = ['login/start','login/status','upgrade','save/pull','save/push','device/status','device/revoke']
  .map(p => '/sync/v2/' + p).concat(cogReportPath);
export const v2ParentRoutes: [string, 'GET'|'POST'][] = [
  ['/parent-api/v2/overview','GET'],
  ['/parent-api/v2/kaiser/foundation','POST'],
  ['/parent-api/v2/login/approve','POST'],
  ['/parent-api/v2/login/deny','POST'],
  ['/parent-api/v2/device/revoke','POST'],
  ['/parent-api/v2/digest/send','POST'],
];

type Obj = Record<string, unknown>;
function validOrigin(value: string|undefined): value is string {
  try { if (!value) return false; const u = new URL(value); return u.protocol === 'https:' && u.origin === value; }
  catch { return false; }
}
export function appOrigin(env: Env, app: App): string|undefined {
  const value = app === 'kaiser' ? env.PWA_ORIGIN : app === 'kake' ? env.KAKE_PWA_ORIGIN : env.IO_PWA_ORIGIN;
  return validOrigin(value) ? value : undefined;
}
export function enabledSlot(env: Env, slot: SlotId) { return !!appOrigin(env, slotApp[slot]); }
export function cloudEnabled(env: Env) { return env.CLOUD_SAVE_ENABLED !== 'false'; }
/** The PWAs can share one GitHub Pages origin; any enabled app origin may preflight. */
export function anyAppOrigin(env: Env, origin: string|null) {
  return !!origin && apps.some(a => appOrigin(env, a) === origin);
}
export async function v2Installed(db: DB) {
  try {
    const row = await db.prepare(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN
      ('sync_devices','sync_nonce_v2','device_login','save_slots','save_parts','save_history','slot_views','activity_days','digest_items')`).first<{n:number}>();
    return row?.n === 9;
  } catch { return false; }
}
function appOf(v: unknown): App {
  if (v !== 'kaiser' && v !== 'kake' && v !== 'io') reject();
  return v;
}
function exact(body: Obj, ...names: string[]) {
  if (Object.keys(body).length !== names.length || names.some(n => !Object.hasOwn(body, n))) reject();
}
function labelOf(request: Request) {
  const ua = request.headers.get('user-agent') ?? '';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua))) return 'ipad';
  if (/iPhone|iPod/.test(ua)) return 'iphone';
  if (/Android/.test(ua)) return 'android';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/Windows/.test(ua)) return 'windows';
  return 'other';
}

/** ES256 over POST\npath\ntimestamp\nnonce\nbody with ±300 s, nonce single use. */
async function verifySignature(request: Request, db: DB, path: string, raw: string, publicKey: string|Obj, nonceOwner: string) {
  const stamp = request.headers.get('x-sync-timestamp') ?? '';
  const nonce = request.headers.get('x-sync-nonce') ?? '';
  const sig = request.headers.get('x-sync-signature') ?? '';
  const inTime = () => Math.abs(Math.floor(Date.now() / 1000) - Number(stamp)) <= SKEW;
  if (!/^\d{10}$/.test(stamp) || !inTime() || !/^[\w-]{16,64}$/.test(nonce) || !/^[\w-]{86}$/.test(sig)) reject(401);
  const {key} = await importPublicKey(typeof publicKey === 'string' ? JSON.parse(publicKey) : publicKey);
  const bytes = Uint8Array.from(atob(sig.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  if (base64url(bytes) !== sig ||
    !await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, key, bytes, utf8.encode(['POST', path, stamp, nonce, raw].join('\n'))) ||
    !inTime()) reject(401);
  const now = Date.now();
  const [, claim] = await db.batch([
    db.prepare('DELETE FROM sync_nonce_v2 WHERE expires_at <= ?').bind(now),
    db.prepare('INSERT OR IGNORE INTO sync_nonce_v2(device_id,nonce,expires_at) VALUES (?,?,?)').bind(nonceOwner, nonce, now + (2 * SKEW + 1) * 1000),
  ]);
  if (claim.meta.changes !== 1) reject(409);
}

type DeviceRow = {id: string; app: App; public_key: string; revoked_at: number|null};
async function device(request: Request, db: DB, path: string, body: Obj, raw: string, app: App) {
  const id = body.deviceId;
  if (typeof id !== 'string' || !idPattern.test(id)) reject();
  const row = await db.prepare('SELECT id,app,public_key,revoked_at FROM sync_devices WHERE id=?').bind(id).first<DeviceRow>();
  if (!row || row.app !== app) reject(403);
  await verifySignature(request, db, path, raw, row.public_key, row.id);
  if (row.revoked_at !== null) reject(403);
  return row;
}
function slotFor(app: App, v: unknown): SlotId {
  if (typeof v !== 'string' || !(appSlots[app] as readonly string[]).includes(v)) reject(403);
  return v as SlotId;
}

async function loginStart(request: Request, env: Env, body: Obj, raw: string, path: string) {
  exact(body, 'app', 'publicKey');
  const app = appOf(body.app);
  const {jwk} = await importPublicKey(body.publicKey);
  // Proof of possession: the request is signed by the very key it registers.
  const requestId = base64url(crypto.getRandomValues(new Uint8Array(18)));
  await verifySignature(request, env.DB, path, raw, jwk, 'L' + requestId);
  const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => alphabet[n & 31]).join('');
  const now = Date.now(), expiresAt = now + LOGIN_MS;
  const [, added] = await env.DB.batch([
    env.DB.prepare("DELETE FROM device_login WHERE expires_at <= ? AND state <> 'approved'").bind(now - dayMs),
    env.DB.prepare(`INSERT INTO device_login(id,app,public_key,label,code_hash,hint,state,created_at,expires_at)
      SELECT ?,?,?,?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM device_login WHERE app=? AND state='pending' AND expires_at>?) < ?`)
      .bind(requestId, app, JSON.stringify(jwk), labelOf(request), await hash('v2:' + code), code.slice(-3), now, expiresAt, app, now, MAX_PENDING_LOGINS),
  ]);
  if (added.meta.changes !== 1) reject(429);
  const loginUrl = new URL(request.url).origin + '/device-login/start?r=' + requestId;
  return {requestId, code, expiresAt, loginUrl};
}
async function loginStatus(request: Request, env: Env, body: Obj, raw: string, path: string) {
  exact(body, 'app', 'requestId');
  const app = appOf(body.app), id = body.requestId;
  if (typeof id !== 'string' || !idPattern.test(id)) reject();
  const row = await env.DB.prepare('SELECT app,public_key,state,device_id,expires_at FROM device_login WHERE id=?')
    .bind(id).first<{app: App; public_key: string; state: string; device_id: string|null; expires_at: number}>();
  if (!row || row.app !== app) reject(403);
  await verifySignature(request, env.DB, path, raw, row.public_key, 'L' + id);
  if (row.state === 'approved' && row.device_id) {
    const dev = await env.DB.prepare('SELECT revoked_at FROM sync_devices WHERE id=?').bind(row.device_id).first<{revoked_at: number|null}>();
    if (!dev || dev.revoked_at !== null) return {state: 'denied'};
    return {state: 'approved', deviceId: row.device_id};
  }
  if (row.state === 'denied') return {state: 'denied'};
  return {state: row.expires_at > Date.now() ? 'pending' : 'expired'};
}

/** Already paired v1 devices move to v2 without a new login: the request is
 * signed by the active v1 key, which is copied (never moved) to sync_devices. */
async function upgrade(request: Request, env: Env, body: Obj, raw: string, path: string) {
  exact(body, 'app', 'legacyDeviceId', 'legacySlot');
  const app = appOf(body.app), id = body.legacyDeviceId, slot = body.legacySlot;
  if (typeof id !== 'string' || !idPattern.test(id) || app === 'io') reject();
  if (app === 'kaiser' ? slot !== 'ao' && slot !== 'riku' : slot !== 'kake') reject();
  let row: {public_key: string}|null = null;
  try {
    row = app === 'kaiser'
      ? await env.DB.prepare(`SELECT d.public_key FROM pair_devices d JOIN family_slots f ON f.device_id=d.id AND f.slot=d.slot
          WHERE d.id=? AND d.slot=? AND d.code_hash IS NULL AND d.expires_at IS NULL`).bind(id, slot as string).first()
      : await env.DB.prepare(`SELECT d.public_key FROM kake_devices d JOIN kake_slot f ON f.device_id=d.id
          WHERE d.id=? AND d.code_hash IS NULL AND d.expires_at IS NULL`).bind(id).first();
  } catch { reject(403); }
  if (!row) reject(403);
  await verifySignature(request, env.DB, path, raw, row.public_key, 'U' + id);
  const existing = await env.DB.prepare('SELECT app,revoked_at FROM sync_devices WHERE id=?').bind(id).first<{app: App; revoked_at: number|null}>();
  if (existing) {
    if (existing.app !== app || existing.revoked_at !== null) reject(403);
    return {deviceId: id};
  }
  const now = Date.now();
  const added = await env.DB.prepare(`INSERT OR IGNORE INTO sync_devices(id,app,public_key,label,origin_v1,created_at,last_seen_at)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sync_devices WHERE app=? AND revoked_at IS NULL) < ?`)
    .bind(id, app, row.public_key, labelOf(request), slot as string, now, now, app, MAX_DEVICES).run();
  if (added.meta.changes !== 1) reject(429);
  return {deviceId: id};
}

type SaveRow = {reset_epoch: number; revision: number; schema_v: number; manifest: string; applied: string; updated_at: number|null; doc?: string|null};
async function pull(env: Env, dev: DeviceRow, body: Obj) {
  const ioV2 = dev.app === 'io' && body.schemaV === 2;
  exact(body, 'app', 'deviceId', 'slot', 'have', ...(ioV2 ? ['schemaV'] : []));
  const slot = slotFor(dev.app, body.slot);
  const have = body.have;
  if (!object(have)) reject();
  exact(have, 'resetEpoch', 'revision');
  const hEpoch = counter(have.resetEpoch), hRev = counter(have.revision);
  const row = await env.DB.prepare(`SELECT s.reset_epoch,s.revision,s.schema_v,s.manifest,s.applied,s.updated_at,p.doc
    FROM save_slots s LEFT JOIN save_parts p ON p.slot=s.slot AND p.part='core' WHERE s.slot=?`).bind(slot).first<SaveRow>();
  if (!row) reject(503);
  const now = Date.now();
  await env.DB.prepare('UPDATE sync_devices SET last_seen_at=? WHERE id=?').bind(now, dev.id).run();
  const same = row.reset_epoch === hEpoch && row.revision === hRev;
  const applied = JSON.parse(row.applied) as Record<string, number>;
  const legacy = slot === 'io' && !ioV2 && row.schema_v === 2;
  const parsed = !same && row.doc ? JSON.parse(row.doc) : null;
  return {
    resetEpoch: row.reset_epoch, revision: row.revision, schemaV: legacy ? 1 : row.schema_v, updatedAt: row.updated_at,
    ...(slot === 'io' ? {capabilities:{ioSchema:2, ioStoredSchema:row.schema_v}} : {}),
    serverNow: now, applied: applied[dev.id] ?? 0,
    doc: legacy && parsed ? ioLegacyDoc(parsed) : parsed,
    ...(slot === 'ao' || slot === 'riku' ? {foundation:await loadFoundationCommands(env.DB,slot)} : {}),
  };
}

function manifestOf(v: unknown): Record<string, number> {
  if (!object(v) || Object.keys(v).length > 96) reject();
  for (const [k, n] of Object.entries(v)) if (!/^[\w.:-]{1,48}$/.test(k) || typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) reject();
  return v as Record<string, number>;
}
class Refused { constructor(readonly code: string) {} }

async function push(env: Env, dev: DeviceRow, body: Obj) {
  exact(body, 'app', 'deviceId', 'slot', 'base', 'opSeq', 'resetEpoch', 'schemaV', 'doc', 'manifest', 'cards', 'view');
  const app = dev.app, slot = slotFor(app, body.slot);
  const base = body.base;
  if (!object(base)) reject();
  exact(base, 'resetEpoch', 'revision');
  const bEpoch = counter(base.resetEpoch), bRev = counter(base.revision);
  const opSeq = counter(body.opSeq), epoch = counter(body.resetEpoch);
  let schemaV = counter(body.schemaV);
  if (!opSeq || !schemaV || schemaV > 1000 || !object(body.doc)) reject();
  if (app === 'io' && schemaV > 2) return new Refused('E_SCHEMA');
  let doc = JSON.stringify(body.doc);
  let bytes = utf8.encode(doc).byteLength;
  if (bytes > (app === 'io' && schemaV === 2 ? IO_DOC_V2_MAX_BYTES : docLimit[app])) reject(413);
  if (app === 'io' && schemaV === 2 && (!isIoDoc2(body.doc) || body.doc.epoch !== epoch)) reject();
  let manifest = manifestOf(body.manifest);
  const now = Date.now(), today = jstDay(now);
  const earliest = jstDay(now - 2 * dayMs), latest = jstDay(now + dayMs);
  if (!Array.isArray(body.cards) || body.cards.length > 3) reject();
  let cards = body.cards.map(c => {
    const card = readCard(slot, c);
    if (!card || app === 'io' && card.v !== schemaV) reject();
    return card;
  }).filter(c => c.day >= earliest && c.day <= latest);
  if (new Set(cards.map(c => c.day)).size !== cards.length) reject();
  let view: string|null = null;
  if (body.view !== null) {
    const ok = app === 'kaiser' ? isKaiserView(body.view) : app === 'kake' ? isKakeView(body.view) : isIoView(body.view);
    if (!ok || app === 'io' && (body.view as {version:number}).version !== schemaV) reject();
    view = JSON.stringify(body.view);
    if (utf8.encode(view).byteLength > viewLimit[app]) reject(413);
  }
  const row = await env.DB.prepare(`SELECT s.reset_epoch,s.revision,s.schema_v,s.manifest,s.applied,p.doc
    FROM save_slots s LEFT JOIN save_parts p ON p.slot=s.slot AND p.part='core' WHERE s.slot=?`).bind(slot).first<SaveRow>();
  if (!row) reject(503);
  if (row.reset_epoch !== bEpoch || row.revision !== bRev) return new Refused('E_CONFLICT');
  if (epoch < row.reset_epoch) return new Refused('E_EPOCH');
  if (app === 'io' && schemaV === 1 && row.schema_v === 2 && row.doc) {
    if (epoch !== row.reset_epoch || !isLegacyIoDoc(body.doc)) return new Refused('E_SCHEMA');
    const old = JSON.parse(row.doc) as IoDoc;
    const combined = updateIoLegacy(old, body.doc);
    doc = JSON.stringify(combined);
    bytes = utf8.encode(doc).byteLength;
    for (const day of Object.keys(combined.days).sort()) {
      if (bytes <= IO_DOC_V2_MAX_BYTES) break;
      delete combined.days[day];
      doc = JSON.stringify(combined);
      bytes = utf8.encode(doc).byteLength;
    }
    if (!isIoDoc2(combined)) reject();
    schemaV = 2;
    const s = combined.stats;
    manifest = {opened:combined.opened, rounds:s.rounds, words:Object.keys(s.words).length, repeats:s.repeats,
      ...Object.fromEntries(Object.entries(s.kinds).map(([k,n]) => ['kinds.'+k,n]))};
    const upgraded = ioView2(combined,today);
    if (isIoView(upgraded)) view = JSON.stringify(upgraded);
    cards = cards.flatMap(c => {
      const merged = makeIoCard2(combined,c.day);
      return merged ? [merged] : [];
    });
  } else if (schemaV < row.schema_v) return new Refused('E_SCHEMA');
  if (epoch === row.reset_epoch) {
    // Regression guard: within one reset generation a monotone metric never decreases.
    const old = JSON.parse(row.manifest) as Record<string, number>;
    if (Object.entries(old).some(([k, n]) => (manifest[k] ?? 0) < n)) return new Refused('E_REGRESS');
  }
  if (slot === 'ao' || slot === 'riku') {
    const old = epoch === row.reset_epoch && row.doc ? JSON.parse(row.doc) as Obj : undefined;
    const stored = readFoundation(old?.foundationV1,slot);
    const provided = (body.doc as Obj).foundationV1;
    const sent = readFoundation(provided,slot);
    if (provided !== undefined && !sent) reject();
    const preserved = old?.kotobaV1 !== undefined && (body.doc as Obj).kotobaV1 === undefined;
    let patchedFoundation = !sent ? stored : undefined;
    if (slot==='ao' && sent?.days && stored?.days) {
      const days={...sent.days};
      for(const [day,summary] of Object.entries(days)) {
        const topics=stored.days[day]?.topics;
        if(topics?.length && !summary.topics?.length) {
          days[day]={...summary,topics};
          patchedFoundation={...sent,days};
        }
      }
    }
    if (patchedFoundation || preserved) {
      doc = JSON.stringify({...body.doc,...(patchedFoundation?{foundationV1:patchedFoundation}:{}),
        ...(preserved?{kotobaV1:old?.kotobaV1}:{})});
      bytes = utf8.encode(doc).byteLength;
      if (bytes > docLimit.kaiser) reject(413);
    }
    if (!sent && stored) {
      cards = cards.map(c => {
        const f = stored.days?.[c.day];
        return f ? {...c,foundation:f,events:Math.min(999999,c.events+f.events)} : c;
      });
    } else if(slot==='ao') {
      cards=cards.map(c=>{
        const foundation='foundation' in c?c.foundation:undefined;
        const topics=(patchedFoundation??sent)?.days?.[c.day]?.topics ?? stored?.days?.[c.day]?.topics;
        return foundation && topics?.length && !foundation.topics?.length ? {...c,foundation:{...foundation,topics}}:c;
      });
    }
  }
  const applied = JSON.parse(row.applied) as Record<string, number>;
  applied[dev.id] = Math.max(applied[dev.id] ?? 0, opSeq);
  const commit = crypto.randomUUID();
  const etag = await hash(doc);
  const db = env.DB;
  const ours = 'EXISTS(SELECT 1 FROM save_slots WHERE slot=? AND commit_id=?)';
  const reason = epoch > row.reset_epoch ? 'pre-reset' : 'push';
  const statements = [
    db.prepare(`UPDATE save_slots SET reset_epoch=?,revision=revision+1,schema_v=?,manifest=?,applied=?,commit_id=?,updated_at=?,updated_by=?
      WHERE slot=? AND revision=? AND reset_epoch=?`)
      .bind(epoch, schemaV, JSON.stringify(manifest), JSON.stringify(applied), commit, now, dev.id, slot, bRev, bEpoch),
    // Keep the version being replaced (restore point), only after our CAS won.
    db.prepare(`INSERT OR IGNORE INTO save_history(slot,reset_epoch,revision,part,doc,saved_at,reason)
      SELECT p.slot,?,p.revision,'core',p.doc,?,? FROM save_parts p WHERE p.slot=? AND p.part='core' AND ${ours}`)
      .bind(row.reset_epoch, now, reason, slot, slot, commit),
    db.prepare(`INSERT INTO save_parts(slot,part,doc,etag,bytes,revision) SELECT ?,'core',?,?,?,? WHERE ${ours}
      ON CONFLICT(slot,part) DO UPDATE SET doc=excluded.doc,etag=excluded.etag,bytes=excluded.bytes,revision=excluded.revision`)
      .bind(slot, doc, etag, bytes, bRev + 1, slot, commit),
    db.prepare(`DELETE FROM save_history WHERE slot=? AND ${ours} AND (saved_at<? OR (reason='push' AND revision NOT IN
      (SELECT revision FROM save_history h WHERE h.slot=? AND h.reason='push' ORDER BY saved_at DESC, revision DESC LIMIT 10)))`)
      .bind(slot, slot, commit, now - 35 * dayMs, slot),
    db.prepare(`UPDATE sync_devices SET last_seen_at=? WHERE id=? AND ${ours}`).bind(now, dev.id, slot, commit),
    ...cards.map(c => db.prepare(`INSERT INTO activity_days(slot,day,device_id,reset_epoch,events,notified_events,card,first_at,updated_at)
      SELECT ?,?,'merged',?,?,0,?,?,? WHERE ${ours}
      ON CONFLICT(slot,day,device_id) DO UPDATE SET
        card=CASE WHEN excluded.events>=activity_days.events THEN excluded.card ELSE activity_days.card END,
        events=MAX(activity_days.events,excluded.events), reset_epoch=excluded.reset_epoch, updated_at=excluded.updated_at`)
      .bind(slot, c.day, epoch, c.events, JSON.stringify(c), now, now, slot, commit)),
    ...(view === null ? [] : [db.prepare(`INSERT INTO slot_views(slot,reset_epoch,save_revision,snapshot,etag,received_at)
      SELECT ?,?,?,?,?,? WHERE ${ours}
      ON CONFLICT(slot) DO UPDATE SET reset_epoch=excluded.reset_epoch,save_revision=excluded.save_revision,
        snapshot=excluded.snapshot,etag=excluded.etag,received_at=excluded.received_at`)
      .bind(slot, epoch, bRev + 1, view, await hash(view), now, slot, commit)]),
  ];
  const [cas] = await db.batch(statements);
  if (cas.meta.changes !== 1) return new Refused('E_CONFLICT');
  return {accepted: true, resetEpoch: epoch, revision: bRev + 1, serverNow: now, today};
}

/** Device-facing router. Origin has already been checked against the app. */
export async function v2Device(request: Request, env: Env, path: string): Promise<Response> {
  const {body, raw} = await bodyOf(request, path === '/sync/v2/save/push' ? 720 * 1024 :
    path === cogReportPath ? maxCogReportBytes : 4096);
  const app = appOf(body.app);
  if (!appOrigin(env, app) || request.headers.get('origin') !== appOrigin(env, app)) reject(403);
  if (path === '/sync/v2/login/start') return Response.json(await loginStart(request, env, body, raw, path));
  if (path === '/sync/v2/login/status') return Response.json(await loginStatus(request, env, body, raw, path));
  if (path === '/sync/v2/upgrade') return Response.json(await upgrade(request, env, body, raw, path));
  const dev = await device(request, env.DB, path, body, raw, app);
  if (path === cogReportPath) return Response.json(await storeCogReport(env,app,slotFor(app,body.slot),dev.id,body));
  if (path === '/sync/v2/device/status') {
    exact(body, 'app', 'deviceId');
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM sync_devices WHERE app=? AND revoked_at IS NULL').bind(app).first<{n: number}>();
    return Response.json({state: 'active', devices: n?.n ?? 0, serverNow: Date.now()});
  }
  if (path === '/sync/v2/device/revoke') {
    exact(body, 'app', 'deviceId');
    await env.DB.prepare('UPDATE sync_devices SET revoked_at=? WHERE id=? AND revoked_at IS NULL').bind(Date.now(), dev.id).run();
    return Response.json({ok: true});
  }
  if (path === '/sync/v2/save/pull') return Response.json(await pull(env, dev, body));
  const result = await push(env, dev, body);
  if (result instanceof Refused) return Response.json({code: result.code}, {status: 409});
  return Response.json(result);
}

// ---------------------------------------------------------------- parents
type LoginRow = {id: string; app: App; label: string; hint: string; created_at: number; expires_at: number};
async function approve(env: Env, body: Obj) {
  const keys = Object.keys(body);
  if (keys.length !== 1 || !['requestId','code'].includes(keys[0])) reject();
  const now = Date.now(), db = env.DB;
  let row: {id: string; app: App}|null;
  if (typeof body.requestId === 'string') {
    if (!idPattern.test(body.requestId)) reject();
    row = await db.prepare("SELECT id,app FROM device_login WHERE id=? AND state='pending' AND expires_at>?").bind(body.requestId, now).first();
  } else {
    if (typeof body.code !== 'string' || !/^[A-HJ-NP-Z2-9]{8}$/.test(body.code)) reject();
    row = await db.prepare("SELECT id,app FROM device_login WHERE code_hash=? AND state='pending' AND expires_at>?").bind(await hash('v2:' + body.code), now).first();
  }
  if (!row) reject(409);
  if (!appOrigin(env, row.app)) reject(404);
  const deviceId = base64url(crypto.getRandomValues(new Uint8Array(18)));
  // Never replaces or clears another device: an additive insert under a cap.
  const [added] = await db.batch([
    db.prepare(`INSERT INTO sync_devices(id,app,public_key,label,created_at)
      SELECT ?,app,public_key,CASE WHEN label IN ('ipad','iphone','android','mac','windows') THEN label ELSE 'other' END,?
      FROM device_login WHERE id=? AND state='pending' AND expires_at>?
      AND (SELECT COUNT(*) FROM sync_devices WHERE app=? AND revoked_at IS NULL) < ?`)
      .bind(deviceId, now, row.id, now, row.app, MAX_DEVICES),
    db.prepare(`UPDATE device_login SET state='approved',device_id=? WHERE id=? AND state='pending'
      AND EXISTS(SELECT 1 FROM sync_devices WHERE id=?)`).bind(deviceId, row.id, deviceId),
  ]);
  if (added.meta.changes !== 1) {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM sync_devices WHERE app=? AND revoked_at IS NULL').bind(row.app).first<{n: number}>();
    if ((n?.n ?? 0) >= MAX_DEVICES) return Response.json({code: 'E_FULL'}, {status: 409});
    reject(409);
  }
  return Response.json({ok: true, app: row.app, deviceId});
}

export async function v2Parent(request: Request, env: Env, path: string, reportPreview: () => Promise<unknown>): Promise<Response> {
  const db = env.DB;
  if (path === '/parent-api/v2/overview') {
    const now = Date.now();
    const today = jstDay(now);
    const [devices, logins, saves, views, activity] = await Promise.all([
      db.prepare(`SELECT id,app,label,origin_v1,created_at,last_seen_at FROM sync_devices WHERE revoked_at IS NULL ORDER BY app,created_at`).all<{
        id: string; app: App; label: string; origin_v1: string|null; created_at: number; last_seen_at: number|null}>(),
      db.prepare(`SELECT id,app,label,hint,created_at,expires_at FROM device_login WHERE state='pending' AND expires_at>? ORDER BY created_at DESC LIMIT 16`).bind(now).all<LoginRow>(),
      db.prepare('SELECT slot,reset_epoch,revision,updated_at FROM save_slots').all<{slot: SlotId; reset_epoch: number; revision: number; updated_at: number|null}>(),
      db.prepare("SELECT slot,snapshot,received_at FROM slot_views WHERE slot='io'").all<{slot: SlotId; snapshot: string|null; received_at: number|null}>(),
      db.prepare("SELECT slot,card FROM activity_days WHERE device_id='merged' AND day=? AND events>0").bind(today).all<{slot:SlotId;card:string}>(),
    ]);
    const on = (a: App) => !!appOrigin(env, a);
    const io = views.results[0];
    const ioView = io?.snapshot ? JSON.parse(io.snapshot) : null;
    const cards = activity.results.filter(row => enabledSlot(env, row.slot)).flatMap(({slot,card}) => {
      const parsed = readCard(slot, JSON.parse(card));
      return parsed ? [{slot,card:parsed}] : [];
    });
    const ioCard = cards.find(row => row.slot === 'io')?.card;
    return Response.json({
      enabled: {kaiser: on('kaiser'), kake: on('kake'), io: on('io')},
      maxDevices: MAX_DEVICES,
      devices: devices.results.filter(d => on(d.app)).map(d => ({id: d.id, app: d.app, label: d.label, legacy: d.origin_v1 !== null,
        createdAt: d.created_at, lastSeenAt: d.last_seen_at})),
      logins: logins.results.filter(l => on(l.app)).map(l => ({requestId: l.id, app: l.app, label: l.label, hint: l.hint, createdAt: l.created_at, expiresAt: l.expires_at})),
      saves: Object.fromEntries(saves.results.filter(s => enabledSlot(env, s.slot)).map(s => [s.slot, {resetEpoch: s.reset_epoch, revision: s.revision, updatedAt: s.updated_at}])),
      io: on('io') ? {snapshot: isIoView(ioView) ? ioView : null, receivedAt: io?.received_at ?? null,
        ...(ioCard?.v === 2 && 'dom' in ioCard ? {today:ioToday(ioCard)} : {})} : null,
      foundation: on('kaiser') ? await foundationOverview(db) : null,
      bridges: Object.fromEntries(cards.map(({slot,card}) => [slot,homeBridge(slot,card)])),
      report: await reportPreview(),
    });
  }
  const {body} = await bodyOf(request);
  if (path === '/parent-api/v2/kaiser/foundation') {
    if (!appOrigin(env,'kaiser')) reject(404);
    return Response.json(await saveFoundationCommand(db,body));
  }
  if (path === '/parent-api/v2/login/approve') return approve(env, body);
  if (path === '/parent-api/v2/login/deny') {
    exact(body, 'requestId');
    if (typeof body.requestId !== 'string' || !idPattern.test(body.requestId)) reject();
    const r = await db.prepare("UPDATE device_login SET state='denied' WHERE id=? AND state='pending'").bind(body.requestId).run();
    if (r.meta.changes !== 1) reject(409);
    return Response.json({ok: true});
  }
  exact(body, 'deviceId');
  if (typeof body.deviceId !== 'string' || !idPattern.test(body.deviceId)) reject();
  // Revoking one device never touches the others, the saves or the reports.
  const r = await db.prepare('UPDATE sync_devices SET revoked_at=? WHERE id=? AND revoked_at IS NULL').bind(Date.now(), body.deviceId).run();
  if (r.meta.changes !== 1) reject(409);
  return Response.json({ok: true});
}

/** Latest view for a slot written by the v2 save path, if newer than a v1 snapshot. */
export async function v2View(db: DB, slot: SlotId) {
  try {
    const row = await db.prepare('SELECT snapshot,received_at FROM slot_views WHERE slot=?').bind(slot).first<{snapshot: string|null; received_at: number|null}>();
    const app = slotApp[slot];
    const n = await db.prepare('SELECT COUNT(*) AS n FROM sync_devices WHERE app=? AND revoked_at IS NULL').bind(app).first<{n: number}>();
    return {snapshot: row?.snapshot ? JSON.parse(row.snapshot) as unknown : null, receivedAt: row?.received_at ?? null, devices: n?.n ?? 0};
  } catch { return null; }
}

export async function sweepV2(db: DB, now: number) {
  await db.batch([
    db.prepare("DELETE FROM device_login WHERE expires_at <= ? AND state <> 'approved'").bind(now - dayMs),
    db.prepare('DELETE FROM sync_nonce_v2 WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM activity_days WHERE day < ?').bind(jstDay(now - 35 * dayMs)),
    db.prepare('DELETE FROM digest_items WHERE digest_day < ?').bind(jstDay(now - 35 * dayMs)),
    db.prepare('DELETE FROM save_history WHERE saved_at < ?').bind(now - 35 * dayMs),
  ]);
}
