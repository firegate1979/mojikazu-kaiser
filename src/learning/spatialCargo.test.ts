import { describe, expect, it } from 'vitest';
import { createCargoQuestion, enumerateCargoLayouts, makeCargoQuestion, solveCargoEvidence,
  type CargoEvidence, type CargoQuestion } from './spatialCargo';

const levels=[1,2,3,4] as const;
const sum=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
const truth=(q:CargoQuestion)=>q.house.stacks.map(s=>s.length);
const cubeKey=(cell:number,layer:number)=>`${cell}:${layer}`;

/** Independent proof: enumerate every occupied stack up to the global
 * front silhouette without using the implementation's per-axis bounds.
 * Compare painted cell silhouettes as strings, not as heights/levels. */
function bruteEvidence(e:CargoEvidence):number[][] {
  const {cols,rows,occupied}=e.footprint;
  const maximum=Math.max(...e.frontHeights);
  const slots=occupied.flatMap((o,i)=>o?[i]:[]);
  const silhouette=(values:readonly number[])=>
    Array.from({length:maximum},(_,z)=>values.map(n=>z<n?'#':'.').join('')).join('/');
  const shownFront=silhouette(e.frontHeights);
  const shownSide=e.sideHeights ? silhouette(e.sideHeights) : undefined;
  const valid:number[][]=[];
  for(let n=0;n<maximum**slots.length;n++) {
    const heights=occupied.map(()=>0);
    let digit=n;
    for(const cell of slots) {
      heights[cell]=digit%maximum+1;
      digit=Math.floor(digit/maximum);
    }
    let lookingFront='', lookingRight='';
    for(let z=0;z<maximum;z++) {
      if(z) {lookingFront+='/';lookingRight+='/';}
      for(let col=0;col<cols;col++) {
        const hasCube=slots.some(cell=>cell%cols===col && heights[cell]>z);
        lookingFront+=hasCube?'#':'.';
      }
      for(let row=0;row<rows;row++) {
        const hasCube=slots.some(cell=>Math.floor(cell/cols)===row && heights[cell]>z);
        lookingRight+=hasCube?'#':'.';
      }
    }
    if(lookingFront===shownFront && (shownSide===undefined||lookingRight===shownSide)) valid.push(heights);
  }
  return valid;
}

function hasCorner(q:CargoQuestion) {
  const {cols,rows,occupied}=q.footprint;
  for(let r=0;r<rows-1;r++) for(let c=0;c<cols-1;c++) {
    const at=r*cols+c;
    if([at,at+1,at+cols,at+cols+1].filter(i=>occupied[i]).length===3) return true;
  }
  return false;
}
function isL(q:CargoQuestion) {
  const {cols,rows,occupied}=q.footprint;
  const corners=[[0,0],[cols-1,0],[0,rows-1],[cols-1,rows-1]];
  return corners.some(([x,y])=>occupied.every((o,i)=>o===(i%cols===x||Math.floor(i/cols)===y)));
}

describe('隠れた荷物の問題',()=>{
  it.each(levels)('Lv%i: すべてのひな形と鏡像について図に出る手掛かりだけで配置も総数も一意',level=>{
    const exhausted=new Set<string>();
    for(let template=0;template<(level===4?7:6);template++) {
      let id='';
      for(const mirrored of [false,true]) {
        const rolls=[0,mirrored?.75:.25];
        const q=createCargoQuestion(level,()=>rolls.shift()??.2,exhausted);
        const heights=truth(q);
        expect(q.id).toBe(`cargo:${level}:${template}`);
        id=q.id;
        const evidence={footprint:q.footprint,frontHeights:q.frontHeights,sideHeights:q.sideHeights};
        expect(q.footprint.occupied).toEqual(heights.map(n=>n>0));
        const independent=bruteEvidence(evidence);
        expect(independent,q.id).toEqual([heights]);
        expect(enumerateCargoLayouts(evidence)).toEqual(independent);
        expect(solveCargoEvidence(evidence)).toEqual({heights,total:sum(heights)});
        expect(q.choices[q.answer]).toBe(sum(heights));
        if(level>1) {
          // A front view without its right-side clue really is insufficient.
          expect(q.sideHeights).toBeDefined();
          const less={footprint:q.footprint,frontHeights:q.frontHeights};
          expect(new Set(bruteEvidence(less).map(sum)).size).toBeGreaterThan(1);
          expect(solveCargoEvidence(less)).toBeUndefined();
        } else expect(q.sideHeights).toBeUndefined();
      }
      exhausted.add(id);
    }
  });

  it.each(levels)('Lv%i: 実際の前面遮蔽と個数が難易度の約束に合い、こたえ札も一意',level=>{
    const expectedTotals=[[3,4],[4,5],[5,6,7],[6,7,8]][level-1];
    const expectedHidden=[[0],[1],[1,2],[2,3]][level-1];
    const seenTotals=new Set<number>(), seenHidden=new Set<number>(), tiers=new Set<number>();
    for(let seed=0;seed<120;seed++) {
      const q=makeCargoQuestion(level,seed),h=truth(q);
      const {cols,rows}=q.footprint;
      const total=sum(h);
      seenTotals.add(total);seenHidden.add(q.hidden.length);tiers.add(Math.max(...h));
      const visible=new Set(q.visible.map(c=>cubeKey(c.cell,c.layer)));
      const hidden=new Set(q.hidden.map(c=>cubeKey(c.cell,c.layer)));
      const physVisible:string[]=[],physHidden:string[]=[];
      for(let cell=0;cell<cols*rows;cell++) for(let layer=0;layer<h[cell];layer++) {
        const x=cell%cols,row=Math.floor(cell/cols);
        const inFront=h.some((height,i)=>i%cols===x && Math.floor(i/cols)<row && height>layer);
        (inFront?physHidden:physVisible).push(cubeKey(cell,layer));
      }
      expect(visible).toEqual(new Set(physVisible));
      expect(hidden).toEqual(new Set(physHidden));
      expect(visible.size).toBe(sum(q.frontHeights));
      expect(visible.size+hidden.size).toBe(total);
      expect(q.choices).toHaveLength(3);
      expect(new Set(q.choices).size).toBe(3);
      expect(q.choices.filter(n=>n===total)).toHaveLength(1);
      expect(q.choices[q.answer]).toBe(total);
      expect(Math.max(...q.choices)-Math.min(...q.choices)).toBe(2);
      expect(q.choices.every(n=>Number.isInteger(n)&&n>=1&&n<=10)).toBe(true);
      if(level===2) {
        const [under]=q.hidden;
        expect(visible.has(cubeKey(under.cell,under.layer+1))).toBe(true);
      }
      if(level===3) {
        expect(isL(q)).toBe(true);
        expect(Math.max(...h)).toBe(2);
      }
      if(level===4) expect(hasCorner(q)).toBe(true);
    }
    expect(seenTotals).toEqual(new Set(expectedTotals));
    expect(seenHidden).toEqual(new Set(expectedHidden));
    if(level===4) expect(tiers).toEqual(new Set([2,3]));
  });

  it('同じ投影で異なる総数になりうる偽の手掛かりを拒否する',()=>{
    const ambiguous={
      footprint:{cols:2,rows:2,occupied:[true,true,true,false]},
      frontHeights:[2,1],
    };
    const possible=enumerateCargoLayouts(ambiguous);
    expect(possible).toContainEqual([1,1,2,0]);
    expect(possible).toContainEqual([2,1,2,0]);
    expect(new Set(possible.map(sum))).toEqual(new Set([4,5]));
    expect(solveCargoEvidence(ambiguous)).toBeUndefined();
    expect(solveCargoEvidence({...ambiguous,sideHeights:[1,2]})).toEqual({heights:[1,1,2,0],total:4});
    expect(solveCargoEvidence({...ambiguous,sideHeights:[0,2]})).toBeUndefined();
  });

  it('seedは構図、向き、色、選択順を再現する。履歴にあるひな形は避ける',()=>{
    for(const level of levels) for(const seed of [0,17,42,809,0xffffffff]) {
      expect(makeCargoQuestion(level,seed)).toEqual(makeCargoQuestion(level,seed));
      const q=createCargoQuestion(level,()=>0);
      expect(createCargoQuestion(level,()=>0,new Set([q.id])).id).not.toBe(q.id);
    }
  });
});

describe('v9 合計の数値順位とボタン位置を独立にする',()=>{
  it.each(levels)('Lv%i: 全ひな形で最小・中央・最大と全ボタンに正解が出る',level=>{
    const ranks=[0,0,0];
    const cells=new Map<string,Set<string>>();
    for(let seed=0;seed<1200;seed++){
      const q=makeCargoQuestion(level,seed);
      const total=sum(truth(q));
      const rank=q.choices.filter(n=>n<total).length;
      ranks[rank]++;
      if(!cells.has(q.id)) cells.set(q.id,new Set());
      cells.get(q.id)!.add(rank+':'+q.answer);
      if(seed<12) {
        const old=makeCargoQuestion(level,seed,true);
        expect(q.house).toEqual(old.house);
        expect(old.choices.filter(n=>n<total)).toHaveLength(1);
        expect(old.choices[old.answer]).toBe(total);
      }
    }
    expect(cells.size).toBe(level===4?7:6);
    for(const [id,set] of cells) expect(set.size,id).toBe(9);
    for(const count of ranks) expect(count>=340 && count<=460).toBe(true);
  });
});
