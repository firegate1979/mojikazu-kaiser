// Parent-view projection for いおくんのパンやさん. Pure transport schema: keep the
// PWA copy (iokun-panyasan/src/cloud/ioView.ts) structurally identical.
// Numbers, fixed word IDs and dates only. Never photos, nicknames or audio.
export const IO_VIEW_MAX_BYTES = 16 * 1024;
export const IO_WORD_IDS = [
  'w_dog','w_cat','w_elephant','w_rabbit','w_cow','w_pig','w_frog','w_chick',
  'w_car','w_train','w_bus','w_plane','w_ship','w_bike','w_firetruck','w_heli',
  'w_apple','w_banana','w_bread','w_grape','w_strawberry','w_riceball','w_milk','w_egg',
  'w_red','w_blue','w_yellow','w_green','w_white','w_black','w_pink','w_orange',
  'w_happy','w_sad','w_angry','w_surprised','w_sleepy','w_yummy','w_hurt','w_shy',
] as const;
export type IoDay = {day:string; sessions:number; word:number; feed:number; peek:number; words:number; asleep:boolean};
export type IoView = {
  version:1; asOf:string; opened:number;
  words:Record<string,number>;
  feed:{'1':number;'2':number;'3':number;'4':number};
  levels:{word:number;feed:number;peek:number};
  kinds:{word:number;feed:number;peek:number};
  days:IoDay[];
};
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown,max=1e7):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max;
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const exact=(v:Record<string,unknown>,names:string[])=>Object.keys(v).length===names.length&&names.every(n=>Object.hasOwn(v,n));
const ids=new Set<string>(IO_WORD_IDS);
export function isIoView(v:unknown):v is IoView {
  if(!rec(v)||!exact(v,['version','asOf','opened','words','feed','levels','kinds','days'])||v.version!==1||!day(v.asOf)||!int(v.opened,99999))return false;
  if(!rec(v.words)||!Object.entries(v.words).every(([k,n])=>ids.has(k)&&int(n)))return false;
  if(!rec(v.feed)||!exact(v.feed,['1','2','3','4'])||!Object.values(v.feed).every(n=>int(n)))return false;
  if(!rec(v.levels)||!exact(v.levels,['word','feed','peek'])||!Object.values(v.levels).every(n=>int(n,4)))return false;
  if(!rec(v.kinds)||!exact(v.kinds,['word','feed','peek'])||!Object.values(v.kinds).every(n=>int(n)))return false;
  if(!Array.isArray(v.days)||v.days.length>14)return false;
  let prev='';
  for(const d of v.days){
    if(!rec(d)||!exact(d,['day','sessions','word','feed','peek','words','asleep'])||!day(d.day)||d.day<=prev||d.day>v.asOf||
      !['sessions','word','feed','peek'].every(k=>int(d[k]))||!int(d.words,40)||typeof d.asleep!=='boolean')return false;
    prev=d.day;
  }
  return new TextEncoder().encode(JSON.stringify(v)).byteLength<=IO_VIEW_MAX_BYTES;
}
