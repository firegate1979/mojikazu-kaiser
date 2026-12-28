import {cogForms,errorIds,rtIds,type CogApp,type CogCell,type CogError,type CogForm,type CogProbe,type CogRt,type CogTelemetry} from '../../../../src/cog/protocol';
import {kakeErrorNotes,kakeRtGroups,probeDefinition as existingProbeDefinition} from './cog-kake';
import {ioErrorNotes,ioProbeAnchor} from './cog-io';
import {object,reject} from '../sync';
import type {DB,Env} from '../types';
import {arithmeticLabels,arithmeticMonths,divisionMonths,inverseMonths,ioTasks,kaiserTasks,multiplicationMonths,type IoGame} from './cog-catalog';
import type {CogSlot,Evidence} from './cog-estimator';

export const maxCogReportBytes = 12*1024;
const maxCount = 1_000_000;
const encoded = new TextEncoder();
const dayMs = 86400000;
type Obj = Record<string,unknown>;
const integer = (v:unknown,min:number,max:number):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=min && v<=max;
const count = (v:unknown,min=0) => integer(v,min,maxCount);
const between = (v:unknown,min:number,max:number):v is number => typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const keys = (v:unknown,required:readonly string[],optional:readonly string[]=[]):v is Obj =>
  object(v) && required.every(k=>Object.hasOwn(v,k)) && Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
const includes = (all:readonly string[],v:unknown):v is string => typeof v==='string'&&all.includes(v);
export const jstDay = (now:number) => new Date(now+9*3600000).toISOString().slice(0,10);
const validDay = (day:unknown):day is string => typeof day==='string' && /^20\d\d-\d\d-\d\d$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;

type CellAnchor = Pick<Evidence,'domain'|'label'|'level'|'months'|'guess'>;
export function telemetryAnchor(app:CogApp,key:string):CellAnchor|undefined {
  const match=/^([A-Za-z]+)(?::([1-9]|1[0-9]))?\.([0-6])$/.exec(key);
  if (!match||match[0]!==key) return;
  const [,kind,track,levelText]=match;
  const level=Number(levelText);
  if (app==='io' && !track && Object.hasOwn(ioTasks,kind)) {
    const t=ioTasks[kind as IoGame];
    if (level<t.min || level>=t.months.length) return;
    return {domain:t.domain,label:t.label,level:'L'+level,months:t.months[level],guess:typeof t.guess==='number'?t.guess:t.guess[level]};
  }
  if (app==='kaiser' && !track && Object.hasOwn(kaiserTasks,kind)) {
    const t=kaiserTasks[kind], index=level-1;
    if (!t.months[index]) return;
    return {domain:t.domain,label:t.label,level:'Lv'+level,months:t.months[index],guess:typeof t.guess==='number'?t.guess:t.guess[index]};
  }
  if (app!=='kake') return;
  if (!track && (kind==='add'||kind==='sub') && level<=5) {
    const domain=kind==='sub'&&level===5?'Gf-RQ':level>=4?'Gwm-num':'Gq';
    return {domain,label:(kind==='add'?'たし算 ':'ひき算 ')+arithmeticLabels[level],level:'S'+level,months:arithmeticMonths[level],guess:0.33};
  }
  if (level>=2 && level<=3 && (kind==='mul' ? !!track : kind==='div' && !track)) {
    const label=track?track+'の段':'わり算';
    return {domain:level===3?'Gf-RQ':'Gq',label:label+(level===3?'の逆算':''),level:'Lv'+level,
      months:level===3?inverseMonths:track?multiplicationMonths(Number(track)):divisionMonths,guess:0.33};
  }
}

export function probeDefinition(app:CogApp,form:CogForm,id:string) {
  return (app==='io' ? ioProbeAnchor(form,id) : undefined) ?? existingProbeDefinition(app,form,id);
}

export function readProbe(app:CogApp,v:unknown,now:number):CogProbe|undefined {
  if (!keys(v,['sessionId','day','form','motorMs','items']) || typeof v.sessionId!=='string'||v.sessionId.length!==32||!/^[a-f0-9]{32}$/.test(v.sessionId) ||
      !validDay(v.day)||v.day>jstDay(now)||!includes(cogForms,v.form)||
      (v.motorMs!==null&&!integer(v.motorMs,150,5000))||!Array.isArray(v.items)||v.items.length<1||v.items.length>16) return;
  const ids=new Set<string>();
  for (const i of v.items) {
    if (!keys(i,['id','domain','anchorMonths','guess','ind'],['firstMs','solveMs']) || typeof i.id!=='string'||ids.has(i.id)||
        (i.ind!==0&&i.ind!==1)|| (i.firstMs!==undefined&&!integer(i.firstMs,1,120000)) ||
        (i.solveMs!==undefined&&!integer(i.solveMs,1,120000)) ||
        (typeof i.firstMs==='number'&&typeof i.solveMs==='number'&&i.solveMs<i.firstMs)) return;
    const anchor=probeDefinition(app,v.form as CogForm,i.id);
    if (!anchor||i.domain!==anchor.domain||i.anchorMonths!==anchor.anchorMonths||i.guess!==anchor.guess) return;
    ids.add(i.id);
  }
  return v as CogProbe;
}

function isCell(v:unknown):v is CogCell {
  if (!keys(v,['n','ind'],['scaffold','novelN','novelInd']) || !count(v.n,1)||!integer(v.ind,0,v.n)) return false;
  if (v.scaffold!==undefined&&!integer(v.scaffold,0,v.n-v.ind)) return false;
  return v.novelN===undefined && v.novelInd===undefined ||
    integer(v.novelN,1,v.n) && integer(v.novelInd,Math.max(0,v.ind-v.n+v.novelN),Math.min(v.ind,v.novelN));
}
function isError(v:unknown):v is CogError {
  return keys(v,['n'],['opp']) && count(v.n) && (v.opp===undefined||integer(v.opp,v.n,maxCount));
}
const maxLog=Math.log(120000);
function isRt(v:unknown):v is CogRt {
  if (!keys(v,['n','logSum','logSqSum'],['planN','planLogSum','motorMs'])||!count(v.n)||
      !between(v.logSum,0,v.n*maxLog+0.000001)||!between(v.logSqSum,0,v.n*maxLog**2+0.000001)||
      v.logSqSum+0.000001<(v.n ? v.logSum**2/v.n : 0)||
      (v.motorMs!==undefined&&!integer(v.motorMs,150,5000))) return false;
  return v.planN===undefined && v.planLogSum===undefined ||
    count(v.planN,1)&&between(v.planLogSum,0,v.planN*maxLog+0.000001);
}

export function readTelemetry(app:CogApp,v:unknown):CogTelemetry|undefined {
  if (!keys(v,['seq'],['cells','errors','rt'])||!integer(v.seq,1,Number.MAX_SAFE_INTEGER)||
      encoded.encode(JSON.stringify(v)).length>(app==='kaiser'||app==='io'?4096:8192)) return;
  if (v.cells!==undefined&&(!object(v.cells)||!Object.entries(v.cells).every(([k,row])=>!!telemetryAnchor(app,k)&&isCell(row)))) return;
  if (v.errors!==undefined&&(!object(v.errors)||!Object.entries(v.errors).every(([k,row])=>
    (includes(errorIds[app],k)||app==='kake'&&Object.hasOwn(kakeErrorNotes,k)||app==='io'&&Object.hasOwn(ioErrorNotes,k))&&isError(row)))) return;
  if (v.rt!==undefined&&(!object(v.rt)||!Object.entries(v.rt).every(([k,row])=>
    (includes(rtIds[app],k)||app==='kake'&&Object.hasOwn(kakeRtGroups,k))&&isRt(row)))) return;
  if (!(Object.keys(v.cells??{}).length+Object.keys(v.errors??{}).length+Object.keys(v.rt??{}).length)) return;
  return v as CogTelemetry;
}

export async function storeCogReport(env:Env, app:CogApp, slot:CogSlot, id:string, body:Obj, now=Date.now()) {
  if (env.COG_PROFILE_ENABLED==='false') return {ok:true,state:'disabled'};
  if (!keys(body,['app','deviceId','slot','resetEpoch'],['probe','telemetry'])||
      !integer(body.resetEpoch,0,Number.MAX_SAFE_INTEGER)||(!body.probe&&!body.telemetry)) reject();
  const probe=body.probe===undefined?undefined:readProbe(app,body.probe,now);
  const telemetry=body.telemetry===undefined?undefined:readTelemetry(app,body.telemetry);
  if ((body.probe!==undefined&&!probe)||(body.telemetry!==undefined&&!telemetry)) reject();
  const db:DB=env.DB;
  const current=await db.prepare('SELECT reset_epoch FROM save_slots WHERE slot=?').bind(slot).first<{reset_epoch:number}>();
  if (!current || body.resetEpoch>current.reset_epoch) return {ok:false,state:'waiting'};
  const epoch=body.resetEpoch;
  if (epoch<current.reset_epoch) return {ok:true,state:'superseded'};
  // The SQL guards also cover a reset or revocation between authorization and the batch.
  const guard=`EXISTS(SELECT 1 FROM save_slots WHERE slot=? AND reset_epoch=?)
    AND EXISTS(SELECT 1 FROM sync_devices WHERE id=? AND revoked_at IS NULL)`;
  const changes=[];
  if (probe) changes.push(db.prepare(`INSERT OR IGNORE INTO cog_probes
    (slot,session_id,reset_epoch,day,form,motor_ms,items_json,device_id,received_at)
    SELECT ?,?,?,?,?,?,?,?,? WHERE ${guard}`)
    .bind(slot,probe.sessionId,epoch,probe.day,probe.form,probe.motorMs,JSON.stringify(probe.items),id,now,
      slot,epoch,id));
  if (telemetry) changes.push(db.prepare(`INSERT INTO cog_device_telemetry
    (slot,device_id,reset_epoch,seq,payload_json,updated_at)
    SELECT ?,?,?,?,?,? WHERE ${guard}
    ON CONFLICT(slot,device_id) DO UPDATE SET reset_epoch=excluded.reset_epoch,seq=excluded.seq,
      payload_json=excluded.payload_json,updated_at=excluded.updated_at
    WHERE excluded.reset_epoch>cog_device_telemetry.reset_epoch OR
      (excluded.reset_epoch=cog_device_telemetry.reset_epoch AND excluded.seq>cog_device_telemetry.seq)`)
    .bind(slot,id,epoch,telemetry.seq,JSON.stringify(telemetry),now,slot,epoch,id));
  await db.batch(changes);
  return {ok:true,state:'accepted'};
}

export type Phase2Evidence = {probes:CogProbe[];telemetry:CogTelemetry[]};
const decode=(json:string):unknown=>{try{return JSON.parse(json)}catch{return null}};
export async function loadCogReports(db:DB,now:number,epochs:ReadonlyMap<CogSlot,number>) {
  type ProbeRow={slot:CogSlot;reset_epoch:number;session_id:string;day:string;form:CogForm;motor_ms:number|null;items_json:string};
  type TelemetryRow={slot:CogSlot;reset_epoch:number;payload_json:string};
  const app=(slot:CogSlot):CogApp=>slot==='kake'||slot==='io'?slot:'kaiser';
  const out:Record<CogSlot,Phase2Evidence>={ao:{probes:[],telemetry:[]},riku:{probes:[],telemetry:[]},
    kake:{probes:[],telemetry:[]},io:{probes:[],telemetry:[]}};
  try {
    // The earliest item exposure establishes novelty across all three forms
    // and devices, even when that first exposure is outside the fit window.
    const [probes,telemetry]=await db.batch<ProbeRow|TelemetryRow>([
      db.prepare(`SELECT p.slot,p.reset_epoch,session_id,day,form,motor_ms,items_json FROM cog_probes p
        JOIN save_slots s ON s.slot=p.slot AND s.reset_epoch=p.reset_epoch ORDER BY day,received_at,session_id`),
      db.prepare(`SELECT t.slot,t.reset_epoch,payload_json FROM cog_device_telemetry t
        JOIN save_slots s ON s.slot=t.slot AND s.reset_epoch=t.reset_epoch`)
    ]);
    if (!probes.success||!telemetry.success) return out;
    for (const p of probes.results as ProbeRow[]) {
      if (epochs.get(p.slot)!==p.reset_epoch) continue;
      const probe=readProbe(app(p.slot),{sessionId:p.session_id,day:p.day,form:p.form,motorMs:p.motor_ms,items:decode(p.items_json)},now);
      if (probe) out[p.slot].probes.push(probe);
    }
    for (const t of telemetry.results as TelemetryRow[]) {
      if (epochs.get(t.slot)!==t.reset_epoch) continue;
      const record=readTelemetry(app(t.slot),decode(t.payload_json));
      if (record) out[t.slot].telemetry.push(record);
    }
  } catch { /* Before migration 0005, Phase 1 data remains available. */ }
  return out;
}
export const probeWindowMs=90*dayMs;
