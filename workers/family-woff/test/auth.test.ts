// @vitest-environment node
// Real HMAC / RSA signatures, throwaway keys and SQLite. The network is mocked.
import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowedParents, createSession, issueLaunch, requireParent } from '../src/auth';
import worker from '../src/index';
import type { Env } from '../src/types';
import { createTestDb } from './sqlite';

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
const accessToken = randomBytes(32).toString('base64url');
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

function redirect(stamp = now, nonce = crypto.randomUUID() as string) {
  const signature = createHmac('sha256', env.WOFF_SECRET).update(env.WOFF_ID + stamp + nonce).digest('base64url');
  const search = new URLSearchParams({ timestamp: String(stamp), nonce, signature });
  return base + '/parent/?' + search;
}
const launch = (url = redirect()) => issueLaunch(new Request(url), env);
function jwt(claims = {}, header = {}, key = primary) {
  const encode = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = encode({ kid: 'key', typ: 'JWT', alg: 'RS256', ...header }) + '.' +
    encode({ iss, aud: env.WOFF_CLIENT_ID, sub: 'first', iat: now - 1, exp: now + 900, at_hash, ...claims });
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), key.privateKey).toString('base64url');
}
function exchange(launchTicket: string, idToken = jwt(), extra = {}, origin = base) {
  return createSession(new Request(base + '/parent-api/v1/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json', origin },
    body: JSON.stringify({ launchTicket, accessToken, idToken, ...extra }),
  }), env);
}
function access(session: string, host = base) {
  return requireParent(new Request(host + '/parent-api/v1/dashboard', {
    headers: { Authorization: 'Bearer ' + session },
  }), env);
}
async function failure(promise: Promise<unknown>, status = 401) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Response);
  const denied = error as Response;
  expect(denied.status).toBe(status);
  expect(denied.headers.get('Cache-Control')).toContain('no-store');
  expect(await denied.text()).toBe('');
}

describe('WOFF authenticated ingress', () => {
  it('gates the actual Worker shell, session, data and pairing endpoints independently', async () => {
    const send = (path: string, init?: RequestInit) => worker.fetch(new Request(base + path, init), env);
    expect((await send('/parent/')).status).toBe(401);
    for (const sub of ['first', 'third']) {
      const page = await worker.fetch(new Request(redirect()), env);
      expect(page.status).toBe(200);
      expect(page.headers.get('Referrer-Policy')).toBe('no-referrer');
      const html = await page.text();
      expect(html).not.toContain(env.WOFF_SECRET);
      expect(html).not.toContain(env.ALLOWED_PARENT_USER_IDS);
      const launchTicket = /"test-woff","([A-Za-z0-9_-]{43})"/.exec(html)?.[1];
      expect(launchTicket).toBeTruthy();
      const api = '/parent-api/v1/';
      const headers = { Origin: base, 'Content-Type': 'application/json' };
      const read = (token: string) => send(api + 'dashboard', { headers: { Authorization: 'Bearer ' + token } });
      expect((await read(launchTicket!)).status).toBe(401);
      for (const action of ['approve', 'revoke']) {
        expect((await send(api + 'pair/' + action, { method: 'POST', headers })).status).toBe(401);
      }
      answers.set(profile, { sub });
      const body = JSON.stringify({ launchTicket, idToken: jwt({ sub }), accessToken });
      const response = await send(api + 'session', { method: 'POST', headers, body });
      expect(response.status).toBe(sub === 'first' ? 200 : 403);
      expect(response.headers.get('Cache-Control')).toContain('no-store');
      expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
      if (!response.ok) {
        expect(await response.text()).toBe('');
        continue;
      }
      const { session } = await response.json() as { session: string };
      const summary = await read(session);
      expect(summary.status).toBe(200);
      expect(summary.headers.get('Cache-Control')).toContain('no-store');
      expect(await summary.json()).toMatchObject({ ao: { paired: false }, riku: { paired: false } });
    }
  });
  it('requires a single, fresh, canonical signed redirect and rejects duplicate parameters', async () => {
    const valid = redirect();
    for (const bad of [base + '/parent/', valid + '&nonce=more', valid + '&signature=more', valid + '=',
      valid.replace('/parent/', '/other/'), valid.replace('nonce=', 'nonce=changed'),
      redirect(now - 91), redirect(now + 91)]) {
      await failure(launch(bad));
    }
    expect(network).not.toHaveBeenCalled();
    expect(db.raw.prepare('SELECT * FROM auth_state').all()).toHaveLength(0);
  });
  it('allows only one concurrent launch, including a replay with re-split timestamp and nonce', async () => {
    const url = redirect(now, '234abc');
    const pair = await Promise.allSettled([launch(url), launch(url)]);
    expect(pair.filter(p => p.status === 'fulfilled')).toHaveLength(1);
    await failure(launch(redirect(now + 1, '234abc')));
    await failure(launch(redirect(clock + 234, 'abc')));
    expect(await launch(redirect(clock))).toHaveLength(43);
  });
  it('expires tickets, binds origin, consumes exactly once and rejects cross-use as sessions', async () => {
    const ticket = await launch();
    await failure(access(ticket));
    await failure(exchange(ticket, jwt(), {}, 'https://else.invalid'), 403);
    await failure(exchange(ticket, jwt(), { sub: 'first' }));
    await failure(exchange(ticket, 'x'.repeat(25 * 1024)), 413);
    vi.setSystemTime(clock + 90 * 1000);
    await failure(exchange(ticket));
    expect(network).not.toHaveBeenCalled();
    const fresh = await launch(redirect(now + 90));
    const pair = await Promise.allSettled([exchange(fresh), exchange(fresh)]);
    expect(pair.filter(p => p.status === 'fulfilled')).toHaveLength(1);
    expect(network).toHaveBeenCalledTimes(3);
  });
});

describe('LINE WORKS identity and authorization', () => {
  it.each(['first', 'second'])('admits %s by signed subject and separately authenticated userinfo', async sub => {
    const ticket = await launch();
    const id = jwt({ sub });
    answers.set(profile, { sub, name: 'unused test name', email: 'unused@example.invalid' });
    const result = await exchange(ticket, id);
    expect(network.mock.calls.map(([url]) => url)).toEqual([wellKnown, certs, profile]);
    for (const [url, init] of network.mock.calls) {
      expect(init.cache).toBe('no-store');
      expect(init.redirect).toBe('manual');
      expect(new Headers(init.headers).get('Authorization')).toBe(url === profile ? 'Bearer ' + accessToken : null);
    }
    expect(result.session).toHaveLength(43);
    expect(result.expiresAt).toBe(clock + 300 * 1000);
    await access(result.session);
    const stored = JSON.stringify(db.raw.prepare('SELECT * FROM auth_state').all());
    for (const text of [sub, 'unused', env.WOFF_SECRET, ticket, accessToken, id, result.session]) {
      expect(stored).not.toContain(text);
    }
    await failure(access(result.session, 'https://else.invalid'));
    env.ALLOWED_PARENT_USER_IDS = 'second,third';
    await failure(access(result.session));
    env.ALLOWED_PARENT_USER_IDS = 'second,first';
    await access(result.session);
    vi.setSystemTime(result.expiresAt);
    await failure(access(result.session));
  });
  it('caps expiry at exp and verifies userinfo even when at_hash is absent', async () => {
    const result = await exchange(await launch(), jwt({ exp: now + 30, at_hash: undefined }));
    expect(result.expiresAt).toBe(clock + 30 * 1000);
    expect(network).toHaveBeenCalledTimes(3);
  });
  it('refuses a valid third user with 403, including case and email lookalikes', async () => {
    for (const sub of ['third', 'FIRST', 'first@example.invalid']) {
      answers.set(profile, { sub, email: 'first', role: 'admin' });
      await failure(exchange(await launch(), jwt({ sub })), 403);
    }
    expect(db.raw.prepare("SELECT key FROM auth_state WHERE key LIKE 'session:%'").all()).toHaveLength(0);
  });
  it('fails closed on bad allowlists, unsafe bindings and shared Bot credentials', async () => {
    expect(allowedParents(env)).toEqual(['first', 'second']);
    for (const list of ['', 'first', 'first,first', 'first, ', 'first,*', 'first,second,third', 'me@example.invalid,second']) {
      env.ALLOWED_PARENT_USER_IDS = list;
      await failure(launch(), 403);
    }
    env.ALLOWED_PARENT_USER_IDS = 'first,second';
    for (const bad of [{ WOFF_SECRET: '' }, { WOFF_TENANT_ID: '../other' }, { BOT_CLIENT_ID: env.WOFF_CLIENT_ID },
      { BOT_CLIENT_SECRET: env.WOFF_SECRET }]) {
      await failure(issueLaunch(new Request(redirect()), { ...env, ...bad }), 503);
    }
    expect(network).not.toHaveBeenCalled();
  });
  it('rejects malformed, forged or incompatible tokens before sending access tokens', async () => {
    const badTokens = ['not.jwt', jwt({}, {}, rotated), jwt({}, { typ: 'other' }), jwt({}, { kid: 'old' }),
      jwt({}, { alg: 'none' }), jwt({}, { jku: 'https://other.invalid' }), jwt({ aud: ['test-app', 'other'] }),
      jwt({ iss: iss + '/' }), jwt({ azp: 'other' }), jwt({ aud: 'other' }), jwt({ sub: null }),
      jwt({ iat: now + 2 }), jwt({ iat: undefined }), jwt({ exp: now }), jwt({ exp: 'tomorrow' }),
      jwt({ nbf: now + 1 }), jwt({ at_hash: 'wrong' })];
    for (const token of badTokens) await failure(exchange(await launch(), token));
    expect(network.mock.calls.every(([url]) => url !== profile)).toBe(true);
  });
  it('checks the live tenant key set and fails closed on rotation and duplicate kid', async () => {
    await exchange(await launch());
    const next = jwk(rotated, 'replacement');
    answers.set(certs, { keys: [next] });
    await failure(exchange(await launch()));
    const id = jwt({}, { kid: 'replacement' }, rotated);
    await exchange(await launch(), id);
    answers.set(certs, { keys: [next, next] });
    await failure(exchange(await launch(), id));
  });
  it('does not fall back to stale keys, incomplete metadata or an unavailable provider', async () => {
    await exchange(await launch());
    for (const bad of [{ use: 'enc' }, { n: 'AQAB' }, { key_ops: ['sign'] }, { kty: 'oct' }]) {
      answers.set(certs, { keys: [{ ...jwk(), ...bad }] });
      await failure(exchange(await launch()));
    }
    for (const invalid of [new Response('not a keyset'), new Response('x'.repeat(65 * 1024)), null]) {
      answers.set(certs, invalid);
      await failure(exchange(await launch()), 503);
    }
    expect(network.mock.calls.filter(([url]) => url === profile)).toHaveLength(1);
  });
  it('does not follow redirects, trust unpinned metadata, or forward provider errors', async () => {
    answers.set(wellKnown, { ...discovery, userinfo_endpoint: 'https://other.invalid' });
    await failure(exchange(await launch()), 503);
    answers.set(wellKnown, { ...discovery, jwks_uri: certs + '-other' });
    await failure(exchange(await launch()), 503);
    expect(network.mock.calls.every(([url]) => url === wellKnown)).toBe(true);
    answers.set(wellKnown, discovery);
    answers.set(profile, { sub: 'second' });
    await failure(exchange(await launch()));
    answers.set(profile, new Response('never return provider details', { status: 401 }));
    const ticket = await launch();
    await failure(exchange(ticket));
    answers.set(profile, { sub: 'first' });
    await failure(exchange(ticket));
    answers.set(profile, Response.redirect('https://other.invalid'));
    await failure(exchange(await launch()), 503);
  });
});
