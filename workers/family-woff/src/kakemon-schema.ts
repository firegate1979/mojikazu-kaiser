// Pure transport schema. Keep the worker copy identical. Never serialize a Save or question.
export const SNAPSHOT_MAX_BYTES = 24 * 1024;
export const OPS = ['add','sub','mul','div'] as const;
export type Op = typeof OPS[number];
export type Finding = {id:string; independent:number; observed:number};
export type Daily = {day:string; independent:number|null; supported:number|null; observed:number|null};
export type Snapshot = {
  version:1; asOf:string; currentDan:number;
  islands:{dan:number;unlocked:boolean;cleared:boolean}[];
  heatmap:{dan:number;factor:number;level:number;firstTry:number;observed:number}[];
  ops:{op:Op;level:number;strengths:Finding[];gaps:Finding[]}[];
  days:Daily[];
};
const record = (v:unknown):v is Record<string,unknown> => typeof v === 'object' && !!v && !Array.isArray(v);
const keys = (v:unknown, names:string):v is Record<string,unknown> =>
  record(v) && Object.keys(v).sort().join(' ') === names.split(' ').sort().join(' ');
const int = (v:unknown,max=1e9,min=0):v is number =>
  typeof v==='number' && Number.isSafeInteger(v) && v>=min && v<=max;
function dayNumber(v:unknown) {
  if (typeof v!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return NaN;
  const t=Date.parse(v+'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===v ? t/86400000 : NaN;
}
export function isFormula(id:unknown,op:Op):id is string {
  if (typeof id!=='string' || id.length>7) return false;
  const m=/^([1-9][0-9]{0,2})([+*/-])([1-9][0-9]?)$/.exec(id);
  if (!m) return false;
  const a=Number(m[1]),b=Number(m[3]);
  switch(op) {
    case 'add':return m[2]==='+' && a+b<=199;
    case 'sub':return m[2]==='-' && a<=199 && a>b;
    case 'mul':return m[2]==='*' && a<=19 && b<=9;
    case 'div':return m[2]==='/' && b<=10 && a%b===0 && a/b<=9;
  }
}
function rankings(v:unknown, op:Op, strong:boolean):v is Finding[] {
  if (!Array.isArray(v) || v.length>3) return false;
  const ids=new Set<string>();
  return v.every(f=>{
    if (!keys(f,'id independent observed') || !isFormula(f.id,op) ||
        ids.has(f.id) || !int(f.observed,1e9,3) || !int(f.independent,f.observed) ||
        (strong ? 2*f.independent <= f.observed : 2*f.independent >= f.observed)) return false;
    ids.add(f.id); return true;
  });
}
export function isSnapshot(v:unknown):v is Snapshot {
  if (!keys(v,'version asOf currentDan islands heatmap ops days') || v.version!==1 || !int(v.currentDan,19,1)) return false;
  const end=dayNumber(v.asOf);
  if (!Number.isFinite(end) || !Array.isArray(v.islands) || v.islands.length!==19 ||
      !Array.isArray(v.heatmap) || v.heatmap.length!==171 || !Array.isArray(v.ops) || v.ops.length!==4 ||
      !Array.isArray(v.days) || v.days.length!==14) return false;
  return v.islands.every((s,i)=>keys(s,'dan unlocked cleared') && s.dan===i+1 &&
    typeof s.unlocked==='boolean' && typeof s.cleared==='boolean' && (!s.cleared || s.unlocked)) &&
    v.heatmap.every((h,i)=>keys(h,'dan factor level firstTry observed') && h.dan===1+Math.floor(i/9) &&
      h.factor===1+i%9 && int(h.level,2) && int(h.observed) && int(h.firstTry,h.observed)) &&
    v.ops.every((o,i)=>keys(o,'op level strengths gaps') && o.op===OPS[i] && int(o.level,i<2?5:3) &&
      rankings(o.strengths,OPS[i],true) && rankings(o.gaps,OPS[i],false) &&
      o.gaps.every(g=>!(o.strengths as Finding[]).some(s=>s.id===g.id))) &&
    v.days.every((d,i)=>keys(d,'day independent supported observed') && dayNumber(d.day)===end+i-13 &&
      ((d.observed===null && d.independent===null && d.supported===null) ||
       (int(d.observed,1e9,1) && int(d.independent,d.observed) && int(d.supported,d.observed) &&
        d.independent+d.supported===d.observed)));
}
