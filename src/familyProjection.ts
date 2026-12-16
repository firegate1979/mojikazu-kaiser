/** Versioned, privacy-minimal wire vocabulary shared by the game and the family
 * Worker. Never add display strings, raw answers, session IDs, or Save fields. */
export const FAMILY_DOMAIN_IDS = [
  'quantities','language','discrimination','reasoning','geometry','position','memory','coordination',
] as const;
export const FAMILY_SKILL_IDS = [
  'count','pods','load','complement','teens','compose','share','cargo','read','word','mora',
  'compare','odd','pattern','balance','shape','tangram','bridge','turntable','fold','order',
  'gridMap','camera','maze','memory','story','trace','dots',
] as const;
const lanes = ['auto','fixed','focus'] as const;
const viewStates = ['ready','empty','partial'] as const;
const cells = ['unseen','few','supported','transfer','stable','na'] as const;
const dayStates = ['covered','unknown','partial'] as const;
const milestones = ['independent','transfer','stable','world','gate','guide','recommended'] as const;
const tourIds = ['day','night'] as const;
const worldStates = ['cloud','frontier','cleared','historic'] as const;

type In<A extends readonly string[]> = A[number];
type Row = Record<string, unknown>;
export type Level = 1|2|3|4;
export type SkillKind = In<typeof FAMILY_SKILL_IDS>;
export type Counts = {i:number;t:number;s:number;u:number;p:number;unknown:number};
export type Domain = {id:In<typeof FAMILY_DOMAIN_IDS>;rate:number|null;level:Level|null;observed:number;n:number;i:number};
export type Cell = {status:In<typeof cells>;i:number;t:number;s:number;previousStable:boolean};
export type Skill = {kind:SkillKind;cells:Cell[]};
export type Finding = {kind:SkillKind;level:Level};
export type Milestone = {day:string;kind:In<typeof milestones>;skill?:SkillKind;level?:Level};
export type Day = {day:string;status:In<typeof dayStates>;counts:Counts|null;plays:number|null;practice:number|null;criteriaChanged:boolean};
export type World = {tour:In<typeof tourIds>;stops:In<typeof worldStates>[]};
export type View = {
  period:7|14;lane:In<typeof lanes>;status:In<typeof viewStates>;totals:Counts;
  plays:number|null;practice:number|null;focus:SkillKind;domains:Domain[];skills:Skill[];days:Day[];
  strengths:Finding[];support:Finding[];milestones:Milestone[];
};
type SkillTotals = {kind:SkillKind;i:number;t:number;s:number;u:number;p:number};
/** Overlapping counters, never additive. Older devices may have no dated
 * history at all. These sums cannot provide dates or new mastery evidence. */
export type Cumulative = {
  plays:number|null;
  engine:SkillTotals[];
  history:(SkillTotals & {level:0|Level;lane:View['lane']})[];
};
export type Snapshot = {version:1;asOf:string;views:View[];worlds:World[];boardToday:number|null;cumulative?:Cumulative};

export const FAMILY_SNAPSHOT_MAX_BYTES = 128 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RESULTS = 100000;
const countKeys = ['i','t','s','u','p','unknown'] as const;
function record(value:unknown, names:readonly string[], optional:readonly string[]=[]):value is Row {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false;
  const proto=Object.getPrototypeOf(value);
  if (proto!==null && proto!==Object.prototype) return false;
  const actual=Object.keys(value);
  return names.every(k=>Object.hasOwn(value,k)) && actual.every(k=>names.includes(k)||optional.includes(k));
}
function choice<T extends readonly string[]>(list:T,x:unknown):x is T[number] {
  return typeof x==='string' && list.includes(x);
}
function integer(v:unknown,max=MAX_RESULTS):v is number {
  return typeof v==='number' && Number.isSafeInteger(v) && v>=0 && v<=max;
}
function nullableInteger(v:unknown):v is number|null { return v===null || integer(v); }
function level(v:unknown):v is Level { return integer(v,4) && v>0; }
function fractional(v:unknown):v is number { return typeof v==='number' && Number.isFinite(v) && v>=0 && v<=1; }
function dayNumber(v:unknown):number|null {
  if (typeof v!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const n=Date.parse(v+'T00:00:00.000Z');
  if (!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==v) return null;
  const y=Number(v.slice(0,4));
  return y>=2020 && y<=2200?n/DAY_MS:null;
}
function counts(v:unknown):v is Counts {
  if (!record(v,countKeys)) return false;
  const {i,t,s,u,p,unknown}=v;
  return integer(i)&&integer(t)&&integer(s)&&integer(u)&&integer(p)&&integer(unknown)&&unknown<=i+t+s+u+p;
}
function cell(v:unknown):v is Cell {
  if (!record(v,['status','i','t','s','previousStable'])) return false;
  if (!choice(cells,v.status)||!integer(v.i)||!integer(v.t)||!integer(v.s)||typeof v.previousStable!=='boolean') return false;
  return !['unseen','na'].includes(v.status)||v.i+v.t+v.s===0;
}
function skill(v:unknown,k:SkillKind):v is Skill {
  return record(v,['kind','cells']) && v.kind===k && Array.isArray(v.cells)
    && v.cells.length===4 && v.cells.every(cell);
}
function domain(v:unknown,id:Domain['id']):v is Domain {
  if (!record(v,['id','rate','level','observed','n','i'])||v.id!==id||
      !integer(v.observed,FAMILY_SKILL_IDS.length)||!integer(v.n)||!integer(v.i)||v.i>v.n||
      (v.level!==null&&!level(v.level))) return false;
  return v.observed===0?v.rate===null&&v.level===null&&v.n===0&&v.i===0:
    fractional(v.rate)&&v.n>=v.observed*5;
}
function day(v:unknown,expected:number):v is Day {
  if (!record(v,['day','status','counts','plays','practice','criteriaChanged']) ||
      dayNumber(v.day)!==expected||!choice(dayStates,v.status)||
      !nullableInteger(v.plays)||!nullableInteger(v.practice)||typeof v.criteriaChanged!=='boolean') return false;
  return v.status==='covered'?(v.counts===null||counts(v.counts)):v.counts===null;
}
function finding(v:unknown):v is Finding {
  return record(v,['kind','level'])&&choice(FAMILY_SKILL_IDS,v.kind)&&level(v.level);
}
function milestone(v:unknown,from:number,to:number):v is Milestone {
  if (!record(v,['day','kind'],['skill','level'])||!choice(milestones,v.kind)) return false;
  const n=dayNumber(v.day);
  if (n===null||n<from||n>to) return false;
  return v.kind==='world'||v.kind==='gate'?
    !Object.hasOwn(v,'skill')&&!Object.hasOwn(v,'level'):choice(FAMILY_SKILL_IDS,v.skill)&&level(v.level);
}
function view(value:unknown,asOf:number):value is View {
  if (!record(value,['period','lane','status','totals','plays','practice','focus','domains','skills','days','strengths','support','milestones'])) return false;
  const {period,lane,status,totals,plays,practice,focus,domains,skills,days,strengths,support,milestones:events}=value;
  if ((period!==7&&period!==14)||!choice(lanes,lane)||!choice(viewStates,status)||!counts(totals)||
      !nullableInteger(plays)||!nullableInteger(practice)||!choice(FAMILY_SKILL_IDS,focus)) return false;
  const start=asOf-period+1;
  return Array.isArray(domains)&&domains.length===FAMILY_DOMAIN_IDS.length&&FAMILY_DOMAIN_IDS.every((id,j)=>domain(domains[j],id))&&
    Array.isArray(skills)&&skills.length===FAMILY_SKILL_IDS.length&&FAMILY_SKILL_IDS.every((k,j)=>skill(skills[j],k))&&
    Array.isArray(days)&&days.length===period&&Array.from({length:period},(_,j)=>j).every(j=>day(days[j],start+j))&&
    Array.isArray(strengths)&&strengths.length<=3&&strengths.every(finding)&&
    Array.isArray(support)&&support.length<=3&&support.every(finding)&&
    (lane==='auto'||strengths.length+support.length===0)&&
    Array.isArray(events)&&events.length<=12&&events.every(m=>milestone(m,start,asOf));
}
function world(v:unknown,index:number):v is World {
  if (!record(v,['tour','stops'])||!choice(tourIds,v.tour)||v.tour!==tourIds[index]) return false;
  const {stops}=v;
  return Array.isArray(stops)&&stops.length===11&&Array.from({length:11},(_,j)=>j).every(j=>choice(worldStates,stops[j]));
}

function cumulative(v:unknown):v is Cumulative {
  if (!record(v,['plays','engine','history']) ||
      !(v.plays===null || integer(v.plays,Number.MAX_SAFE_INTEGER))) return false;
  const fields=['i','t','s','u','p'];
  for (const key of ['engine','history'] as const) {
    const rows=v[key], dated=key==='history';
    const allowed=dated?['kind','level','lane',...fields]:['kind',...fields];
    const seen=new Set<string>();
    if (!Array.isArray(rows)||rows.length>FAMILY_SKILL_IDS.length*(dated?lanes.length*5:1)) return false;
    for (const row of rows) {
      if (!record(row,allowed)||!choice(FAMILY_SKILL_IDS,row.kind)||
          (dated&&(!integer(row.level,4)||!choice(lanes,row.lane)))||
          !fields.every(k=>integer(row[k],dated?999999*16:99999))||!fields.some(k=>row[k]!==0)) return false;
      const id=dated?[row.kind,row.lane,row.level].join(':'):row.kind;
      if (seen.has(id)) return false;
      seen.add(id);
    }
  }
  return true;
}

/** Validate allowed keys at every level; reject malformed schema without
 * storing or logging the body. Caller also enforces raw byte size before JSON. */
export function isSnapshot(value:unknown):value is Snapshot {
  if (!record(value,['version','asOf','views','worlds','boardToday'],['cumulative'])||
      (Object.hasOwn(value,'cumulative')&&!cumulative(value.cumulative))||
      value.version!==1||!nullableInteger(value.boardToday)) return false;
  const asOf=dayNumber(value.asOf);
  const {views,worlds,boardToday}=value;
  if (asOf===null||!Array.isArray(views)||views.length!==6||
      !Array.isArray(worlds)||worlds.length>2||
      !Array.from({length:worlds.length},(_,j)=>j).every(j=>world(worlds[j],j))) return false;
  const keys=new Set<string>();
  for (const candidate of views) {
    if (!view(candidate,asOf)) return false;
    keys.add(candidate.period+':'+candidate.lane);
    const today=candidate.days[candidate.days.length-1].plays;
    if (boardToday!==null&&today!==null&&boardToday>today) return false;
  }
  return keys.size===6;
}
