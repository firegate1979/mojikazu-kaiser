import { AuthFailure, allowedParents, createSession, issueLaunch, launchCookie, requireParent } from './auth';
import { kakeDevice, kakeInstalled, kakeParent, kakePaths, kakeParents, sweepKake } from './kakemon';
import { runEveningDigest } from './digest';
import { deviceRequest, parentDashboard, parentPair, sweep, syncPaths } from './sync';
import type { Env } from './types';
import { viewerHtml } from './viewer';
import { anyAppOrigin, appOrigin, cloudEnabled, sweepV2, v2Device, v2DevicePaths, v2Installed, v2Parent, v2ParentRoutes, v2View } from './v2/cloud';
import { isSnapshot as isTwinSnapshot } from '../../../src/familyProjection';
import { isSnapshot as isKakeSnapshot } from './kakemon-schema';
import { reportMinutes, reportPreview, runDailyReport, sendReportNow } from './v2/digest2';
import { REPORT_CRONS } from './schedule';
import { cogEnabled, cogParent, cogPath, cogSettingsPath, updateCogSnapshots } from './v2/cog';

const syncHeaders = ['content-type','x-sync-timestamp','x-sync-nonce','x-sync-signature'];
const parentRoutes = new Map<string,string>([
  ...kakeParents,
  ...v2ParentRoutes,
  [cogPath,'GET'],
  [cogSettingsPath,'POST'],
  ['/parent-api/v1/session','POST'],
  ['/parent-api/v1/dashboard','GET'],
  ['/parent-api/v1/pair/approve','POST'],
  ['/parent-api/v1/pair/revoke','POST'],
]);

type Legacy = {paired:boolean; snapshot:unknown; receivedAt:number|null} & Record<string,unknown>;
/** Multi-device v2 views supersede the single-device v1 projection when newer. */
async function preferV2<T extends Legacy>(env: Env, slot: 'ao'|'riku'|'kake', row: T): Promise<T> {
  if (!cloudEnabled(env) || !await v2Installed(env.DB)) return row;
  const v2 = await v2View(env.DB, slot);
  if (!v2) return row;
  const valid = v2.snapshot !== null && (slot === 'kake' ? isKakeSnapshot(v2.snapshot) : isTwinSnapshot(v2.snapshot));
  const newer = valid && (row.receivedAt === null || !row.snapshot || (v2.receivedAt ?? 0) > row.receivedAt);
  return {...row, paired: row.paired || v2.devices > 0, cloudDevices: v2.devices,
    ...(newer ? {snapshot: v2.snapshot, receivedAt: v2.receivedAt} : {})};
}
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
    const v2 = cloudEnabled(env) && await v2Installed(env.DB);
    const page = viewerHtml(env.WOFF_ID,validOrigin(env.KAKE_PWA_ORIGIN),{v2,io:v2&&!!appOrigin(env,'io'),cog:cogEnabled(env)});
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
  // Device login hand-off: a PWA opens this with its pending request ID and
  // lands in the already registered WOFF (/parent/), where an allowlisted
  // parent approves it. The ID is not a credential (approval needs a parent
  // session; status needs the device's own signature).
  if (path === '/device-login/start' && method === 'GET') {
    const r = url.searchParams.get('r') ?? '';
    if ([...url.searchParams.keys()].some(k => k !== 'r') || !/^[\w-]{24}$/.test(r) ||
        typeof env.WOFF_ID !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(env.WOFF_ID)) return empty(400);
    return new Response(null, {status: 302, headers: {Location: 'https://woff.worksmobile.com/woff/' + env.WOFF_ID + '?dl=' + r}});
  }
  // No snapshots, enrollment codes, sessions, or bearer credentials in URLs.
  if (url.search) return empty(400);
  if (v2DevicePaths.includes(path)) {
    if (!cloudEnabled(env) || !await v2Installed(env.DB)) return empty(404);
    if (!anyAppOrigin(env, origin)) return empty(403);
    cors.set('Access-Control-Allow-Origin', origin!);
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
    return v2Device(request, env, path);
  }
  const v2ParentRoute = v2ParentRoutes.some(([p]) => p === path);
  if (v2ParentRoute && (!cloudEnabled(env) || !await v2Installed(env.DB))) return empty(404);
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
  if (path === cogPath || path === cogSettingsPath) return cogParent(request, env, path === cogSettingsPath);
  if (path === '/parent-api/v2/digest/send') {
    let forceDay: string|undefined;
    try {
      const body = await request.json() as {forceDay?: unknown};
      if (typeof body?.forceDay === 'string') forceDay = body.forceDay;
    } catch { /* no body = plain send-now */ }
    return Response.json({result: await sendReportNow(env, Date.now(), forceDay)});
  }
  if (v2ParentRoute) return v2Parent(request, env, path, () => reportPreview(env));
  if (kakeParentRoute) {
    const result = await kakeParent(request,env,path);
    return Response.json(path.endsWith('/dashboard') ? await preferV2(env, 'kake', result as Legacy) : result);
  }
  if (path === '/parent-api/v1/dashboard') {
    const board = await parentDashboard(env);
    return Response.json({ao: await preferV2(env, 'ao', board.ao), riku: await preferV2(env, 'riku', board.riku)});
  }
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
    if (!REPORT_CRONS.includes(event.cron) || !Number.isSafeInteger(event.scheduledTime)) return;
    const minute = new Date(event.scheduledTime).getUTCMinutes();
    if (!reportMinutes.includes(minute)) return;
    if (minute === 0) {
      ctx.waitUntil(sweep(env.DB, Date.now()));
      // Continue expiry/retention after the feature has been turned off.
      // A pre-migration DB has no sibling rows to sweep.
      ctx.waitUntil(kakeInstalled(env.DB).then(yes=>yes?sweepKake(env.DB,Date.now()):undefined));
      ctx.waitUntil(v2Installed(env.DB).then(yes=>yes?sweepV2(env.DB,Date.now()):undefined));
      if (cogEnabled(env)) ctx.waitUntil(updateCogSnapshots(env, event.scheduledTime).catch(()=>undefined));
    }
    // v2 (after 0003): watermark report, 21:00 with 21:10/21:20 pre-POST retries.
    // Before 0003 or with cloud save off: the unchanged neutral v1 digest at 21:00.
    ctx.waitUntil(v2Installed(env.DB).then(yes => yes && cloudEnabled(env)
      ? runDailyReport(env, event.scheduledTime)
      : minute === 0 ? runEveningDigest(env, event.scheduledTime) : undefined));
  },
};
