// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { oceanCamera } from '../RailOceanCamera';
import { dino, railScenes } from './index';
import { boardRail, railEndAt, railPlatformAt } from './RailMap';
import { placePlates, plateScale, RailPlates, rollFrame } from './RailPlates';
import { frameRail } from './RailView';

const layouts = [
  [366,500,false],[352,368,false],[352,254,false],[290,175,false],
  [640,197,true],[488,200,true],[625,162,true],[780,580,true],
] as const;

for (const v of [1,2,3] as const) {
  const goal=railPlatformAt(v), end=railEndAt(v);
  test('v'+v+'：6景・両路線・8枠、全出発地点で最大出目の間プレートが重ならず、実投影と一致',()=>{
    let frames=0;
    for (const scene of [...railScenes,dino]) for (const branch of ['reward','thrill'] as const) {
      const rail=boardRail(scene,v), view=oceanCamera();
      for (const [w,h,wide] of layouts) {
        const plates=placePlates(rail,v,branch,wide);
        expect(plates).toHaveLength(end+1);
        let gap=Infinity;
        for(let i=1;i<=goal;i++) {
          const a=plates[i];
          if (a.anchor.distanceTo(rail.point(i,branch))>.001) throw Error('detached station '+i);
          for(let j=1;j<i;j++) {
            const b=plates[j];
            gap=Math.min(gap,Math.hypot(a.x+a.dx-b.x-b.dx,a.y+a.dy-b.y-b.dy));
          }
        }
        for(let from=0;from<goal;from++) for(const paused of [0,1]) {
          const to=Math.min(end,from+(v===1 ? 3 : 6));
          frameRail(view,rollFrame(rail,plates,from,to,branch),w,h,wide,true,0,paused,false);
          const {camera}=view, offset=new Vector3().project(camera);
          const scale=w/(camera.right-camera.left), radius=12.2*plateScale(scale,h)*scale;
          if(gap*scale<=radius*2) throw Error(scene.title+' overlapping plates: '+gap);
          const edge=Math.max(38,Math.min(w*.2,h*.22,108));
          const die=[[w-10-edge*1.5,12+edge*1.52],[w-116,edge*1.48+46]];
          for(let n=from;n<=to;n++) {
            const plate=plates[n], projected=plate.sign.clone().project(camera);
            const x=(projected.x-offset.x)*w*.5;
            const y=(offset.y-projected.y)*h*.5;
            const margin=Math.min((1-Math.abs(projected.x))*w*.5,(1-Math.abs(projected.y))*h*.5);
            const dx=(1+projected.x)*w*.5+radius, dy=(1-projected.y)*h*.5-radius;
            if(paused && n>from && die.some(([left,bottom])=>dx>left&&dy<bottom))
              throw Error(scene.title+' die covers '+n);
            if(margin<radius || Math.abs(x-(plate.x+plate.dx)*scale)>.001 ||
              Math.abs(y-(plate.y+plate.dy)*scale)>.001)
              throw Error(scene.title+' '+branch+' '+w+'×'+h+' #'+from+' → '+n);
          }
          frames++;
        }
      }
    }
    expect(frames).toBe(6*2*8*goal*2);
  },30000);

  test('v'+v+'：出発時に1〜終点を描画。出目、到着、通過で数字や位置を差し替えない',()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    const host=document.createElement('div'), root=createRoot(host);
    const plates=placePlates(boardRail(railScenes[1],v),v,null,false);
    const draw=(at:number)=>act(()=>root.render(<svg>
      <RailPlates plates={plates} version={v} marks={at ? [{count:1,pos:at,kind:'die',reached:true}] : []}/>
    </svg>));
    try {
      draw(0);
      const numbers=()=>[...host.querySelectorAll('[data-rail-number] text')];
      const original=numbers();
      expect(original.map(n=>n.textContent)).toEqual(Array.from({length:goal},(_,i)=>String(i+1)));
      const initial=original.map(node=>node.closest('[data-rail-number]')!.getAttribute('transform'));
      for(const n of [1,2,3,goal,end,0]) {
        draw(n);
        expect(numbers()).toHaveLength(goal);
        expect(numbers().every((el,i)=>el===original[i] && el.textContent===String(i+1) &&
          el.closest('[data-rail-number]')!.getAttribute('transform')===initial[i])).toBe(true);
        expect(host.querySelector('[data-step-reached]')?.getAttribute('data-rail-mark')).toBe(n?String(n):undefined);
      }
    } finally {
      act(()=>root.unmount());
      vi.unstubAllGlobals();
    }
  });
}
