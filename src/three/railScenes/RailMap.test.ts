import { expect, test } from 'vitest';
import { Group, Raycaster, Vector3 } from 'three';
import { boardEnd, boardGoal, newBoard } from '../../game/sugoroku';
import { disposeTree } from '../geometry';
import { oceanCamera, overlaps, type MarkerBox, type ScreenPoint } from '../RailOceanCamera';
import { railScenes } from './index';
import { boardRail, cutaway, stationIcon } from './RailMap';
import { fitFlag, fitRing, frameRail } from './RailView';

const lanes = ['reward','thrill'] as const;
const up=new Vector3(0,1,0);
const wheelbase=4.2*.54;
const layouts = [
  [366,500,false],[352,368,false],[352,254,false],[290,175,false],
  [640,197,true],[488,200,true],[625,162,true],[780,580,true],
] as const;

test('v1の旧駅とv2の対照表。予約では動かず13～16だけ分岐、38地点はすべて別座標',()=>{
  const board=newBoard(2);
  expect([boardGoal(board),boardEnd(board)]).toEqual([32,37]);
  expect(stationIcon(32,null)).not.toBe('🏁');
  for(const scene of railScenes) {
    const old=boardRail(scene,1), r=boardRail(scene,2);
    for(let i=0;i<=18;i++) expect(old.point(i)).toEqual(scene.route.point(i));
    for(const [n,k] of [[0,0],[13,5],[16,8],[18,9],[30,15],[32,16],[37,18]]) {
      expect(r.native(n)).toBeCloseTo(k,8);
      expect(r.logical(k)).toBeCloseTo(n,8);
    }
    for(let i=0;i<=37;i++) {
      expect(r.point(i,'reward').distanceTo(r.point(i,'thrill'))>.1).toBe(i===14 || i===15);
      if(i>0) for(const lane of lanes)
        expect(r.point(i,lane).distanceTo(r.point(i-1,lane))).toBeGreaterThan(1.75);
    }
    for(const lane of lanes) for(let i=0;i<=37*4;i++) {
      const t=i/4;
      const {position,front,back}=r.pose(t,lane,wheelbase);
      if(Math.abs(front.distanceTo(back)-wheelbase)>.05 ||
        position.distanceTo(r.point(t,lane))>.001 || Math.abs(r.logical(r.native(t))-t)>.0001)
        throw Error(`${scene.title} ${lane} #${t}`);
    }
  }
});

for(const scene of railScenes) {
  test(scene.title+'：中間・終端の見通し、切り欠き、37の前台車の下まで実物のレール',()=>{
    const r=boardRail(scene,2), scenery=new Group(), roof=new Group(), track=new Group();
    try {
      scene.scenery(scenery,roof)(0);
      r.build(track);
      for(const g of [scenery,roof,track]) g.updateMatrixWorld(true);
      const steel=track.getObjectByName('rail-steel') ?? track.getObjectByName('ocean-rails')!;
      const ray=new Raycaster(), down=up.clone().negate();
      const {front}=r.pose(37,null,wheelbase);
      expect(front.distanceTo(r.point(37))).toBeGreaterThan(1.1);
      for(let n=32;n<=38;n++) {
        const p=n===38 ? front : r.point(n);
        const side=up.clone().cross(r.tangent(Math.min(37,n))).normalize();
        for(const sign of [-1,1]) {
          ray.set(p.clone().add(up).addScaledVector(side,scene.route.gauge*.5*sign),down);
          expect(ray.intersectObject(steel)[0]?.distance).toBeCloseTo(1,1);
        }
      }
      expect(cutaway({...newBoard(2),pos:30,phase:'moving'},false)).toBe(false);
      expect(cutaway({...newBoard(2),pos:30,phase:'question'},false)).toBe(true);
      for(const wide of [false,true]) {
        const {camera,frame}=oceanCamera();
        frame([r.point(30)],320,180,wide,true,0);
        const eye=camera.getWorldDirection(new Vector3()).negate();
        const covered=(p:Vector3,g:Group) => {
          ray.set(p.clone().addScaledVector(up,.88),eye);
          return ray.intersectObject(g,true).length!==0;
        };
        expect(covered(r.point(30),roof)).toBe(true);
        for(const n of [16,17,18,19,20,21,29,30,31,32,33,34,35,36,37]) {
          const a=r.point(n,'reward'), b=r.enemy(n,'reward');
          expect(r.enemy(n,'thrill').distanceTo(b)).toBeLessThan(.001);
          expect(a.distanceTo(b)).toBeGreaterThan(2.7);
          for(const p of [a,b]) {
            expect(covered(p,scenery)).toBe(false);
            if(n<29||n>=32) expect(covered(p,roof)).toBe(false);
          }
        }
      }
    } finally { for(const g of [scenery,roof,track]) disposeTree(g); }
  },30000);
}

// Count the actual six projected badges under the reserved die overlay,
// including on a short phone where the preferred normals can all be blocked.
test('5景×8寸法：全出発位置と分岐選択に対して6歩の数字をダイスからよける',()=>{
  let count=0;
  for(const scene of railScenes) for(const [w,h,wide] of layouts) {
    const r=boardRail(scene,2), view=oceanCamera();
    const project=(point:Vector3):ScreenPoint=>{
      const q=point.clone().project(view.camera);
      return [(q.x*.5+.5)*w,(.5-q.y*.5)*h];
    };
    for(let start=0;start<32;start++) for(const lane of start>=8 && start<=16 ? lanes : ['reward'] as const) {
      const pos=r.point(start,lane), top=pos.clone().addScaledVector(up,1.4);
      const points=[pos,top,r.point(Math.max(0,start-.85),lane),...r.landmarks(start)];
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
        const p=r.point(n,lane), xy=project(p), [x,y]=xy;
        const [u,v]=project(p.add(r.tangent(n,lane)));
        const f=(n%2 ? 1 : -1)/Math.hypot(u-x,v-y);
        const badge=fitRing(xy,[(y-v)*f,(u-x)*f],w,h,boxes);
        if(!badge || x<9 || y<9 || x>w-9 || y>h-9 ||
          boxes.slice(0,-1).some(b=>overlaps(b,boxes.at(-1)!)))
          throw Error(`${scene.title} ${w}×${h} ${lane} #${start}→${n}`);
        count++;
      }
    }
  }
  expect(count).toBe(9840);
},30000);

test('8〜13のどこで選んでも両路線の旗を見せ、縦の左右・横の上下を逆転させない',()=>{
  let count=0;
  for(const scene of railScenes) for(const [w,h,wide] of layouts) {
    const r=boardRail(scene,2), view=oceanCamera(), axis=wide ? 1 : 0;
    const project=(p:Vector3):ScreenPoint=>{
      const q=p.clone().project(view.camera);
      return [(q.x*.5+.5)*w,(.5-q.y*.5)*h];
    };
    for(let n=8;n<=13;n++) {
      const pos=r.point(n),points=[pos,pos.clone().addScaledVector(up,1.4)];
      for(const lane of lanes) for(let k=13;k<=16;k+=.5) points.push(r.point(k,lane));
      frameRail(view,points,w,h,wide,true,0,0,false);
      const [cx,cy]=project(pos), [,ty]=project(pos.clone().addScaledVector(up,1.3));
      const boxes:MarkerBox[]=[[cx-13,ty-8,cx+13,cy+9]];
      const flags=lanes.map(l=>project(r.point(14.65,l)));
      const stops=[...flags];
      for(let i=n-1;i<=n+5;i++) if(i!==14&&i!==15) stops.push(project(r.point(i)));
      for(const [x,y] of stops) {
        if(x>=9 && y>=9 && x<=w-9 && y<=h-9) boxes.push([x-4,y-4,x+4,y+4]);
      }
      const first=flags[0][axis]<=flags[1][axis] ? 0 : 1;
      const mid=(flags[0][axis]+flags[1][axis])/2;
      const placed=flags.map(([x,y],i)=>{
        const badge=fitFlag([x,y],i===first,mid,wide,w,h,boxes);
        if(!badge || x<9 || y<9 || x>w-9 || y>h-9 ||
          boxes.slice(0,-1).some(b=>overlaps(b,boxes.at(-1)!)))
          throw Error(`${scene.title} ${w}×${h} #${n} ${lanes[i]}`);
        count++;
        return badge[axis];
      });
      expect(placed[first]).toBeLessThan(placed[1-first]);
    }
  }
  expect(count).toBe(480);
});

test('狭い対戦枠でも全着地点で翼と尾のための横幅を確保する',()=>{
  const panels=[[249,253],[249,325],[352,158],[310,122]];
  for(const scene of railScenes) {
    const r=boardRail(scene,2), view=oceanCamera();
    for(const lane of lanes) for(let n=1;n<=37;n++) {
      const pos=r.point(n,lane), enemy=r.enemy(n,lane);
      const {x,z}=enemy.clone().sub(pos);
      const side=Math.abs(.848*x+.53*z)>Math.abs(.60*x-.80*z);
      const points=[pos,pos.clone().addScaledVector(up,3),r.point(n-.6,lane),
        r.point(Math.min(37,n+.5),lane),enemy,enemy.clone().addScaledVector(up,2.55)];
      for(const [w,h] of panels) {
        frameRail(view,points,w,h,side,true,0,0,true);
        const {camera}=view;
        if(camera.right-camera.left<10.39) throw Error(scene.title+' narrow duel: '+n);
        for(const p of points) {
          const q=p.clone().project(camera);
          if(Math.abs(q.x)>.601 || Math.abs(q.y)>.681) throw Error(scene.title+' clipped: '+n);
        }
      }
    }
  }
});
