import type { PilotId } from './pilotProfiles';
import type { Save } from './save';
import { isWorld, type WorldId } from './worlds';
import type { JourneyTour } from './journeyV1';
import type { Question } from '../learning/curriculum';
import type { Guide, LearningOutcome } from '../learning/learningEngine';

export type AnalyticsLane = 'auto'|'fixed'|'focus';
export type AnalyticsLevel = 0|1|2|3|4;
export type AnalyticsSkill = Question['kind'];
export type AnalyticsCounts = Record<LearningOutcome,number>;
export type AnalyticsCell = {counts:AnalyticsCounts; last:number};
export type AnalyticsDay = {
  mission:number; board:number; practice:number; counts:AnalyticsCounts;
  cells:Record<string,AnalyticsCell>; partial?:true;
};
export type AnalyticsEvidence = {
  day:number; outcome:LearningOutcome; fact:string; session:string; guide?:Guide; reasons:number;
};
export type AnalyticsMilestone =
  | {kind:'independent'|'transfer'|'stable'; day:number; cell:string}
  | {kind:'guide'|'recommended'; day:number; cell:string; from:number; to:number}
  | {kind:'world'|'gate'; day:number; worldId:WorldId; tour:JourneyTour};

export type ParentAnalyticsV1 = {
  v:1; owner:PilotId; startedDay:number; latestDay:number; seq:number;
  days:Record<string,AnalyticsDay>;
  lifetime:Record<string,AnalyticsCell>;
  evidence:Record<string,AnalyticsEvidence[]>;
  milestones:AnalyticsMilestone[];
  /** Exact calendar-day bits; assessment and practice-only evidence remain independent. */
  activeBits:Record<string,number>;
  practiceBits:Record<string,number>;
  /** Retained after the display list is pruned; a first achievement can never be minted twice. */
  stable:Record<string,true>;
  limited?:true;
};

/** Newer branches survive rollback without being rendered or amended. */
export type SavedParentAnalytics = ParentAnalyticsV1 | {v:number;owner:PilotId};
export const analyticsReasonBits={hint:1,retry:2,replay:4,fallback:8,slip:16,unknown:32} as const;
export const parentAnalyticsDays=35;
/** Recording can be paused independently of the dashboard, without erasing history. */
export const parentAnalyticsRecording=import.meta.env?.VITE_PARENT_ANALYTICS_RECORDING!=='off';
const BYTE_LIMIT=128*1024;
const MAX_COUNT=999999;
const MAX_DAY_CELLS=112;
const MAX_MILESTONES=144;
const RECENT_DAYS=14;
const dayMs=86400000;
const minDay=Date.UTC(2000,0,1)/dayMs;
const maxDay=Date.UTC(2099,11,31)/dayMs;
const lanes=new Set<unknown>(['auto','fixed','focus']);
const outcomes=['independent','recoveredTransfer','supported','unresolved','practiceOnly'] as const;
const compactKeys=['i','t','s','u','p'] as const;
const knownOutcomes=new Set<unknown>(outcomes);
const validPilot=(x:unknown):x is PilotId => x==='ao'||x==='riku';
const obj=(x:unknown):x is Record<string,unknown> => !!x && typeof x==='object' && !Array.isArray(x);
const validDay=(x:unknown):x is number => typeof x==='number' && Number.isInteger(x) && x>=minDay && x<=maxDay;
const validLevel=(x:unknown):x is AnalyticsLevel => x===0||x===1||x===2||x===3||x===4;
const uint=(x:unknown,max=MAX_COUNT):number => typeof x==='number' && Number.isSafeInteger(x) && x>=0 ? Math.min(x,max):0;
const inc=(n:number) => Math.min(MAX_COUNT,n+1);
const sum=(c:AnalyticsCounts) => outcomes.reduce((n,k)=>n+c[k],0);
const assessed=(outcome:LearningOutcome) => outcome==='independent'||outcome==='recoveredTransfer'||outcome==='supported';
const canonicalNum=(x:string) => /^\d{1,5}$/.test(x)&&String(Number(x))===x;
const hashPattern=/^[0-9a-z]{1,7}$/;
const checked=new WeakSet<object>();

/** Only generator enum values are stored. Never accept names, responses or free text as modes. */
const modes={
  count:[],pods:[],load:[],complement:[],teens:[],read:['visual','auditory'],word:[],trace:[],
  shape:['silhouette','compose','rotate','mirror'],pattern:['AB','AAB','ABB','ABC','hole','size','turn'],
  compare:['long','short','tall','big','small','heavy'],order:['front','top','next','right'],
  odd:['color','category','turn'],memory:['place','heard','order'],maze:[],dots:[],tangram:[],
  compose:[],mora:['first','last','chain'],bridge:[],camera:['top','front','right'],turntable:[],cargo:[],
  share:['pairs','difference','spacing','sharing'],gridMap:['ordinal','neighbor','intersection','predict','reverse'],
  story:['item','delivery','order','who','what','where','events'],balance:['tilt','unit','transitive','equal'],
  fold:['overlap','mirror','unfold'],
} as const satisfies Record<AnalyticsSkill,readonly string[]>;
const skill=(x:unknown):x is AnalyticsSkill => typeof x==='string' && Object.hasOwn(modes,x);
const validMode=(kind:AnalyticsSkill,mode:unknown):mode is string =>
  mode===kind || mode==='unknown' || (typeof mode==='string' && (modes[kind] as readonly string[]).includes(mode));

export function analyticsCellKey(kind:AnalyticsSkill,level:AnalyticsLevel,lane:AnalyticsLane,mode:string=kind):string {
  return [kind,level,lane,validMode(kind,mode)?mode:'unknown'].join('|');
}
export function parseAnalyticsCellKey(key:string):{kind:AnalyticsSkill;level:AnalyticsLevel;lane:AnalyticsLane;mode:string}|undefined {
  if(typeof key!=='string' || key.length>48)return;
  const [kind,lvl,lane,mode,extra]=key.split('|');
  const level=Number(lvl);
  if(extra!==undefined || !skill(kind) || !validLevel(level) || String(level)!==lvl || !lanes.has(lane) || !validMode(kind,mode))return;
  return {kind,level,lane:lane as AnalyticsLane,mode};
}

/** Calendar arithmetic, not wall-clock durations. Date input uses local components.
 * Strings accept the game's old unpadded date and canonical ISO dates. */
export function parentAnalyticsDayNumber(input:Date|string=new Date()):number|undefined {
  let y:number,m:number,d:number;
  if(typeof input==='string'){
    const parts=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input);
    if(!parts)return;
    [,y,m,d]=parts.map(Number);
  }else{
    y=input.getFullYear();m=input.getMonth()+1;d=input.getDate();
  }
  const at=Date.UTC(y,m-1,d);
  if(!validDay(at/dayMs))return;
  const check=new Date(at);
  if(check.getUTCFullYear()!==y||check.getUTCMonth()+1!==m||check.getUTCDate()!==d)return;
  return at/dayMs;
}
export function parentAnalyticsDayLabel(day:number):string {
  return validDay(day)?new Date(day*dayMs).toISOString().slice(0,10):'';
}
export function emptyAnalyticsCounts():AnalyticsCounts {
  return {independent:0,recoveredTransfer:0,supported:0,unresolved:0,practiceOnly:0};
}
const emptyDay=():AnalyticsDay=>({mission:0,board:0,practice:0,counts:emptyAnalyticsCounts(),cells:{}});
const empty=(owner:PilotId,day:number):ParentAnalyticsV1=>({
  v:1,owner,startedDay:day,latestDay:day,seq:0,days:{},lifetime:{},evidence:{},milestones:[],
  activeBits:{},practiceBits:{},stable:{},
});
function readCounters(raw:unknown):AnalyticsCounts|undefined {
  if(!obj(raw))return;
  const counts=emptyAnalyticsCounts();
  for(const [index,key] of outcomes.entries()){
    const alias=compactKeys[index];
    const full=Object.hasOwn(raw,key), short=Object.hasOwn(raw,alias);
    const value=full?raw[key]:raw[alias];
    if((!full&&!short)||(full&&short&&value!==raw[alias])||
      typeof value!=='number'||!Number.isSafeInteger(value)||uint(value)!==value)return;
    counts[key]=value;
  }
  return counts;
}
const hasCompactCounters=(raw:unknown)=>obj(raw)&&outcomes.some((key,i)=>!Object.hasOwn(raw,key)&&Object.hasOwn(raw,compactKeys[i]));
const countWith=(v:AnalyticsCounts,outcome:LearningOutcome):AnalyticsCounts => ({...v,[outcome]:inc(v[outcome])});
function cellWith(v:AnalyticsCell|undefined,seq:number,outcome:LearningOutcome):AnalyticsCell{
  const scores=v?.counts;
  const hasAssessed=!!scores&&(scores.independent+scores.recoveredTransfer+scores.supported)>0;
  return {counts:countWith(scores??emptyAnalyticsCounts(),outcome),
    last:v&&hasAssessed&&!assessed(outcome)?v.last:seq};
}
function readCells(value:unknown,seq:number,cap=2048):Record<string,AnalyticsCell> {
  if(!obj(value))return {};
  const cells:Record<string,AnalyticsCell>={};
  for(const [k,v] of Object.entries(value).slice(0,cap)){
    if(!parseAnalyticsCellKey(k)||!obj(v))continue;
    const counts=readCounters(v.counts), last=uint(v.last,seq);
    if(counts && last && sum(counts))cells[k]={counts,last};
  }
  return cells;
}
function readBits(raw:unknown,lo:number,hi:number):Record<string,number> {
  if(!obj(raw))return {};
  const result:Record<string,number>={};
  for(const [k,v] of Object.entries(raw).slice(0,1200)){
    if(!canonicalNum(k)||typeof v!=='number'||!Number.isInteger(v)||v<=0||v>0xffffffff)continue;
    const from=Number(k)*32;
    if(from>hi||from+31<lo)continue;
    let bits=v>>>0;
    for(let i=0;i<32&&(from<lo||from+31>hi);i++)if(from+i<lo || from+i>hi)bits=(bits & ~(1<<i))>>>0;
    if(bits)result[k]=bits;
  }
  return result;
}
function readEvidence(x:unknown,min:number,max:number):AnalyticsEvidence|undefined{
  if(!obj(x)||!validDay(x.day)||x.day<min||x.day>max||!knownOutcomes.has(x.outcome)||
    !assessed(x.outcome as LearningOutcome)||typeof x.fact!=='string'||!hashPattern.test(x.fact)||
    typeof x.session!=='string'||!hashPattern.test(x.session))return;
  const guide=x.guide===0||x.guide===1||x.guide===2?x.guide:undefined;
  return {day:x.day,outcome:x.outcome as LearningOutcome,fact:x.fact,session:x.session,
    ...(guide!==undefined?{guide}:{}),reasons:uint(x.reasons,63)};
}
function readMilestone(x:unknown,min:number,max:number):AnalyticsMilestone|undefined {
  if(!obj(x)||!validDay(x.day)||x.day<min||x.day>max)return;
  if(x.kind==='world'||x.kind==='gate'){
    if(isWorld(x.worldId)&&(x.tour==='day'||x.tour==='night'))return {kind:x.kind,day:x.day,worldId:x.worldId,tour:x.tour};
    return;
  }
  if(typeof x.cell!=='string'||!parseAnalyticsCellKey(x.cell))return;
  if(x.kind==='independent'||x.kind==='transfer'||x.kind==='stable')return {kind:x.kind,day:x.day,cell:x.cell};
  if(x.kind==='guide'||x.kind==='recommended'){
    const minValue=x.kind==='guide'?0:1,maxValue=x.kind==='guide'?2:4;
    if(typeof x.from==='number'&&typeof x.to==='number'&&Number.isInteger(x.from)&&Number.isInteger(x.to)&&
       x.from>=minValue&&x.from<=maxValue&&x.to>=minValue&&x.to<=maxValue&&x.from!==x.to)
      return {kind:x.kind,day:x.day,cell:x.cell,from:x.from,to:x.to};
  }
}

const known = (a:ParentAnalyticsV1):ParentAnalyticsV1 => {checked.add(a);return a;};
/** Implements the same [calendar window, lane, mode, level] evidence contract as the UI.
 * A first try with aid available is still I, but cannot qualify as unaided stability. */
export function analyticsStable(rows:readonly AnalyticsEvidence[],today?:number):boolean {
  const newest=today ?? rows.reduce((d,r)=>Math.max(d,r.day),0);
  const data=rows.filter(r=>r.day>=newest-13&&r.day<=newest&&assessed(r.outcome)).slice(-5);
  if(data.some(r=>(r.reasons & analyticsReasonBits.unknown)!==0))return false;
  // The engine may accept an unaided submission while a scaffold was
  // available. Its I remains a first try; we cannot call it no-aid stability.
  const wins=data.filter(r=>r.outcome==='independent'&&r.guide===0&&r.reasons===0);
  return data.length===5 && wins.length>=4 && new Set(wins.map(r=>r.fact)).size>=3 &&
    new Set(wins.map(r=>r.day)).size>=2 && new Set(wins.map(r=>r.session)).size>=2;
}

/** Validate once per immutable object. Corrupt data cannot fill a different owner's slot. */
export function readParentAnalytics(raw:unknown,owner:PilotId):ParentAnalyticsV1|undefined {
  if(!validPilot(owner)||!obj(raw)||raw.v!==1||raw.owner!==owner)return;
  if(checked.has(raw))return raw as ParentAnalyticsV1;
  const {startedDay,latestDay}=raw;
  if(!validDay(startedDay)||!validDay(latestDay)||latestDay<startedDay)return;
  const a=empty(owner,startedDay);
  a.latestDay=latestDay;
  a.seq=uint(raw.seq,Number.MAX_SAFE_INTEGER);
  a.activeBits=readBits(raw.activeBits,startedDay,latestDay);
  a.practiceBits=readBits(raw.practiceBits,startedDay,latestDay);
  if(raw.limited===true)a.limited=true;
  const min=Math.max(startedDay,latestDay-parentAnalyticsDays+1);
  a.lifetime=readCells(raw.lifetime,a.seq);
  if(obj(raw.days)){
    for(let d=min;d<=latestDay;d++){
      const v=raw.days[d];
      if(!obj(v))continue;
      const counts=readCounters(v.counts);
      if(!counts)continue;
      let cells=readCells(v.cells,a.seq,MAX_DAY_CELLS);
      const limits=Object.values(cells).reduce((prev,c)=>{
        for(const o of outcomes)prev[o]+=c.counts[o];
        return prev;
      }, emptyAnalyticsCounts());
      const malformed=outcomes.some(o=>limits[o]>counts[o]);
      if(malformed)cells={};
      // Recovered cells can account for the whole day. A flagged zero has
      // no observations with which to establish that coverage was restored.
      const partial=malformed||outcomes.some(o=>limits[o]!==counts[o])||(v.partial===true&&!sum(counts));
      a.days[d]={mission:uint(v.mission),board:uint(v.board),practice:uint(v.practice),counts,cells,
        ...(partial?{partial:true}:{})};
    }
  }
  if(obj(raw.evidence))for(const k of Object.keys(a.lifetime)){
    const v=raw.evidence[k];
    if(!Array.isArray(v))continue;
    const rows=v.slice(-5).flatMap(x=>{const row=readEvidence(x,min,latestDay);return row?[row]:[];});
    const c=a.lifetime[k].counts;
    if(rows.length&&outcomes.every(o=>rows.filter(r=>r.outcome===o).length<=c[o]))a.evidence[k]=rows;
  }
  if(obj(raw.stable))for(const k of Object.keys(a.lifetime)){
    if(raw.stable[k]===true)a.stable[k]=true;
  }
  if(Array.isArray(raw.milestones))a.milestones=raw.milestones.slice(-MAX_MILESTONES).flatMap(x=>{
    const m=readMilestone(x,startedDay,latestDay);return m?[m]:[];
  });
  return compact(a);
}

/** The dashboard's own reading of one skill at one level: the most played
 * mode over the last two weeks, outside parent-fixed practice. */
export function analyticsLevelCounts(a:SavedParentAnalytics|undefined,kind:string,level:number) {
  const modes:Record<string,{independent:number;total:number}>={};
  if(a?.v===1&&'days' in a)for(const [day,row] of Object.entries(a.days)) {
    if(Number(day)<=a.latestDay-14)continue;
    for(const [key,{counts:c}] of Object.entries(row.cells)) {
      const id=parseAnalyticsCellKey(key);
      if(id?.kind!==kind||id.level!==level||id.lane!=='auto')continue;
      const m=modes[id.mode]??={independent:0,total:0};
      m.independent+=c.independent;
      m.total+=c.independent+c.recoveredTransfer+c.supported+c.unresolved;
    }
  }
  return Object.values(modes).sort((x,y)=>y.total-x.total)[0];
}
/** Lifetime cells retain the level after daily detail ages out. A retained
 * calendar cell also proves experience when the lifetime summary is partial. */
export function analyticsHasLevelResult(a:SavedParentAnalytics|undefined,kind:string,level:number):boolean {
  if(a?.v!==1||!('lifetime' in a))return false;
  const seen=(cells:Record<string,AnalyticsCell>)=>Object.entries(cells).some(([key,{counts}])=>{
    const id=parseAnalyticsCellKey(key);
    return id?.kind===kind&&id.level===level&&outcomes.some(outcome=>assessed(outcome)&&counts[outcome]>0);
  });
  return seen(a.lifetime)||Object.values(a.days).some(day=>seen(day.cells));
}
export function readParentAnalyticsBranch(raw:unknown,owner:PilotId|undefined):SavedParentAnalytics|undefined {
  if(!owner||!obj(raw)||raw.owner!==owner)return;
  if(raw.v===1)return readParentAnalytics(raw,owner);
  // An unsupported, bounded object is opaque. The only writer for an unknown
  // version is the unchanged enclosing Save, to keep downgrades reversible.
  if(typeof raw.v==='number'&&Number.isSafeInteger(raw.v)&&raw.v>1 && JSON.stringify(raw).length*2<=BYTE_LIMIT)
    return raw as {v:number;owner:PilotId};
}

/** An older local reader could erase compact rows even when its cloud
 * shadow still has them. Restore the shared observations before diffing. */
export function recoverParentAnalyticsBase(local:unknown,rawBase:unknown,canonicalBase:unknown,owner:PilotId):ParentAnalyticsV1|undefined {
  if(!obj(rawBase)||!obj(rawBase.days))return;
  const base=readParentAnalytics(canonicalBase,owner);
  if(!base)return;
  const current=readParentAnalytics(local,owner);
  if(local!==undefined&&!current)return;
  const latest=Math.max(base.latestDay,current?.latestDay??0);
  const days={...current?.days};
  let recovered=false;
  for(let day=latest-RECENT_DAYS+1;day<=latest;day++){
    const raw=rawBase.days[day], prior=base.days[day], row=days[day];
    if(!prior||!obj(raw))continue;
    if((!row||!sum(row.counts))&&hasCompactCounters(raw.counts)){
      // The legacy reader could replace a discarded day with an empty
      // calendar row. Keep any completions recorded after that replacement.
      days[day]=row ? {...prior,mission:Math.max(row.mission,prior.mission),
        board:Math.max(row.board,prior.board),practice:Math.max(row.practice,prior.practice)} : prior;
      recovered=true;
    }else if(row?.partial&&obj(raw.cells)){
      const cells={...row.cells};
      const totals=emptyAnalyticsCounts();
      for(const cell of Object.values(cells))for(const o of outcomes)totals[o]+=cell.counts[o];
      for(const [key,cell] of Object.entries(prior.cells)){
        const rawCell=raw.cells[key];
        if(Object.hasOwn(cells,key)||!obj(rawCell)||!hasCompactCounters(rawCell.counts)||
          outcomes.some(o=>totals[o]+cell.counts[o]>row.counts[o]))continue;
        cells[key]=cell;
        for(const o of outcomes)totals[o]+=cell.counts[o];
        recovered=true;
      }
      days[day]={...row,cells};
    }
  }
  if(!recovered)return;
  if(!current)return base;
  return readParentAnalytics({...current,startedDay:Math.min(base.startedDay,current.startedDay),latestDay:latest,
    seq:Math.max(base.seq,current.seq),days},owner);
}

function addBit(bits:Record<string,number>,d:number) {
  const k=Math.floor(d/32), before=bits[k]??0, after=(before | 1<<(d%32))>>>0;
  return before===after?bits:{...bits,[k]:after};
}
const hasBit=(bits:Record<string,number>,d:number) => ((bits[Math.floor(d/32)]??0) & (1<<(d%32)))!==0;
function bitsCount(bits:number) {
  let n=bits>>>0,count=0;
  while(n!==0){n=(n&(n-1))>>>0;count++;}
  return count;
}
export function hasParentAnalyticsDay(a:ParentAnalyticsV1|undefined,day:number,classification:'active'|'practice'|'any'='any'):boolean {
  return !!a&&validDay(day)&&(classification!=='practice'&&hasBit(a.activeBits,day) ||
    classification!=='active'&&hasBit(a.practiceBits,day));
}
export function parentAnalyticsDayStatus(a:ParentAnalyticsV1|undefined,day:number):'unknown'|'covered'|'partial' {
  return a?.days[day] ? a.days[day].partial?'partial':'covered' : 'unknown';
}
export function parentAnalyticsRhythm(a:ParentAnalyticsV1|undefined,today=parentAnalyticsDayNumber()??minDay) {
  const activeDays=a ? Object.values(a.activeBits).reduce((n,b)=>n+bitsCount(b),0):0;
  const practiceDays=a ? Object.entries(a.practiceBits).reduce((n,[k,b])=>n+bitsCount(b&~(a.activeBits[k]??0)),0):0;
  const throughYesterday=!hasParentAnalyticsDay(a,today,'active')&&hasParentAnalyticsDay(a,today-1,'active');
  let d=throughYesterday?today-1:today,streak=0;
  while(hasParentAnalyticsDay(a,d--,'active'))streak++;
  let last7=0;
  for(let i=0;i<7;i++)if(hasParentAnalyticsDay(a,today-i,'active'))last7++;
  return {activeDays,practiceDays,streak,throughYesterday,last7,limited:!!a?.limited};
}

function writable(save:Save,owner:PilotId,day:number):ParentAnalyticsV1|undefined{
  if(!parentAnalyticsRecording||!validPilot(owner)||!validDay(day)||save.journeyReadOnly||
    (save.journeyV1 && save.journeyV1.owner!==owner)||(save.learningEngineV1 && save.learningEngineV1.owner!==owner))return;
  if(save.parentAnalyticsV1!==undefined)return readParentAnalytics(save.parentAnalyticsV1,owner);
  return empty(owner,day);
}
function touch(a:ParentAnalyticsV1,day:number):ParentAnalyticsV1 {
  const latestDay=Math.max(day,a.latestDay), startedDay=Math.min(day,a.startedDay);
  if(latestDay===a.latestDay&&startedDay===a.startedDay)return a;
  const earliest=latestDay-parentAnalyticsDays+1;
  if(latestDay===a.latestDay)return {...a,startedDay};
  const days=Object.fromEntries(Object.entries(a.days).filter(([k])=>Number(k)>=earliest));
  const evidence=Object.fromEntries(Object.entries(a.evidence).flatMap(([k,v])=>{
    const rows=v.filter(r=>r.day>=earliest);return rows.length?[[k,rows]]:[];
  }));
  return {...a,latestDay,startedDay,days,evidence};
}
function addMilestone(a:ParentAnalyticsV1,m:AnalyticsMilestone,oneTime:boolean) {
  const same=(x:AnalyticsMilestone) => (m.kind===x.kind && ('cell' in m && 'cell' in x ? m.cell===x.cell :
    'worldId' in m && 'worldId' in x && m.worldId===x.worldId && m.tour===x.tour));
  if(oneTime && a.milestones.some(same))return a;
  const all=[...a.milestones,m];
  return {...a,milestones:all.length>MAX_MILESTONES?all.sort((x,y)=>x.day-y.day).slice(-MAX_MILESTONES):all};
}
function withoutDetails(a:ParentAnalyticsV1,retain=0,retainEvidence=0,retainMilestones=24):ParentAnalyticsV1{
  const days=Object.fromEntries(Object.entries(a.days).map(([k,d])=>[
    k, Number(k)<=a.latestDay-retain && Object.keys(d.cells).length>0 ? {...d,cells:{},partial:true as const}:d,
  ]));
  const evidence=retainEvidence ? Object.fromEntries(Object.entries(a.evidence)
    .sort((x,y)=>(a.lifetime[y[0]]?.last??0)-(a.lifetime[x[0]]?.last??0)).slice(0,retainEvidence)):{};
  return {...a,days,evidence,milestones:a.milestones.slice(-retainMilestones),limited:true};
}
function compact(a:ParentAnalyticsV1):ParentAnalyticsV1 {
  const fits=(value:ParentAnalyticsV1)=>JSON.stringify(value).length*2<=BYTE_LIMIT;
  if(fits(a))return known(a);
  for(const [e,m] of [[160,100],[64,32],[0,16]]){
    const smaller=withoutDetails(a,RECENT_DAYS,e,m);
    if(fits(smaller))return known(smaller);
  }
  // Retain all aligned level/lane counters, but collapse older mode detail.
  const base=withoutDetails(a,RECENT_DAYS,0,16);
  const lifetime:ParentAnalyticsV1['lifetime']={};
  for(const [key,current] of Object.entries(a.lifetime)){
    const c=parseAnalyticsCellKey(key);
    if(!c)continue;
    const k=analyticsCellKey(c.kind,c.level,c.lane,'unknown'), prior=lifetime[k];
    lifetime[k]=prior ? {last:Math.max(prior.last,current.last),counts:Object.fromEntries(outcomes.map(o=>[
      o,Math.min(MAX_COUNT,prior.counts[o]+current.counts[o]),
    ])) as AnalyticsCounts}:current;
  }
  let result={...base,lifetime,stable:Object.fromEntries(
    Object.entries(a.stable).filter(([key])=>Object.hasOwn(lifetime,key)))};
  if(fits(result))return known(result);
  // The bounded calendar span alone can hold all 100 years of activity bits.
  // In a pathological all-modes save, compact older all-level rows rather
  // than exceed the cap. Callers must not treat a clipped row as zero.
  const rows=Object.entries(lifetime).sort((x,y)=>y[1].last-x[1].last);
  for(let keep=Math.max(0,rows.length-32);;keep=Math.max(0,keep-32)){
    result={...result,lifetime:Object.fromEntries(rows.slice(0,keep)),stable:{}};
    if(fits(result))return known(result);
    if(!keep)break;
  }
  // Recent cells alone can exceed the cap when many modes are played.
  // Keep as many whole days as fit, starting with the newest.
  for(let retain=RECENT_DAYS-1;retain>=0;retain--){
    const smaller=withoutDetails(result,retain,0,16);
    if(fits(smaller))return known(smaller);
  }
  return known(result);
}

export function noteParentAnalyticsDay(save:Save,owner:PilotId,day?:string):Save {
  const num=parentAnalyticsDayNumber(day);
  const prev=num===undefined?undefined:writable(save,owner,num);
  if(!prev||num===undefined||prev.days[num]||num<prev.latestDay-parentAnalyticsDays+1)return save;
  const a=touch(prev,num), row=emptyDay();
  if(save.parentAnalyticsLimitedV1)row.partial=true;
  return {...save,parentAnalyticsV1:compact({...a,days:{...a.days,[num]:row}})};
}
/** Optional quota retry. Do not change the result of the game transition. */
export function shrinkParentAnalyticsOnQuota(save:Save,owner=save.parentAnalyticsV1?.owner):Save {
  const a=owner?readParentAnalytics(save.parentAnalyticsV1,owner):undefined;
  if(!a || (a.limited && !Object.values(a.days).some(x=>Object.keys(x.cells).length>0) &&
    !Object.keys(a.evidence).length && a.milestones.length<=12))return save;
  return {...save,parentAnalyticsV1:known(withoutDetails(a,0,0,12))};
}

const hash=(s:string):string=>{
  let n=0x811c9dc5;
  for(let i=0;i<s.length;i++)n=Math.imul(n ^ s.charCodeAt(i),0x01000193);
  return (n>>>0).toString(36);
};

/**
 * Final quota fallback preserves the exact last persisted analytics branch.
 * It is used only after both the full and compacted attempted writes fail
 * explicitly for capacity; never creates a new or foreign branch baseline.
 */
export function stopParentAnalyticsOnQuota(save:Save,owner:PilotId,before?:Save):Save {
  const next=readParentAnalytics(save.parentAnalyticsV1,owner);
  const prior=readParentAnalytics(before?.parentAnalyticsV1,owner);
  if(!next||next===prior||(!prior&&before?.parentAnalyticsV1!==undefined)||
     (prior&&JSON.stringify(next)===JSON.stringify(prior)))return save;
  return {...save,parentAnalyticsV1:before?.parentAnalyticsV1,parentAnalyticsLimitedV1:true};
}

export type AnalyticsObservation = {
  day?:string; source:'board'|'mission'|'practice'; kind:AnalyticsSkill; level:AnalyticsLevel;
  lane:AnalyticsLane; mode:string; outcome:LearningOutcome; guide?:Guide; reasons?:number;
  fact:string; session:string; guideChange?:readonly [Guide,Guide];
  recommendedChange?:readonly [number,number];
};
/** Call only after the authoritative LearningEngine has accepted the logical slot.
 * No app action or storage write here; this branch travels in the same Save. */
export function recordParentAnalyticsObservation(save:Save,owner:PilotId,e:AnalyticsObservation):Save {
  const d=parentAnalyticsDayNumber(e.day);
  if(d===undefined || !skill(e.kind) || !validLevel(e.level) || !knownOutcomes.has(e.outcome) || !lanes.has(e.lane))return save;
  const prev=writable(save,owner,d);
  if(!prev)return save;
  let a=touch(prev,d);
  const seq=Math.min(Number.MAX_SAFE_INTEGER,a.seq+1);
  const key=analyticsCellKey(e.kind,e.level,e.lane,e.mode);
  const before=a.lifetime[key];
  a={...a,seq,lifetime:{...a.lifetime,[key]:cellWith(before,seq,e.outcome)}};
  if(assessed(e.outcome))a.activeBits=addBit(a.activeBits,d);
  if(e.outcome==='practiceOnly')a.practiceBits=addBit(a.practiceBits,d);
  if(d>=a.latestDay-parentAnalyticsDays+1){
    const old=a.days[d]??emptyDay(), oldCell=old.cells[key];
    const full=!oldCell&&Object.keys(old.cells).length>=MAX_DAY_CELLS;
    const cells=full?old.cells:{...old.cells,[key]:cellWith(oldCell,seq,e.outcome)};
    a.days={...a.days,[d]:{...old,counts:countWith(old.counts,e.outcome),cells,
      practice:e.source==='practice'?inc(old.practice):old.practice,...(full||save.parentAnalyticsLimitedV1?{partial:true}:{})}};
    if(assessed(e.outcome)&&e.level!==0&&parseAnalyticsCellKey(key)?.mode!=='unknown'){
      const obs:AnalyticsEvidence={day:d,outcome:e.outcome,fact:hash(e.fact),session:hash(e.session),reasons:uint(e.reasons,63),
        ...(e.guide===0||e.guide===1||e.guide===2?{guide:e.guide}:{})};
      const rows=[...(a.evidence[key]??[]),obs].slice(-5);
      a.evidence={...a.evidence,[key]:rows};
      if(!a.stable[key]&&analyticsStable(rows,d)){
        a={...a,stable:{...a.stable,[key]:true}};
        a=addMilestone(a,{kind:'stable',day:d,cell:key},true);
      }
      const blurred=prev.lifetime[analyticsCellKey(e.kind,e.level,e.lane,'unknown')];
      const firstCanBeKnown=!save.parentAnalyticsLimitedV1&&!blurred;
      if(firstCanBeKnown&&e.outcome==='independent'&&!before?.counts.independent)
        a=addMilestone(a,{kind:'independent',day:d,cell:key},true);
      if(firstCanBeKnown&&e.outcome==='recoveredTransfer'&&!before?.counts.recoveredTransfer)
        a=addMilestone(a,{kind:'transfer',day:d,cell:key},true);
      if(e.lane==='auto' && e.guideChange && e.guideChange[0]!==e.guideChange[1])
        a=addMilestone(a,{kind:'guide',day:d,cell:key,from:e.guideChange[0],to:e.guideChange[1]},false);
      if(e.lane==='auto' && e.recommendedChange && e.recommendedChange[0]!==e.recommendedChange[1])
        a=addMilestone(a,{kind:'recommended',day:d,cell:key,from:e.recommendedChange[0],to:e.recommendedChange[1]},false);
    }
  }
  return {...save,parentAnalyticsV1:compact(a)};
}
export function recordParentAnalyticsCompletion(save:Save,owner:PilotId|undefined,day:string,source:'mission'|'board'):Save {
  const d=parentAnalyticsDayNumber(day);
  if(!owner||d===undefined)return save;
  const prev=writable(save,owner,d);
  if(!prev)return save;
  const a=touch(prev,d);
  if(d<a.latestDay-parentAnalyticsDays+1)return save;
  const row=a.days[d]??emptyDay();
  return {...save,parentAnalyticsV1:compact({...a,days:{...a.days,[d]:{...row,[source]:inc(row[source]),
    ...(save.parentAnalyticsLimitedV1?{partial:true}:{})}}})};
}
export function recordParentAnalyticsJourney(save:Save,owner:PilotId,day:string,kind:'world'|'gate',worldId:WorldId,tour:JourneyTour):Save{
  const d=parentAnalyticsDayNumber(day);
  if(d===undefined||!isWorld(worldId)||(tour!=='day'&&tour!=='night'))return save;
  const prev=writable(save,owner,d);
  if(!prev)return save;
  return {...save,parentAnalyticsV1:compact(addMilestone(touch(prev,d),{kind,day:d,worldId,tour},true))};
}
