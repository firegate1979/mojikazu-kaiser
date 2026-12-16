// LINE WORKS mobile WOFF only. No external login, browser-provided user IDs, access-token storage,
// or child data in this module. All D1 deadlines use Unix seconds.
import type { Env } from './types';

const issuer = 'https://auth.worksmobile.com';
const userInfo = issuer + '/oauth2/v2.0/userinfo';
const utf8 = new TextEncoder();
const opaqueId = /^[A-Za-z0-9_-]{1,128}$/;
const ticketPattern = /^[A-Za-z0-9_-]{43}$/;
export const launchCookie = '__Secure-woff-launch';
const now = () => Math.floor(Date.now() / 1000);

// Only these constants may cross the router. Never stringify a thrown value,
// provider payload/header, subject, or database error for diagnostic purposes.
type Reason = 'E_CONFIG' | 'E_ORIGIN' | 'E_TOKEN' | 'E_PROVIDER' | 'E_OIDC'
  | 'E_ISS' | 'E_AUD' | 'E_EXP' | 'E_USERINFO' | 'E_SCOPE' | 'E_SUB'
  | 'E_ALLOWLIST' | 'E_LAUNCH' | 'E_SESSION' | 'E_DB';
export class AuthFailure extends Error {
  constructor(readonly code: Reason, readonly status: number) { super(code); }
}
function deny(status = 401, code: Reason = 'E_OIDC'): never {
  throw new AuthFailure(code, status);
}

export function allowedParents(env: Pick<Env, 'ALLOWED_PARENT_USER_IDS'>): [string, string] {
  const ids = typeof env.ALLOWED_PARENT_USER_IDS === 'string'
    ? env.ALLOWED_PARENT_USER_IDS.split(',').map(id => id.trim()) : [];
  if (ids.length !== 2 || ids[0] === ids[1] || !ids.every(id => opaqueId.test(id))) deny(403, 'E_CONFIG');
  return [ids[0], ids[1]];
}

export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) deny();
  let raw: string;
  try { raw = atob(text.replace(/-/g, '+').replace(/_/g, '/')); } catch { deny(); }
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
  if (base64url(bytes) !== text) deny();
  return bytes;
}
async function digest(text: string, length = 32) {
  const hash = await crypto.subtle.digest('SHA-256', utf8.encode(text));
  return base64url(new Uint8Array(hash, 0, length));
}
const randomTicket = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

// Recompute the same audience binding on every request. A changed allowlist,
// tenant, app, redirect secret or origin invalidates *all* existing grants.
async function scope(request: Request, env: Env) {
  const url = new URL(request.url);
  if (url.protocol !== 'https:') deny(403, 'E_ORIGIN');
  const ids = allowedParents(env).sort();
  if (![env.WOFF_ID, env.WOFF_CLIENT_ID, env.WOFF_TENANT_ID].every(v => typeof v === 'string' && opaqueId.test(v))
    || env.WOFF_CLIENT_ID === env.BOT_CLIENT_ID || env.WOFF_SECRET === env.BOT_CLIENT_SECRET
    || typeof env.WOFF_SECRET !== 'string' || !/^[!-~]{32,80}$/.test(env.WOFF_SECRET)) deny(503, 'E_CONFIG');
  const binding = await digest(JSON.stringify([url.origin, env.WOFF_ID, env.WOFF_CLIENT_ID,
    env.WOFF_TENANT_ID, ids, env.WOFF_SECRET]));
  return { url, ids, binding };
}

// Existing auth_state format: opaque 256-bit session in the WebView only;
// only hashes of launch proofs and tickets persist in D1.
// The scheduled sweep removes expired rows; every read checks expiry too.
async function grantKey(binding: string, token: string): Promise<[string, string]> {
  return ['session:' + await digest(token), await digest('session:' + binding + ':' + token)];
}
async function grant(env: Env, binding: string, expiry: number) {
  const token = randomTicket();
  try {
    const result = await env.DB.prepare('INSERT INTO auth_state(key, value, expires_at) VALUES (?, ?, ?)')
      .bind(...await grantKey(binding, token), expiry).run();
    if (!result.success || result.meta.changes !== 1) deny(503, 'E_DB');
  } catch { deny(503, 'E_DB'); }
  return token;
}

// https://developers.worksmobile.com/jp/docs/woff-guide#woff-redirect-verification
// HMAC authenticates ingress, NOT a person. Never forward or echo the URL.
export async function issueLaunch(request: Request, env: Env): Promise<string> {
  const { url, binding } = await scope(request, env);
  if (request.method !== 'GET' || !['/parent/', '/parent'].includes(url.pathname)) deny(401, 'E_LAUNCH');
  const param = (name: string) => {
    const values = url.searchParams.getAll(name);
    if (values.length !== 1) deny(401, 'E_LAUNCH');
    return values[0];
  };
  const stamp = param('timestamp'), nonce = param('nonce'), signature = param('signature');
  if (!/^\d{10}(?:\d{3})?$/.test(stamp) || !/^[!-~]{1,256}$/.test(nonce) || !ticketPattern.test(signature)) deny(401, 'E_LAUNCH');
  const current = now();
  const seconds = stamp.length === 13 ? Math.floor(Number(stamp) / 1000) : Number(stamp);
  if (Math.abs(seconds - current) > 90) deny(401, 'E_LAUNCH');
  const key = await crypto.subtle.importKey('raw', utf8.encode(env.WOFF_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('HMAC', key, decode(signature), utf8.encode(env.WOFF_ID + stamp + nonce))) deny(401, 'E_LAUNCH');

  // Single SQL statement: both markers must be new. Cover not only nonce
  // reuse, but alternative timestamp/nonce splits of the very same HMAC.
  await env.DB.prepare('DELETE FROM auth_state WHERE expires_at <= ?').bind(current).run();
  const seen = await env.DB.prepare("INSERT OR IGNORE INTO auth_state(key,value,expires_at) VALUES (?, '', ?), (?, '', ?)")
    .bind('nonce:' + await digest(nonce), current + 181, 'proof:' + await digest(signature), current + 181).run();
  if (seen.meta.changes !== 2) deny(401, 'E_LAUNCH');
  const token = randomTicket();
  const result = await env.DB.prepare('INSERT INTO auth_state(key, value, expires_at) VALUES (?, ?, ?)')
    .bind(...await launchKey(binding, token), current + 90).run();
  if (result.meta.changes !== 1) deny(503, 'E_DB');
  return token;
}

async function launchKey(binding: string, token: string): Promise<[string, string]> {
  return ['launch:' + await digest(token), await digest('launch:' + binding + ':' + token)];
}

async function consumeLaunch(request: Request, env: Env, binding: string) {
  const cookies = (request.headers.get('cookie') ?? '').split(';').map(cookie => cookie.trim())
    .filter(cookie => cookie.startsWith(launchCookie + '='));
  const token = cookies[0]?.slice(launchCookie.length + 1) ?? '';
  if (cookies.length !== 1 || !ticketPattern.test(token)) deny(401, 'E_LAUNCH');
  let changes;
  try {
    const used = await env.DB.prepare('DELETE FROM auth_state WHERE key = ? AND value = ? AND expires_at > ?')
      .bind(...await launchKey(binding, token), now()).run();
    changes = used.meta.changes;
  } catch { deny(503, 'E_DB'); }
  if (changes !== 1) deny(401, 'E_LAUNCH');
}

type Json = Record<string, unknown>;
function object(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function parse(data: Uint8Array): Json {
  try {
    const result: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
    if (object(result)) return result;
  } catch { /* Never include token bytes in an error. */ }
  deny();
}
export async function readJson(input: Request | Response, limit: number): Promise<Json> {
  if (Number(input.headers.get('content-length')) > limit) deny(413);
  const stream = input.body?.getReader();
  if (!stream) deny();
  const buffer = new Uint8Array(limit);
  let offset = 0;
  for (;;) {
    const chunk = await stream.read();
    if (chunk.done) break;
    if (offset + chunk.value.length > limit) { await stream.cancel(); deny(413); }
    buffer.set(chunk.value, offset);
    offset += chunk.value.length;
  }
  return parse(buffer.subarray(0, offset));
}

// Only our own fixed HTTPS URLs. Never follow a redirect or an endpoint
// selected by an untrusted ID token. No response bodies or headers in errors.
async function provider(url: string, accessToken?: string): Promise<Json> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: accessToken ? { Authorization: 'Bearer ' + accessToken } : undefined,
      // workerd supports 'manual', not 'error'; the status check denies 3xx.
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
  } catch { deny(503, 'E_PROVIDER'); }
  if (accessToken && [401, 403].includes(response.status)) {
    const insufficient = response.status === 403 &&
      /\berror\s*=\s*"insufficient_scope"/i.test(response.headers.get('www-authenticate') ?? '');
    deny(response.status, insufficient ? 'E_SCOPE' : 'E_USERINFO');
  }
  if (response.status !== 200 || response.redirected) deny(503, 'E_PROVIDER');
  try { return await readJson(response, 64 * 1024); } catch { deny(503, 'E_PROVIDER'); }
}

// https://developers.worksmobile.com/jp/docs/auth-oidc
// Two parents, one exchange per open: re-read public keys on every exchange,
// so key rotation/revocation needs neither stale-key fallback nor a cache.
async function signingKey(tenant: string, kid: string) {
  const discovery = await provider(issuer + '/' + tenant + '/.well-known/openid-configuration');
  const jwks = issuer + '/oauth2/v2.0/certs/' + tenant;
  if ((discovery.issuer !== issuer && discovery.issuer !== issuer + '/' + tenant) || discovery.jwks_uri !== jwks || discovery.userinfo_endpoint !== userInfo
    || !Array.isArray(discovery.id_token_signing_alg_values_supported)
    || !discovery.id_token_signing_alg_values_supported.includes('RS256')) deny(503, 'E_PROVIDER');
  const { keys } = await provider(jwks);
  if (!Array.isArray(keys)) deny(503, 'E_PROVIDER');
  const matching = keys.filter((k): k is Json => object(k) && k.kid === kid);
  if (matching.length !== 1) deny();
  const raw = matching[0];
  if (raw.kty !== 'RSA' || raw.alg !== 'RS256' || raw.use !== 'sig' || 'd' in raw
    || ('key_ops' in raw && (!Array.isArray(raw.key_ops) || raw.key_ops.length !== 1 || raw.key_ops[0] !== 'verify'))
    || typeof raw.n !== 'string' || raw.n.length > 700 || raw.e !== 'AQAB') deny();
  const modulus = decode(raw.n);
  if (modulus.length < 256 || modulus.length > 512 || !modulus[0]
    || (modulus.length === 256 && modulus[0] < 128)) deny();
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: raw.n, e: raw.e, alg: 'RS256' },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return { key, issuer: discovery.issuer };
  } catch { deny(503, 'E_PROVIDER'); }
}

function epoch(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
// Discovery and JWKS are pinned to the configured tenant. Do not accept
// multiple audiences, WOFF ID in place of client ID, or a different authorized party.
function checkRecipient(env: Env, claims: Json, expectedIssuer?: string) {
  if (expectedIssuer !== undefined ? claims.iss !== expectedIssuer :
      'iss' in claims && claims.iss !== issuer && claims.iss !== issuer + '/' + env.WOFF_TENANT_ID)
    deny(401, 'E_ISS');
  const aud = Array.isArray(claims.aud) && claims.aud.length === 1 ? claims.aud[0] : claims.aud;
  if (((expectedIssuer !== undefined || 'aud' in claims) && aud !== env.WOFF_CLIENT_ID)
    || ('azp' in claims && claims.azp !== env.WOFF_CLIENT_ID)
    || ('client_id' in claims && claims.client_id !== env.WOFF_CLIENT_ID)
    || ('tenantId' in claims && claims.tenantId !== env.WOFF_TENANT_ID)) deny(401, 'E_AUD');
}

async function verifyId(env: Env, idToken: string, accessToken: string | null) {
  const parts = idToken.split('.');
  if (parts.length !== 3 || parts.some(p => !p)) deny();
  const [header, payload, signature] = parts;
  const h = parse(decode(header));
  if (h.typ !== 'JWT' || h.alg !== 'RS256' || typeof h.kid !== 'string' || !/^[!-~]{1,256}$/.test(h.kid)
    || ['crit', 'b64', 'jku', 'jwk', 'x5u', 'x5c'].some(name => name in h)) deny();
  const { key, issuer: expectedIssuer } = await signingKey(env.WOFF_TENANT_ID, h.kid);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(signature), utf8.encode(header + '.' + payload))) deny();
  const c = parse(decode(payload));
  const current = now();
  checkRecipient(env, c, expectedIssuer);
  if (typeof c.sub !== 'string' || !c.sub) deny(401, 'E_SUB');
  if (!epoch(c.iat) || !epoch(c.exp) || c.iat > current || c.exp <= current
    || ('nbf' in c && (!epoch(c.nbf) || current < c.nbf))) deny(401, 'E_EXP');
  // WOFF redirect nonces are not OIDC nonces. No separate authorize request.
  // at_hash binds a supplied access token, not a prerequisite for using the
  // signed identity alone. Do not hash null or invent an empty bearer.
  if ('at_hash' in c) {
    if (typeof c.at_hash !== 'string' || c.at_hash.length !== 22 || decode(c.at_hash).length !== 16) deny();
    if (accessToken !== null && c.at_hash !== await digest(accessToken, 16)) deny();
  }
  return { user: c.sub, expiry: c.exp };
}

async function userInfoSubject(env: Env, accessToken: string) {
  const profile = await provider(userInfo, accessToken);
  checkRecipient(env, profile);
  // The documented UserInfo field is sub. Only the same trusted endpoint may
  // supply a userId-only shape; do not mask malformed or conflicting fields.
  const user = 'sub' in profile ? profile.sub : profile.userId;
  if (typeof user !== 'string' || !user || ('userId' in profile && profile.userId !== user)) deny(401, 'E_SUB');
  return user;
}

export async function createSession(request: Request, env: Env) {
  const { url, ids, binding } = await scope(request, env);
  if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) deny(403, 'E_ORIGIN');
  if (request.headers.has('content-encoding') ||
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') deny(415, 'E_TOKEN');
  let body: Json;
  try { body = await readJson(request, 24 * 1024); }
  catch (e) { deny(e instanceof AuthFailure && e.status === 413 ? 413 : 400, 'E_TOKEN'); }
  const { idToken = null, accessToken: suppliedAccessToken = null } = body;
  const accessToken = suppliedAccessToken === '' ? null : suppliedAccessToken;
  if (Object.keys(body).some(k => k !== 'idToken' && k !== 'accessToken')
    || (idToken !== null && (typeof idToken !== 'string' || !idToken || idToken.length > 16 * 1024))
    || (accessToken !== null && (typeof accessToken !== 'string'
      || !/^[A-Za-z0-9._~+/-]{1,8192}={0,2}$/.test(accessToken)))) deny(401, 'E_TOKEN');

  // Only absence (omitted or null) permits the access-only branch. A failed
  // ID verification must never be retried with weaker evidence.
  const assertParent = (user: string) => {
    if (!opaqueId.test(user) || !ids.includes(user)) deny(403, 'E_ALLOWLIST');
  };
  let expiry: number | undefined;
  if (idToken !== null) {
    const id = await verifyId(env, idToken, accessToken);
    assertParent(id.user);
    // With two tokens, retain the independent cross-check; no scope/error bypass.
    if (accessToken !== null && await userInfoSubject(env, accessToken) !== id.user) deny(401, 'E_SUB');
    expiry = id.expiry;
  } else {
    if (accessToken === null) deny(401, 'E_TOKEN');
    // UserInfo authenticates the bearer but may not attest to the client.
    await consumeLaunch(request, env, binding);
    assertParent(await userInfoSubject(env, accessToken));
  }
  const issuedAt = Date.now();
  const until = Math.min(Math.floor(issuedAt / 1000) + 300, expiry ?? Infinity);
  if (until <= now()) deny(401, 'E_EXP');
  const session = await grant(env, binding, until);
  if (until <= now()) deny(401, 'E_EXP');
  return { session, issuedAt, expiresAt: until * 1000 };
}

export async function requireParent(request: Request, env: Env): Promise<void> {
  const { binding } = await scope(request, env);
  const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '');
  if (!bearer) deny(401, 'E_SESSION');
  let valid;
  try {
    valid = await env.DB.prepare('SELECT 1 AS ok FROM auth_state WHERE key = ? AND value = ? AND expires_at > ?')
      .bind(...await grantKey(binding, bearer[1]), now()).first<{ ok: number }>();
  } catch { deny(503, 'E_DB'); }
  if (valid?.ok !== 1) deny(401, 'E_SESSION');
}
