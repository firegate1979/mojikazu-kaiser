import type { Vector3 } from 'three';
import { fitBadge, oceanCamera, overlaps, type MarkerBox, type ScreenPoint } from '../RailOceanCamera';

/** Reserve the die's corner before the first number appears. The projection
 * expands into the reserved strip rather than translating any scenery or icon.
 * Orthographic scale remains identical on the two axes. */
export function frameRail(view:ReturnType<typeof oceanCamera>, points:Vector3[],
  w:number, h:number, side:boolean, snap:boolean, dt:number, reserve:number, duel:boolean) {
  const edge=Math.max(38,Math.min(w*.2,h*.22,108));
  const top=h>w ? reserve*Math.min(h*.44,edge*1.48+52) : 0;
  const right=h>w ? 0 : reserve*Math.min(w*.45,Math.max(120,edge*1.5+18));
  view.frame(points,w-right,h-top,side,snap,dt);
  const {camera}=view;
  if(top || right) {
    camera.right+=(camera.right-camera.left)*right/(w-right);
    camera.top+=(camera.top-camera.bottom)*top/(h-top);
    camera.updateProjectionMatrix();
  } else if(duel) {
    // A battle may have only a short strip above the puzzle. Fit the two
    // silhouettes instead of the normal five upcoming stations. Retain
    // lateral clearance for the outboard wings and tail on portrait panels.
    // 3.8u separation plus 3.3u clearance at either end for a six-link tail.
    let factor=Math.max(.47,10.4/(camera.right-camera.left));
    const p=points[0].clone();
    for(const point of points) {
      p.copy(point).project(camera);
      factor=Math.max(factor,Math.abs(p.x)/.60,Math.abs(p.y)/.68);
    }
    if(factor===1) return;
    camera.left*=factor;camera.right*=factor;
    camera.top*=factor;camera.bottom*=factor;
    camera.updateProjectionMatrix();
  }
}

/** Leave every origin exactly on the projected rail. When a tight curve or a
 * tiny screen exhausts the eight preferred bearings, find the nearest free
 * badge site. Decorative station dots may disappear, a counted die may not. */
export function fitRing(xy:ScreenPoint,normal:ScreenPoint,w:number,h:number,blocks:MarkerBox[]) {
  const placed=fitBadge(xy,normal,16,w,h,blocks);
  if(placed) return placed;
  let result:ScreenPoint|undefined, best=Infinity;
  for(let y=19;y<=h-19;y+=7) for(let x=19;x<=w-19;x+=7) {
    const d=(x-xy[0])**2+(y-xy[1])**2;
    if(d>=best) continue;
    const box:MarkerBox=[x-18,y-18,x+18,y+18];
    if(blocks.some(b=>overlaps(b,box))) continue;
    best=d;result=[x,y];
  }
  if(result) {
    const [x,y]=result;
    blocks.push([x-18,y-18,x+18,y+18]);
  }
  return result;
}

// Keep the two route flags in the same reading order as the choice buttons.
// Only the label may slide sideways; the leader still begins on its own lane.
export function fitFlag(xy:ScreenPoint,first:boolean,mid:number,wide:boolean,w:number,h:number,
  blocks:MarkerBox[]) {
  const axis=wide ? 1 : 0;
  const safeMid=Math.max(40,Math.min((wide ? h : w)-40,mid));
  const offset=first ? Math.min(xy[axis],safeMid-19) : Math.max(xy[axis],safeMid+19);
  const seed:ScreenPoint=wide ? [xy[0],offset] : [offset,xy[1]];
  return fitBadge(seed,wide ? [1,0] : [0,-1],15,w,h,blocks,wide ? 'y' : 'x');
}
