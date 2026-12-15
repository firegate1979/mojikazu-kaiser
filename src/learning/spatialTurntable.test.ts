import { expect, it } from 'vitest';
import { makeTurntableQuestion, mirrorTurntable, rotateTurntable, turntableCorrect, turntableVisibleKey } from './spatialTurntable';
import type { BlockHouse } from './spatial';
const levels=[1,2,3,4] as const;

it('moves all stacks clockwise from above, keeping height and layer order',()=>{
  const pad:BlockHouse={cols:3,rows:3,stacks:[['red','blue'],[],[],[],['yellow'],[],[],['green'],[]]};
  const quarter=rotateTurntable(pad,1);
  expect(quarter.stacks[2]).toEqual(['red','blue']);
  expect(quarter.stacks[3]).toEqual(['green']);
  expect(quarter.stacks[4]).toEqual(['yellow']);
  expect(rotateTurntable(quarter,3)).toEqual(pad);
  expect(rotateTurntable(rotateTurntable(pad,2),2)).toEqual(pad);
  expect(rotateTurntable(pad,-1)).toEqual(rotateTurntable(pad,3));
  expect(mirrorTurntable(mirrorTurntable(pad))).toEqual(pad);
  expect(pad.stacks[0]).toEqual(['red','blue']);
});

it('covers six deterministic templates per level, all requested angles and balanced correct indices',()=>{
  for(const level of levels) {
    const templateIds=new Set<string>(), angles=new Set<number>(), seats=new Map<number,number>();
    for(let seed=0;seed<300;seed++) {
      const q=makeTurntableQuestion(level,seed);
      expect(makeTurntableQuestion(level,seed)).toEqual(q);
      expect(q.house.cols).toBe(q.house.rows);
      expect(q.choices).toHaveLength(level<=2?2:3);
      expect(q.choices.filter((_,i)=>turntableCorrect(q,i))).toHaveLength(1);
      expect(turntableCorrect(q,q.answer)).toBe(true);
      expect(turntableCorrect(q,0.5)).toBe(false);
      expect(new Set(q.choices.map(turntableVisibleKey)).size).toBe(q.choices.length);
      expect(q.choices[q.answer]).toEqual(rotateTurntable(q.house,q.quarters));
      const colors=(h:BlockHouse)=>h.stacks.flat().sort().join(',');
      expect(q.choices.every(h=>colors(h)===colors(q.house))).toBe(true);
      if(level>=3) {
        const shape=(h:BlockHouse)=>h.stacks.map(s=>s.length).join('');
        const orbit=new Set([0,1,2,3].map(t=>shape(rotateTurntable(q.house,t))));
        expect(q.choices.filter(c=>!orbit.has(shape(c)))).toHaveLength(1);
      }
      if(level===4) expect(q.house.stacks.some(s=>s.length===2)).toBe(true);
      templateIds.add(q.id.split(':')[2]); angles.add(q.quarters);
      seats.set(q.answer,(seats.get(q.answer)??0)+1);
    }
    expect(templateIds.size).toBe(6);
    expect(angles).toEqual(new Set(level===1?[1]:level===2?[2]:level===3?[1,2]:[1,2,3]));
    expect(seats.size).toBe(level<=2?2:3);
    for(const count of seats.values()) {
      expect(count).toBeGreaterThan(70);
      expect(count).toBeLessThan(185);
    }
  }
});

// Independent orthographic ray model for the raised, fixed viewpoint. Cast
// through x/z anchor samples on the pad and take the uppermost intersection
// along the camera direction; this catches two different grids looking alike.
function raisedView(h:BlockHouse):string {
  const cubes=h.stacks.flatMap((stack,i)=>stack.map((color,layer)=>({
    x:i%h.cols, z:Math.floor(i/h.cols), layer, color,
  })));
  let image='';
  const slopeX=1.08/.88, slopeZ=1.46/.88;
  for(let sz=-25;sz<=20;sz++) for(let sx=-25;sx<=20;sx++) {
    const x=sx/5,z=sz/5;
    let pixel='.',depth=-Infinity;
    for(const b of cubes) {
      const a=Math.max(b.layer+.035,(b.x-.465-x)/slopeX,(b.z-.465-z)/slopeZ);
      const c=Math.min(b.layer+.965,(b.x+.465-x)/slopeX,(b.z+.465-z)/slopeZ);
      if(a<c && c>depth) {depth=c;pixel=b.color[0];}
    }
    image+=pixel;
  }
  return image;
}
it('keeps choices visibly different in the same raised viewpoint, including two-tier pads',()=>{
  for(const level of levels) for(let seed=0;seed<60;seed++) {
    const q=makeTurntableQuestion(level,seed);
    expect(new Set(q.choices.map(raisedView)).size).toBe(q.choices.length);
  }
});
