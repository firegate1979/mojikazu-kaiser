import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { runEveningDigest } from '../src/digest';
import worker from '../src/index';
import type { Env } from '../src/types';
import { createTestDb } from './sqlite';

const today = '2028-01-01';
const cron = Date.parse(today + 'T12:00:00Z');
const jstMidnight = Date.parse(today + 'T00:00:00+09:00');
const dayMs = 24 * 3600 * 1000;
const tokenUrl = 'https://auth.worksmobile.com/oauth2/v2.0/token';
const room = 'https://www.worksapis.com/v1.0/bots/42/channels/test-room';
const channel = { channelId: 'test-room', domainId: 31, channelType: { type: 'MULTI_USERS' } };
const both = { members: ['second', 'first'] };
const token = { token_type: 'Bearer', access_token: 'mock-only+/='.repeat(4), scope: 'bot.message' };
const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
let db: ReturnType<typeof createTestDb>, env: Env, pub: CryptoKey, pem: string, time: number;
beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({
    ...rsa, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]),
  }, true, ['sign', 'verify']);
  pub = pair.publicKey;
  const der = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
  pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(der).toString('base64') + '\n-----END PRIVATE KEY-----';
});
beforeEach(() => {
  db = createTestDb();
  time = cron;
  vi.spyOn(Date, 'now').mockImplementation(() => time);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('No live network in tests')));
  env = {
    DB: db, ALLOWED_PARENT_USER_IDS: 'first,second', ALLOWED_CHANNEL_ID: 'test-room', ALLOWED_DOMAIN_ID: '31',
    WOFF_CLIENT_ID: 'view', WOFF_ID: 'view-id', WOFF_TENANT_ID: 'test-tenant', WOFF_SECRET: 'v'.repeat(32),
    BOT_ID: '42', BOT_CLIENT_ID: 'sender', BOT_CLIENT_SECRET: 'test-only', BOT_SERVICE_ACCOUNT: 'bot@example.invalid',
    BOT_PRIVATE_KEY: pem, PWA_ORIGIN: 'https://pwa.invalid', DIGEST_ENABLED: 'true',
  };
  db.raw.exec(`INSERT INTO pair_devices(id,slot,public_key) VALUES ('one','ao','test'),('two','riku','test');
    UPDATE family_slots SET device_id=CASE slot WHEN 'ao' THEN 'one' ELSE 'two' END,
      pair_epoch=1, revision=1, snapshot='{"private":"must-not-leak"}'`);
  db.raw.prepare("UPDATE family_slots SET metric_day=?,active_day=?,received_at=? WHERE slot='ao'")
    .run(today, today, jstMidnight);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); db.close(); });

const state = () => db.raw.prepare('SELECT state FROM daily_digest WHERE day=?').get(today)?.state;
const run = () => runEveningDigest(env, cron);
type Options = {
  info?: unknown; pages?: unknown[]; onRead?: () => void; post?: () => Response; auth?: unknown;
};
function provider(options: Options = {}) {
  const pages = [...(options.pages ?? [both])];
  const calls: { url: string; init: RequestInit }[] = [];
  const posted: string[] = [];
  const seenStates: unknown[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url === tokenUrl) return Response.json(options.auth ?? token);
    if (url === room) return Response.json(options.info ?? channel);
    if (url.startsWith(room + '/members?')) {
      options.onRead?.();
      const page = pages.shift();
      return page instanceof Response ? page : Response.json(page);
    }
    if (url === room + '/messages') {
      posted.push(String(init.body));
      seenStates.push(state());
      return options.post?.() ?? Response.json({ messageId: 'mock-accepted' }, { status: 201 });
    }
    throw new Error('Unexpected destination');
  });
  return { calls, posted, seenStates };
}

it('one daily CAS across both slots, strict signed bot grant, full roster, neutral Flex, no identifiers', async () => {
  db.raw.prepare('UPDATE family_slots SET metric_day=?,active_day=?,received_at=?').run(today, today, cron);
  const { calls, posted, seenStates } = provider({ pages: [
    { members: ['second'], responseMetaData: { nextCursor: 'a+/=' } }, { members: ['first'], responseMetaData: {} },
  ] });
  const outcomes = await Promise.all([run(), run(), run()]);
  expect(outcomes.sort()).toEqual(['sent', 'skipped', 'skipped']);
  expect(calls.map(c => c.url)).toEqual([tokenUrl, room, room + '/members?count=100',
    room + '/members?count=100&cursor=a%2B%2F%3D', room + '/messages']);
  expect(calls.every(c => c.init.redirect === 'manual' && c.init.cache === 'no-store')).toBe(true);
  expect(calls.slice(1).every(c => new Headers(c.init.headers).get('Authorization') === 'Bearer ' + token.access_token)).toBe(true);
  const params = new URLSearchParams(String(calls[0].init.body));
  expect(params.get('scope')).toBe('bot.message');
  expect(params.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
  expect(params.get('client_secret')).toBe(env.BOT_CLIENT_SECRET);
  const [header, payload, signature] = params.get('assertion')!.split('.');
  expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
  const issued = Math.floor(cron / 1000) - 2;
  expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toEqual({
    iss: env.BOT_CLIENT_ID, sub: env.BOT_SERVICE_ACCOUNT, iat: issued, exp: issued + 180,
  });
  expect(await crypto.subtle.verify(rsa, pub, Buffer.from(signature, 'base64url'),
    new TextEncoder().encode(header + '.' + payload))).toBe(true);
  expect(calls.at(-1)?.init.method).toBe('POST');
  expect(seenStates).toEqual(['posting']);
  expect(state()).toBe('sent');
  expect(posted).toHaveLength(1);
  const message = JSON.parse(posted[0]).content;
  expect(message.type).toBe('flex');
  expect(message.altText).toBe('更新があります');
  expect(message.contents.body.contents[1].action).toEqual({
    type: 'uri', label: '📊 グラフを見る', uri: 'https://woff.worksmobile.com/woff/view-id',
  });
  expect(posted[0]).not.toMatch(/must-not-leak|mock-only|first|second|test-room|test-only|ao|riku|\?|\d/);
});

it('does not carry an update to tomorrow, but admits a new one the next evening', async () => {
  const { posted } = provider({ pages: [both, both] });
  expect(await run()).toBe('sent');
  time = cron + dayMs;
  expect(await run()).toBe('outside-window');
  expect(await runEveningDigest(env, time)).toBe('skipped');
  db.raw.prepare("UPDATE family_slots SET metric_day=?,active_day=?,received_at=? WHERE slot='riku'")
    .run('2028-01-02', '2028-01-02', jstMidnight + dayMs);
  expect(await runEveningDigest(env, time)).toBe('sent');
  expect(posted).toHaveLength(2);
});

it('the Worker accepts only the scheduled evening trigger; there is no HTTP send or fallback route', async () => {
  const { calls, posted } = provider();
  const tasks: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => tasks.push(promise) };
  for (const path of ['/digest', '/send', '/parent-api/v1/digest', '/sync/v1/messages']) {
    const res = await worker.fetch(new Request('https://family.invalid' + path, { method: 'POST' }), env);
    expect(res.status).toBe(404);
  }
  worker.scheduled({ cron: '* * * * *', scheduledTime: cron }, env, ctx);
  worker.scheduled({ cron: '0 11 * * *', scheduledTime: cron - 3600_000 }, env, ctx); // the old 20:00 JST slot
  expect(tasks).toHaveLength(0);
  expect(await runEveningDigest(env, cron - 3600_000)).toBe('outside-window');
  expect(calls).toHaveLength(0);
  time += 8 * 60 * 1000; // normal delivery delay, still in the same evening
  worker.scheduled({ cron: '0 12 * * *', scheduledTime: cron }, env, ctx);
  await Promise.all(tasks);
  expect(state()).toBe('sent');
  expect(posted).toHaveLength(1);
});

it('no network on invalid credentials, allowlist, schedule, stale day, baseline, reset, or inactive device', async () => {
  const { calls } = provider();
  for (const change of [
    { DIGEST_ENABLED: 'false' }, { ALLOWED_PARENT_USER_IDS: 'first,first' }, { ALLOWED_PARENT_USER_IDS: 'first' },
    { ALLOWED_CHANNEL_ID: '../escape' }, { WOFF_ID: 'other?user' }, { WOFF_SECRET: '' },
    { BOT_CLIENT_ID: 'view' }, { BOT_PRIVATE_KEY: '' },
  ]) expect(['disabled', 'invalid-config']).toContain(await runEveningDigest({ ...env, ...change }, cron));
  expect(await runEveningDigest(env, cron + 60_000)).toBe('outside-window');
  time = cron + 30 * 60_000;
  expect(await run()).toBe('outside-window');
  time = cron;
  for (const sql of [
    'UPDATE family_slots SET active_day=NULL', "UPDATE family_slots SET active_day='2027-12-31'",
    'UPDATE family_slots SET reset_epoch=2, active_day=NULL, revision=1', 'UPDATE family_slots SET received_at=received_at-1',
    'UPDATE family_slots SET received_at=received_at+24*3600*1000', 'UPDATE family_slots SET pair_epoch=0',
    'UPDATE family_slots SET device_id=NULL, snapshot=NULL', 'UPDATE pair_devices SET expires_at=1',
  ]) {
    db.raw.exec('SAVEPOINT stale; ' + sql);
    expect(await run()).toBe('skipped');
    db.raw.exec('ROLLBACK TO stale; RELEASE stale');
  }
  expect(calls).toHaveLength(0);
});

it.each<[string, Options]>([
  ['wrong channel', { info: { ...channel, channelId: 'another' } }],
  ['wrong domain', { info: { ...channel, domainId: 32 } }],
  ['wrong type', { info: { ...channel, channelType: { type: 'GROUP' } } }],
  ['unexpected scope', { auth: { ...token, scope: 'bot' } }],
  ['unknown replacement', { pages: [{ members: ['first', 'third'] }] }],
  ['one missing', { pages: [{ members: ['first'] }] }],
  ['duplicate', { pages: [{ members: ['first', 'first', 'second'] }] }],
  ['third on second page', { pages: [{ ...both, responseMetaData: { nextCursor: 'x' } }, { members: ['third'] }] }],
  ['loop', { pages: [{ members: ['first'], responseMetaData: { nextCursor: 'x' } },
    { members: ['second'], responseMetaData: { nextCursor: 'x' } }] }],
  ['invalid cursor', { pages: [{ ...both, responseMetaData: { nextCursor: 7 } }] }],
  ['unknown metadata', { pages: [{ ...both, responseMetadata: { nextCursor: 'x' } }] }],
  ['unreadable roster', { pages: [new Response(null, { status: 403 })] }],
])('fails closed: %s', async (_name, options) => {
  const { posted } = provider(options);
  expect(await run()).toBe('blocked');
  expect(state()).toBe('blocked');
  time += 100_000;
  expect(await run()).toBe('skipped');
  expect(posted).toHaveLength(0);
});

it('checks again in the posting CAS if reset/replacement intervenes', async () => {
  const { posted } = provider({ onRead: () => db.raw.exec('UPDATE family_slots SET active_day=NULL, reset_epoch=2') });
  expect(await run()).toBe('skipped');
  expect(posted).toHaveLength(0);
});

it('a preflight 429 permits only a fresh check after the lease, never a cached roster', async () => {
  const { posted, calls } = provider({ pages: [new Response(null, { status: 429 }), both] });
  expect(await run()).toBe('deferred');
  time += 1000;
  expect(await run()).toBe('skipped');
  time += 90_000;
  expect(await run()).toBe('sent');
  expect(calls.filter(c => c.url === room)).toHaveLength(2);
  expect(posted).toHaveLength(1);
});

it.each(['timeout', 'non-201', 'server error body', 'lost DB commit'])('no second POST after %s', async reason => {
  const { posted } = provider({ post: () => {
    if (reason === 'timeout') throw new Error('network interrupted');
    if (reason === 'non-201') return new Response(null, { status: 429 });
    if (reason === 'server error body') return Response.json({}, { status: 500 });
    db.raw.exec(`CREATE TRIGGER fail_result BEFORE UPDATE ON daily_digest WHEN OLD.state='posting'
      BEGIN SELECT RAISE(ABORT, 'no commit'); END`);
    return Response.json({ messageId: 'accepted' }, { status: 201 });
  } });
  expect(await run()).toBe('uncertain');
  expect(state()).toBe(reason === 'lost DB commit' ? 'posting' : 'uncertain');
  time += 100_000;
  expect(await run()).toBe('skipped');
  expect(posted).toHaveLength(1);
});

it('one original neutral Flex for sibling-only evidence or both apps, under the same fixed roster and day CAS',async()=>{
  env.KAKE_PWA_ORIGIN='https://kake.invalid';
  db.raw.exec("INSERT INTO kake_devices(id,public_key) VALUES ('kid','fake'); UPDATE kake_slot SET device_id='kid',pair_epoch=1,revision=2,snapshot='{}'");
  db.raw.prepare('UPDATE kake_slot SET metric_day=?,active_day=?,received_at=?').run(today,today,cron);
  db.raw.exec("UPDATE family_slots SET active_day=NULL");
  const {posted}=provider();
  expect(await run()).toBe('sent');
  db.raw.prepare('UPDATE family_slots SET active_day=?,metric_day=?,received_at=?').run(today,today,cron);
  expect(await run()).toBe('skipped');
  expect(posted).toHaveLength(1);
  expect(posted[0]).not.toMatch(/kake|kid|ao|riku|しま|正解/);
});
it('revocation of the only sibling source during roster check prevents POST',async()=>{
  env.KAKE_PWA_ORIGIN='https://kake.invalid';
  db.raw.exec("UPDATE family_slots SET active_day=NULL; INSERT INTO kake_devices(id,public_key) VALUES ('kid','fake'); UPDATE kake_slot SET device_id='kid',pair_epoch=1,revision=2,snapshot='{}'");
  db.raw.prepare('UPDATE kake_slot SET metric_day=?,active_day=?,received_at=?').run(today,today,cron);
  const {posted}=provider({onRead:()=>db.raw.exec('UPDATE kake_slot SET device_id=NULL,snapshot=NULL,active_day=NULL')});
  expect(await run()).toBe('skipped');expect(posted).toHaveLength(0);
});

it('enabling the origin too early never silences an eligible twin day on a pre-migration DB',async()=>{
  env.KAKE_PWA_ORIGIN='https://kake.invalid';
  db.raw.exec('DROP TABLE kake_slot;DROP TABLE kake_nonces;DROP TABLE kake_devices;');
  const {posted}=provider();expect(await run()).toBe('sent');expect(posted).toHaveLength(1);
});
