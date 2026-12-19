import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { expect, type Page, type Route } from '@playwright/test';
import worker from '../workers/family-woff/src/index';
import { createTestDb } from '../workers/family-woff/test/sqlite';

// Shared WOFF lab: real browser, actual Worker router and in-memory SQLite
// schema. Only the WOFF SDK and its identity provider are synthetic. Never
// contact live hosts.
export const origin = 'https://family.test', game = 'https://game.test';
export const api = '/parent-api/v1/', issuer = 'https://auth.worksmobile.com';
export const parents = ['01234567-89ab-4def-8123-456789abcdef', 'fedcba98-7654-4321-8765-0123456789ab'];
const callback = '/parent?code=synthetic-code&state=synthetic-state#synthetic-fragment';
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(Date.now());

export type Credentials = 'access'|'both'|'web-id'|'web-oauth'|'none';
export async function withViewer(page:Page, run:(lab:{
  db:ReturnType<typeof createTestDb>; requests:string[];
  open:(path:string, sub?:string, mode?:Credentials)=>Promise<void>;
  routeWorker:(route:Route)=>Promise<void>;
})=>Promise<void>, options:{env?:Record<string,string>; v2?:boolean}={}) {
  const db = createTestDb(options.v2 ? {v2:true} : undefined);
  const env = {
    DB:db, PWA_ORIGIN:game, WOFF_ID:'test-woff', WOFF_CLIENT_ID:'test-app', WOFF_TENANT_ID:'test-tenant',
    WOFF_SECRET:randomBytes(32).toString('base64url'), ALLOWED_PARENT_USER_IDS:parents.join(','),
    ALLOWED_CHANNEL_ID:'', ALLOWED_DOMAIN_ID:'', BOT_ID:'', BOT_CLIENT_ID:'', BOT_CLIENT_SECRET:'',
    BOT_SERVICE_ACCOUNT:'', BOT_PRIVATE_KEY:'', DIGEST_ENABLED:'false', ...options.env,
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

