// @vitest-environment node
// Exercise the deployed router + SQL with real PWA signing, selectors and
// per-slot saves. All identities are throwaway values; no provider calls.
import {createHash, randomBytes} from 'node:crypto';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {FamilySync} from '../../../src/family/sync';
import {device} from '../../../src/family/store';
import {signedHeaders} from '../../../src/family/transport';
import {projectFamily} from '../../../src/family/project';
import {newPilotSave, pilotSlotSession, pilotSaveKey} from '../../../src/game/pilotProfiles';
import {recordParentAnalyticsCompletion, recordParentAnalyticsObservation} from '../../../src/game/parentAnalyticsV1';
import worker from '../src/index';
import {sweep} from '../src/sync';
import type {Env, Slot} from '../src/types';
import {createTestDb} from './sqlite';

const base = 'https://parent.invalid', origin = 'https://game.invalid';
const mime = {'Content-Type':'application/json'};
const today = '2026-06-03';
const clock = Date.parse(today+'T07:00:00Z');
const pair = '/sync/v1/pair/', put = '/sync/v1/snapshots', api = '/parent-api/v1/';
const hash = (s:string)=>createHash('sha256').update(s).digest('base64url');
let db: ReturnType<typeof createTestDb>;
let env: Env;
let session: string;
beforeEach(async()=>{
  vi.useFakeTimers({toFake:['Date'],now:clock});
  db = createTestDb();
  env = {
    DB:db, PWA_ORIGIN:origin, ALLOWED_PARENT_USER_IDS:'first,second',
    WOFF_ID:'app', WOFF_CLIENT_ID:'client', WOFF_TENANT_ID:'test',
    WOFF_SECRET:randomBytes(32).toString('base64url'), BOT_CLIENT_ID:'',
    ALLOWED_CHANNEL_ID:'', ALLOWED_DOMAIN_ID:'', BOT_ID:'', BOT_CLIENT_SECRET:'',
    BOT_PRIVATE_KEY:'', BOT_SERVICE_ACCOUNT:'', DIGEST_ENABLED:'false',
  };
  // auth.test.ts covers the WOFF exchange separately. Pre-seed a valid,
  // scoped, five-minute parent grant here so no router guard is stubbed.
  session = randomBytes(32).toString('base64url');
  const binding = hash(JSON.stringify([base,env.WOFF_ID,env.WOFF_CLIENT_ID,
    env.WOFF_TENANT_ID,['first','second'],env.WOFF_SECRET]));
  await db.prepare('INSERT INTO auth_state(key,value,expires_at) VALUES (?,?,?)')
    .bind('session:'+hash(session),hash('session:'+binding+':'+session),clock/1000+300).run();
});
afterEach(()=>{db.close();vi.unstubAllGlobals();vi.useRealTimers();});

const request = (path:string, init?:RequestInit) => worker.fetch(new Request(base+path,init),env);
const post = (path:string, body:string, headers:Record<string,string>={}) =>
  request(path,{method:'POST',body,headers:{Origin:origin,...mime,...headers}});
const parent = (path:string, payload?:object) => request(api+path,{
  method:payload?'POST':'GET',headers:{...mime,Origin:base,Authorization:'Bearer '+session},
  body:payload?JSON.stringify(payload):undefined,
});
const keys = () => crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
type Device = {slot:Slot; key:CryptoKey; deviceId:string; code:string; expiresAt:number};
async function issue(slot:Slot='ao'):Promise<Device> {
  const kp = await keys();
  const publicKey = await crypto.subtle.exportKey('jwk',kp.publicKey);
  const result = await post(pair+'start',JSON.stringify({slot,publicKey}));
  expect(result.status).toBe(200);
  return {...await result.json(),key:kp.privateKey,slot};
}
function approve(d:Device, pairEpoch=0) {
  return parent('pair/approve',{slot:d.slot,code:d.code,pairEpoch});
}
async function active(slot:Slot='ao') {
  const d = await issue(slot);
  expect((await approve(d)).status).toBe(200);
  return d;
}
function raw(d:Device, data:object) {
  return JSON.stringify({deviceId:d.deviceId,slot:d.slot,...data});
}
async function signed(d:Device, path:string, data:object={}) {
  const body = raw(d,data);
  return post(path,body,await signedHeaders(path,body,d.key));
}
function projection(n=0, date=today, slot:Slot='ao') {
  let save = newPilotSave(slot);
  for (let i=0;i<n;i++) save = recordParentAnalyticsObservation(save,slot,{
    day:date, source:'practice',kind:'count',level:1,lane:i%2?'fixed':'auto',mode:'count',
    outcome:'independent',fact:'local-only',session:'local-session',
  });
  return projectFamily(save,slot,date);
}
function upload(d:Device, revision:number, snapshot:unknown, resetEpoch=0, pairEpoch=1) {
  return signed(d,put,{pairEpoch,resetEpoch,revision,snapshot});
}
const markers = async(slot:Slot='ao')=>db.prepare(`SELECT pair_epoch,reset_epoch,revision,
  received_at,observations,boards,active_day,metric_day FROM family_slots WHERE slot=?`).bind(slot).first();

describe('HTTP trust boundaries',()=>{
  it('only preflights the configured HTTPS game origin, never the viewer or arbitrary headers',async()=>{
    const preflight=(path:string, from:string, names='content-type,x-sync-nonce')=>request(path,{
      method:'OPTIONS',headers:{Origin:from,'Access-Control-Request-Method':'POST',
        'Access-Control-Request-Headers':names},
    });
    const allowed=await preflight(put,origin);
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe(origin);
    expect(allowed.headers.get('access-control-allow-credentials')).toBeNull();
    expect((await preflight(put,origin,'authorization')).status).toBe(403);
    for(const bad of [origin+'.example','null',base,'http://game.invalid']) {
      const denied=await preflight(put,bad);
      expect(denied.status).toBe(403);
      expect(denied.headers.has('access-control-allow-origin')).toBe(false);
    }
    const blocked=await preflight(api+'dashboard',origin);
    expect(blocked.headers.has('access-control-allow-origin')).toBe(false);
    expect((await request(api+'dashboard')).status).toBe(401);
    expect((await request(api+'dashboard',{headers:{Origin:origin,Authorization:'Bearer '+session}})).status).toBe(403);
    expect((await post(api+'pair/approve','{}',{Authorization:'Bearer '+session})).status).toBe(403);
    expect((await post(pair+'start?x=y','{}')).status).toBe(400);
    expect((await post(pair+'start','{}',{'Content-Type':'text/plain'})).status).toBe(415);
    expect((await post(pair+'start','あ'.repeat(1024))).status).toBe(413);
    expect((await post(put,'x'.repeat(137*1024))).status).toBe(413);
    env.PWA_ORIGIN='*';
    expect((await post(pair+'start','{}')).status).toBe(403);
  });
  it('rejects private/malformed keys, unapproved data and all cross-slot attempts',async()=>{
    const key = await crypto.subtle.exportKey('jwk',(await keys()).publicKey);
    for (const extra of [{d:'must-never-store'},{x:'bad'},{crv:'P-384'}]) {
      expect((await post(pair+'start',JSON.stringify({slot:'ao',publicKey:{...key,...extra}}))).status).toBe(400);
    }
    const d = await issue();
    expect(d.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(d.expiresAt).toBe(clock+300*1000);
    expect((await db.prepare('SELECT code_hash FROM pair_devices').first())).toEqual({code_hash:hash(d.code)});
    expect(await (await signed(d,pair+'status')).json()).toEqual({state:'pending',pairEpoch:0,resetEpoch:0,revision:0});
    expect((await upload(d,1,projection())).status).toBe(403);
    expect((await approve({...d,slot:'riku'})).status).toBe(409);
    expect((await approve(d)).status).toBe(200);
    expect((await approve(d,1)).status).toBe(409);
    expect((await signed(d,pair+'status',{slot:'riku'})).status).toBe(403);
    expect((await signed(d,pair+'revoke',{slot:'riku',pairEpoch:1})).status).toBe(403);
    expect((await upload({...d,slot:'riku'},1,projection())).status).toBe(403);
    expect((await markers('riku'))?.pair_epoch).toBe(0);
  });
  it('verifies exact path/body/time and consumes a nonce once despite concurrent replay',async()=>{
    const d = await active();
    const path=pair+'status', body=raw(d,{});
    const headers=await signedHeaders(path,body,d.key);
    expect((await post(path,body+' ',headers)).status).toBe(401);
    expect((await post(pair+'revoke',body,headers)).status).toBe(401);
    expect((await signed({...d,key:(await keys()).privateKey},path)).status).toBe(401);
    const both=await Promise.all([post(path,body,headers),post(path,body,headers)]);
    expect(both.map(r=>r.status).sort()).toEqual([200,409]);
    const activeResponse=both.find(r=>r.ok)!;
    expect(await activeResponse.json()).toEqual({state:'active',pairEpoch:1,resetEpoch:0,revision:0});
    expect(activeResponse.headers.get('cache-control')).toContain('no-store');
    expect(activeResponse.headers.get('referrer-policy')).toBe('no-referrer');
    vi.setSystemTime(clock+301*1000);
    expect((await post(path,body,headers)).status).toBe(401);
  });
});
describe('atomic enrollment and delivery',()=>{
  it('cancels pending codes and rejects a used, expired or stale authorization',async()=>{
    const d=await issue();
    expect((await signed(d,pair+'revoke',{pairEpoch:0})).status).toBe(200);
    expect((await approve(d)).status).toBe(409);
    const expired=await issue();
    vi.setSystemTime(expired.expiresAt);
    // The old parent session also expires; issue a synthetic fresh one.
    await db.prepare('UPDATE auth_state SET expires_at=expires_at+300').run();
    expect((await approve(expired)).status).toBe(409);
    const a=await issue(), b=await issue();
    const raced=await Promise.all([approve(a),approve(b)]);
    expect(raced.map(r=>r.status).sort()).toEqual([200,409]);
    expect((await parent('pair/revoke',{slot:'ao',pairEpoch:0})).status).toBe(409);
    expect((await markers())?.pair_epoch).toBe(1);
  });
  it('preserves separate twins, destroys replaced/revoked data and fences late uploads',async()=>{
    const ao=await active(), riku=await active('riku'), next=await issue();
    const other=projection(2,today,'riku');
    expect((await upload(ao,1,projection())).status).toBe(200);
    expect((await upload(riku,1,other)).status).toBe(200);
    expect((await approve(next,1)).status).toBe(200);
    expect((await upload(ao,2,projection(1))).status).toBe(403);
    expect((await upload(next,2,projection(1),0,1)).status).toBe(409);
    expect(await (await signed(ao,pair+'status')).json()).toEqual({state:'revoked',pairEpoch:0,revision:0,resetEpoch:0});
    const view=await parent('dashboard');
    expect(view.headers.has('access-control-allow-origin')).toBe(false);
    const data=await view.json();
    expect(data.ao).toEqual({paired:true,pairEpoch:2,snapshot:null,receivedAt:null});
    expect(data.riku).toEqual({paired:true,pairEpoch:1,snapshot:other,receivedAt:clock});
    for(const secret of [ao.deviceId,riku.deviceId,ao.code,riku.code,'local-only','local-session','public_key']) {
      expect(JSON.stringify(data)).not.toContain(secret);
    }
    expect((await upload(next,1,projection(1),0,2)).status).toBe(200);
    expect((await signed(next,pair+'revoke',{pairEpoch:2})).status).toBe(200);
    expect((await parent('pair/revoke',{slot:'riku',pairEpoch:1})).status).toBe(200);
    const cleared=await (await parent('dashboard')).json();
    expect(cleared.ao).toEqual({paired:false,pairEpoch:3,snapshot:null,receivedAt:null});
    expect(cleared.riku).toEqual({paired:false,pairEpoch:2,snapshot:null,receivedAt:null});
  });
  it('accepts only a dashboard projection, and never echoes a rejected payload or stored poison',async()=>{
    const d=await active();
    const bad=projection();
    Object.assign(bad.views[4].skills[2].cells[0],{fact:'local-only'});
    const rejected=await upload(d,1,bad);
    expect(rejected.status).toBe(400);
    expect(await rejected.text()).toBe('');
    expect((await upload(d,1,newPilotSave('ao'))).status).toBe(400);
    expect((await markers())?.revision).toBe(0);
    await db.prepare("UPDATE family_slots SET snapshot=? WHERE slot='ao'").bind(JSON.stringify(bad)).run();
    const rejectedRead=await parent('dashboard');
    expect(rejectedRead.status).toBe(503);
    expect(await rejectedRead.text()).toBe('');
  });
  it('retries a lost ACK exactly, rejects forks/rollbacks and never lets a later old-epoch write win',async()=>{
    const d=await active();
    const first=projection(2);
    const ack=await (await upload(d,5,first)).json();
    expect(ack).toEqual({accepted:true,receivedAt:clock,revision:5});
    vi.setSystemTime(clock+1000);
    expect(await (await upload(d,5,first)).json()).toEqual(ack);
    expect((await upload(d,5,projection(1))).status).toBe(409);
    expect((await upload(d,4,first)).status).toBe(409);
    const newer=await Promise.all([upload(d,6,projection(3)),upload(d,7,projection(4))]);
    expect(newer[1].status).toBe(200);
    expect(await markers()).toMatchObject({revision:7,observations:4,active_day:today});
    expect((await upload(d,1,projection(),2)).status).toBe(200);
    expect((await upload(d,55,first,1)).status).toBe(409);
    expect(await markers()).toMatchObject({reset_epoch:2,revision:1,active_day:null});
  });
  it('upgrades old projections in place without triggering a digest, losing the last ACK or exposing a private field',async()=>{
    const d=await active();
    const snapshot=projection(4);
    const {cumulative,...legacy}=snapshot;
    expect((await upload(d,1,legacy)).status).toBe(200);
    expect((await (await parent('dashboard')).json()).ao.snapshot).toEqual(legacy);
    expect((await upload(d,2,snapshot)).status).toBe(200);
    expect(await markers()).toMatchObject({revision:2,observations:4,active_day:null});
    expect(cumulative?.history).toHaveLength(2);
    const malformed={...snapshot,cumulative:{...cumulative,history:[{...cumulative!.history[0],fact:'local-only'}]}};
    expect((await upload(d,3,malformed)).status).toBe(400);
    expect((await (await parent('dashboard')).json()).ao.snapshot).toEqual(snapshot);
    expect(await markers()).toMatchObject({revision:2,observations:4,active_day:null});
  });
  it('marks only fresh same-day learning, not initial data, a settings change, count rebound or a reset',async()=>{
    const d=await active();
    const initial=projection(2);
    await upload(d,1,initial);
    expect(await markers()).toMatchObject({active_day:null,observations:2});
    initial.views[0].focus='mora';
    await upload(d,2,initial);
    await upload(d,3,projection(1));
    await upload(d,4,projection(2));
    expect(await markers()).toMatchObject({active_day:null,observations:2});
    await upload(d,5,projection(3));
    expect(await markers()).toMatchObject({active_day:today,observations:3});
    await upload(d,1,projection(),1);
    expect((await markers())?.active_day).toBeNull();
    const completed=recordParentAnalyticsCompletion(newPilotSave('ao'),'ao',today,'board');
    await upload(d,2,projectFamily(completed,'ao',today),1);
    expect(await markers()).toMatchObject({active_day:today,boards:1});
  });
  it('uses JST date gates and rejects older calendar snapshots even at higher revisions',async()=>{
    const d=await active();
    await upload(d,1,projection(1,'2026-06-02'));
    await upload(d,2,projection(3,'2026-06-02'));
    expect((await markers())?.active_day).toBeNull();
    await upload(d,3,projection(1));
    expect(await markers()).toMatchObject({active_day:today,metric_day:today,observations:1});
    expect((await upload(d,4,projection(4,'2026-06-02'))).status).toBe(409);
    expect((await upload(d,4,projection(4,'2026-06-05'))).status).toBe(400);
    vi.setSystemTime(Date.parse(today+'T15:00:00Z'));
    const tomorrow='2026-06-04';
    expect((await upload(d,4,projection(1,tomorrow))).status).toBe(200);
    expect((await markers())?.active_day).toBe(tomorrow);
  });
  it('purges dormant snapshots, preserving tombstones and no resurrection by replay',async()=>{
    const d=await active();
    const snapshot=projection(1);
    const ack=await (await upload(d,1,snapshot)).json();
    vi.setSystemTime(clock+36*24*3600*1000);
    await sweep(db,Date.now());
    expect(await markers()).toMatchObject({active_day:null,revision:1,metric_day:null,observations:null});
    expect(await (await upload(d,1,snapshot)).json()).toEqual(ack);
    expect(await db.prepare("SELECT snapshot FROM family_slots WHERE slot='ao'").first()).toEqual({snapshot:null});
    expect((await upload(d,2,projection(2,'2026-07-09'))).status).toBe(200);
    expect((await markers())?.active_day).toBeNull();
  });
});

it('moves a real committed slot through IndexedDB, recovers a lost receipt and clears both ends on unlink',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  const local = new Map<string,string>();
  vi.stubGlobal('localStorage',{
    getItem:(k:string)=>local.get(k)??null, setItem:(k:string,v:string)=>local.set(k,v),
  });
  const pwa = new FamilySync(base);
  const client = pilotSlotSession(pwa.committed);
  const calls:string[]=[];
  let loseReceipt=false;
  vi.stubGlobal('fetch',async(url:string, init:RequestInit)=>{
    expect(new URL(url).origin).toBe(base);
    expect(init.credentials).toBe('omit');
    expect(init.redirect).toBe('error');
    const headers=new Headers(init.headers);
    headers.set('Origin',origin);
    calls.push(new URL(url).pathname);
    const result=await worker.fetch(new Request(url,{...init,headers}),env);
    if (url.endsWith(put)&&loseReceipt) {
      loseReceipt=false;
      throw new Error('simulated lost receipt');
    }
    return result;
  });
  await pwa.sync('ao');
  await pwa.sync('riku',true);
  expect(calls).toEqual([]);
  await pwa.start('ao');
  const pending=await pwa.status('ao');
  expect(pending.state).toBe('pending');
  expect((await device('ao'))?.key.extractable).toBe(false);
  await pwa.confirm('ao');
  expect(calls).not.toContain(put);
  const approved=await parent('pair/approve',{slot:'ao',code:pending.code,pairEpoch:0});
  expect(approved.status).toBe(200);
  await pwa.confirm('ao');
  expect(await pwa.status('ao')).toMatchObject({state:'active',pending:false,receivedAt:clock});
  expect(await markers()).toMatchObject({revision:1,active_day:null});
  const save=recordParentAnalyticsObservation(client.read('ao'),'ao',{
    day:today,source:'practice',kind:'mora',level:1,lane:'auto',mode:'last',
    outcome:'independent',fact:'local-only',session:'never-share',
  });
  loseReceipt=true;
  expect('saved' in client.commit('ao',save)).toBe(true);
  await vi.waitFor(async()=>expect(await pwa.status('ao')).toMatchObject({pending:true,issue:'service'}),{timeout:4000});
  const lost=await device('ao');
  expect(lost?.outbox?.body).not.toContain('never-share');
  expect(await markers()).toMatchObject({revision:2,active_day:today,observations:1});
  const receivedAt=(await markers())?.received_at;
  vi.setSystemTime(clock+5000);
  await pwa.sync('ao',true);
  expect(await pwa.status('ao')).toMatchObject({state:'active',pending:false,receivedAt});
  expect(calls.filter(p=>p===put)).toHaveLength(3);
  const visible=await (await parent('dashboard')).json();
  expect(visible.ao.snapshot).toEqual(projectFamily(save,'ao',today));
  expect(visible.riku.paired).toBe(false);
  await pwa.unlink('ao');
  expect((await pwa.status('ao')).state).toBe('unlinked');
  expect((await (await parent('dashboard')).json()).ao.snapshot).toBeNull();
  expect(local.get(pilotSaveKey('ao'))).toBeTruthy();
});
