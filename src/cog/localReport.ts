import type {CloudSave} from '../cloud/client';
import type {PilotId} from '../game/pilotProfiles';
import type {CogProbe,CogReport,CogTelemetry,KaiserError,KaiserRt} from './protocol';

type LocalReport={epoch:number;skipped?:string;probeQueue:CogProbe[];telemetry?:CogTelemetry;device?:string;sent?:number};
const key=(slot:PilotId)=>'kaiser-cog-report-v1:'+slot;
const empty=(epoch:number):LocalReport=>({epoch,probeQueue:[]});
function read(slot:PilotId):LocalReport|undefined {
  try {
    const value=JSON.parse(localStorage.getItem(key(slot))??'null') as LocalReport|null;
    if (value&&Number.isSafeInteger(value.epoch)&&Array.isArray(value.probeQueue)) return value;
  } catch { /* Device storage may be unavailable. */ }
}
function write(slot:PilotId,value:LocalReport) {
  try {localStorage.setItem(key(slot),JSON.stringify(value));return true} catch {return false}
}
function forEpoch(slot:PilotId,epoch:number) {
  const value=read(slot);
  return value?.epoch===epoch?value:empty(epoch);
}
export const skippedEnergyCheck=(slot:PilotId,epoch:number)=>forEpoch(slot,epoch).skipped;
export function skipEnergyCheck(slot:PilotId,epoch:number,day:string) {
  write(slot,{...forEpoch(slot,epoch),skipped:day});
}
export function queueCogProbe(slot:PilotId,epoch:number,probe:CogProbe) {
  const state=forEpoch(slot,epoch);
  if (state.probeQueue.some(p=>p.sessionId===probe.sessionId)) return;
  write(slot,{...state,probeQueue:[...state.probeQueue.slice(-23),probe]});
}

export type KaiserObservation={error?:{key:KaiserError;occurred:boolean};planning?:{key:KaiserRt;ms:number}};
export function recordKaiserObservation(slot:PilotId,epoch:number,observation:KaiserObservation) {
  const current=forEpoch(slot,epoch);
  const t=current.telemetry??{seq:0};
  const {error,planning}=observation;
  if (error) {
    const row=t.errors?.[error.key]??{n:0,opp:0};
    const opp=row.opp??0;
    if (opp>=1_000_000) return;
    t.errors={...t.errors,[error.key]:{n:row.n+Number(error.occurred),opp:opp+1}};
  }
  if (planning&&planning.ms>=1&&planning.ms<=120000) {
    const row=t.rt?.[planning.key]??{n:0,logSum:0,logSqSum:0,planN:0,planLogSum:0};
    if ((row.planN??0)>=1_000_000) return;
    t.rt={...t.rt,[planning.key]:{...row,planN:(row.planN??0)+1,planLogSum:(row.planLogSum??0)+Math.log(planning.ms)}};
  }
  if (!t.errors&&!t.rt) return;
  write(slot,{...current,telemetry:{...t,seq:Math.max(t.seq+1,Date.now())}});
}
const pending=new Set<PilotId>();
export async function flushCogReports(slot:PilotId,cloud:CloudSave) {
  if (pending.has(slot)) return;
  pending.add(slot);
  try {
    // A new credential must start a new cumulative counter. The former
    // device's accepted snapshot is retained on the server.
    for(let attempt=0;attempt<24;attempt++) {
      let sent:CogReport|undefined;
      const response=await cloud.sendCogReport(deviceId=>{
        const state=read(slot);
        if (!state) return;
        if (state.device&&state.device!==deviceId) {
          state.telemetry=undefined;state.sent=undefined;
          if(!write(slot,{...state,device:deviceId}))return;
        }
        const telemetry=state.telemetry && state.telemetry.seq!==(state.sent??0)?state.telemetry:undefined;
        const probe=state.probeQueue[0];
        if (!probe&&!telemetry) return;
        if (!write(slot,{...state,device:deviceId})) return;
        sent={slot,resetEpoch:state.epoch,probe,telemetry};
        return sent;
      });
      if (!sent||!response) break;
      const state=read(slot);
      if (!state||state.epoch!==sent.resetEpoch) break;
      if (response==='superseded') {
        write(slot,empty(state.epoch));
        break;
      }
      const next={...state,probeQueue:state.probeQueue.filter(p=>p.sessionId!==sent?.probe?.sessionId),
        sent:sent.telemetry?.seq??state.sent};
      if (!write(slot,next)) break;
    }
  } finally {pending.delete(slot)}
}
