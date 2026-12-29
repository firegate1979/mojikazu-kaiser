import { expect,it } from 'vitest';
import { createFoldQuestion,foldCorrect,foldReflection,foldSolution,foldVoices,isFold,
  type FoldLevel,type FoldPattern,type FoldQuestion } from './fold';

const levels=[1,2,3,4] as const;
function catalogue(level:FoldLevel,smallStepV133=false) {
  const seen=new Set<string>(),out:FoldQuestion[]=[];
  for(let i=0;i<100;i++) {
    const q=createFoldQuestion(level,()=>.33,seen,smallStepV133);
    if(seen.has(q.id)){
      expect(q.id).toBe(out[0].id);
      return out;
    }
    seen.add(q.id);
    out.push(q);
  }
  throw Error('Repeating or unbounded catalogue');
}
const bank=levels.map(level=>catalogue(level));
const mask=(list:readonly number[])=>list.reduce((n,i)=>n|(1<<i),0);
const image=(p:FoldPattern)=>mask(p.dots)+':'+mask(p.diamonds);
const empty=(n:number)=>Array.from({length:n},()=>Array(n).fill(false) as boolean[]);
const pixel=(n:number,list:readonly number[])=>{
  const grid=empty(n);
  for(const i of list)grid[Math.floor(i/n)][i%n]=true;
  return grid;
};
const indices=(grid:boolean[][])=>grid.flat().flatMap((ink,i)=>ink?[i]:[]);

/** Independent paper oracle: physically double a half-sheet by reversing
 * a row or the array of rows; never call the generator's coordinate map. */
function oracle(q:FoldQuestion):FoldPattern{
  const a=pixel(q.size,q.first);
  if(q.mode==='overlap')return {dots:indices(a),diamonds:indices(pixel(3,q.second))};
  if(q.mode==='mirror')return {dots:indices(a.map(row=>row.reverse())),diamonds:[]};
  const half=a.slice(0,2);
  const page=q.axis==='horizontal'?[...half,...half.reverse()]:a.map(row=>{
    const left=row.slice(0,2);
    return [...left,...left.reverse()];
  });
  return {dots:indices(page),diamonds:[]};
}

it('checks every semantic question and every tap; rejects malformed indices and forged answer keys',()=>{
  expect(bank.map(pool=>pool.length)).toEqual([32,24,16,16]);
  for(const pool of bank){
    const slots=pool[0].choices.map(()=>0);
    for(const q of pool){
      slots[q.answer]++;
      expect(isFold(q)).toBe(true);
      expect(q.id.startsWith('fold:'+q.level+':')).toBe(true);
      expect(q.choices.length).toBe(q.level===1?2:3);
      const solution=oracle(q);
      expect(foldSolution(q)).toEqual(solution);
      expect(new Set(q.choices.map(image)).size).toBe(q.choices.length);
      for(const p of q.choices){
        const marks=[...p.dots,...p.diamonds];
        expect(new Set(marks).size).toBe(marks.length);
        expect(marks.every(i=>Number.isInteger(i)&&i>=0&&i<q.size*q.size)).toBe(true);
        expect(p.dots.length).toBe(solution.dots.length);
        expect(p.diamonds.length).toBe(solution.diamonds.length);
      }
      expect(q.choices.flatMap((p,i)=>image(p)===image(solution)?[i]:[])).toEqual([q.answer]);
      expect(q.choices.flatMap((_,i)=>foldCorrect({...q,answer:-1},i)?[i]:[])).toEqual([q.answer]);
      for(const bad of [-1,q.choices.length,null,NaN,Infinity,false,{},String(q.answer),[q.answer],undefined,.6])
        expect(foldCorrect(q,bad)).toBe(false);
    }
    expect(Math.max(...slots)-Math.min(...slots)).toBeLessThanOrEqual(1);
  }
});
it('Lv1 transparent panels contribute disjoint and independently visible marks',()=>{
  for(const q of bank[0]){
    expect(q.mode).toBe('overlap');
    expect(q.first.length*q.second.length).toBeGreaterThan(0);
    expect(mask(q.first)&mask(q.second)).toBe(0);
    const marks=q.choices[q.answer];
    expect(mask(marks.dots)|mask(marks.diamonds)).toBe(mask(q.first)|mask(q.second));
  }
});
it('Lv2 motifs span their frame, have eight distinct symmetries and both copy and half-turn foils',()=>{
  for(const q of bank[1]){
    expect(q.mode).toBe('mirror');
    let grid=pixel(3,q.first);
    const all=new Set<number>();
    for(let i=0;i<4;i++){
      expect(grid[0].some(Boolean)).toBe(true);
      all.add(mask(indices(grid)));
      all.add(mask(indices([...grid].reverse())));
      grid=grid.map((row,r)=>row.map((_,c)=>grid[2-c][r]));
    }
    expect(all.size).toBe(8);
    expect(new Set(q.choices.filter((_,i)=>i!==q.answer).map(p=>mask(p.dots))))
      .toEqual(new Set([mask(q.first),mask(q.first.map(i=>8-i))]));
  }
});
it('Lv3–4 one fold, no crease punches, asymmetric two-hole tickets and refoldable proofs on both axes',()=>{
  for(const pool of bank.slice(2)){
    expect(new Set(pool.map(q=>q.axis)).size).toBe(2);
    for(const q of pool){
      expect(q.mode).toBe('unfold');
      expect(q.first.length).toBe(q.level-2);
      const across=(i:number)=>q.axis==='vertical'?i%4:Math.floor(i/4);
      const along=(i:number)=>q.axis==='vertical'?Math.floor(i/4):i%4;
      const final=q.choices[q.answer].dots;
      expect(final.length).toBe(2*q.first.length);
      expect(final.filter(i=>across(i)<2)).toEqual(q.first);
      for(const i of q.first){
        const mate=foldReflection(q,i);
        expect(foldReflection(q,mate)).toBe(i);
        expect(mate).not.toBe(i);
        expect(final.includes(mate)).toBe(true);
        expect(across(mate)+across(i)).toBe(3);
        expect(along(mate)).toBe(along(i));
      }
      if(q.level===4){
        const [a,b]=q.first;
        expect(across(a)).not.toBe(across(b));
        expect(along(a)).not.toBe(along(b));
        expect(along(a)+along(b)).not.toBe(3);
      }
    }
  }
});
it('keeps seeded questions stable, skips recent IDs and uses short spoken kana for every instruction',()=>{
  const voices=new Set<string>();
  for(const level of levels){
    const pool=bank[level-1];
    for(const q of pool) {
      expect(q.voice).toBe(q.prompt);
      for(const line of [q.voice,q.hint,q.win])voices.add(line);
    }
    for(const x of [0,.08,.65,.99,1,NaN,Infinity,-1]){
      const rng=()=>x;
      const recent=new Set(pool.slice(0,4).map(q=>q.id));
      const q=createFoldQuestion(level,rng,recent);
      expect(recent.has(q.id)).toBe(false);
      expect(createFoldQuestion(level,rng,recent)).toEqual(JSON.parse(JSON.stringify(q)));
    }
  }
  expect(voices).toEqual(new Set(foldVoices()));
  for(const line of voices)expect(line).toMatch(/^[ぁ-ん ！？]{1,24}$/u);
});

it('introduces each fold stage with unique answers and independently visible marks',()=>{
  const stages=levels.map(level=>catalogue(level,true));
  const sizes=(mode:FoldQuestion['mode'],pool:FoldQuestion[])=>[...new Set(pool.filter(q=>q.mode===mode)
    .map(q=>q.first.length+q.second.length))].sort();
  expect(stages.map(pool=>sizes('overlap',pool))).toEqual([[2,3],[4],[],[]]);
  expect(stages.map(pool=>sizes('mirror',pool))).toEqual([[1],[2,3],[4,5],[]]);
  expect(stages.map(pool=>sizes('unfold',pool))).toEqual([[],[],[1],[2]]);
  for(const q of stages.flat()){
    expect(q.choices.flatMap((c,i)=>image(c)===image(oracle(q))?[i]:[])).toEqual([q.answer]);
    expect(new Set(q.choices.map(image)).size).toBe(q.choices.length);
    if(q.mode==='overlap'){
      expect(mask(q.first)&mask(q.second)).toBe(0);
      expect(q.choices.length).toBe(q.first.length+q.second.length===2?2:3);
      expect(q.choices.some(c=>image(c)===image({dots:q.first,diamonds:[]}))).toBe(true);
    }
    if(q.mode==='mirror'&&q.first.length===2){
      expect(q.choices[q.answer].near!%3).toBe(0);
      expect(q.choices[q.answer].far!%3).toBe(2);
    }
  }
});
