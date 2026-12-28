// @vitest-environment node
// Real RSA signatures, throwaway keys and SQLite. The network is mocked.
import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowedParents } from '../src/auth';
import worker from '../src/index';
import type { Env } from '../src/types';
import { createTestDb, migration } from './sqlite';

const base = 'https://family.invalid';
const iss = 'https://auth.worksmobile.com';
const wellKnown = iss + '/test-tenant/.well-known/openid-configuration';
const certs = iss + '/oauth2/v2.0/certs/test-tenant';
const profile = iss + '/oauth2/v2.0/userinfo';
const discovery = {
  issuer: iss, jwks_uri: certs, userinfo_endpoint: profile, id_token_signing_alg_values_supported: ['RS256'],
};
const testKey = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const primary = testKey(), rotated = testKey();
function jwk(keys = primary, kid = 'key') {
  return { ...keys.publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' };
}
let db: ReturnType<typeof createTestDb>;
let env: Env;
const clock = Date.parse('2026-05-11T09:00:00Z');
const now = clock / 1000;
const accessToken = randomBytes(16).toString('base64') + '.' + randomBytes(16).toString('base64');
const at_hash = createHash('sha256').update(accessToken).digest().subarray(0, 16).toString('base64url');
let answers: Map<string, unknown>;
const network = vi.fn(async (url: string, _init: RequestInit) => {
  const data = answers.get(url);
  if (!data) throw Error('unrecognized mock URL');
  return data instanceof Response ? data : Response.json(data);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: clock });
  db = createTestDb();
  env = {
    DB: db, WOFF_ID: 'test-woff', WOFF_CLIENT_ID: 'test-app', WOFF_TENANT_ID: 'test-tenant',
    WOFF_SECRET: randomBytes(32).toString('base64url'), ALLOWED_PARENT_USER_IDS: 'first, second',
    PWA_ORIGIN: '', ALLOWED_CHANNEL_ID: '', ALLOWED_DOMAIN_ID: '', BOT_ID: '', BOT_CLIENT_ID: '',
    BOT_CLIENT_SECRET: '', BOT_SERVICE_ACCOUNT: '', BOT_PRIVATE_KEY: '', DIGEST_ENABLED: 'false',
  };
  answers = new Map<string, unknown>([
    [wellKnown, discovery], [certs, { keys: [jwk()] }], [profile, { sub: 'first' }],
  ]);
  network.mockClear();
  vi.stubGlobal('fetch', network);
});
afterEach(() => { db.close(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function jwt(claims = {}, header = {}, key = primary) {
  const encode = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = encode({ kid: 'key', typ: 'JWT', alg: 'RS256', ...header }) + '.' +
    encode({ iss, aud: env.WOFF_CLIENT_ID, sub: 'first', iat: now - 1, exp: now + 900, at_hash, ...claims });
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), key.privateKey).toString('base64url');
}

const pad = (s: string) => s.padEnd(4 * Math.ceil(s.length / 4), '=');
// Flip only an unused base64url bit. Never change a signed segment without re-signing.
function alias(s: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  expect([2, 3]).toContain(s.length % 4);
  return s.slice(0, -1) + alphabet[alphabet.indexOf(s.at(-1)!) ^ 1];
}
function signed(header: string, payload: string) {
  const data = header + '.' + payload;
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), primary.privateKey).toString('base64url');
}
const api = '/parent-api/v1/';
const headers = { Origin: base, 'Content-Type': 'application/json' };
const send = (path: string, init?: RequestInit) => worker.fetch(new Request(base + path, init), env);
const post = (body: unknown, origin = base) => send(api + 'session', {
  method: 'POST', headers: { ...headers, Origin: origin }, body: JSON.stringify(body),
});
async function launchCookie() {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString('hex');
  const signature = createHmac('sha256', env.WOFF_SECRET).update(env.WOFF_ID + timestamp + nonce).digest('base64url');
  const response = await send('/parent/?' + new URLSearchParams({ timestamp, nonce, signature }));
  expect(response.status).toBe(200);
  const cookie = response.headers.get('set-cookie')!;
  expect(cookie).toContain('Secure; HttpOnly; SameSite=Lax');
  return cookie.split(';')[0];
}
const exchangeWith = (cookie: string, idToken: string | null | undefined) =>
  send(api + 'session', { method: 'POST', headers: { ...headers, Cookie: cookie },
    body: JSON.stringify({ accessToken, idToken }) });
async function exchange(idToken: string | null = jwt()) {
  return idToken === null ? exchangeWith(await launchCookie(), idToken) : post({ accessToken, idToken });
}
const read = (session: string, host = base, instance = worker) =>
  instance.fetch(new Request(host + api + 'dashboard', {
    headers: { Authorization: 'Bearer ' + session },
  }), { ...env });
async function ok(response: Promise<Response>) {
  const result = await response;
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toContain('no-store');
  expect(result.headers.has('access-control-allow-origin')).toBe(false);
  expect(result.headers.has('set-cookie')).toBe(false);
  return await result.json() as { session: string; issuedAt: number; expiresAt: number };
}
async function failure(promise: Promise<Response>, status = 401, code?: string) {
  const denied = await promise;
  expect(denied.status).toBe(status);
  expect(denied.headers.get('Cache-Control')).toContain('no-store');
  expect(denied.headers.has('Access-Control-Allow-Origin')).toBe(false);
  expect(denied.headers.has('WWW-Authenticate')).toBe(false);
  expect(await denied.json()).toEqual({ code: code ?? expect.stringMatching(/^E_[A-Z]+(?:_[A-Z]+)*$/) });
}

describe('WOFF callback and Worker entry points', () => {
  it('protects both compass routes with the existing parent session and origin requirements', async () => {
    const path = '/parent-api/v2/cog';
    const settings = (birthYm:unknown, authorization?:string, Origin=base) => send(path+'/settings',{
      method:'POST',headers:{...headers,Origin,...(authorization ? {Authorization:authorization} : {})},
      body:JSON.stringify({slot:'riku',birthYm}),
    });
    await failure(send(path),401,'E_SESSION');
    await failure(settings(null),401,'E_SESSION');
    await failure(settings(null,undefined,'https://else.invalid'),403,'E_ORIGIN');
    expect((await send('/sync/v2/cog')).status).toBe(404);
    answers.set(profile,{sub:'third'});
    await failure(exchange(jwt({sub:'third'})),403,'E_ALLOWLIST');
    answers.set(profile,{sub:'second'});
    const {session} = await ok(exchange(jwt({sub:'second'})));
    const authorization = 'Bearer '+session;
    const get = () => send(path,{headers:{Authorization:authorization}});
    const fallback = await get();
    expect(fallback.status).toBe(200);
    expect(await fallback.json()).toMatchObject({profiles:[{slot:'ao',birthYm:null},{slot:'riku',birthYm:null},
      {slot:'kake',birthYm:null},{slot:'io',birthYm:null}],snapshots:[]});
    db.raw.exec(migration('0003_cloud_save_and_iokun'));
    db.raw.exec(migration('0004_cognitive_profile'));
    const syntheticBirth = '2016-04';
    for(const invalid of ['2015-01-01','2031-01','2015-00','2015-1','2015-13',42,undefined])
      expect((await settings(invalid,authorization)).status).toBe(400);
    const saved = await settings(syntheticBirth,authorization);
    expect(saved.headers.get('Cache-Control')).toBe('private, no-store');
    expect(saved.status).toBe(200);
    const result = await saved.json();
    expect(result.profiles[1]).toMatchObject({slot:'riku',birthYm:syntheticBirth,chronMonths:121});
    expect(result.snapshots).toHaveLength(4);
    expect(JSON.stringify(result.snapshots)).not.toContain(syntheticBirth);
    expect(JSON.stringify(result.snapshots)).not.toContain('chronMonths');
    const cleared = await settings(null,authorization);
    expect((await cleared.json()).profiles[1]).toMatchObject({birthYm:null,chronMonths:null});
    env.COG_PROFILE_ENABLED='false';
    expect((await get()).status).toBe(404);
    expect((await settings(syntheticBirth,authorization)).status).toBe(404);
    expect(db.raw.prepare('SELECT birth_ym FROM cog_parent_settings').get()).toEqual({birth_ym:null});
  });
  it('returns a shell for first/second loads without consuming a ticket or reflecting OAuth data', async () => {
    const marker = randomBytes(32).toString('base64url');
    for (const path of ['/parent', '/parent/', '/parent/?woff.state=' + marker, '/parent/?code=' + marker + '&state=' + marker,
      '/parent/?timestamp=old&nonce=old&signature=' + marker, '/parent/?code=' + marker + '&state=' + marker]) {
      const page = await send(path);
      expect(page.status).toBe(200);
      expect(page.headers.get('Content-Type')).toContain('text/html');
      expect(page.headers.get('Referrer-Policy')).toBe('no-referrer');
      expect(page.headers.get('Cache-Control')).toContain('no-store');
      expect(page.headers.has('set-cookie')).toBe(false);
      const html = await page.text();
      expect(html).toContain(env.WOFF_ID);
      for (const value of [env.WOFF_SECRET, env.ALLOWED_PARENT_USER_IDS, marker, 'launchTicket'])
        expect(html).not.toContain(value);
    }
    expect(db.raw.prepare('SELECT key FROM auth_state').all()).toHaveLength(0);
    expect(network).not.toHaveBeenCalled();
    await failure(read(marker), 401, 'E_SESSION');
    await failure(send(api + 'dashboard'), 401, 'E_SESSION');
    for (const action of ['approve', 'revoke']) {
      await failure(send(api + 'pair/' + action, { method: 'POST', headers }), 401, 'E_SESSION');
    }
    expect((await send('/else/')).status).toBe(404);
    expect((await send(api + 'session?code=' + marker, { method: 'POST', headers })).status).toBe(400);
    expect((await send(api + 'dashboard?token=' + marker)).status).toBe(400);
    expect((await send(api + 'session')).status).toBe(405);
  });
  it('requires same-origin, bounded JSON and actual tokens, never browser identity or a launch grant', async () => {
    for (const origin of ['https://else.invalid', 'null', '']) {
      await failure(post({ accessToken }, origin), 403, 'E_ORIGIN');
    }
    await failure(send(api + 'session', { method: 'POST', headers: { Origin: base }, body: '{}' }), 415, 'E_TOKEN');
    await failure(send(api + 'session', { method: 'POST', headers, body: '{' }), 400, 'E_TOKEN');
    await failure(exchange('x'.repeat(25 * 1024)), 413, 'E_TOKEN');
    for (const value of [{}, { userId: 'first' }, { accessToken, sub: 'first' }, { accessToken, email: 'first' },
      { accessToken, launchTicket: accessToken }, { accessToken, idToken: '' }, { accessToken, idToken: false },
      { idToken: null, accessToken: null }, { idToken: null, accessToken: '' }, { idToken: '', accessToken: null },
      { idToken: jwt(), accessToken: false }, { idToken: jwt(), accessToken: 'bad token' },
      { idToken: jwt(), sub: 'first' }, { idToken: jwt(), userId: 'first' },
      { accessToken: 'bad\\r\\nvalue' }, { accessToken: 'trailing\n' }, { accessToken: 'a,another' },
      { accessToken: 'x'.repeat(9000) }]) {
      await failure(post(value), 401, 'E_TOKEN');
    }
    expect(network).not.toHaveBeenCalled();
  });
  it('shares only D1 with a fresh Worker module; never trusts a browser ID or memory fallback', async () => {
    const result = await ok(exchange(null));
    vi.resetModules();
    const fresh = (await import('../src/index')).default;
    expect(fresh).not.toBe(worker);
    const summary = await read(result.session, base, fresh);
    expect(summary.status).toBe(200);
    expect(await summary.json()).toMatchObject({ ao: { paired: false }, riku: { paired: false } });
    const second = await ok(exchangeWith(await launchCookie(), undefined));
    expect(second.session).not.toBe(result.session);
    expect(network).toHaveBeenCalledTimes(2);
    db.raw.exec('DELETE FROM auth_state');
    await failure(read(result.session), 401, 'E_SESSION');
    await failure(read(second.session, base, fresh), 401, 'E_SESSION');
  });
  it('fails closed on D1 errors with no output from the DB exception', async () => {
    const { session } = await ok(exchange());
    const cookie = await launchCookie();
    env.DB = { ...env.DB, prepare() { throw Error(accessToken); } };
    await failure(read(session), 503, 'E_DB');
    await failure(exchangeWith(cookie, null), 503, 'E_DB');
  });
  it('still requires a fresh, single-use signed launch for access-only exchanges', async () => {
    await failure(post({ accessToken }), 401, 'E_LAUNCH');
    expect(network).not.toHaveBeenCalled();
    const cookie = await launchCookie();
    expect((await send('/parent?code=synthetic&state=synthetic')).status).toBe(200);
    await ok(exchangeWith(cookie, null));
    await failure(exchangeWith(cookie, null), 401, 'E_LAUNCH');
    const stale = await launchCookie();
    vi.setSystemTime(clock + 91_000);
    await failure(exchangeWith(stale, null), 401, 'E_LAUNCH');
  });

  it('keeps launch HMAC proof spelling canonical independently of JWT compatibility', async () => {
    const timestamp = String(now), nonce = randomBytes(16).toString('hex');
    const proof = createHmac('sha256', env.WOFF_SECRET).update(env.WOFF_ID + timestamp + nonce).digest('base64url');
    const launch = (signature: string) => send('/parent/?' + new URLSearchParams({ timestamp, nonce, signature }));
    for (const spelling of [alias(proof), pad(proof)]) {
      expect((await launch(spelling)).headers.has('set-cookie')).toBe(false);
    }
    expect((await launch(proof)).headers.has('set-cookie')).toBe(true);
    expect((await launch(proof)).headers.has('set-cookie')).toBe(false);
  });

  it('never substitutes the WOFF ID for the registered client ID, even with a valid launch', async () => {
    for (const aud of [env.WOFF_ID, [env.WOFF_ID], [env.WOFF_CLIENT_ID, env.WOFF_ID]]) {
      const idToken = jwt({ aud });
      await failure(post({ idToken }), 401, 'E_AUD');
      await failure(exchangeWith(await launchCookie(), idToken), 401, 'E_AUD');
    }
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
    expect(db.raw.prepare("SELECT key FROM auth_state WHERE key LIKE 'session:%'").all()).toHaveLength(0);
  });

  it('accepts the tenant issuer only when pinned discovery announces it', async () => {
    const tenantIssuer = iss + '/' + env.WOFF_TENANT_ID;
    await failure(exchange(jwt({ iss: tenantIssuer })), 401, 'E_ISS');
    answers.set(wellKnown, { ...discovery, issuer: tenantIssuer });
    await ok(exchange(jwt({ iss: tenantIssuer })));
    await failure(exchange(), 401, 'E_ISS');
  });

  it('accepts mobile access-only using the official endpoint, rejects third users and inconsistent data', async () => {
    answers.set(profile, { sub: 'second', email: 'unused', name: 'unused' });
    const result = await ok(exchange(null));
    expect(network.mock.calls.map(([url]) => url)).toEqual([profile]);
    expect(result.issuedAt).toBe(clock);
    expect(result.expiresAt).toBe(clock + 300 * 1000);
    for (const sub of ['third', 'FIRST', 'first@example.invalid']) {
      answers.set(profile, { sub, name: 'first', email: 'first' });
      await failure(exchange(null), 403, 'E_ALLOWLIST');
    }
    for (const invalid of [{}, { email: 'first' }, { userId: 1 }, { sub: 1 }, { sub: null, userId: 'first' },
      { sub: 'first', userId: 'third' }]) {
      answers.set(profile, invalid);
      await failure(exchange(null), 401, 'E_SUB');
    }
    answers.set(profile, { sub: 'first', aud: 'another app' });
    await failure(exchange(null), 401, 'E_AUD');
    answers.set(profile, { sub: 'first', iss: 'untrusted' });
    await failure(exchange(null), 401, 'E_ISS');
    answers.set(profile, new Response(accessToken, { status: 403, headers: {
      'www-authenticate': 'Bearer error="insufficient_scope", error_description="private"',
    } }));
    await failure(exchange(null), 403, 'E_SCOPE');
    answers.set(profile, new Response(accessToken, { status: 401 }));
    await failure(exchange(null), 401, 'E_USERINFO');
    vi.setSystemTime(result.expiresAt);
    await failure(read(result.session), 401, 'E_SESSION');
  });
  it('accepts only a consistent stable provider alias, never an email or conflicting ID token', async () => {
    answers.set(profile, { userId: 'first' });
    await ok(exchange(null));
    await ok(exchange());
    answers.set(profile, { userId: 'first', sub: 'first' });
    await ok(exchange());
    answers.set(profile, { userId: 'second' });
    await failure(exchange(), 401, 'E_SUB');
    answers.set(profile, { userId: 'first@example.invalid' });
    await failure(exchange(null), 403, 'E_ALLOWLIST');
    answers.set(profile, { userId: 'third', email: 'first' });
    await failure(exchange(null), 403, 'E_ALLOWLIST');
  });
});

describe('WOFF RS256 wire compatibility and stage diagnostics', () => {
  const certMeta = { x5c: ['c3ludGhldGlj'], x5t: 'synthetic', 'x5t#S256': 'ignored' };
  const publicOnly = primary.publicKey.export({ format: 'jwk' });
  const n = Buffer.from(publicOnly.n!, 'base64url');
  const signByte = Buffer.concat([Buffer.from([0]), n]).toString('base64url');

  it.each([undefined, 'jwt', 'jWt', 'JWT'])('verifies typ=%s without trusting certificate hints', async typ => {
    const idToken = jwt({ at_hash: 'unused' }, { typ, ...certMeta });
    const result = await ok(post({ idToken, accessToken: null }));
    expect((await read(result.session)).status).toBe(200);
    expect(network.mock.calls.map(([url]) => url)).toEqual([wellKnown, certs]);
    await failure(post({ idToken: jwt({}, { typ, ...certMeta }, rotated) }), 401, 'E_JWT_SIG');
  });

  it('allows omitted alg/use, a single sign byte and ignored JWK certificate metadata', async () => {
    for (const fields of [{ alg: undefined }, { use: undefined }, { alg: undefined, use: undefined },
      { ...certMeta, n: signByte, key_ops: ['verify'] }, { n: pad(alias(signByte)) }]) {
      answers.set(certs, { keys: [{ ...jwk(), ...fields }] });
      await ok(exchange());
    }
  });

  it('supports a lone unnamed verification key and rejects ambiguous or mismatching names', async () => {
    const unnamed = { ...publicOnly, n: pad(signByte), ...certMeta };
    const noKid = jwt({ at_hash: null }, { kid: undefined, typ: undefined, ...certMeta });
    await ok(post({ idToken: noKid }));
    answers.set(certs, { keys: [unnamed] });
    await ok(post({ idToken: noKid }));
    await ok(exchange());
    answers.set(certs, { keys: [jwk(), { ...jwk(rotated, 'unused'), use: 'enc' }] });
    await ok(post({ idToken: noKid }));
    for (const keys of [[jwk(), jwk(rotated, 'two')], [unnamed, unnamed], [jwk(), jwk()]]) {
      answers.set(certs, { keys });
      await failure(post({ idToken: noKid }), 401, 'E_JWK_KID');
    }
    for (const keys of [[], [jwk(primary, 'other')], [jwk(), jwk()], [unnamed, jwk(rotated, 'two')]]) {
      answers.set(certs, { keys });
      await failure(exchange(), 401, 'E_JWK_KID');
    }
  });

  it('verifies the original input, not a rewritten header or payload, with optional base64url padding', async () => {
    // Add valid JSON whitespace to force both segments to require padding.
    const segment = (s: string) => {
      const value = Buffer.from(s, 'base64url').toString();
      return pad(Buffer.from(value + ' '.repeat(4 - Buffer.byteLength(value) % 3)).toString('base64url'));
    };
    const [header, payload] = jwt().split('.').map(segment);
    const token = signed(header, payload);
    await ok(exchange(token + '=='));
    const signature = token.split('.')[2];
    await ok(exchange(header + '.' + payload + '.' + alias(signature)));
    await failure(exchange(token.replace(/=/g, '')), 401, 'E_JWT_SIG');
    const alternate = signed(alias(header.replace(/=/g, '')), payload);
    await ok(exchange(alternate));
  });

  it('denies malformed encoding, JSON, unsupported algorithms, and untrusted key sources without diagnostics leakage', async () => {
    const [header, payload] = jwt().split('.');
    const malformed = Buffer.from('[]').toString('base64url');
    for (const token of ['x.y.z', 'e30.e30.', 'e30..AA', 'abc.de.f.g', 'a=b.cd.ef', 'abc=.def.gh=',
      'e30===.e30.YQ', 'e30.e30.+/', 'e30.e30.AA B', 'e30.e30.A', 'e30.e30.AA=', signed(malformed, payload),
      signed(header, malformed), signed(header, 'wA'), signed(header, 'YQ')]) {
      await failure(exchange(token), 401, 'E_JWT_FMT');
    }
    for (const bad of [{ typ: null }, { typ: 'at+jwt' }, { typ: 1 }, { alg: 'none' }, { alg: 'HS256' },
      { alg: 'rs256' }, { alg: undefined }, { b64: false }, { crit: ['x5c'] }, { jku: 'ignored' },
      { x5u: 'ignored' }, { jwk: publicOnly }]) {
      await failure(exchange(jwt({}, bad)), 401, 'E_JWT_HDR');
    }
    for (const kid of [null, 0, '', 'a\nb']) await failure(exchange(jwt({}, { kid })), 401, 'E_JWK_KID');
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
    expect(db.raw.prepare('SELECT key FROM auth_state').all()).toHaveLength(0);
  });

  it('still rejects incompatible, private, undersized or malformed key material', async () => {
    const weak = Buffer.from(n);
    weak[0] = 0x7f;
    const doubleZero = Buffer.concat([Buffer.from([0, 0]), n]).toString('base64url');
    for (const bad of [{ kty: 'EC' }, { alg: 'RS512' }, { alg: null }, { use: 'enc' }, { use: null },
      { key_ops: ['sign'] }, { key_ops: ['verify', 'decrypt'] }, { key_ops: [] }, { d: 'private' },
      { p: 'private' }, { n: doubleZero }, { n: weak.toString('base64url') }, { n: 'bad=' + signByte },
      { n: 'AA' }, { e: '' }, { e: 'Ag' }, { n: undefined }, { e: undefined }]) {
      answers.set(certs, { keys: [{ ...jwk(), ...bad }] });
      await failure(exchange(), 401, 'E_JWK_KEY');
    }
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
    expect(db.raw.prepare('SELECT key FROM auth_state').all()).toHaveLength(0);
  });

  it('ignores at_hash for ID-only and validates its encoding when a bearer is supplied', async () => {
    for (const hash of [null, '', 0, {}, 'malformed', 'abc%', at_hash + '=', alias(at_hash).slice(1)]) {
      const idToken = jwt({ at_hash: hash });
      await ok(post({ idToken, accessToken: null }));
      await failure(exchange(idToken), 401, 'E_ATHASH');
    }
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
    for (const hash of [at_hash, pad(at_hash), alias(at_hash), pad(alias(at_hash))]) {
      await ok(exchange(jwt({ at_hash: hash })));
    }
    expect(network.mock.calls.filter(([url]) => url === profile)).toHaveLength(4);
  });
});

describe('LINE WORKS identity and authorization', () => {
  it.each(['first', 'second'])('admits %s by signed ID alone, without launch or UserInfo', async sub => {
    answers.delete(profile);
    for (const optional of [{}, { accessToken: null }, { accessToken: '' }]) {
      network.mockClear();
      const idToken = jwt({ sub, exp: now + 30, at_hash: 'accessToken' in optional ? at_hash : undefined });
      const result = await ok(post({ idToken, ...optional }));
      expect(Object.keys(result).sort()).toEqual(['expiresAt', 'issuedAt', 'session']);
      expect(result.expiresAt).toBe(clock + 30_000);
      expect(network.mock.calls.map(([url]) => url)).toEqual([wellKnown, certs]);
      for (const [, init] of network.mock.calls) {
        expect(new Headers(init.headers).has('Authorization')).toBe(false);
        expect(init.body).toBeUndefined();
      }
      const dashboard = await read(result.session);
      expect(dashboard.status).toBe(200);
      expect(await dashboard.json()).toMatchObject({ ao: { paired: false }, riku: { paired: false } });
      const stored = JSON.stringify(db.raw.prepare('SELECT * FROM auth_state').all());
      for (const privateValue of [idToken, sub, at_hash, result.session]) expect(stored).not.toContain(privateValue);
      vi.setSystemTime(result.expiresAt);
      await failure(read(result.session), 401, 'E_SESSION');
      vi.setSystemTime(clock);
    }
  });

  it('rejects invalid ID alone or with an independently usable access token and launch', async () => {
    const cases = [
      ['broken', 'E_JWT_FMT'], [jwt({}, {}, rotated), 'E_JWT_SIG'], [jwt({}, { kid: 'other' }), 'E_JWK_KID'],
      [jwt({}, { alg: 'none' }), 'E_JWT_HDR'], [jwt({ iss: 'untrusted' }), 'E_ISS'], [jwt({ iss: undefined }), 'E_ISS'],
      [jwt({ aud: 'other' }), 'E_AUD'], [jwt({ aud: undefined }), 'E_AUD'], [jwt({ azp: 'other' }), 'E_AUD'],
      [jwt({ aud: [env.WOFF_CLIENT_ID, 'other'] }), 'E_AUD'], [jwt({ exp: now }), 'E_EXP'],
      [jwt({ exp: undefined }), 'E_EXP'], [jwt({ iat: now + 1 }), 'E_EXP'], [jwt({ nbf: now + 1 }), 'E_EXP'],
      [jwt({ sub: '', userId: 'first' }), 'E_SUB'], [jwt({ sub: undefined, email: 'first' }), 'E_SUB'],
    ];
    const cookie = await launchCookie();
    for (const [idToken, code] of cases) {
      await failure(post({ idToken }), 401, code);
      await failure(exchangeWith(cookie, idToken), 401, code);
    }
    for (const sub of ['third', 'FIRST', 'first@example.invalid']) {
      const idToken = jwt({ sub });
      await failure(post({ idToken }), 403, 'E_ALLOWLIST');
      await failure(exchangeWith(cookie, idToken), 403, 'E_ALLOWLIST');
    }
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
    expect(db.raw.prepare("SELECT key FROM auth_state WHERE key LIKE 'session:%'").all()).toHaveLength(0);
    // The access token and launch would have worked had the ID actually been absent.
    await ok(exchangeWith(cookie, undefined));
  });

  it.each([['first', undefined], ['second', 'jwt']] as const)(
    'accepts %s with the production JWKS shape, independently of token refresh timing', async (sub, typ) => {
      const { kty, kid, use, alg, n, e } = jwk();
      expect(n).toMatch(/^[A-Za-z0-9_-]{342}$/);
      expect(Buffer.from(n!, 'base64url')[0]).toBeGreaterThanOrEqual(128);
      expect(e).toBe('AQAB');
      answers.set(certs, { keys: [{ kty, kid, use, alg, n, e }] });
      answers.set(profile, { sub });
      const previousHash = Buffer.from(at_hash, 'base64url');
      previousHash[0] ^= 1;
      const idToken = jwt({ sub, at_hash: pad(previousHash.toString('base64url')) }, { typ });
      const standalone = await ok(post({ idToken, accessToken: null }));
      expect(network.mock.calls.map(([url]) => url)).toEqual([wellKnown, certs]);
      network.mockClear();
      const paired = await ok(exchange(idToken));
      expect(network.mock.calls.map(([url]) => url)).toEqual([wellKnown, certs, profile]);
      expect(new Headers(network.mock.calls[2][1].headers).get('Authorization')).toBe('Bearer ' + accessToken);
      expect((await read(standalone.session)).status).toBe(200);
      expect((await read(paired.session)).status).toBe(200);
    },
  );

  it('requires an authenticated access token and matching subject even with a stale at_hash', async () => {
    const previousHash = Buffer.from(at_hash, 'base64url');
    previousHash[0] ^= 1;
    const idToken = jwt({ at_hash: previousHash.toString('base64url') });
    answers.set(profile, { sub: 'second' });
    await failure(exchange(idToken), 401, 'E_SUB');
    answers.set(profile, new Response('private', { status: 403, headers: {
      'www-authenticate': 'Bearer error="insufficient_scope"',
    } }));
    await failure(exchange(idToken), 403, 'E_SCOPE');
    expect(db.raw.prepare('SELECT key FROM auth_state').all()).toHaveLength(0);
  });

  it.each(['first', 'second'])('admits %s by signed subject and separately authenticated userinfo', async sub => {
    const id = jwt({ sub });
    answers.set(profile, { sub, name: 'unused test name', email: 'unused@example.invalid' });
    const result = await ok(exchange(id));
    expect(network.mock.calls.map(([url]) => url)).toEqual([wellKnown, certs, profile]);
    for (const [url, init] of network.mock.calls) {
      expect(init.cache).toBe('no-store');
      expect(init.redirect).toBe('manual');
      expect(new Headers(init.headers).get('Authorization')).toBe(url === profile ? 'Bearer ' + accessToken : null);
    }
    expect(result.session).toHaveLength(43);
    expect(result.expiresAt).toBe(clock + 300 * 1000);
    expect((await read(result.session)).status).toBe(200);
    const stored = JSON.stringify(db.raw.prepare('SELECT * FROM auth_state').all());
    for (const text of [sub, 'unused', env.WOFF_SECRET, accessToken, id, result.session]) {
      expect(stored).not.toContain(text);
    }
    await failure(read(result.session, 'https://else.invalid'));
    env.ALLOWED_PARENT_USER_IDS = 'second,third';
    await failure(read(result.session));
    env.ALLOWED_PARENT_USER_IDS = 'second,first';
    expect((await read(result.session)).status).toBe(200);
    vi.setSystemTime(result.expiresAt);
    await failure(read(result.session));
  });
  it('caps expiry at exp and verifies userinfo even when at_hash is absent', async () => {
    const result = await ok(exchange(jwt({ exp: now + 30, at_hash: undefined, aud: [env.WOFF_CLIENT_ID] })));
    expect(result.expiresAt).toBe(clock + 30 * 1000);
    expect(network).toHaveBeenCalledTimes(3);
  });
  it('refuses a valid third user with 403, including case and email lookalikes', async () => {
    for (const sub of ['third', 'FIRST', 'first@example.invalid']) {
      answers.set(profile, { sub, email: 'first', role: 'admin' });
      await failure(exchange(jwt({ sub })), 403);
    }
    expect(db.raw.prepare("SELECT key FROM auth_state WHERE key LIKE 'session:%'").all()).toHaveLength(0);
  });
  it('fails closed on bad allowlists, unsafe bindings and shared Bot credentials', async () => {
    expect(allowedParents(env)).toEqual(['first', 'second']);
    for (const list of ['', 'first', 'first,first', 'first, ', 'first,*', 'first,second,third', 'me@example.invalid,second']) {
      env.ALLOWED_PARENT_USER_IDS = list;
      await failure(exchange(), 403, 'E_CONFIG');
    }
    env.ALLOWED_PARENT_USER_IDS = 'first,second';
    for (const bad of [{ WOFF_SECRET: '' }, { WOFF_SECRET: 'too-short' }, { WOFF_TENANT_ID: '../other' },
      { BOT_CLIENT_ID: env.WOFF_CLIENT_ID },
      { BOT_CLIENT_SECRET: env.WOFF_SECRET }]) {
      const previous = env;
      env = { ...env, ...bad };
      await failure(post({ accessToken }), 503, 'E_CONFIG');
      env = previous;
    }
    expect(network).not.toHaveBeenCalled();
  });
  it('rejects malformed, forged or incompatible tokens before sending access tokens', async () => {
    const badTokens = ['not.jwt', jwt({}, {}, rotated), jwt({}, { typ: 'other' }), jwt({}, { kid: 'old' }),
      jwt({}, { alg: 'none' }), jwt({}, { jku: 'https://other.invalid' }), jwt({ aud: ['test-app', 'other'] }),
      jwt({ iss: iss + '/' }), jwt({ azp: 'other' }), jwt({ aud: 'other' }), jwt({ sub: null }),
      jwt({ iat: now + 2 }), jwt({ iat: undefined }), jwt({ exp: now }), jwt({ exp: 'tomorrow' }),
      jwt({ nbf: now + 1 }), jwt({ at_hash: 'wrong' })];
    for (const token of badTokens) await failure(exchange(token));
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
  });
  it('never downgrades bad submitted tokens, and returns stage codes rather than token material', async () => {
    await failure(exchange(jwt({ aud: 'another' })), 401, 'E_AUD');
    await failure(exchange(jwt({ iss: 'other' })), 401, 'E_ISS');
    await failure(exchange(jwt({ exp: now })), 401, 'E_EXP');
    await failure(exchange(jwt({}, {}, rotated)), 401, 'E_JWT_SIG');
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
    answers.set(profile, { sub: 'second' });
    await failure(exchange(), 401, 'E_SUB');
    expect(db.raw.prepare('SELECT key FROM auth_state').all()).toHaveLength(0);
  });
  it('checks the live tenant key set and fails closed on rotation and duplicate kid', async () => {
    await ok(exchange());
    const next = jwk(rotated, 'replacement');
    answers.set(certs, { keys: [next] });
    await failure(exchange());
    const id = jwt({}, { kid: 'replacement' }, rotated);
    await ok(exchange(id));
    answers.set(certs, { keys: [next, next] });
    await failure(exchange(id));
  });
  it('does not fall back to stale keys, incomplete metadata or an unavailable provider', async () => {
    await ok(exchange());
    for (const bad of [{ use: 'enc' }, { n: 'AQAB' }, { key_ops: ['sign'] }, { kty: 'oct' }]) {
      answers.set(certs, { keys: [{ ...jwk(), ...bad }] });
      await failure(exchange());
    }
    for (const invalid of [new Response('not a keyset'), new Response('x'.repeat(65 * 1024)), null]) {
      answers.set(certs, invalid);
      await failure(exchange(), 503);
    }
    expect(network.mock.calls.filter(([url]) => url === profile)).toHaveLength(1);
  });
  it('does not follow redirects, trust unpinned metadata, or forward provider errors', async () => {
    answers.set(wellKnown, { ...discovery, userinfo_endpoint: 'https://other.invalid' });
    await failure(exchange(), 503);
    answers.set(wellKnown, { ...discovery, jwks_uri: certs + '-other' });
    await failure(exchange(), 503);
    expect(network.mock.calls.every(([url]) => url === wellKnown)).toBe(true);
    answers.set(wellKnown, discovery);
    answers.set(profile, { sub: 'second' });
    await failure(exchange());
    answers.set(profile, new Response('never return provider details', { status: 401 }));
    await failure(exchange(), 401, 'E_USERINFO');
    answers.set(profile, Response.redirect('https://other.invalid'));
    await failure(exchange(), 503);
  });
});
