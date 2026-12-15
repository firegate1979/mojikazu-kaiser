import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { fitBadge, oceanCamera, overlaps, type MarkerBox } from './RailOceanCamera';
import { railPoint } from './RailOceanTrack';

const screens = [[390,844],[375,667],[375,560],[844,390],[667,375],[844,320],[1024,768]];
describe('海べの箱庭カメラと投影ラベル',()=>{
  it('両方向の画面で全駅・分岐のアンカーを安全に投影し、俯角を45度に保つ',()=>{
    for (const [w,h] of screens) {
      // Canvas above controls; shortest landscape viewport has 164px play height.
      const wide = w>h, width = wide ? w*.76 : w-22, height = wide ? h-154 : h-225;
      const {camera,frame} = oceanCamera();
      for (const branch of ['reward','thrill'] as const) for (let pos=0;pos<=18;pos++) {
        const stops = Array.from({length:4},(_,i)=>railPoint(Math.min(18,pos+i),branch));
        if (pos===5) stops.push(railPoint(6,'thrill'),railPoint(7,'thrill'),railPoint(6,'reward'),railPoint(7,'reward'));
        frame(stops,width,height,wide,false,1/60);
        for (const world of stops) {
          const p = world.clone().project(camera);
          expect(Math.abs(p.x)).toBeLessThan(.96);
          expect(Math.abs(p.y)).toBeLessThan(.94);
        }
        const direction = camera.getWorldDirection(new Vector3());
        expect(Math.asin(-direction.y)*180/Math.PI).toBeCloseTo(45,0);
      }
    }
  });

  it('数字と標識の表示位置だけをずらし、近接アンカーのバッジを重ねない',()=>{
    const w=310,h=172;
    const blocks: MarkerBox[]=[[0,0,180,39],[152,90,177,124]];
    const count = blocks.length;
    for (let i=0;i<6;i++) {
      const a = [156+5*i,79+i*2] as const;
      const b = fitBadge(a,[0,i%2 ? 1 : -1],12,w,h,blocks);
      expect(b).toBeDefined();
      expect(a).toEqual([156+5*i,79+i*2]);
    }
    expect(blocks.length).toBe(count+6);
    for (let i=0;i<blocks.length;i++) for (let j=i+1;j<blocks.length;j++)
      expect(overlaps(blocks[i],blocks[j])).toBe(false);
  });
});
