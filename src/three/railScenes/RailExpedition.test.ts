import { Group, Raycaster, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { boardEnd, boardGoal, newBoard } from '../../game/sugoroku';
import { disposeTree } from '../geometry';
import { oceanCamera, overlaps, type MarkerBox, type ScreenPoint } from '../RailOceanCamera';
import { railScenes } from './index';
import { boardRail, inRailBore, railGates } from './RailMap';
import { fitFlag, fitRing, frameRail } from './RailView';

const layouts = [
  [366,500,false],[352,368,false],[352,254,false],[290,175,false],
  [640,197,true],[488,200,true],[625,162,true],[780,580,true],
] as const;
const lanes = ['reward','thrill'] as const;
const up = new Vector3(0,1,0);
const wheelbase = 4.2*.54;

test('全5景に44の実座標、分岐、駅標、終点43の台車の下までレールがある', () => {
  const state = newBoard(3);
  expect([boardGoal(state),boardEnd(state)]).toEqual([38,43]);
  expect(railGates.map(g=>g.pos)).toEqual([2,8,14,20,26,32,38]);
  expect(inRailBore(3,31)).toBe(false);
  expect(inRailBore(3,32)).toBe(true);
  expect(inRailBore(3,38)).toBe(false);
  for (const scene of railScenes) {
    const route = boardRail(scene,3);
    for (let p=0;p<=43;p++) {
      expect(route.logical(route.native(p))).toBeCloseTo(p,8);
      expect(route.point(p,lanes[0]).distanceTo(route.point(p,lanes[1]))>.1).toBe(p===14 || p===15);
      for (const lane of lanes) {
        if (p>0) expect(route.point(p,lane).distanceTo(route.point(p-1,lane))).toBeGreaterThan(1.55);
        for (const fraction of [0,.25,.5,.75]) {
          const t=p+fraction;
          if(t>43) continue;
          const bogies=route.pose(t,lane,wheelbase);
          if (Math.abs(bogies.front.distanceTo(bogies.back)-wheelbase)>.05 ||
            bogies.position.distanceTo(route.point(t,lane))>.001)
            throw Error(`${scene.title} ${lane} #${t}`);
        }
      }
    }
    const track=new Group(), ray=new Raycaster(), down=up.clone().negate();
    try {
      route.build(track);
      track.updateMatrixWorld(true);
      expect(track.getObjectByName('express-gate-signals')).toBeTruthy();
      expect(track.getObjectByName('six-stop-finish-platform')).toBeTruthy();
      const steel=track.getObjectByName('rail-steel') ?? track.getObjectByName('ocean-rails')!;
      for(let n=38;n<=44;n++) {
        const point=n===44 ? route.pose(43,null,wheelbase).front : route.point(n);
        const side=up.clone().cross(route.tangent(Math.min(43,n))).normalize();
        for(const sign of [-1,1]) {
          ray.set(point.clone().add(up).addScaledVector(side,scene.route.gauge*.5*sign),down);
          expect(ray.intersectObject(steel)[0]?.distance).toBeCloseTo(1,1);
        }
      }
    } finally { disposeTree(track); }
  }
},30000);

test('全5景×8枠で11,280個の6歩目印と480個の分岐旗が相互に重ならない', () => {
  let rings=0, flags=0;
  for(const scene of railScenes) for(const [w,h,wide] of layouts) {
    const r=boardRail(scene,3), view=oceanCamera();
    const project=(p:Vector3):ScreenPoint=>{
      const q=p.clone().project(view.camera);
      return [(q.x*.5+.5)*w,(.5-q.y*.5)*h];
    };
    for(let start=0;start<38;start++) for(const lane of start>=8 && start<=16 ? lanes : ['reward'] as const) {
      const pos=r.point(start,lane), top=pos.clone().addScaledVector(up,1.4);
      const points=[pos,top,r.point(Math.max(0,start-.85),lane),...r.landmarks(start)];
      if(start===0) points.push(r.point(r.logical(3.5),lane));
      for(let n=start;n<=start+6;n+=.5) points.push(r.point(n,lane));
      frameRail(view,points,w,h,wide,true,0,1,false);
      const [cx,cy]=project(pos), [,ty]=project(top);
      const edge=Math.max(38,Math.min(w*.2,h*.22,108));
      const boxes:MarkerBox[]=[
        [w-10-edge*1.5,0,w,12+edge*1.52],[w-116,edge*1.48,w,edge*1.48+46],
        [cx-13,ty-8,cx+13,cy+9],
      ];
      for(let n=Math.max(0,start-1);n<=start+6;n++) {
        const [x,y]=project(r.point(n,lane)), a=n>start ? 8 : 4;
        boxes.push([x-a,y-a,x+a,y+a]);
      }
      for(let n=start+1;n<=start+6;n++) {
        const p=r.point(n,lane),xy=project(p),[x,y]=xy,[u,v]=project(p.add(r.tangent(n,lane)));
        const f=(n%2 ? 1 : -1)/Math.hypot(u-x,v-y);
        const badge=fitRing(xy,[(y-v)*f,(u-x)*f],w,h,boxes);
        if(!badge || x<9 || y<9 || x>w-9 || y>h-9 ||
          boxes.slice(0,-1).some(b=>overlaps(b,boxes.at(-1)!)))
          throw Error(`${scene.title} ${w}×${h} ${lane} #${start}→${n}`);
        rings++;
      }
    }
    for(let pos=8;pos<=13;pos++) {
      const car=r.point(pos),points=[car,car.clone().addScaledVector(up,1.4)];
      for(const branch of lanes) for(let k=13;k<=16;k+=.5) points.push(r.point(k,branch));
      frameRail(view,points,w,h,wide,true,0,0,false);
      const [x,y]=project(car),[,top]=project(car.clone().addScaledVector(up,1.3));
      const boxes:MarkerBox[]=[[x-13,top-8,x+13,y+9]];
      const anchors=lanes.map(b=>project(r.point(14.65,b))), both=[...anchors];
      for(let n=pos-1;n<=pos+5;n++) if(n!==14 && n!==15) both.push(project(r.point(n)));
      for(const [sx,sy] of both) if(sx>=9 && sy>=9 && sx<=w-9 && sy<=h-9) boxes.push([sx-4,sy-4,sx+4,sy+4]);
      const axis=wide ? 1 : 0, first=anchors[0][axis]<=anchors[1][axis] ? 0 : 1;
      const middle=(anchors[0][axis]+anchors[1][axis])*.5;
      const positions=anchors.map((p,i)=>{
        const hit=fitFlag(p,i===first,middle,wide,w,h,boxes);
        if(!hit || boxes.slice(0,-1).some(box=>overlaps(box,boxes.at(-1)!)))
          throw Error(`${scene.title} の分岐旗 ${w}×${h} #${pos}`);
        flags++;
        return hit;
      });
      expect(positions[first][axis]).toBeLessThan(positions[1-first][axis]);
    }
  }
  expect({rings,flags}).toEqual({rings:11280,flags:480});
},30000);

test('中ボスの立体変形後も最小対戦枠に両者のシルエットが収まる', () => {
  for(const scene of railScenes) for(const lane of lanes) {
    const r=boardRail(scene,3), view=oceanCamera();
    for(let n=20;n<=25;n++) {
      const a=r.point(n,lane), b=r.enemy(n,lane), toward=b.clone().sub(a);
      const side=Math.abs(.848*toward.x+.53*toward.z)>Math.abs(.60*toward.x-.80*toward.z);
      const width=new Vector3(toward.z,0,-toward.x).normalize();
      const corners=[a,a.clone().addScaledVector(up,3.85),b,b.clone().addScaledVector(up,3.2),
        ...[-1,1].map(s=>a.clone().addScaledVector(width,2.2*s).addScaledVector(up,2.4))];
      for(const [w,h] of [[249,253],[352,106],[215,158]]) {
        frameRail(view,corners,w,h,side,true,0,0,true);
        for(const corner of corners) {
          const p=corner.clone().project(view.camera);
          expect(Math.abs(p.x)).toBeLessThanOrEqual(.66);
          expect(Math.abs(p.y)).toBeLessThanOrEqual(.69);
        }
      }
    }
  }
});
