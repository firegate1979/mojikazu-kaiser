// @vitest-environment node
// All children, accounts, grants, keys and data in this file are fixtures.
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createHash,randomBytes} from 'node:crypto';
import {signedHeaders} from '../../../src/family/transport';
import worker from '../src/index';
import {sweepKake} from '../src/kakemon';
import {OPS, type Snapshot} from '../src/kakemon-schema';
import {createTestDb} from './sqlite';
import type {Env} from '../src/types';

const base='https://family.invalid',origin='https://kake.invalid',twinOrigin='https://twins.invalid';
const p='/parent-api/v1/kake/',s='/sync/v1/kake/',day='2028-06-10',now=Date.parse(day+'T04:00:00Z');
let db:ReturnType<typeof createTestDb>,env:Env, session:string;
const hash=(x:string)=>createHash('sha256').update(x).digest('base64url');
function fixture(count:number|null=1) : Snapshot {
  return {version:1,asOf:day,currentDan:5,
    islands:Array.from({length:19},(_,i)=>({dan:i+1,unlocked:i<5,cleared:false})),
    heatmap:Array.from({length:171},(_,i)=>({dan:1+Math.floor(i/9),factor:i%9+1,level:0,firstTry:0,observed:0})),
    ops:OPS.map(op=>({op,level:0,strengths:[],gaps:[]})),
    days:Array.from({length:14},(_,i)=>({day:new Date(now+(i-13)*86400000).toISOString().slice(0,10),
      independent:i===13?count:null,supported:i===13&&count!==null?0:null,observed:i===13?count:null}))};
}
beforeEach(async()=>{
  vi.useFakeTimers({toFake:['Date'],now});
  db=createTestDb();session=randomBytes(32).toString('base64url');
  env={DB:db,WOFF_ID:'app',WOFF_CLIENT_ID:'client',WOFF_TENANT_ID:'test',WOFF_SECRET:randomBytes(32).toString('base64url'),
    ALLOWED_PARENT_USER_IDS:'p1,p2',PWA_ORIGIN:twinOrigin,KAKE_PWA_ORIGIN:origin} as Env;
  const binding=hash(JSON.stringify([base,'app','client','test',['p1','p2'],env.WOFF_SECRET]));
  await db.prepare('INSERT INTO auth_state VALUES (?,?,?)').bind('session:'+hash(session),hash('session:'+binding+':'+session),now/1000+300).run();
});
afterEach(()=>{db.close();vi.useRealTimers()});
const apply=(path:string,init:RequestInit={})=>worker.fetch(new Request(base+path,init),env);
const post=(path:string,raw:string,headers:Record<string,string>={})=>apply(path,{method:'POST',body:raw,headers:{Origin:origin,'Content-Type':'application/json',...headers}});
const parent=(path:string,b?:object)=>apply(p+path,{method:b?'POST':'GET',headers:{Origin:base,Authorization:'Bearer '+session,'Content-Type':'application/json'},body:b?JSON.stringify({slot:'kake',...b}):undefined});
const dash=async()=>{const r=await parent('dashboard');expect(r.status).toBe(200);return r.json();};
async function issue(){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const pub=await crypto.subtle.exportKey('jwk',pair.publicKey);
  const r=await post(s+'pair/start',JSON.stringify({slot:'kake',publicKey:pub}));
  expect(r.status).toBe(200);
  const issued=await r.json();
  const signed=async(action:string,fields:object={})=>{
    const path=s+action, raw=JSON.stringify({deviceId:issued.deviceId,slot:'kake',...fields});
    return post(path,raw,await signedHeaders(path,raw,pair.privateKey));
  };
  return {...issued,signed,approve:(epoch:number)=>parent('pair/approve',{code:issued.code,pairEpoch:epoch})};
}
const scope={pairEpoch:1,resetEpoch:0};
async function active(){
  const device=await issue();
  expect((await device.approve(0)).status).toBe(200); return device;
}
const snap=(d:Awaited<ReturnType<typeof issue>>,revision:number,snapshot:unknown,resetEpoch=0)=>
  d.signed('snapshots',{...scope,resetEpoch,revision,snapshot});
const createCmd=async(dan=5)=>{const d=await dash();return parent('resume/set',{dan,pairEpoch:d.pairEpoch,resetEpoch:d.resetEpoch,revision:d.revision,commandEpoch:d.commandEpoch});};
const cancel=async()=>{const d=await dash();return parent('resume/cancel',{pairEpoch:d.pairEpoch,resetEpoch:d.resetEpoch,commandEpoch:d.commandEpoch,id:d.command.id});};
it('requires configured origin, existing parent session, and separate kake pair/key namespace',async()=>{
  const lens=async()=>await db.prepare('SELECT slot,device_id,pair_epoch FROM family_slots ORDER BY slot').all();
  const twins=await lens();
  expect((await apply(p+'dashboard')).status).toBe(401);
  expect((await apply(p+'dashboard',{headers:{Origin:origin,Authorization:'Bearer '+session}})).status).toBe(403);
  expect((await post(s+'pair/start','{}',{Origin:twinOrigin})).status).toBe(403);
  expect((await post('/sync/v1/pair/start','{}')).status).toBe(403);
  const d=await issue();
  expect((await d.signed('snapshots',{...scope,revision:1,snapshot:fixture()})).status).toBe(403);
  expect((await d.approve(0)).status).toBe(200);
  expect((await lens()).results).toEqual(twins.results);
  const both=await apply('/parent-api/v1/dashboard',{headers:{Authorization:'Bearer '+session}});
  expect(Object.keys(await both.json())).toEqual(['ao','riku']);
  expect(await dash()).toMatchObject({paired:true,revision:0,snapshot:null,command:null});
  env.KAKE_PWA_ORIGIN=undefined;
  expect((await parent('dashboard')).status).toBe(404);
  expect((await d.signed('pair/status')).status).toBe(404);
  expect((await apply('/parent-api/v1/dashboard',{headers:{Authorization:'Bearer '+session}})).status).toBe(200);
});
it('does not notify on an empty first snapshot but recognizes the first later observed answer',async()=>{
  const d=await active();
  expect((await snap(d,1,fixture(null))).status).toBe(200);
  expect(db.raw.prepare('SELECT active_day FROM kake_slot').get()!.active_day).toBe(null);
  expect((await snap(d,2,fixture(1))).status).toBe(200);
  expect(db.raw.prepare('SELECT active_day FROM kake_slot').get()!.active_day).toBe(day);
});
it('first snapshot baseline, strict shape, original retry receipt, positive delta, reset and old revision fencing',async()=>{
  const d=await active(), first=await snap(d,1,fixture(2));
  expect(await first.json()).toEqual({accepted:true,revision:1,receivedAt:now});
  expect(db.raw.prepare('SELECT active_day FROM kake_slot').get()!.active_day).toBe(null);
  vi.setSystemTime(now+1000);
  expect((await (await snap(d,1,fixture(2))).json()).receivedAt).toBe(now);
  expect((await snap(d,1,fixture(3))).status).toBe(409);
  expect((await snap(d,2,{...fixture(3),private:'must-not-store'})).status).toBe(400);
  expect((await snap(d,2,fixture(3))).status).toBe(200);
  expect(db.raw.prepare('SELECT active_day FROM kake_slot').get()!.active_day).toBe(day);
  expect((await createCmd()).status).toBe(200);
  expect((await snap(d,1,fixture(1),1)).status).toBe(200);
  expect((await dash()).command).toBeNull();
  expect(db.raw.prepare('SELECT active_day FROM kake_slot').get()!.active_day).toBe(null);
  expect((await snap(d,3,fixture(5))).status).toBe(409);
  expect((await d.signed('resume/claim',scope)).status).toBe(409);
  expect(await (await d.signed('resume/claim',{...scope,resetEpoch:1})).json()).toEqual({command:null});
});
it('unlocked-only CAS; single 24h intention, cancellation before claim; same-device re-leasing and signed ACK',async()=>{
  const d=await active();
  expect((await snap(d,1,fixture())).status).toBe(200);
  expect((await createCmd(17)).status).toBe(409);
  const stale=await dash();
  expect((await createCmd()).status).toBe(200);
  expect((await cancel()).status).toBe(200);
  expect((await parent('resume/set',{...scope,revision:1,dan:5,commandEpoch:stale.commandEpoch})).status).toBe(409);
  const race=await Promise.all([createCmd(),createCmd()]);
  expect(race.map(x=>x.status).sort()).toEqual([200,409]);
  const take=async()=>{const r=await d.signed('resume/claim',scope);expect(r.status).toBe(200);return (await r.json()).command;};
  const cmd=await take(); expect(cmd.dan).toBe(5);expect(cmd.expiresAt).toBe(now+86400000);
  expect(await take()).toEqual(cmd);
  expect((await cancel()).status).toBe(409);
  vi.setSystemTime(now+90000);
  const renewed=await take();expect(renewed.id).toBe(cmd.id);expect(renewed.lease).not.toBe(cmd.lease);
  const ack=(lease:string)=>d.signed('resume/ack',{...scope,id:cmd.id,lease});
  expect((await ack(cmd.lease)).status).toBe(409);
  expect((await ack(renewed.lease)).status).toBe(200);
  expect((await ack(renewed.lease)).status).toBe(200);
  expect(await take()).toBeNull();expect((await dash()).command.state).toBe('acked');
});
it('replacement wipes projections, leases and grants; old device cannot ACK; command expires after 24h',async()=>{
  const d=await active();
  expect((await snap(d,1,fixture())).status).toBe(200);
  expect((await createCmd()).status).toBe(200);
  const {command}=await (await d.signed('resume/claim',scope)).json();
  const replacement=await issue(); expect((await replacement.approve(1)).status).toBe(200);
  expect((await dash())).toMatchObject({paired:true,pairEpoch:2,snapshot:null,command:null});
  expect((await d.signed('resume/ack',{...scope,id:command.id,lease:command.lease})).status).toBe(403);
  expect((await replacement.signed('snapshots',{pairEpoch:2,resetEpoch:0,revision:1,snapshot:fixture()})).status).toBe(200);
  expect((await createCmd()).status).toBe(200);
  vi.setSystemTime(now+86400000);
  const result=await replacement.signed('resume/claim',{pairEpoch:2,resetEpoch:0});
  expect(await result.json()).toEqual({command:null});
  await sweepKake(db,Date.now());
  expect(db.raw.prepare('SELECT cmd_id FROM kake_slot').get()!.cmd_id).toBe(null);
});

it('retention still sweeps an installed sibling after feature rollback, without modifying twins',async()=>{
  const d=await active();expect((await snap(d,1,fixture())).status).toBe(200);
  env.KAKE_PWA_ORIGIN=undefined; env.DIGEST_ENABLED='false';
  vi.setSystemTime(now+36*86400000);
  const tasks:Promise<unknown>[]=[];
  worker.scheduled({cron:'0 11 * * *',scheduledTime:Date.now()},env,{waitUntil:task=>tasks.push(task)});
  await Promise.all(tasks);
  expect(db.raw.prepare('SELECT snapshot,revision FROM kake_slot').get()).toMatchObject({snapshot:null,revision:1});
  expect(db.raw.prepare('SELECT pair_epoch FROM family_slots WHERE slot=?').get('ao')!.pair_epoch).toBe(0);
});
