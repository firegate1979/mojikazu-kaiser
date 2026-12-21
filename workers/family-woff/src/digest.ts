// Scheduled trigger only. This module never reads a child's snapshot or accepts
// a recipient, token, message or link from a request / from the PWA.
import { allowedParents, base64url, readJson } from './auth';
import type { Env } from './types';
import { kakeInstalled } from './kakemon';
import { REPORT_HOUR_JST, REPORT_HOUR_UTC } from './schedule';

export const stopped = Symbol('stop');
function check(value: unknown): asserts value {
  if (!value) throw stopped;
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const opaqueId = /^[A-Za-z0-9_-]{1,128}$/;
const positiveId = /^[1-9]\d{0,18}$/;

export function settings(env: Env) {
  const parents = allowedParents(env);
  check([env.WOFF_ID, env.WOFF_CLIENT_ID, env.WOFF_TENANT_ID, env.BOT_CLIENT_ID, env.ALLOWED_CHANNEL_ID]
    .every(id => typeof id === 'string' && opaqueId.test(id)));
  check([env.ALLOWED_DOMAIN_ID, env.BOT_ID].every(id => typeof id === 'string' && positiveId.test(id)));
  check(typeof env.WOFF_SECRET === 'string' && /^[!-~]{32,80}$/.test(env.WOFF_SECRET));
  check(env.BOT_CLIENT_ID !== env.WOFF_CLIENT_ID && env.BOT_CLIENT_SECRET &&
    env.BOT_CLIENT_SECRET !== env.WOFF_SECRET && env.BOT_SERVICE_ACCOUNT && env.BOT_PRIVATE_KEY);
  const room = 'https://www.worksapis.com/v1.0/bots/' + env.BOT_ID + '/channels/' + env.ALLOWED_CHANNEL_ID;
  return { room, parents };
}

// No user consent tokens, redirects, refresh-token persistence or raw provider errors.
export function request(url: string, init: RequestInit) {
  return fetch(url, { ...init, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(6000) });
}
async function preflight(url: string, init: RequestInit) {
  const response = await request(url, init);
  if (response.status === 429 || response.status >= 500) throw new Error('deferred');
  check(response.status === 200 && !response.redirected);
  return readJson(response, 64 * 1024);
}

// Service Account auth-jwt: a separate, bot.message-only ClientApp.
export async function authorization(env: Env) {
  const pem = env.BOT_PRIVATE_KEY.replace(/\\n/g, '\n').trim()
    .match(/^-----BEGIN PRIVATE KEY-----([\s\S]+)-----END PRIVATE KEY-----$/);
  check(pem);
  const der = Uint8Array.from(atob(pem[1].replace(/\s/g, '')), c => c.charCodeAt(0));
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
  check((key.algorithm as RsaHashedKeyAlgorithm).modulusLength >= 2048);
  const encoder = new TextEncoder();
  const encode = (value: object) => base64url(encoder.encode(JSON.stringify(value)));
  const iat = Math.floor(Date.now() / 1000) - 2;
  const input = encode({ alg: 'RS256', typ: 'JWT' }) + '.' +
    encode({ iss: env.BOT_CLIENT_ID, sub: env.BOT_SERVICE_ACCOUNT, iat, exp: iat + 180 });
  const signature = await crypto.subtle.sign(algorithm, key, encoder.encode(input));
  const token = await preflight('https://auth.worksmobile.com/oauth2/v2.0/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      assertion: input + '.' + base64url(new Uint8Array(signature)),
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', scope: 'bot.message',
      client_id: env.BOT_CLIENT_ID, client_secret: env.BOT_CLIENT_SECRET,
    }).toString(),
  });
  check(token.token_type === 'Bearer' && token.scope === 'bot.message' &&
    typeof token.access_token === 'string' && /^[!-~]{32,2048}$/.test(token.access_token));
  return 'Bearer ' + token.access_token;
}

/** 200/201 means the message was accepted, with an empty or any JSON body (messageId optional). */
export async function receiptState(response: Response) {
  if ((response.status !== 201 && response.status !== 200) || response.redirected) return 'uncertain';
  try { await response.body?.cancel(); } catch { /* body is irrelevant once accepted */ }
  return 'sent';
}

/** Definite client-side rejections: LINE WORKS refused the request, nothing reached the room. */
export const rejectedStatuses = [400, 401, 403, 404, 422];
export function rejectedStatus(response: Response): number|null {
  return !response.redirected && rejectedStatuses.includes(response.status) ? response.status : null;
}

export async function verifyRoom(env: Env, room: string, parents: string[], headers: HeadersInit) {
  const info = await preflight(room, { headers });
  check(info.channelId === env.ALLOWED_CHANNEL_ID && Number.isSafeInteger(info.domainId) &&
    String(info.domainId) === env.ALLOWED_DOMAIN_ID && record(info.channelType) &&
    info.channelType.type === 'MULTI_USERS' && !('groupId' in info.channelType || 'orgUnitId' in info.channelType));

  // LINE WORKS returns user ID strings (not Bot IDs). No filtering, deduping,
  // title matching or email aliases. End of list = nextCursor omitted, null or empty.
  const pending = new Set(parents);
  const cursors = new Set<string>();
  const query = new URLSearchParams({ count: '100' });
  for (;;) {
    const page = await preflight(room + '/members?' + query, { headers });
    check(Object.keys(page).every(k => k === 'members' || k === 'responseMetaData'));
    check(Array.isArray(page.members) && page.members.length > 0);
    for (const id of page.members) check(typeof id === 'string' && pending.delete(id));
    const meta = page.responseMetaData;
    check(meta === undefined || (record(meta) && Object.keys(meta).every(k => k === 'nextCursor')));
    const next = meta?.nextCursor;
    // LINE WORKS sends an explicit `nextCursor: null` on the last page.
    if (next === undefined || next === null || next === '') break;
    // Each page must consume at least one of exactly two permitted users.
    check(typeof next === 'string' && /^[!-~]{1,2048}$/.test(next) && !cursors.has(next));
    cursors.add(next);
    query.set('cursor', next);
  }
  check(pending.size === 0);
}

export function flex(woffId: string) {
  return JSON.stringify({ content: {
    type: 'flex', altText: '更新があります',
    contents: { type: 'bubble', body: {
      type: 'box', layout: 'vertical', spacing: 'md',
      contents: [
        { type: 'text', text: '更新があります', weight: 'bold', align: 'center' },
        { type: 'button', style: 'primary', action: {
          type: 'uri', label: '📊 グラフを見る', uri: 'https://woff.worksmobile.com/woff/' + woffId,
        } },
      ],
    } },
  } });
}

// active_day is set on a positive learning delta in the *current* pairing
// and reset epoch, never by a baseline, settings change or mere sync.
const twinEligible = `EXISTS (SELECT 1 FROM family_slots s
  JOIN pair_devices d ON d.id = s.device_id AND d.slot = s.slot
  WHERE d.code_hash IS NULL AND d.expires_at IS NULL AND s.pair_epoch > 0
  AND s.snapshot IS NOT NULL AND s.revision > 0
  AND s.metric_day = s.active_day AND s.active_day = ? AND s.received_at BETWEEN ? AND ?)`;

// Optional sibling evidence is ORed into the SAME claim and pre-send recheck;
// never launch a second job, change the recipient, or include child data in Flex.
const kakeEligible = `EXISTS (SELECT 1 FROM kake_slot s JOIN kake_devices d ON d.id=s.device_id
  WHERE d.code_hash IS NULL AND d.expires_at IS NULL AND s.pair_epoch>0 AND s.revision>0
  AND s.snapshot IS NOT NULL AND s.metric_day=s.active_day AND s.active_day=?
  AND s.received_at BETWEEN ? AND ?)`;

export async function runEveningDigest(env: Env, scheduledTime = Date.now()): Promise<string> {
  if (env.DIGEST_ENABLED !== 'true') return 'disabled';
  const scheduled = new Date(scheduledTime);
  if (scheduled.getUTCHours() !== REPORT_HOUR_UTC || scheduled.getUTCMinutes() !== 0) return 'outside-window';
  const day = scheduled.toISOString().slice(0, 10); // 12 UTC and 21 JST have the same civil date.
  const midnight = Date.parse(day + 'T00:00:00+09:00');
  const target = midnight + REPORT_HOUR_JST * 3600 * 1000;
  const inWindow = (now: number) => now >= target - 5000 && now < target + 30 * 60 * 1000;
  const start = Date.now();
  if (!inWindow(start)) return 'outside-window';
  let config: ReturnType<typeof settings>;
  try { config = settings(env); } catch { return 'invalid-config'; }
  const { room, parents } = config;
  const owner = crypto.randomUUID();
  const lease = start + 90_000;
  // Only pre-POST work can ever be reclaimed, including after a crashed check.
  // Day is global for this private two-person Worker, NOT per device or child.
  let kake=false;
  try { const u=new URL(env.KAKE_PWA_ORIGIN??''); kake=u.protocol==='https:' && u.origin===env.KAKE_PWA_ORIGIN && await kakeInstalled(env.DB); } catch { /* disabled */ }
  const eligible=kake ? '('+twinEligible+' OR '+kakeEligible+')' : twinEligible;
  const periods=(now:number)=>(kake ? [day,midnight,now,day,midnight,now] : [day,midnight,now]);
  const reserve = `INSERT INTO daily_digest(day,state,owner,lease_until,updated_at)
    SELECT ?, 'checking', ?, ?, ? WHERE ${eligible}
    ON CONFLICT(day) DO UPDATE SET state='checking', owner=excluded.owner,
      lease_until=excluded.lease_until, updated_at=excluded.updated_at
    WHERE daily_digest.state IN ('checking','deferred') AND daily_digest.lease_until <= excluded.updated_at`;
  try {
    const claim = await env.DB.prepare(reserve).bind(day, owner, lease, start, ...periods(start)).run();
    if (!claim.success || claim.meta.changes !== 1) return 'skipped';
  } catch { return 'deferred'; }

  let posting = false;
  const finish = async (state: string) => {
    try {
      const result = await env.DB.prepare(`UPDATE daily_digest SET state=?, updated_at=?
        WHERE day=? AND owner=? AND state=?`).bind(state, Date.now(), day, owner, posting ? 'posting' : 'checking').run();
      if (result.success && result.meta.changes === 1) return state;
    } catch { /* No logging of identifiers or provider data. */ }
    return posting ? 'uncertain' : 'skipped';
  };

  try {
    const headers = { Authorization: await authorization(env) };
    const body = flex(env.WOFF_ID);
    const checkedAt = Date.now();
    await verifyRoom(env, room, parents, headers);
    const now = Date.now();
    if (!inWindow(now) || now < checkedAt || now - checkedAt > 10_000) return finish('deferred');
    // Last database operation before sending: recheck consent/activity AND
    // irrevocably consume the day, atomically. No POST retries, even on a crash.
    const cas = await env.DB.prepare(`UPDATE daily_digest SET state='posting', updated_at=?
      WHERE day=? AND owner=? AND state='checking' AND lease_until>? AND ${eligible}`)
      .bind(now, day, owner, now, ...periods(now)).run();
    if (!cas.success || cas.meta.changes !== 1) return 'skipped';
    posting = true;
    const sendAt = Date.now();
    if (!inWindow(sendAt) || sendAt >= lease || sendAt < now || sendAt - now > 2000) return finish('blocked');
    const response = await request(room + '/messages', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body,
    });
    return finish(await receiptState(response));
  } catch (error) {
    if (posting) return finish('uncertain');
    return finish(error === stopped || error instanceof Response ? 'blocked' : 'deferred');
  }
}
