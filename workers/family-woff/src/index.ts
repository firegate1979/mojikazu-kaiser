import { AuthFailure, allowedParents, createSession, issueLaunch, launchCookie, requireParent } from './auth';
import { kakeDevice, kakeInstalled, kakeParent, kakePaths, kakeParents, sweepKake } from './kakemon';
import { runEveningDigest } from './digest';
import { deviceRequest, parentDashboard, parentPair, sweep, syncPaths } from './sync';
import type { Env } from './types';
import { viewerHtml } from './viewer';

const syncHeaders = ['content-type','x-sync-timestamp','x-sync-nonce','x-sync-signature'];
const parentRoutes = new Map([
  ...kakeParents,
  ['/parent-api/v1/session','POST'],
  ['/parent-api/v1/dashboard','GET'],
  ['/parent-api/v1/pair/approve','POST'],
  ['/parent-api/v1/pair/revoke','POST'],
]);

function empty(status: number) {
  return new Response(null, {status});
}
function validOrigin(value: string | undefined): value is string {
  try {
    if (!value) return false;
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value;
  } catch { return false; }
}

async function dispatch(request: Request, env: Env, cors: Headers) {
  const url = new URL(request.url), path = url.pathname;
  const method = request.method, origin = request.headers.get('origin');
  if (url.protocol !== 'https:') return empty(403);
  // The SDK must see the full, unmodified endpoint URL before init, including
  // on a second OAuth navigation. This static shell neither authenticates the
  // visitor nor contains a session, personalized data, or echoed parameters.
  if ((path === '/parent/' || path === '/parent') && method === 'GET') {
    if (typeof env.WOFF_ID !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(env.WOFF_ID))
      throw new AuthFailure('E_CONFIG', 503);
    const page = viewerHtml(env.WOFF_ID,validOrigin(env.KAKE_PWA_ORIGIN));
    if (['timestamp', 'nonce', 'signature'].every(name => url.searchParams.has(name))) {
      try {
        const launch = await issueLaunch(request, env);
        page.headers.append('Set-Cookie',
          launchCookie + '=' + launch + '; Path=/parent-api/v1/session; Max-Age=90; Secure; HttpOnly; SameSite=Lax');
      } catch (e) {
        if (!(e instanceof AuthFailure) || e.status !== 401) throw e;
      }
    }
    return page;
  }
  // No snapshots, enrollment codes, sessions, or bearer credentials in URLs.
  if (url.search) return empty(400);
  const kakeDeviceRoute = kakePaths.includes(path);
  const kakeParentRoute = kakeParents.some(([p]) => p===path);
  if ((kakeDeviceRoute || kakeParentRoute) && !validOrigin(env.KAKE_PWA_ORIGIN)) return empty(404);
  if (syncPaths.includes(path) || kakeDeviceRoute) {
    const expectedOrigin=kakeDeviceRoute?env.KAKE_PWA_ORIGIN:env.PWA_ORIGIN;
    if (!validOrigin(expectedOrigin) || origin !== expectedOrigin) return empty(403);
    cors.set('Access-Control-Allow-Origin', origin);
    cors.set('Vary','Origin');
    if (method === 'OPTIONS') {
      const headers = request.headers.get('access-control-request-headers') ?? '';
      if (request.headers.get('access-control-request-method') !== 'POST' ||
          (headers && headers.split(',').some(name => !syncHeaders.includes(name.toLowerCase().trim())))) return empty(403);
      cors.set('Access-Control-Allow-Methods','POST');
      cors.set('Access-Control-Allow-Headers',syncHeaders.join(', '));
      cors.set('Access-Control-Max-Age','300');
      return empty(204);
    }
    if (method !== 'POST') return empty(405);
    if (request.headers.has('authorization') || request.headers.has('cookie')) return empty(403);
    try { allowedParents(env); } catch { return empty(503); }
    return Response.json(await (kakeDeviceRoute ? kakeDevice : deviceRequest)(request, env, path));
  }

  // Parent APIs cannot be used from the PWA, even by a paired device.
  const expected = parentRoutes.get(path);
  if (!expected) return empty(404);
  if (method !== expected) return empty(405);
  if ((method !== 'GET' || origin !== null) && origin !== url.origin) throw new AuthFailure('E_ORIGIN', 403);
  if (path === '/parent-api/v1/session') {
    try { return Response.json(await createSession(request, env)); }
    catch (e) {
      if (e instanceof AuthFailure) throw e;
      throw new AuthFailure('E_SESSION', 503);
    }
  }
  await requireParent(request, env);
  if (kakeParentRoute) return Response.json(await kakeParent(request,env,path));
  if (path === '/parent-api/v1/dashboard') return Response.json(await parentDashboard(env));
  return Response.json(await parentPair(request, env, path === '/parent-api/v1/pair/approve'));
}

export default {
  async fetch(request: Request, env: Env) {
    const cors = new Headers();
    let response: Response;
    try { response = await dispatch(request, env, cors); }
    catch (e) {
      // No request/response/error logging. In particular, upstream messages
      // and database exceptions can contain credentials or dashboard data.
      response = e instanceof AuthFailure
        ? Response.json({ code: e.code }, { status: e.status })
        : empty(e instanceof Response && e.status >= 400 ? e.status : 503);
    }
    cors.forEach((value, name) => response.headers.set(name, value));
    response.headers.set('Cache-Control','private, no-store');
    response.headers.set('Referrer-Policy','no-referrer');
    response.headers.set('X-Content-Type-Options','nosniff');
    response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
    if (!response.headers.has('Content-Security-Policy')) {
      response.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    }
    return response;
  },
  scheduled(event: {cron:string; scheduledTime:number}, env: Env, ctx: {waitUntil(task: Promise<unknown>):void}) {
    if (event.cron !== '0 11 * * *' || !Number.isSafeInteger(event.scheduledTime)) return;
    ctx.waitUntil(sweep(env.DB, Date.now()));
    // Continue expiry/retention after the feature has been turned off.
    // A pre-migration DB has no sibling rows to sweep.
    ctx.waitUntil(kakeInstalled(env.DB).then(yes=>yes?sweepKake(env.DB,Date.now()):undefined));
    ctx.waitUntil(runEveningDigest(env, event.scheduledTime));
  },
};
