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
type Reason = 'E_CONFIG' | 'E_ORIGIN' | 'E_TOKEN' | 'E_PROVIDER'
  | 'E_JWT_FMT' | 'E_JWT_HDR' | 'E_JWK_KID' | 'E_JWK_KEY' | 'E_JWT_SIG' | 'E_ATHASH'
  | 'E_ISS' | 'E_AUD' | 'E_EXP' | 'E_USERINFO' | 'E_SCOPE' | 'E_SUB'
  | 'E_ALLOWLIST' | 'E_LAUNCH' | 'E_SESSION' | 'E_DB';
export class AuthFailure extends Error {
  constructor(readonly code: Reason, readonly status: number) { super(code); }
}
function deny(status: number, code: Reason): never {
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
// Some issuers include RFC 4648 padding or nonzero unused pad bits. Accept
// the decoded octets, not whitespace, a different alphabet or impossible lengths.
function decode(text: string, code: 'E_JWT_FMT' | 'E_JWK_KEY' | 'E_ATHASH' | 'E_LAUNCH'): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(text)) deny(401, code);
  const body = text.replace(/=+$/, '');
  const padding = (4 - body.length % 4) % 4;
  if (padding === 3 || (body !== text && body.length + padding !== text.length)) deny(401, code);
  try {
    const raw = atob(body.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padding));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  } catch { deny(401, code); }
}
async function digest(text: string) {
  const hash = await crypto.subtle.digest('SHA-256', utf8.encode(text));
  return base64url(new Uint8Array(hash));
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
  // The replay marker hashes the exact spelling. Unlike JOSE fields, launch
  // proofs must have only one canonical representation.
  const proof = decode(signature, 'E_LAUNCH');
  if (base64url(proof) !== signature ||
      !await crypto.subtle.verify('HMAC', key, proof, utf8.encode(env.WOFF_ID + stamp + nonce))) deny(401, 'E_LAUNCH');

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
function parse(data: Uint8Array, code: 'E_PROVIDER' | 'E_JWT_FMT'): Json {
  try {
    const result: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
    if (object(result)) return result;
  } catch { /* Never include token bytes in an error. */ }
  deny(401, code);
}
export async function readJson(input: Request | Response, limit: number): Promise<Json> {
  if (Number(input.headers.get('content-length')) > limit) deny(413, 'E_PROVIDER');
  const stream = input.body?.getReader();
  if (!stream) deny(401, 'E_PROVIDER');
  const buffer = new Uint8Array(limit);
  let offset = 0;
  for (;;) {
    const chunk = await stream.read();
    if (chunk.done) break;
    if (offset + chunk.value.length > limit) { await stream.cancel(); deny(413, 'E_PROVIDER'); }
    buffer.set(chunk.value, offset);
    offset += chunk.value.length;
  }
  return parse(buffer.subarray(0, offset), 'E_PROVIDER');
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

// Treat key IDs as opaque, case-sensitive names, never as URLs or selectors
// outside this tenant's JWKS. Missing IDs must not turn into a key search.
function validKid(value: unknown): value is string {
  return typeof value === 'string' && /^[!-~]{1,256}$/.test(value);
}
function verificationKey(k: unknown): k is Json {
  return object(k) && k.kty === 'RSA' && (!('alg' in k) || k.alg === 'RS256')
    && (!('use' in k) || k.use === 'sig')
    && (!('key_ops' in k) || (Array.isArray(k.key_ops) && k.key_ops.length === 1 && k.key_ops[0] === 'verify'));
}
function selectKey(keys: unknown[], kid: string | undefined): Json {
  const only = keys.length === 1 ? keys[0] : undefined;
  // A sole anonymous key is unambiguous. An explicit conflicting ID or
  // multiple matches can never fall through to an alternative key.
  if (object(only) && !('kid' in only)) return only;
  const matches = kid === undefined
    ? keys.filter(verificationKey)
    : keys.filter((k): k is Json => object(k) && k.kid === kid);
  if (matches.length !== 1 || ('kid' in matches[0] && !validKid(matches[0].kid))) deny(401, 'E_JWK_KID');
  return matches[0];
}

// https://developers.worksmobile.com/jp/docs/auth-oidc
// Two parents, one exchange per open: re-read public keys on every exchange,
// so key rotation/revocation needs neither stale-key fallback nor a cache.
async function signingKey(tenant: string, kid: string | undefined) {
  const discovery = await provider(issuer + '/' + tenant + '/.well-known/openid-configuration');
  const jwks = issuer + '/oauth2/v2.0/certs/' + tenant;
  if ((discovery.issuer !== issuer && discovery.issuer !== issuer + '/' + tenant) || discovery.jwks_uri !== jwks || discovery.userinfo_endpoint !== userInfo
    || !Array.isArray(discovery.id_token_signing_alg_values_supported)
    || !discovery.id_token_signing_alg_values_supported.includes('RS256')) deny(503, 'E_PROVIDER');
  const { keys } = await provider(jwks);
  if (!Array.isArray(keys)) deny(503, 'E_PROVIDER');
  const raw = selectKey(keys, kid);
  if (!verificationKey(raw) || ['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth'].some(name => name in raw)
    || typeof raw.n !== 'string' || raw.n.length > 700
    || typeof raw.e !== 'string' || raw.e.length > 8) deny(401, 'E_JWK_KEY');
  // RFC 7518 §6.3.1.1: some BigInteger exporters include the sign byte.
  // Remove exactly one, then enforce the actual RSA size (2048–4096 bits).
  const bytes = decode(raw.n, 'E_JWK_KEY');
  const modulus = bytes[0] === 0 && bytes[1] >= 128 ? bytes.subarray(1) : bytes;
  if (modulus.length < 256 || modulus.length > 512 || !modulus[0]
    || (modulus.length === 256 && modulus[0] < 128) || !(modulus[modulus.length - 1] & 1)) deny(401, 'E_JWK_KEY');
  const e = base64url(decode(raw.e, 'E_JWK_KEY'));
  if (e !== 'AQAB') deny(401, 'E_JWK_KEY');
  try {
    // x5c/x5t are hints only. Never import certificates, URLs, or key material
    // from a token; use only the pinned provider's normalized RSA public integers.
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: base64url(modulus), e, alg: 'RS256' },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return { key, issuer: discovery.issuer };
  } catch { deny(401, 'E_JWK_KEY'); }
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
  if (parts.length !== 3 || parts.some(p => !p)) deny(401, 'E_JWT_FMT');
  const [header, payload, signature] = parts;
  const h = parse(decode(header, 'E_JWT_FMT'), 'E_JWT_FMT');
  const body = decode(payload, 'E_JWT_FMT');
  const sig = decode(signature, 'E_JWT_FMT');
  if (h.alg !== 'RS256' || ('typ' in h && (typeof h.typ !== 'string' || h.typ.toLowerCase() !== 'jwt'))
    || ['crit', 'b64', 'jku', 'jwk', 'x5u'].some(name => name in h)) deny(401, 'E_JWT_HDR');
  if ('kid' in h && !validKid(h.kid)) deny(401, 'E_JWK_KID');
  const { key, issuer: expectedIssuer } = await signingKey(env.WOFF_TENANT_ID, h.kid as string | undefined);
  // Preserve the exact protected header and payload, including any original
  // padding. Never retry verification with a normalized signing input.
  let valid: boolean;
  try {
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, utf8.encode(header + '.' + payload));
  } catch { deny(401, 'E_JWT_SIG'); }
  if (!valid) deny(401, 'E_JWT_SIG');
  const c = parse(body, 'E_JWT_FMT');
  const current = now();
  checkRecipient(env, c, expectedIssuer);
  if (typeof c.sub !== 'string' || !c.sub) deny(401, 'E_SUB');
  if (!epoch(c.iat) || !epoch(c.exp) || c.iat > current || c.exp <= current
    || ('nbf' in c && (!epoch(c.nbf) || current < c.nbf))) deny(401, 'E_EXP');
  // WOFF redirect nonces are not OIDC nonces. No separate authorize request.
  // The SDK can pair a cached ID token with a refreshed access token. Validate
  // the claim's shape when both are present. createSession authenticates the
  // bearer via UserInfo and requires its subject to equal the signed subject.
  if (accessToken !== null && 'at_hash' in c) {
    if (typeof c.at_hash !== 'string' || c.at_hash.length > 24) deny(401, 'E_ATHASH');
    if (decode(c.at_hash, 'E_ATHASH').length !== 16) deny(401, 'E_ATHASH');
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
  // WOFF can return opaque tokens with '=' inside the value. Preserve all
  // bytes for UserInfo while excluding whitespace, delimiters and controls.
  if (Object.keys(body).some(k => k !== 'idToken' && k !== 'accessToken')
    || (idToken !== null && (typeof idToken !== 'string' || !idToken || idToken.length > 16 * 1024))
    || (accessToken !== null && (typeof accessToken !== 'string'
      || accessToken.length > 8194 || !/^[A-Za-z0-9._~+/-]/.test(accessToken)
      || /[^A-Za-z0-9._~+/=-]/.test(accessToken)))) deny(401, 'E_TOKEN');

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
