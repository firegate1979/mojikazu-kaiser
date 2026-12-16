import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, test, type Page, type Route } from '@playwright/test';
import { projectFamily } from '../src/family/project';
import { recordParentAnalyticsCompletion, recordParentAnalyticsObservation } from '../src/game/parentAnalyticsV1';
import { newPilotSave, pilotSaveKey } from '../src/game/pilotProfiles';
import worker from '../workers/family-woff/src/index';
import { createTestDb } from '../workers/family-woff/test/sqlite';

// Real browser, actual Worker router and in-memory SQLite schema. Only the
// WOFF SDK and its identity provider are synthetic. Never contact live hosts.
test.use({serviceWorkers:'block', timezoneId:'Asia/Tokyo'});
test.beforeEach(({}, info) => {
  test.skip(!['chromium-390x844','webkit-844x390'].includes(info.project.name));
});
const origin = 'https://family.test', game = 'https://game.test';
const api = '/parent-api/v1/', issuer = 'https://auth.worksmobile.com';
const parents = ['01234567-89ab-4def-8123-456789abcdef', 'fedcba98-7654-4321-8765-0123456789ab'];
const callback = '/parent?code=synthetic-code&state=synthetic-state#synthetic-fragment';
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(Date.now());

function grades(slot:'ao'|'riku') {
  const day = today();
  let save = recordParentAnalyticsCompletion(newPilotSave(slot), slot, day, 'mission');
  for (let i = 0; i < 5; i++) {
    save = recordParentAnalyticsObservation(save, slot, {
      day, kind:'count', source:'mission', mode:'count', lane:'auto', level:2, guide:0,
      session:'private-session', fact:'private-sample-'+i, outcome:'independent',
    });
  }
  return save;
}

type Credentials = 'access'|'both'|'web-id'|'web-oauth'|'none';
async function withViewer(page:Page, run:(lab:{
  db:ReturnType<typeof createTestDb>; requests:string[];
  open:(path:string, sub?:string, mode?:Credentials)=>Promise<void>;
  routeWorker:(route:Route)=>Promise<void>;
})=>Promise<void>) {
  const db = createTestDb();
  const env = {
    DB:db, PWA_ORIGIN:game, WOFF_ID:'test-woff', WOFF_CLIENT_ID:'test-app', WOFF_TENANT_ID:'test-tenant',
    WOFF_SECRET:randomBytes(32).toString('base64url'), ALLOWED_PARENT_USER_IDS:parents.join(','),
    ALLOWED_CHANNEL_ID:'', ALLOWED_DOMAIN_ID:'', BOT_ID:'', BOT_CLIENT_ID:'', BOT_CLIENT_SECRET:'',
    BOT_SERVICE_ACCOUNT:'', BOT_PRIVATE_KEY:'', DIGEST_ENABLED:'false',
  };
  const keys = generateKeyPairSync('rsa',{modulusLength:2048});
  const jwks = issuer+'/oauth2/v2.0/certs/test-tenant', userinfo = issuer+'/oauth2/v2.0/userinfo';
  const encode = (x:object)=>Buffer.from(JSON.stringify(x)).toString('base64url');
  let sub = '', accessToken:string|null = null, idToken:string|null = null, session = '';
  let webOAuth = false;
  const requests:string[] = [], violations:string[] = [];
  const cleanSurfaces = async () => {
    expect(await page.evaluate(()=>localStorage.length+sessionStorage.length)).toBe(0);
    const surfaces = [await page.content(),page.url()].join();
    for(const value of [accessToken,idToken,session,'synthetic-code','synthetic-state','synthetic-fragment'])
      if(value) expect(surfaces.includes(value)).toBe(false);
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === issuer+'/test-tenant/.well-known/openid-configuration') {
      return Response.json({ issuer, jwks_uri:jwks, userinfo_endpoint:userinfo,
        id_token_signing_alg_values_supported:['RS256'] });
    }
    if (url === jwks) return Response.json({keys:[{...keys.publicKey.export({format:'jwk'}),kid:'key',use:'sig',alg:'RS256'}]});
    if (url === userinfo && accessToken && new Headers(init?.headers).get('authorization') === 'Bearer '+accessToken)
      return Response.json(sub===parents[0]?{userId:sub}:{sub});
    violations.push('unexpected provider request');
    throw Error('Unknown provider');
  };
  try {
    const routeWorker = async (route:Route) => {
      const request = route.request(), url = new URL(request.url());
      const headers = new Headers(await request.allHeaders());
      const ref = headers.get('referer');
      if (ref && ref !== origin+'/') violations.push('unsafe referrer');
      if (url.origin === 'https://static.worksmobile.net' && url.pathname.endsWith('/sdk.js')) {
        if (ref) violations.push('SDK referrer');
        const sdk = `window.woff={
          init: async config=>{
            if(config.woffId!=='test-woff'||config.scope!=='openid user.profile.read'||
                config.redirectUri!==${JSON.stringify(origin+'/parent/')})throw Error();
            if(new URLSearchParams(location.search).get('woff.state')==='start'){
              location.replace(${JSON.stringify(callback)});
              await new Promise(()=>{});
            }
            const original=location.href;
            window.dispatchEvent(new Event('blur'));
            Object.defineProperty(document,'hidden',{value:true,configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));
            window.dispatchEvent(new Event('pagehide'));
            await new Promise(resolve=>setTimeout(resolve,10));
            window.dispatchEvent(new Event('pageshow'));
            delete document.hidden;
            document.dispatchEvent(new Event('visibilitychange'));
            window.initSawCallback=original===location.href&&original===${JSON.stringify(origin+callback)};
          },
          getOS:()=> ${JSON.stringify(accessToken&&!webOAuth?'ios':'web')},isInClient:()=>${!!accessToken&&!webOAuth},
          isLoggedIn:()=>${!!accessToken}&&(!${webOAuth}||window.initSawCallback),
          login:${webOAuth?`config=>{
            if(config.scope!=='openid user.profile.read'||config.redirectUri!==${JSON.stringify(origin+'/parent/')}||
              location.search||location.hash)throw Error();
            location.replace(${JSON.stringify(origin+callback)});
          }`:'undefined'},
          getIDToken:()=>!${webOAuth}||window.initSawCallback?${JSON.stringify(idToken)}:null,
          getAccessToken:()=>!${webOAuth}||window.initSawCallback?${JSON.stringify(accessToken)}:null};`;
        return route.fulfill({contentType:'application/javascript',body:sdk});
      }
      if (url.origin!==origin) {violations.push('unexpected destination'); return route.abort();}
      const path = url.pathname;
      requests.push(path);
      if (path.startsWith(api)) {
        if (url.search || (path!==api+'session' && headers.has('cookie'))) violations.push('session in URL or cookie');
        if (path===api+'session') {
          // Interception can run before WebKit attaches network-owned cookies.
          if (!headers.has('cookie')) {
            const cookies = await page.context().cookies(url.href);
            if (cookies.length) headers.set('cookie',cookies.map(({name,value})=>name+'='+value).join('; '));
          }
          const body = request.postDataJSON();
          if (request.method()!=='POST'||headers.get('origin')!==origin||headers.has('authorization')||
              Object.keys(body).sort().join()!=='accessToken,idToken'||body.accessToken!==accessToken||body.idToken!==idToken)
            violations.push('bad credential exchange');
        } else if (!session || headers.get('authorization')!=='Bearer '+session) violations.push('wrong session');
      }
      const response = await worker.fetch(new Request(url, {
        method:request.method(), headers, body:request.postData(),
      }), env);
      const text = await response.text();
      if (path===api+'session' && response.ok) session=JSON.parse(text).session;
      if (!response.headers.get('cache-control')?.includes('no-store')||
          response.headers.get('referrer-policy')!=='no-referrer') violations.push('unsafe response policy');
      if (/synthetic-code|synthetic-state|synthetic-fragment|private-sample|private-session/.test(text))
        violations.push('reflected private data');
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:text});
    };
    await page.route('**/*',routeWorker);
    page.on('pageerror',()=>violations.push('uncaught browser exception'));
    const open = async (path:string, user='first', mode:Credentials='access') => {
      if (accessToken||idToken) await cleanSurfaces();
      requests.length=0;
      sub=user==='first'?parents[0]:user==='second'?parents[1]:user;
      webOAuth=mode==='web-oauth';
      accessToken=mode==='web-id'||mode==='none'?null:
        randomBytes(16).toString('base64')+'.'+randomBytes(16).toString('base64');
      const at_hash=accessToken?createHash('sha256').update(accessToken).digest().subarray(0,16).toString('base64url'):undefined;
      const timestamp=Math.floor(Date.now()/1000);
      const claims=encode({iss:issuer,aud:env.WOFF_CLIENT_ID,sub,iat:timestamp-1,exp:timestamp+900,at_hash});
      const signed=encode({kid:'key',typ:'JWT',alg:'RS256'})+'.'+claims;
      idToken=mode==='both'||mode==='web-id'||webOAuth?
        signed+'.'+sign('RSA-SHA256',Buffer.from(signed),keys.privateKey).toString('base64url'):null;
      session='';
      const entry = new URL(path, origin);
      const nonce = randomBytes(16).toString('hex');
      const signature = createHmac('sha256', env.WOFF_SECRET).update(env.WOFF_ID + timestamp + nonce).digest('base64url');
      for (const [key, value] of Object.entries({ timestamp: String(timestamp), nonce, signature })) entry.searchParams.set(key,value);
      const launch=await page.goto(entry.href,{waitUntil:'commit'});
      expect(launch?.status()).toBe(200);
    };
    await run({db,requests,open,routeWorker});
    expect(violations).toEqual([]);
    await cleanSurfaces();
  } finally {
    await page.unrouteAll({behavior:'wait'});
    globalThis.fetch=fetchOriginal;
    db.close();
  }
}

test('WOFF preserves OAuth init across a second load, authorizes both parents and rejects a third',async({page},info)=>{
  await withViewer(page,async({db,requests,open})=>{
    for(const slot of ['ao','riku'] as const) {
      db.raw.prepare('INSERT INTO pair_devices (id, slot, public_key) VALUES (?, ?, ?)').run(slot,slot,'{}');
      db.raw.prepare('UPDATE family_slots SET device_id=?, pair_epoch=1, snapshot=?, received_at=? WHERE slot=?')
        .run(slot,JSON.stringify(projectFamily(grades(slot),slot,today())),Date.now(),slot);
    }
    for(const user of ['first','second','third']) {
      const exchange=page.waitForResponse(r=>r.url()===origin+api+'session');
      await open(user==='first'?'/parent/?woff.state=start':'/parent/',user,user==='second'?'both':'access');
      expect((await exchange).status()).toBe(user==='third'?403:200);
      if(user==='first'){
        expect(await page.evaluate(()=>Reflect.get(window,'initSawCallback'))).toBe(true);
        expect(page.url()).toBe(origin+'/parent');
        expect(requests.slice(0,3)).toEqual(['/parent/','/parent',api+'session']);
      }
      if(user==='third'){
        await expect(page.locator('#status')).toContainText('E_ALLOWLIST');
        await expect(page.locator('#app')).toBeEmpty();
        expect(requests).not.toContain(api+'dashboard');
      }else{
        await expect(page.locator('[data-twin]')).toHaveCount(2);
        await page.getByRole('button',{name:user==='first'?'あお':'りく',exact:true}).click();
        await expect(page.locator('[data-radar] [data-domain]')).toHaveCount(8);
        await expect(page.locator('[data-heatmap] [data-level]')).toHaveCount(112);
        await expect(page.locator('[data-timeline="14"] [data-day]')).toHaveCount(14);
        await page.getByRole('button',{name:'7日間',exact:true}).click();
        await expect(page.locator('[data-timeline="7"] [data-day]')).toHaveCount(7);
      }
      if(process.env.MK_SHOTS&&info.project.name==='chromium-390x844'&&user!=='first'){
        const name=user==='third'?'403-guard':'live-dashboard';
        await page.screenshot({path:join(process.env.MK_SHOTS,'v102-woff-'+name+'.png'),fullPage:true,scale:'css'});
      }
      if(user==='second'){
        // Revalidate before showing data on return; a server-side expiry
        // must wipe both the charts and the in-memory selection.
        await page.evaluate(()=>{
          Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('[data-radar]')).toBeHidden();
        db.raw.prepare('UPDATE auth_state SET expires_at=?').run(0);
        await page.evaluate(()=>{
          Reflect.deleteProperty(document,'hidden');
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('#status')).toContainText('E_SESSION');
        await expect(page.locator('#app')).toBeEmpty();
      }
    }
  });
});

test('WOFF web: missing tokens stop locally; ID alone requires server verification and the parent allowlist',async({page})=>{
  await withViewer(page,async({requests,open})=>{
    await open('/parent/','first','none');
    await expect(page.locator('#status')).toContainText('E_TOKEN');
    expect(requests).toEqual(['/parent/']);
    await open('/parent/','third','web-id');
    await expect(page.locator('#status')).toContainText('E_ALLOWLIST');
    await expect(page.locator('#app')).toBeEmpty();
    expect(requests).toEqual(['/parent/',api+'session']);
    await open('/parent/','second','web-id');
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    expect(requests).toEqual(['/parent/',api+'session',api+'dashboard']);
    await page.locator('[data-pair=ao]').click();
    await expect(page.locator('#code')).toBeVisible();
    await expect(page.getByRole('button',{name:'QRコードを読み取る'})).toHaveCount(0);
  });
});

test('WOFF web signs in once, exchanges the callback and accepts an opaque bearer',async({page})=>{
  await withViewer(page,async({requests,open})=>{
    await open('/parent/','first','web-oauth');
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    expect(requests).toEqual(['/parent/','/parent',api+'session',api+'dashboard']);
    expect(page.url()).toBe(origin+'/parent');
  });
});

test('unpaired onboarding → approval → existing PWA grades arrive without a new game or a refresh',async({page,browser})=>{
  await withViewer(page,async({open,db,routeWorker,requests})=>{
    await open('/parent/');
    await expect(page.locator('[data-onboarding] li')).toHaveCount(3);
    await expect(page.locator('[data-pair=ao]')).toBeVisible();
    await expect(page.locator('[data-radar]')).toHaveCount(0);
    // Separate origin, storage and P-256 device key. Exercise the real foreground
    // sync engine without any calls to confirm(), sync() or a game save callback.
    const child=await browser.newPage({timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
    try {
      await child.route('**/*',route=>route.request().url()===game+'/'
        ?route.fulfill({contentType:'text/html',body:'<!doctype html><title>Game</title>'})
        :routeWorker(route));
      await child.goto(game+'/');
      await child.evaluate(([key,raw])=>localStorage.setItem(key,raw),[pilotSaveKey('ao'),JSON.stringify(grades('ao'))]);
      const entry=fileURLToPath(new URL('../src/family/sync.ts',import.meta.url));
      const bundle=await build({entryPoints:[entry],bundle:true,format:'iife',globalName:'LocalPwa',
        define:{'import.meta.env':'{}'},write:false});
      await child.addScriptTag({content:bundle.outputFiles[0].text});
      const status=await child.evaluate(async host=>{
        const sync=new (Reflect.get(window,'LocalPwa').FamilySync)(host);
        sync.listen();
        await sync.start('ao');
        return sync.status('ao');
      },origin);
      expect(status.state).toBe('pending');
      expect(requests).not.toContain('/sync/v1/snapshots');
      await page.locator('[data-pair=ao]').click();
      await page.locator('#code').fill(status.code);
      await page.getByRole('button',{name:'連携内容を確認'}).click();
      await page.getByRole('button',{name:'確認して承認する'}).click();
      await expect(page.locator('[data-cumulative]')).toContainText('自力初回 5問',{timeout:15000});
      await expect(page.locator('[data-radar] [data-domain]')).toHaveCount(8);
      await expect(page.locator('[data-onboarding]')).toHaveCount(0);
      expect(db.raw.prepare('SELECT slot,revision FROM family_slots ORDER BY slot').all())
        .toEqual([{slot:'ao',revision:1},{slot:'riku',revision:0}]);
      expect(requests.filter(path=>path===api+'pair/approve')).toHaveLength(1);
      await page.getByRole('button',{name:'りく',exact:true}).click();
      await expect(page.locator('[data-onboarding]')).toBeVisible();
    }finally{await child.close();}
  });
});

test('expired session, malformed dashboard and unknown error code do not expose data',async({page})=>{
  await withViewer(page,async({open,requests})=>{
    await page.clock.install({time:Date.now()+3600000});
    await open('/parent/');
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    await page.clock.fastForward(301000);
    await expect(page.locator('#status')).toContainText('E_EXPIRED');
    await expect(page.locator('#app')).toBeEmpty();
    await page.route(origin+api+'dashboard',route=>route.fulfill({json:{ao:null,raw:'do-not-display'}}),{times:1});
    await open('/parent/');
    await expect(page.locator('#status')).toContainText('E_DASHBOARD');
    await expect(page.locator('[data-twin],[data-onboarding]')).toHaveCount(0);
    await page.getByRole('button',{name:'記録を再取得'}).click();
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await expect(page.locator('#app')).toBeEmpty();
    await expect(page.locator('#status')).toContainText('E_LEFT');
    await page.route(origin+api+'session',route=>route.fulfill({status:401,json:{code:'do-not-display'}}),{times:1});
    await open('/parent/');
    await expect(page.locator('#status')).toContainText('E_SESSION');
    await expect(page.locator('#status')).not.toContainText('do-not-display');
    expect(requests).not.toContain(api+'dashboard');
  });
});
