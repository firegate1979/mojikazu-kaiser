import type { Group } from 'three';
import type { BoardState, Branch } from '../../game/sugoroku';
import { BOARD_V3_END, BOARD_V3_GATES, BOARD_V3_GOAL, type BoardGateId } from '../../game/sugoroku-v3';
import { Paint, type Point } from '../RailArt';
import type { RailScene } from '../RailScene';

/**
 * The geometry's authored knots and the saved board positions are separate
 * coordinates. Mark the actual switch, join, fog, bore and terminus; subdivide
 * the distance BETWEEN them, not the spline parameter or a bounding box.
 */
const distanceKnots = [[0,0],[13,5],[14,6],[15,7],[16,8],[18,9],[28,14],[30,15],[32,16],[37,18]] as const;
// The express line has six more logical stops, but its track and scenic
// landmarks remain the exact same authored world-space objects. The switch,
// bore and six stopping marks must still coincide with actual rail geometry.
const expressKnots = [[0,0],[2,1],[8,3],[13,5],[14,6],[15,7],[16,8],[18,9],[20,10],
  [26,12],[32,14],[BOARD_V3_GOAL,16],[BOARD_V3_END,18]] as const;
export const forkAt = (v: BoardState['v']) => v === 1 ? 5 : 13;
export const railPlatformAt = (v: BoardState['v']) => v === 1 ? 18 : v === 2 ? 32 : BOARD_V3_GOAL;
export const railEndAt = (v: BoardState['v']) => railPlatformAt(v)+(v===1 ? 0 : 5);
export const boreStartsAt = (v: BoardState['v']) => v === 1 ? 14 : v === 2 ? 28 : 32;
export const inRailBore = (v: BoardState['v'], pos:number) => pos>=boreStartsAt(v) &&
  pos<(v===1 ? 16 : railPlatformAt(v));

// Any theme can come up at any gate, so no name may promise one.
const gateLooks = {
  power: {icon:'💡', label:'ひかりの えき', color:0x87ddff},
  switch:{icon:'🔀', label:'わかれみちの えき', color:0xf5a5ff},
  maze:  {icon:'🌲', label:'もりの えき', color:0x8de2b2},
  middle:{icon:'⚡', label:'なかボス', color:0xff9891},
  rescue:{icon:'▤', label:'しゃこ', color:0xffd675},
  outfit:{icon:'🔧', label:'せいびの えき', color:0xafd0ff},
  final: {icon:'🏁', label:'しゅうてん', color:0xffd675},
} as const;
export const railGates = BOARD_V3_GATES.map(g=>({...g,...gateLooks[g.id]}));
export type RailGateVisual = typeof railGates[number];
const gatesByPos = new Map<number,RailGateVisual>(railGates.map(g=>[g.pos,g]));
const gatesById = new Map<BoardGateId,RailGateVisual>(railGates.map(g=>[g.id,g]));
export const railGateAt = (v:BoardState['v'], n:number) => v===3 ? gatesByPos.get(n) : undefined;
export const railGateById = (id:BoardGateId) => gatesById.get(id);
export const gateInk = (gate:RailGateVisual) => '#' + gate.color.toString(16).padStart(6,'0');

export const stationIcon = (n: number, branch: Branch | null, v:BoardState['v']=2): string | undefined => {
  const gate=railGateAt(v,n);
  if(gate) return gate.icon;
  if(v===3) return n===0 ? '🚉' : n===13 ? '🔀' : n===15 ? branch==='thrill' ? '◆' : '★' : undefined;
  switch (n) {
    case 0: return '🚉';
    case 6: return '⚡';
    case 8: return '⑂';
    case 13: return '🔀';
    case 14: case 15: return branch === 'thrill' ? '◆' : '★';
    case 16: return '⚡';
    case 18: return '☁';
    case 24: return '🎁';
    case 32: return '🚉';
  }
};

// Convert between a real distance and a fractional index in a monotone table.
// Both tables use the track builder's own centre-line arc lengths.
function sample(table:number[],index:number) {
  const p=Math.max(0,Math.min(index,table.length-1));
  const i=Math.min(Math.floor(p),table.length-2);
  return table[i]+(table[i+1]-table[i])*(p-i);
}
function indexAt(table:number[],distance:number) {
  let lo=0, hi=table.length-1;
  if(distance<=0) return 0;
  if(distance>=table[hi]) return hi;
  while(hi-lo>1) {
    const mid=(lo+hi)>>1;
    if(table[mid]<=distance) lo=mid;
    else hi=mid;
  }
  return lo+(distance-table[lo])/(table[lo+1]-table[lo]);
}

export function boardRail(scene:RailScene, version:BoardState['v']) {
  const {route}=scene;
  const old=Array.from({length:19},(_,i)=>route.distance(i));
  const inner=Array.from({length:19},(_,i)=>route.distance(i,'thrill'));
  const distances=[0];
  const breakpoints=version===3 ? expressKnots : distanceKnots;
  for (let i=1;i<breakpoints.length;i++) {
    const [start,a]=breakpoints[i-1], [end,b]=breakpoints[i];
    for(let j=start+1;j<=end;j++)
      distances.push(j===end ? old[b] : old[a]+(old[b]-old[a])*(j-start)/(end-start));
  }
  // The two fork-only stops coincide with each branch's own authored knots.
  // The same fractional index therefore works on both switch lengths, even
  // when a reservation first appears after crossing square eight.
  const native = (pos:number) => version===1 ? pos : indexAt(old,sample(distances,pos));
  const logical = (knot:number) => version===1 ? knot : indexAt(distances,sample(old,knot));
  const point = (t:number,branch:Branch|null=null) => route.point(native(t),branch);
  const tangent = (t:number,branch:Branch|null=null) => route.tangent(native(t),branch);
  const pose = (t:number,branch:Branch|null=null,wheelbase?:number) => route.pose(native(t),branch,wheelbase);
  function enemyKnot(pos:number,branch:Branch|null) {
    // Keep the opponent on this rail and on this grade. At the buffer end it
    // approaches from behind instead of floating beyond the end of the mesh.
    const lengths=branch==='thrill' ? inner : old;
    const d=route.distance(native(pos),branch);
    const back=version===3 ? pos>=41 || pos>=30 && pos<=33 : pos>=35 || pos>=26 && pos<=29;
    return indexAt(lengths,d+(back ? -3.8 : 3.8));
  }
  function enemy(pos:number,branch:Branch|null) {
    if (version===1) return scene.enemy?.(pos,branch) ??
      point(pos,branch).addScaledVector(tangent(pos,branch).setY(0).normalize(),pos===14 ? -3.65 : pos===4 ? -2.65 : 3.65);
    return route.point(enemyKnot(pos,branch),branch);
  }
  function build(root:Group) {
    route.build(root);
    if(version!==1) platform(root,point,tangent,railPlatformAt(version));
    if(version===3) buildGates(root,point,tangent);
  }
  const landmarks = (pos:number) => scene.landmarks?.(native(pos)) ?? [];
  return {native,logical,point,tangent,pose,enemy,enemyKnot,build,landmarks};
}

// Lift the removable tunnel shell only on an actual stop in the bore. A
// normal through train stays depth-occluded, even during each landing hold.
export const cutaway = (state:BoardState,paused:boolean) =>
  state.v!==1 && inRailBore(state.v,state.pos) && (state.phase!=='moving' || paused);

/** Six gold stopping marks from the finish line to the buffer. Stay outside
 * the car clearance and use the rail tangent even on the last snowy grade. */
function platform(root:Group, point:RailScene['route']['point'], tangent:RailScene['route']['tangent'], entrance:number) {
  const art=new Paint(), gold=0xffc845, cream=0xfff4cf, ink=0x273951;
  for(let n=entrance;n<=entrance+5;n++) {
    const center=point(n), d=tangent(n), dir=Math.atan2(d.z,d.x);
    const at=(side:number,h:number,along=0):Point=>[
      center.x-d.z*side+d.x*along,center.y+h+d.y*along,center.z+d.x*side+d.z*along,
    ];
    for(const side of [-1,1]) {
      art.box(...at(side*.91,-.109),.59,.08,.35,ink,dir);
      art.box(...at(side*.91,-.025),.46,.03,.25,gold,dir);
    }
    if(n!==entrance) continue;
    const sign = d.x>0 ? -1 : 1;
    const edge=sign*1.55;
    art.box(...at(edge,-.46),.52,.50,.47,ink,dir);
    art.beam(at(edge,-.31),at(edge,2.18),.10,.10,cream);
    art.drum(...at(edge,2.17),.105,.105,.14,gold);
    // Station nameboard, not a finish flag: 32 is the platform entrance.
    art.box(...at(edge,1.31),1.8,.79,.14,0x215589,dir);
    art.box(...at(edge,1.47),1.76,.12,.16,cream,dir);
    art.box(...at(edge,1.78),1.25,.11,.16,gold,dir);
  }
  art.attach(root,'six-stop-finish-platform');
}

/** Batched signal posts, offset from the train's rolling envelope.
 * Gate fourteen is marked on both physical lanes; the terminal already
 * has its own station board and six stopping marks. */
function buildGates(root:Group, point:RailScene['route']['point'], tangent:RailScene['route']['tangent']) {
  const art=new Paint(), iron=0x26334b, rim=0xe7eeff;
  railGates.forEach(({pos,color},i)=>{
    if(pos===38) return;
    const lanes:readonly (Branch|null)[]=pos===14 ? ['reward','thrill'] : [null];
    for(const branch of lanes) {
      const center=point(pos,branch), d=tangent(pos,branch);
      const m=Math.hypot(d.x,d.z)||1,x=d.x/m,z=d.z/m;
      const side=branch ? branch==='reward' ? -1 : 1 : i%2 ? 1 : -1;
      const dir=Math.atan2(z,x);
      const base=side*1.7;
      const at=(y:number,a=0):Point=>[center.x-z*base+x*a,center.y+y+d.y*a,center.z+x*base+z*a];
      art.box(...at(-.33),.49,.34,.44,iron,dir);
      art.beam(at(-.22),at(1.82),.11,.11,rim);
      art.box(...at(1.44),1.08,.64,.22,iron,dir);
      art.box(...at(1.50),.91,.29,.235,color,dir);
      art.box(...at(1.31),.57,.064,.241,rim,dir);
      art.drum(...at(1.86),.11,.13,.15,color);
    }
  });
  art.attach(root,'express-gate-signals');
}
