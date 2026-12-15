import type { Group } from 'three';
import type { BoardState, Branch } from '../../game/sugoroku';
import { Paint, type Point } from '../RailArt';
import type { RailScene } from '../RailScene';

/**
 * The geometry's authored knots and the saved board positions are separate
 * coordinates. Mark the actual switch, join, fog, bore and terminus; subdivide
 * the distance BETWEEN them, not the spline parameter or a bounding box.
 */
const breakpoints = [[0,0],[13,5],[14,6],[15,7],[16,8],[18,9],[28,14],[30,15],[32,16],[37,18]] as const;
export const forkAt = (v: 1 | 2) => v === 1 ? 5 : 13;
export const stationIcon = (n: number, branch: Branch | null): string | undefined => {
  switch (n) {
    case 0: return '🚉';
    case 6: return '⚡';
    case 8: return '⑂';
    case 13: return '🔀';
    case 14: case 15: return branch === 'thrill' ? '◆' : '★';
    case 16: return '👾';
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
    const back=pos>=35 || pos>=26 && pos<=29;
    return indexAt(lengths,d+(back ? -3.8 : 3.8));
  }
  function enemy(pos:number,branch:Branch|null) {
    if (version===1) return scene.enemy?.(pos,branch) ??
      point(pos,branch).addScaledVector(tangent(pos,branch).setY(0).normalize(),pos===14 ? -3.65 : pos===4 ? -2.65 : 3.65);
    return route.point(enemyKnot(pos,branch),branch);
  }
  function build(root:Group) {
    route.build(root);
    if(version===2) platform(root,point,tangent);
  }
  const landmarks = (pos:number) => scene.landmarks?.(native(pos)) ?? [];
  return {native,logical,point,tangent,pose,enemy,enemyKnot,build,landmarks};
}

// Lift the removable tunnel shell only on an actual stop in the bore. A
// normal through train stays depth-occluded, even during each landing hold.
export const cutaway = (state:BoardState,paused:boolean) =>
  state.v===2 && state.pos>=28 && state.pos<32 && (state.phase!=='moving' || paused);

/** Six gold stopping marks from the finish line to the buffer. Stay outside
 * the car clearance and use the rail tangent even on the last snowy grade. */
function platform(root:Group, point:RailScene['route']['point'], tangent:RailScene['route']['tangent']) {
  const art=new Paint(), gold=0xffc845, cream=0xfff4cf, ink=0x273951;
  for(let n=32;n<=37;n++) {
    const center=point(n), d=tangent(n), dir=Math.atan2(d.z,d.x);
    const at=(side:number,h:number,along=0):Point=>[
      center.x-d.z*side+d.x*along,center.y+h+d.y*along,center.z+d.x*side+d.z*along,
    ];
    for(const side of [-1,1]) {
      art.box(...at(side*.91,-.109),.59,.08,.35,ink,dir);
      art.box(...at(side*.91,-.025),.46,.03,.25,gold,dir);
    }
    if(n!==32) continue;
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
