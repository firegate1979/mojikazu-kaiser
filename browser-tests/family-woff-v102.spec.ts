import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { projectFamily } from '../src/family/project';
import { recordParentAnalyticsCompletion, recordParentAnalyticsObservation } from '../src/game/parentAnalyticsV1';
import { newPilotSave } from '../src/game/pilotProfiles';
import worker from '../workers/family-woff/src/index';
import { createTestDb } from '../workers/family-woff/test/sqlite';

test('WOFF displays both authorized parents’ graphs and blocks a third parent', async ({ page }, info) => {
  test.skip(!['chromium-390x844','webkit-844x390'].includes(info.project.name));
  const origin = 'https://family.test';
  const issuer = 'https://auth.worksmobile.com';
  const jwks = `${issuer}/oauth2/v2.0/certs/test-tenant`;
  const userinfo = `${issuer}/oauth2/v2.0/userinfo`;
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const accessToken = randomBytes(32).toString('base64url');
  const at_hash = createHash('sha256').update(accessToken).digest().subarray(0, 16).toString('base64url');
  const db = createTestDb();
  const env = {
    DB: db, PWA_ORIGIN: origin, WOFF_ID: 'test-woff', WOFF_CLIENT_ID: 'test-app', WOFF_TENANT_ID: 'test-tenant',
    WOFF_SECRET: randomBytes(32).toString('base64url'), ALLOWED_PARENT_USER_IDS: 'first,second',
    ALLOWED_CHANNEL_ID: '', ALLOWED_DOMAIN_ID: '', BOT_ID: '', BOT_CLIENT_ID: '', BOT_CLIENT_SECRET: '',
    BOT_SERVICE_ACCOUNT: '', BOT_PRIVATE_KEY: '', DIGEST_ENABLED: 'false',
  };
  const now = Date.now();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(now);
  for (const slot of ['ao','riku'] as const) {
    let save = recordParentAnalyticsCompletion(newPilotSave(slot), slot, today, 'mission');
    for (let i = 0; i < 5; i++) {
      save = recordParentAnalyticsObservation(save, slot, {
        day: today, kind: 'count', source: 'mission', mode: 'count', lane: 'auto', level: 2, guide: 0,
        session: 'sample', fact: `sample-${i}`, outcome: 'independent',
      });
    }
    db.raw.prepare('INSERT INTO pair_devices (id, slot, public_key) VALUES (?, ?, ?)').run(slot, slot, '{}');
    db.raw.prepare('UPDATE family_slots SET device_id=?, pair_epoch=1, snapshot=?, received_at=? WHERE slot=?')
      .run(slot, JSON.stringify(projectFamily(save, slot, today)), now, slot);
  }
  const fetchOriginal = globalThis.fetch;
  let sub = 'first';
  globalThis.fetch = async input => {
    const url = String(input);
    if (url === `${issuer}/test-tenant/.well-known/openid-configuration`) {
      return Response.json({ issuer, jwks_uri: jwks, userinfo_endpoint: userinfo,
        id_token_signing_alg_values_supported: ['RS256'] });
    }
    if (url === jwks) return Response.json({ keys: [{ ...keys.publicKey.export({ format:'jwk' }), kid:'key', use:'sig', alg:'RS256' }] });
    if (url === userinfo) return Response.json({ sub });
    throw new Error(`Unexpected upstream URL: ${url}`);
  };
  try {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    let idToken = '';
    const requests: string[] = [];
    await page.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname === 'static.worksmobile.net') {
        const sdk = `window.woff={init:async()=>{},getOS:()=> 'ios',isInClient:()=>true,isLoggedIn:()=>true,
          getIDToken:()=>${JSON.stringify(idToken)},getAccessToken:()=>${JSON.stringify(accessToken)}};`;
        return route.fulfill({ contentType: 'application/javascript', body: url.pathname.endsWith('/sdk.js') ? sdk : '' });
      }
      if (url.origin !== origin) return route.abort();
      requests.push(url.pathname);
      const headers = new Headers(await request.allHeaders());
      if (request.method() === 'POST' && !headers.has('origin')) headers.set('origin', origin);
      const response = await worker.fetch(new Request(url, {
        method:request.method(), headers, body:request.postDataBuffer(),
      }), env);
      await route.fulfill({ status:response.status, headers:Object.fromEntries(response.headers), body:await response.text() });
    });
    for (const user of ['first','second','third']) {
      requests.length = 0;
      sub = user;
      const timestamp = Math.floor(Date.now()/1000);
      const nonce = randomBytes(16).toString('hex');
      const signature = createHmac('sha256', env.WOFF_SECRET).update(env.WOFF_ID + timestamp + nonce).digest('base64url');
      const claims = encode({ iss:issuer, aud:env.WOFF_CLIENT_ID, sub, iat:timestamp-1, exp:timestamp+900, at_hash });
      const signed = `${encode({ kid:'key', typ:'JWT', alg:'RS256' })}.${claims}`;
      idToken = `${signed}.${sign('RSA-SHA256',Buffer.from(signed),keys.privateKey).toString('base64url')}`;
      const session = page.waitForResponse(response => response.url() === `${origin}/parent-api/v1/session`);
      const launch = await page.goto(`${origin}/parent/?${new URLSearchParams({ timestamp:String(timestamp), nonce, signature })}`);
      expect(launch?.status()).toBe(200);
      expect((await session).status()).toBe(user === 'third' ? 403 : 200);
      if (user === 'third') {
        await expect(page.locator('#status')).toContainText('表示できません');
        await expect(page.locator('#app')).toBeEmpty();
        expect(requests).not.toContain('/parent-api/v1/dashboard');
      } else {
        await expect(page.locator('[data-twin]')).toHaveCount(2);
        await page.getByRole('button',{ name: user === 'first' ? 'あお' : 'りく', exact:true }).click();
        await expect(page.locator('[data-radar] [data-domain]')).toHaveCount(8);
        await expect(page.locator('[data-heatmap] [data-level]')).toHaveCount(112);
        await expect(page.locator('[data-timeline="14"] [data-day]')).toHaveCount(14);
        await page.getByRole('button',{ name:'7日間', exact:true }).click();
        await expect(page.locator('[data-timeline="7"] [data-day]')).toHaveCount(7);
      }
      if (process.env.MK_SHOTS && info.project.name==='chromium-390x844' && user !== 'first') {
        const name = user === 'third' ? '403-guard' : 'live-dashboard';
        await page.screenshot({ path:join(process.env.MK_SHOTS,`v102-woff-${name}.png`), fullPage:true, scale:'css' });
      }
    }
  } finally {
    globalThis.fetch = fetchOriginal;
    db.close();
  }
});
