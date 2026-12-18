import { FAMILY_SNAPSHOT_MAX_BYTES, isSnapshot, type Snapshot } from '../../../src/familyProjection';
import { base64url as b64url } from './auth';
import type { DB, Env, Slot } from './types';

const utf8 = new TextEncoder();
const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const pendingMs = 5 * 60 * 1000;
const retiredMs = 10 * 60 * 1000;
const skewSeconds = 300;
const devicePattern = /^[A-Za-z0-9_-]{24}$/;
const pending = 'code_hash = ? AND slot = ? AND expires_at > ?';
const clear = `pair_epoch = pair_epoch + 1, reset_epoch = 0, revision = 0, snapshot = NULL,
    etag = NULL, received_at = NULL, metric_day = NULL, observations = NULL,
    boards = NULL, active_day = NULL`;

export function reject(status = 400): never { throw new Response(null, { status }); }
type Fields = Record<string, unknown>;
export function object(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function fields(body: Fields, ...names: string[]) {
  if (Object.keys(body).length !== names.length || names.some(name => !Object.hasOwn(body, name))) reject();
}
function slotId(value: unknown): Slot {
  if (value !== 'ao' && value !== 'riku') reject();
  return value;
}
export function counter(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) reject();
  return value;
}

export async function bodyOf(request: Request, limit = 2048) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
      request.headers.has('content-encoding')) reject(415);
  if (Number(request.headers.get('content-length')) > limit) reject(413);
  const reader = request.body?.getReader();
  if (!reader) reject();
  const buffer = new Uint8Array(limit);
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (size + chunk.value.length > limit) { await reader.cancel(); reject(413); }
    buffer.set(chunk.value, size);
    size += chunk.value.length;
  }
  try {
    const raw = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(buffer.subarray(0, size));
    const body: unknown = JSON.parse(raw);
    if (object(body)) return {body, raw};
  } catch { /* Never echo request data. */ }
  reject();
}

export async function hash(value: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(value))));
}
export async function importPublicKey(input: unknown) {
  if (!object(input) || input.kty !== 'EC' || input.crv !== 'P-256' ||
    typeof input.x !== 'string' || typeof input.y !== 'string' ||
    !/^[\w-]{43}$/.test(input.x) || !/^[\w-]{43}$/.test(input.y) ||
    Object.keys(input).some(k => !['kty','crv','x','y','alg','ext','key_ops','use'].includes(k)) ||
    ('alg' in input && input.alg !== 'ES256') || ('use' in input && input.use !== 'sig') ||
    ('ext' in input && typeof input.ext !== 'boolean') ||
    ('key_ops' in input && (!Array.isArray(input.key_ops) || input.key_ops.length !== 1 || input.key_ops[0] !== 'verify'))) reject();
  // Persist the minimum public fields. Never accept private key material.
  const jwk = {kty:'EC', crv:'P-256', x:input.x, y:input.y};
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, {name:'ECDSA', namedCurve:'P-256'}, false, ['verify']);
    return {key, jwk};
  } catch { reject(); }
}

function sweepDevices(db: DB, now: number) {
  return db.prepare('DELETE FROM pair_devices WHERE expires_at <= ?').bind(now);
}
function retireDisconnected(db: DB, now: number) {
  // Keep public keys briefly so a signed status poll can report "revoked".
  return db.prepare(`UPDATE pair_devices SET expires_at = ? WHERE expires_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM family_slots f WHERE f.device_id = pair_devices.id)`).bind(now + retiredMs);
}
export async function sweep(db: DB, now: number) {
  const cutoff = now - 35 * 24 * 3600 * 1000;
  await db.batch([
    sweepDevices(db, now),
    db.prepare('DELETE FROM sync_nonce WHERE expires_at <= ?').bind(now),
    // Purge dormant projections but keep the revision/digest tombstone and
    // receipt: replaying an old acknowledged body must not recreate its data.
    db.prepare(`UPDATE family_slots SET snapshot=NULL,metric_day=NULL,observations=NULL,
      boards=NULL,active_day=NULL WHERE snapshot IS NOT NULL AND received_at<?`).bind(cutoff),
    db.prepare('DELETE FROM daily_digest WHERE updated_at < ?').bind(cutoff),
    db.prepare('DELETE FROM auth_state WHERE expires_at <= ?').bind(Math.floor(now / 1000)),
  ]);
}

async function start(db: DB, body: Fields, slot: Slot) {
  fields(body, 'slot', 'publicKey');
  const {jwk} = await importPublicKey(body.publicKey);
  const deviceId = b64url(crypto.getRandomValues(new Uint8Array(18)));
  const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => codeAlphabet[n & 31]).join('');
  const now = Date.now(), expiresAt = now + pendingMs;
  const [, inserted] = await db.batch([
    sweepDevices(db, now),
    db.prepare(`INSERT OR IGNORE INTO pair_devices(id,slot,public_key,code_hash,expires_at)
      SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM pair_devices WHERE code_hash IS NOT NULL AND slot=?) < 32`)
      .bind(deviceId, slot, JSON.stringify(jwk), await hash(code), expiresAt, slot),
  ]);
  if (inserted.meta.changes !== 1) reject(429);
  return {deviceId, code, expiresAt};
}

type Device = {
  public_key: string; code_hash: string|null; expires_at: number|null;
  device_id: string|null; pair_epoch: number; reset_epoch: number; revision: number;
};
async function signedRequest(request: Request, db: DB, slot: Slot, path: string, body: Fields, raw: string) {
  const stamp = request.headers.get('x-sync-timestamp') ?? '';
  const nonce = request.headers.get('x-sync-nonce') ?? '';
  const signature = request.headers.get('x-sync-signature') ?? '';
  const deviceId = body.deviceId;
  if (typeof deviceId !== 'string' || !devicePattern.test(deviceId)) reject();
  if (!/^\d{10}$/.test(stamp) || Math.abs(Math.floor(Date.now()/1000) - Number(stamp)) > skewSeconds ||
      !/^[\w-]{16,64}$/.test(nonce) || !/^[\w-]{86}$/.test(signature)) reject(401);

  const device = await db.prepare(`SELECT d.public_key,d.code_hash,d.expires_at,f.device_id,
      f.pair_epoch,f.reset_epoch,f.revision FROM pair_devices d
      JOIN family_slots f ON f.slot=d.slot WHERE d.id=? AND d.slot=?`)
    .bind(deviceId, slot).first<Device>();
  if (!device) reject(403);
  const {key} = await importPublicKey(JSON.parse(device.public_key));
  const bytes = Uint8Array.from(atob(signature.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
  const signed = utf8.encode(['POST',path,stamp,nonce,raw].join('\n'));
  if (b64url(bytes) !== signature ||
      !await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'}, key, bytes, signed)) reject(401);
  const now = Date.now();
  if (Math.abs(Math.floor(now/1000) - Number(stamp)) > skewSeconds) reject(401);
  // Nonces outlive the entire window, including a device whose clock runs fast.
  // Deliberately consume a valid nonce even if the following business CAS fails.
  const [, claim] = await db.batch([
    db.prepare('DELETE FROM sync_nonce WHERE expires_at <= ?').bind(now),
    db.prepare('INSERT OR IGNORE INTO sync_nonce(device_id,nonce,expires_at) VALUES (?,?,?)')
      .bind(deviceId, nonce, now + (2 * skewSeconds + 1) * 1000),
  ]);
  if (claim.meta.changes !== 1) reject(409);
  const state = device.device_id === deviceId ? 'active' :
    device.code_hash && device.expires_at && device.expires_at > now ? 'pending' : 'revoked';
  return {state, device, deviceId};
}

// Both revocation paths use the displayed epoch. A stale dialog can never
// disconnect the replacement device. A device may only disconnect itself.
async function revoke(db: DB, slot: Slot, pairEpoch: number, deviceId: string|null) {
  const now = Date.now();
  const [changed] = await db.batch([
    db.prepare(`UPDATE family_slots SET device_id = NULL, ${clear}
      WHERE slot=? AND pair_epoch=? AND device_id IS NOT NULL AND (? IS NULL OR device_id=?)`)
      .bind(slot, pairEpoch, deviceId, deviceId),
    retireDisconnected(db, now),
  ]);
  if (changed.meta.changes !== 1) reject(409);
  return {ok:true};
}

export async function parentPair(request: Request, env: Env, approve: boolean) {
  const {body} = await bodyOf(request);
  const slot = slotId(body.slot), epoch = counter(body.pairEpoch);
  if (!approve) {
    fields(body, 'slot','pairEpoch');
    return revoke(env.DB, slot, epoch, null);
  }
  fields(body, 'slot','code','pairEpoch');
  if (typeof body.code !== 'string' || !/^[A-HJ-NP-Z2-9]{8}$/.test(body.code)) reject();
  const digest = await hash(body.code);
  const db = env.DB, now = Date.now();
  // One D1 transaction: change exactly the displayed slot if its code is
  // live, consume that code, then expire the former public key. No read/write gap.
  const [changed] = await db.batch([
    db.prepare(`UPDATE family_slots SET device_id=(SELECT id FROM pair_devices WHERE ${pending}), ${clear}
      WHERE slot=? AND pair_epoch=? AND EXISTS(SELECT 1 FROM pair_devices WHERE ${pending})`)
      .bind(digest, slot, now, slot, epoch, digest, slot, now),
    db.prepare(`UPDATE pair_devices SET code_hash=NULL, expires_at=NULL
      WHERE code_hash=? AND id=(SELECT device_id FROM family_slots WHERE slot=?)`).bind(digest, slot),
    retireDisconnected(db, now),
  ]);
  if (changed.meta.changes !== 1) reject(409);
  return {ok:true};
}

// Seven- and fourteen-day views overlap. Count one period only, all three
// disjoint lanes; "unknown" is a subset, not an additional learning result.
// Treat missing days as no notification evidence, never as display zeros.
function observations(snapshot: Snapshot) {
  let n = 0;
  for (const view of snapshot.views) {
    if (view.period !== 14) continue;
    const day = view.days[13];
    if (day.status === 'unknown') continue;
    if (day.status !== 'covered' || day.counts === null) return null;
    const c = day.counts;
    n += c.i + c.s + c.t + c.u + c.p;
  }
  return n;
}

async function putSnapshot(db: DB, slot: Slot, deviceId: string, body: Fields, raw: string) {
  fields(body, 'slot','deviceId','pairEpoch','resetEpoch','revision','snapshot');
  const epoch = counter(body.pairEpoch), reset = counter(body.resetEpoch), rev = counter(body.revision);
  if (!rev || !epoch || !isSnapshot(body.snapshot)) reject();
  const snapshot = body.snapshot;
  const json = JSON.stringify(snapshot);
  if (utf8.encode(json).byteLength > FAMILY_SNAPSHOT_MAX_BYTES) reject(413);
  const etag = await hash(raw);
  const now = Date.now(), today = new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const day = snapshot.asOf, count = observations(snapshot), boards = snapshot.boardToday;
  if (day > new Date(now + 33 * 3600 * 1000).toISOString().slice(0, 10)) reject();
  // Compare with the actual preceding row *inside* SQLite. A competing
  // request can only move the watermark forward. Strictly newer resets
  // clear the old notification evidence; a first upload is always baseline.
  const [, check] = await db.batch<{etag:string; received_at:number}>([
    db.prepare(`UPDATE family_slots SET
      active_day=CASE
        WHEN reset_epoch<>? OR revision=0 OR metric_day IS NULL THEN NULL
        WHEN ?=? AND ((metric_day<? AND (?>0 OR ?>0))
          OR (metric_day=? AND (? > observations OR ? > COALESCE(boards,0)))) THEN ?
        ELSE active_day END,
      observations=CASE WHEN reset_epoch=? AND metric_day=? AND observations IS NOT NULL
        THEN MAX(observations,COALESCE(?,0)) ELSE ? END,
      boards=CASE WHEN reset_epoch=? AND metric_day=? AND boards IS NOT NULL
        THEN MAX(boards,COALESCE(?,0)) ELSE ? END,
      metric_day=?, snapshot=?, etag=?, received_at=?, reset_epoch=?, revision=?
      WHERE slot=? AND device_id=? AND pair_epoch=?
        AND (reset_epoch<? OR (reset_epoch=? AND revision<? AND (metric_day IS NULL OR metric_day<=?)))`)
      .bind(reset, day, today, day, count, boards, day, count, boards, today,
        reset, day, count, count, reset, day, boards, boards,
        day, json, etag, now, reset, rev, slot, deviceId, epoch, reset, reset, rev, day),
    db.prepare(`SELECT etag,received_at FROM family_slots WHERE slot=? AND device_id=?
        AND pair_epoch=? AND reset_epoch=? AND revision=?`).bind(slot, deviceId, epoch, reset, rev),
  ]);
  const row = check.results[0];
  if (!row || row.etag !== etag) reject(409);
  // A retry after a lost ACK must have a fresh signature/nonce, but the
  // same body at the same revision gets its *original* receipt, not a write.
  return {accepted:true, revision:rev, receivedAt:row.received_at};
}

export const syncPaths = ['/sync/v1/pair/start','/sync/v1/pair/status','/sync/v1/pair/revoke','/sync/v1/snapshots'];

export async function deviceRequest(request: Request, env: Env, path: string) {
  const {body, raw} = await bodyOf(request, path === '/sync/v1/snapshots' ? FAMILY_SNAPSHOT_MAX_BYTES + 8192 : 2048);
  const slot = slotId(body.slot);
  if (path === '/sync/v1/pair/start') return start(env.DB, body, slot);
  const {state, device, deviceId} = await signedRequest(request, env.DB, slot, path, body, raw);
  if (path === '/sync/v1/pair/status') {
    fields(body,'slot','deviceId');
    return state === 'active'
      ? {state,pairEpoch:device.pair_epoch,resetEpoch:device.reset_epoch,revision:device.revision}
      : {state,pairEpoch:0,resetEpoch:0,revision:0};
  }
  if (state === 'revoked') reject(403);
  if (path === '/sync/v1/pair/revoke') {
    fields(body,'slot','deviceId','pairEpoch');
    const epoch = counter(body.pairEpoch);
    if (state === 'pending' && !epoch) {
      const changed = await env.DB.prepare(`UPDATE pair_devices SET code_hash=NULL,expires_at=?
          WHERE id=? AND slot=? AND code_hash IS NOT NULL`).bind(Date.now()+retiredMs,deviceId,slot).run();
      if (changed.meta.changes !== 1) reject(409);
      return {ok:true};
    }
    return revoke(env.DB, slot, epoch, deviceId);
  }
  if (state !== 'active' || path !== '/sync/v1/snapshots') reject(403);
  return putSnapshot(env.DB, slot, deviceId, body, raw);
}

type DashboardRow = {
  slot:Slot; device_id:string|null; pair_epoch:number; snapshot:string|null; received_at:number|null;
};
export async function parentDashboard(env: Env) {
  const rows = await env.DB.prepare(`SELECT f.slot, f.pair_epoch, f.device_id, f.snapshot, f.received_at
    FROM family_slots f LEFT JOIN pair_devices d ON f.device_id=d.id AND f.slot=d.slot
    WHERE f.device_id IS NULL OR (d.id IS NOT NULL AND d.code_hash IS NULL AND d.expires_at IS NULL)`)
    .all<DashboardRow>();
  const get = (slot:Slot) => {
    const row = rows.results.find(r=>r.slot === slot);
    if (!row) reject(503);
    const snapshot:unknown = row.snapshot === null ? null : JSON.parse(row.snapshot);
    // Fail closed even if a backup or manual database edit has an obsolete schema.
    if (snapshot !== null && !isSnapshot(snapshot)) reject(503);
    return {paired:row.device_id !== null, pairEpoch:row.pair_epoch, snapshot, receivedAt:row.received_at};
  };
  return {ao:get('ao'),riku:get('riku')};
}
