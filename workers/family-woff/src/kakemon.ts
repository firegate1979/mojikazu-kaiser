/** Independent sibling application. It shares the existing *parent* auth guard,
 * never twins' keys, slot records, counters, pairing code space or nonces. */
import {base64url} from './auth';
import {bodyOf,counter,fields,hash,importPublicKey,reject} from './sync';
import {isSnapshot, SNAPSHOT_MAX_BYTES} from './kakemon-schema';
import type {DB,Env} from './types';

const base='/sync/v1/kake/', parent='/parent-api/v1/kake/';
export const kakePaths=['pair/start','pair/status','pair/revoke','snapshots','resume/claim','resume/ack'].map(s=>base+s);
export const kakeParents=['dashboard','pair/approve','pair/revoke','resume/set','resume/cancel'].map(s=>[parent+s,s==='dashboard'?'GET':'POST'] as const);
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', dayMs=86400000;
const deviceIdPattern=/^[\w-]{24}$/, uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
type Obj=Record<string,unknown>;
function id(v:unknown) {if(typeof v!=='string'||!uuid.test(v))return reject(); return v;}
function checkSlot(b:Obj) {if(b.slot!=='kake')reject();}
const clearCommand='cmd_id=NULL,cmd_dan=NULL,cmd_state=NULL,cmd_expires=NULL,cmd_lease=NULL,cmd_lease_until=NULL';
const clear='pair_epoch=pair_epoch+1, reset_epoch=0, revision=0, snapshot=NULL, etag=NULL, received_at=NULL, observations=NULL, metric_day=NULL, active_day=NULL,cmd_epoch=cmd_epoch+1,'+clearCommand;
const dayOf=(ms:number)=>new Date(ms+9*3600000).toISOString().slice(0,10);

// Rollout is additive: a worker binary can run on an old database before the
// migration, or with collection disabled after a rollback. Never read the
// contents of either family's learning records to check installation.
export async function kakeInstalled(db:DB) {
  const row=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('kake_devices','kake_slot','kake_nonces')").first<{n:number}>();
  return row?.n===3;
}
export async function sweepKake(db:DB,now:number) {
  await db.batch([
    db.prepare('DELETE FROM kake_devices WHERE expires_at<=?').bind(now),
    db.prepare('DELETE FROM kake_nonces WHERE expires_at<=?').bind(now),
    db.prepare('UPDATE kake_slot SET snapshot=NULL,observations=NULL,metric_day=NULL,active_day=NULL WHERE snapshot IS NOT NULL AND received_at<?').bind(now-35*dayMs),
    db.prepare('UPDATE kake_slot SET '+clearCommand+',cmd_epoch=cmd_epoch+1 WHERE cmd_id IS NOT NULL AND cmd_expires<=?').bind(now),
  ]);
}
function retire(db:DB, now:number) {
  return db.prepare('UPDATE kake_devices SET expires_at=? WHERE expires_at IS NULL AND NOT EXISTS(SELECT 1 FROM kake_slot WHERE device_id=kake_devices.id)').bind(now+600000);
}
async function start(db:DB,b:Obj) {
  fields(b,'slot','publicKey');
  const {jwk}=await importPublicKey(b.publicKey);
  const deviceId=base64url(crypto.getRandomValues(new Uint8Array(18)));
  const code=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n&31]).join('');
  const now=Date.now(), expiresAt=now+300000;
  const [,add]=await db.batch([db.prepare('DELETE FROM kake_devices WHERE expires_at<=?').bind(now),
    db.prepare('INSERT OR IGNORE INTO kake_devices(id,public_key,code_hash,expires_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM kake_devices WHERE code_hash IS NOT NULL)<32').bind(deviceId,JSON.stringify(jwk),await hash('kake:'+code),expiresAt)]);
  if(add.meta.changes!==1)reject(429);
  return {deviceId,code,expiresAt};
}

type Keys={public_key:string,code_hash:string|null,expires_at:number|null,device_id:string|null,pair_epoch:number,reset_epoch:number,revision:number};
async function verify(r:Request,db:DB,path:string,b:Obj,raw:string) {
  const deviceId=b.deviceId;
  if(typeof deviceId!=='string'||!deviceIdPattern.test(deviceId))return reject();
  const stamp=r.headers.get('x-sync-timestamp')??'', nonce=r.headers.get('x-sync-nonce')??'', sig=r.headers.get('x-sync-signature')??'';
  const inTime=()=>Math.abs(Math.floor(Date.now()/1000)-Number(stamp))<=300;
  if(!/^\d{10}$/.test(stamp)||!inTime()||!/^[-\w]{16,64}$/.test(nonce)||!/^[-\w]{86}$/.test(sig))reject(401);
  const row=await db.prepare("SELECT d.public_key,d.code_hash,d.expires_at,f.device_id,f.pair_epoch,f.reset_epoch,f.revision FROM kake_devices d CROSS JOIN kake_slot f WHERE d.id=? AND f.slot='kake'").bind(deviceId).first<Keys>();
  if(!row)return reject(403);
  const key=(await importPublicKey(JSON.parse(row.public_key))).key;
  const bytes=Uint8Array.from(atob(sig.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
  if(base64url(bytes)!==sig||!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes,new TextEncoder().encode(['POST',path,stamp,nonce,raw].join('\n')))||!inTime())reject(401);
  const now=Date.now();
  const [,n]=await db.batch([db.prepare('DELETE FROM kake_nonces WHERE expires_at<=?').bind(now),
    db.prepare('INSERT OR IGNORE INTO kake_nonces VALUES (?,?,?)').bind(deviceId,nonce,now+601000)]);
  if(n.meta.changes!==1)reject(409);
  const state=row.device_id===deviceId&&!row.code_hash&&row.expires_at===null?'active':row.code_hash&&(row.expires_at??0)>now?'pending':'revoked';
  return {deviceId,state,row};
}
async function revoke(db:DB,pairEpoch:number,deviceId:string|null) {
  const [r]=await db.batch([db.prepare('UPDATE kake_slot SET device_id=NULL,'+clear+' WHERE pair_epoch=? AND device_id IS NOT NULL AND (? IS NULL OR device_id=?)').bind(pairEpoch,deviceId,deviceId), retire(db,Date.now())]);
  if(r.meta.changes!==1)reject(409);
  return {ok:true};
}

// Compare deltas inside SQLite, not against a previous SELECT in another request.
// A missing day stays unknown; never manufacture a zero. First uploads and
// stronger reset epochs only establish a baseline. Accepted retries never write.
async function put(db:DB,deviceId:string,b:Obj,raw:string) {
  fields(b,'slot','deviceId','pairEpoch','resetEpoch','revision','snapshot');
  const pair=counter(b.pairEpoch), reset=counter(b.resetEpoch), rev=counter(b.revision), snap=b.snapshot, now=Date.now();
  if(!pair||!rev||!isSnapshot(snap))return reject();
  const json=JSON.stringify(snap);
  if(new TextEncoder().encode(json).length>SNAPSHOT_MAX_BYTES)reject(413);
  const day=snap.asOf, today=dayOf(now), count=snap.days.at(-1)!.observed;
  if(day>today)return reject();
  const digest=await hash(raw);
  const cmds=['cmd_id','cmd_dan','cmd_state','cmd_expires','cmd_lease','cmd_lease_until'].map(col=>col+'=CASE WHEN reset_epoch<>? THEN NULL ELSE '+col+' END').join(',');
  const [,verify]=await db.batch<{etag:string,received_at:number}>([
    db.prepare(`UPDATE kake_slot SET
      active_day=CASE WHEN reset_epoch<>? OR metric_day IS NULL OR revision=0 THEN NULL
        WHEN ?=? AND ((metric_day<? AND ?>0) OR (metric_day=? AND ?>COALESCE(observations,0))) THEN ? ELSE active_day END,
      observations=CASE WHEN reset_epoch=? AND metric_day=? AND observations IS NOT NULL THEN MAX(observations,COALESCE(?,0)) ELSE ? END,
      cmd_epoch=CASE WHEN reset_epoch<>? THEN cmd_epoch+1 ELSE cmd_epoch END,${cmds},
      metric_day=?,snapshot=?,etag=?,received_at=?,reset_epoch=?,revision=?
      WHERE device_id=? AND pair_epoch=? AND (reset_epoch<? OR (reset_epoch=? AND revision<? AND (metric_day IS NULL OR metric_day<=?)))`)
      .bind(reset,day,today,day,count,day,count,today,reset,day,count,count, reset,reset,reset,reset,reset,reset,reset,
        day,json,digest,now,reset,rev,deviceId,pair,reset,reset,rev,day),
    db.prepare('SELECT etag,received_at FROM kake_slot WHERE device_id=? AND pair_epoch=? AND reset_epoch=? AND revision=?').bind(deviceId,pair,reset,rev)
  ]);
  const receipt=verify.results[0];
  if(!receipt||receipt.etag!==digest)return reject(409);
  return {accepted:true,revision:rev,receivedAt:receipt.received_at};
}

const unlocked="EXISTS(SELECT 1 FROM json_each(kake_slot.snapshot,'$.islands') j WHERE json_extract(j.value,'$.dan')=? AND json_extract(j.value,'$.unlocked')=1)";
const unlockedCmd=unlocked.replace('=?','=kake_slot.cmd_dan');
const scope="device_id=? AND pair_epoch=? AND reset_epoch=? AND slot='kake'";
async function consume(db:DB,path:string,deviceId:string,b:Obj) {
  const pair=counter(b.pairEpoch),reset=counter(b.resetEpoch),now=Date.now();
  if(path===base+'resume/ack') {
    fields(b,'slot','deviceId','pairEpoch','resetEpoch','id','lease');
    const command=id(b.id),lease=id(b.lease);
    // ACK is replayable with a new request nonce, but only for the same
    // already-committed id and lease; no state transition can repeat.
    const [,r]=await db.batch([
      db.prepare("UPDATE kake_slot SET cmd_state='acked',cmd_epoch=cmd_epoch+1 WHERE "+scope+" AND cmd_id=? AND cmd_lease=? AND cmd_state='leased' AND cmd_expires>? AND cmd_lease_until>?").bind(deviceId,pair,reset,command,lease,now,now),
      db.prepare("SELECT 1 FROM kake_slot WHERE "+scope+" AND cmd_id=? AND cmd_lease=? AND cmd_state='acked' AND cmd_expires>?").bind(deviceId,pair,reset,command,lease,now)
    ]);
    if(!r.results.length)reject(409);
    return {ok:true};
  }
  fields(b,'slot','deviceId','pairEpoch','resetEpoch');
  const lease=crypto.randomUUID();
  const [,r]=await db.batch<{cmd_id:string|null,cmd_dan:number|null,cmd_lease:string|null,cmd_expires:number|null,cmd_lease_until:number|null}>([
    db.prepare("UPDATE kake_slot SET cmd_state='leased',cmd_lease=?,cmd_lease_until=MIN(cmd_expires,?),cmd_epoch=cmd_epoch+1 WHERE "+scope+" AND cmd_id IS NOT NULL AND cmd_expires>? AND (cmd_state='pending' OR (cmd_state='leased' AND cmd_lease_until<=?)) AND "+unlockedCmd).bind(lease,now+90000,deviceId,pair,reset,now,now),
    // Re-deliver the current live lease only to the original active device.
    // Its local, durable command-id dedup is authoritative for one-time apply.
    db.prepare("SELECT CASE WHEN cmd_state='leased' AND cmd_expires>? AND cmd_lease_until>? AND "+unlockedCmd+" THEN cmd_id END AS cmd_id,cmd_dan,cmd_lease,cmd_expires,cmd_lease_until FROM kake_slot WHERE "+scope).bind(now,now,deviceId,pair,reset)
  ]);
  const row=r.results[0];
  if(!row)return reject(409);
  return {command:row.cmd_id?{id:row.cmd_id,dan:row.cmd_dan,lease:row.cmd_lease,expiresAt:row.cmd_expires,leaseUntil:row.cmd_lease_until,serverNow:now}:null};
}
export async function kakeDevice(r:Request,env:Env,path:string) {
  const {body:b,raw}=await bodyOf(r,path===base+'snapshots'?SNAPSHOT_MAX_BYTES+1024:2048); checkSlot(b);
  if(path===base+'pair/start')return start(env.DB,b);
  const {deviceId,state,row}=await verify(r,env.DB,path,b,raw);
  if(path===base+'pair/status') {
    fields(b,'slot','deviceId');
    return state==='active'?{state,pairEpoch:row.pair_epoch,resetEpoch:row.reset_epoch,revision:row.revision}:{state,pairEpoch:0,resetEpoch:0,revision:0};
  }
  if(path===base+'pair/revoke') {
    fields(b,'slot','deviceId','pairEpoch'); const epoch=counter(b.pairEpoch);
    if(!epoch&&state==='pending') {
      const r=await env.DB.prepare('UPDATE kake_devices SET code_hash=NULL,expires_at=? WHERE id=? AND code_hash IS NOT NULL').bind(Date.now()+600000,deviceId).run();
      if(r.meta.changes!==1)reject(409);
      return {ok:true};
    }
    if(state!=='active')reject(403);
    return revoke(env.DB,epoch,deviceId);
  }
  if(state!=='active')reject(403);
  if(path===base+'snapshots')return put(env.DB,deviceId,b,raw);
  return consume(env.DB,path,deviceId,b);
}

export async function kakeParent(r:Request,env:Env,path:string) {
  const db=env.DB,now=Date.now();
  if(path===parent+'dashboard') {
    const row=await db.prepare(`SELECT f.*, d.id AS valid FROM kake_slot f LEFT JOIN kake_devices d ON d.id=f.device_id AND d.code_hash IS NULL AND d.expires_at IS NULL WHERE f.slot='kake'`).first<{
      valid:string|null,device_id:string|null,pair_epoch:number,reset_epoch:number,revision:number,cmd_epoch:number,received_at:number|null,
      snapshot:string|null,cmd_id:string|null,cmd_dan:number|null,cmd_state:string|null,cmd_expires:number|null}>();
    if(!row||row.device_id!==row.valid)return reject(503);
    const snapshot:unknown=row.snapshot===null?null:JSON.parse(row.snapshot);
    if(snapshot!==null&&!isSnapshot(snapshot))reject(503);
    return {paired:!!row.valid,pairEpoch:row.pair_epoch,resetEpoch:row.reset_epoch,revision:row.revision,commandEpoch:row.cmd_epoch,receivedAt:row.received_at,snapshot,
      command:row.cmd_id&&row.cmd_expires&&row.cmd_expires>now?{id:row.cmd_id,dan:row.cmd_dan,expiresAt:row.cmd_expires,state:row.cmd_state}:null};
  }
  const {body:b}=await bodyOf(r); checkSlot(b);
  const pair=counter(b.pairEpoch);
  if(path===parent+'pair/revoke'){fields(b,'slot','pairEpoch');return revoke(db,pair,null);}
  if(path===parent+'pair/approve'){
    fields(b,'slot','pairEpoch','code');if(typeof b.code!=='string'||!/^[A-HJ-NP-Z2-9]{8}$/.test(b.code))return reject();
    const code=await hash('kake:'+b.code), pending='SELECT id FROM kake_devices WHERE code_hash=? AND expires_at>?';
    const [res]=await db.batch([db.prepare('UPDATE kake_slot SET device_id=('+pending+'),'+clear+' WHERE pair_epoch=? AND EXISTS('+pending+')').bind(code,now,pair,code,now),
      db.prepare('UPDATE kake_devices SET code_hash=NULL,expires_at=NULL WHERE code_hash=? AND id=(SELECT device_id FROM kake_slot)').bind(code),retire(db,now)]);
    if(res.meta.changes!==1)reject(409);
    return {ok:true};
  }
  const reset=counter(b.resetEpoch),ce=counter(b.commandEpoch);
  if(path===parent+'resume/set'){
    fields(b,'slot','pairEpoch','resetEpoch','commandEpoch','revision','dan');
    const rev=counter(b.revision),dan=counter(b.dan);if(!rev||dan<1||dan>19)return reject();
    const res=await db.prepare(`UPDATE kake_slot SET cmd_epoch=cmd_epoch+1,cmd_id=?,cmd_dan=?,cmd_state='pending',cmd_expires=?,cmd_lease=NULL,cmd_lease_until=NULL
      WHERE device_id IS NOT NULL AND pair_epoch=? AND reset_epoch=? AND cmd_epoch=? AND revision=? AND snapshot IS NOT NULL
      AND (cmd_id IS NULL OR cmd_state='acked' OR cmd_expires<=?) AND ${unlocked}`).bind(crypto.randomUUID(),dan,now+dayMs,pair,reset,ce,rev,now,dan).run();
    if(res.meta.changes!==1)reject(409);
  } else {
    fields(b,'slot','pairEpoch','resetEpoch','commandEpoch','id');
    const res=await db.prepare('UPDATE kake_slot SET cmd_epoch=cmd_epoch+1,'+clearCommand+" WHERE pair_epoch=? AND reset_epoch=? AND cmd_epoch=? AND cmd_id=? AND cmd_state='pending' AND cmd_expires>?").bind(pair,reset,ce,id(b.id),now).run();
    if(res.meta.changes!==1)reject(409);
  }
  return {ok:true};
}
