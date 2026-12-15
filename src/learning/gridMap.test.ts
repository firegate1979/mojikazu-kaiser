import { describe,expect,it } from 'vitest';
import { createGridMapQuestion,gridMapCorrect,gridMapPath,gridMapValidChoice,gridMapVoices,isGridMap,
  type GridDir,type GridMapLevel,type GridMapQuestion } from './gridMap';

const levels=[1,2,3,4] as const;
const cells=(q:GridMapQuestion)=>Array.from({length:q.rows*q.cols},(_,i)=>i);
const choices=(q:GridMapQuestion)=>q.mode==='reverse'?q.choices.map((_,i)=>i):cells(q);

/** Exercise the public generator including its no-repeat behaviour. */
function catalogue(level:GridMapLevel) {
  const seen=new Set<string>(),questions:GridMapQuestion[]=[];
  for(let i=0;i<300;i++) {
    const q=createGridMapQuestion(level,()=>.65,seen);
    if(seen.has(q.id)) {
      if(q.id!==questions[0].id) throw Error('Expected the oldest template after exhaustion');
      return questions;
    }
    seen.add(q.id);
    questions.push(q);
  }
  throw Error('Unexpectedly unbounded catalogue');
}
const bank=levels.map(catalogue);

/** An independent directed graph on nine stations. This oracle neither
 * flattens offsets nor calls the generator's bounds checker. */
const neighbors:readonly Partial<Record<GridDir,number>>[]=[
  {R:1,D:3},       {L:0,R:2,D:4},     {L:1,D:5},
  {U:0,R:4,D:6},   {U:1,L:3,R:5,D:7}, {U:2,L:4,D:8},
  {U:3,R:7},       {U:4,L:6,R:8},     {U:5,L:7},
];
function travel(start:number,commands:readonly GridDir[]) {
  const path=[start];
  for(const command of commands) {
    const to=neighbors[path[path.length-1]]?.[command];
    if(to===undefined) return [];
    path.push(to);
  }
  return path;
}
const words=(n:number):GridDir[][]=>n===0?[[]]:
  words(n-1).flatMap(prefix=>(['U','R','D','L'] as const).map(d=>[...prefix,d]));
const key=(start:number,commands:readonly GridDir[])=>start+':'+commands.join('');

describe('しれい マップえき：固定起点からの一意な指令',()=>{
  it('covers every problem without repeating a recent ID and has one valid tap per problem',()=>{
    expect(bank.map(qs=>qs.length)).toEqual([18,25,44,160]);
    for(const q of bank.flat()) {
      expect(isGridMap(q)).toBe(true);
      expect(q.id.startsWith('gridMap:'+q.level+':')).toBe(true);
      expect(q.id.length).toBeLessThan(80);
      expect(choices(q).filter(i=>gridMapCorrect(q,i))).toEqual([q.answer]);
      expect(choices(q).every(i=>gridMapValidChoice(q,i))).toBe(true);
      for(const bad of [undefined,null,false,{},[q.answer],String(q.answer),NaN,Infinity,-1,.5,choices(q).length]) {
        if(gridMapValidChoice(q,bad)||gridMapCorrect(q,bad)) throw Error('Bad tap accepted: '+q.id);
      }
    }
    expect(isGridMap({kind:'share'})).toBe(false);
    expect(isGridMap(null)).toBe(false);
  });

  it('replays a saved seed deterministically, including card order and choice index',()=>{
    for(const level of levels) for(const x of [-1,0,.39,.5,.75,.99,1,NaN,Infinity]) {
      const recent=new Set(bank[level-1].slice(0,4).map(q=>q.id));
      const q=createGridMapQuestion(level,()=>x,recent);
      expect(recent.has(q.id)).toBe(false);
      expect(createGridMapQuestion(level,()=>x,recent)).toEqual(JSON.parse(JSON.stringify(q)));
      expect(gridMapCorrect(q,q.answer)).toBe(true);
    }
  });

  it('speaks only short, registered kana prompts; the map has no hidden spoken-only coordinates',()=>{
    const voices=new Set<string>();
    for(const q of bank.flat()) {
      if(q.mode==='predict') {
        const arrows=q.steps.map(d=>({U:'うえ',R:'みぎ',D:'した',L:'ひだり'})[d]);
        expect(q.voice).toBe('ほしから '+arrows.join('、')+'、どこに つく？');
      } else expect(q.prompt).toBe(q.voice);
      [q.voice,q.hint,q.win].forEach(text=>voices.add(text));
    }
    expect(voices).toEqual(new Set(gridMapVoices()));
    for(const line of voices) expect(line).toMatch(/^[ぁ-んー1-4 、！？]{1,24}$/u);
  });

  it('Lv1 counts the starred end as one, with a single immediate neighbour on either axis',()=>{
    for(const [rows,cols] of [[1,3],[1,4],[3,1],[4,1]]) {
      const line=bank[0].filter(q=>q.rows===rows&&q.cols===cols);
      expect(line.every(q=>q.start===0)).toBe(true);
      const ordinal=line.filter(q=>q.mode==='ordinal');
      expect(ordinal.map(q=>q.target).sort()).toEqual(cells(line[0]));
      for(const q of ordinal) {
        const from=rows===1?'ひだり':'うえ';
        expect(q.voice).toBe(from+'から '+(q.answer+1)+'ばんめは どこ？');
        expect(q.badge.n).toBe(q.answer+1);
      }
      const adjacent=line.filter(q=>q.mode==='neighbor');
      expect(adjacent).toHaveLength(1);
      const q=adjacent[0];
      expect(cells(q).filter(i=>Math.abs(i-q.start)===1)).toEqual([q.answer]);
      expect(q.prompt).toBe('ほしの となりは どこ？');
    }
  });

  it('Lv2 includes every intersection, including both kinds of near miss for every target',()=>{
    for(const rows of [2,3]) for(const cols of [2,3]) {
      const map=bank[1].filter(q=>q.rows===rows&&q.cols===cols);
      expect(map.map(q=>q.answer).sort()).toEqual(cells(map[0]));
      for(const q of map) {
        expect(q).toMatchObject({mode:'intersection',start:0});
        const match=/^うえから (\d)だんめ、ひだりから (\d)れつめ！$/.exec(q.voice)!;
        const row=Number(match[1])-1,col=Number(match[2])-1;
        expect(q.answer).toBe(row*cols+col);
        const miss=choices(q).filter(i=>!gridMapCorrect(q,i));
        expect(miss.filter(i=>Math.floor(i/cols)===row)).toHaveLength(cols-1);
        expect(miss.filter(i=>i%cols===col)).toHaveLength(rows-1);
      }
    }
  });

  it('Lv3/4 checks all 720 two/three-command inputs for all starts against a separate graph',()=>{
    for(const n of [2,3]) {
      const expected=new Set<string>();
      for(let start=0;start<9;start++) for(const steps of words(n)) {
        const oracle=travel(start,steps);
        expect(gridMapPath({rows:3,cols:3,start,steps})).toEqual(oracle);
        if(oracle.length===n+1 && new Set(oracle).size===n+1) expected.add(key(start,steps));
      }
      const predict=bank[n].filter(q=>q.mode==='predict');
      expect(predict).toHaveLength(expected.size);
      expect(new Set(predict.map(q=>key(q.start,q.steps)))).toEqual(expected);
      for(const q of predict) {
        expect([q.rows,q.cols]).toEqual([3,3]);
        const path=travel(q.start,q.steps);
        expect(path.at(-1)).toBe(q.target);
        expect(q.answer).toBe(q.target);
        expect(q.choices).toEqual([]);
        expect(gridMapPath(q)).toEqual(path);
      }
    }
    for(const start of [-1,9,.5,NaN]) expect(gridMapPath({rows:3,cols:3,start,steps:['R']})).toEqual([]);
    expect(gridMapPath({rows:3,cols:3,start:0,steps:['X' as GridDir]})).toEqual([]);
  });

  it('Lv4 supplies distinct legal command cards, exactly one flag arrival, and balanced answer positions',()=>{
    const reverse=bank[3].filter(q=>q.mode==='reverse');
    expect(reverse).toHaveLength(80);
    const slots:Record<string,number>={};
    for(const q of reverse) {
      const n=q.choices.length,slot=n+':'+q.answer;
      slots[slot]=(slots[slot]??0)+1;
      expect([q.rows,q.cols]).toEqual([3,3]);
      const ends=q.choices.map(card=>{
        const path=travel(q.start,card);
        expect(card).toHaveLength(3);
        expect(path).toHaveLength(4);
        expect(new Set(path).size).toBe(4);
        expect(gridMapPath(q,card)).toEqual(path);
        return path[3];
      });
      expect(new Set(ends).size).toBe(n);
      expect(ends.filter(end=>end===q.target)).toHaveLength(1);
      expect(ends[q.answer]).toBe(q.target);
      expect(q.choices[q.answer]).toEqual(q.steps);
      // The visual replay must use the actual selected winning card.
      expect(gridMapPath(q)).toEqual(travel(q.start,q.choices[q.answer]));
    }
    expect(slots).toEqual({'2:0':16,'2:1':16,'3:0':16,'3:1':16,'3:2':16});
  });
});
