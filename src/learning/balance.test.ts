import {describe,expect,it} from 'vitest';
import {balanceCorrect,balanceValidChoice,balanceVoices,createBalanceQuestion,isBalance,lowerPan,
  type BalanceLevel,type BalanceQuestion,type Cargo,type Scale} from './balance';

function catalogue(level:BalanceLevel){
  const ids=new Set<string>(),questions:BalanceQuestion[]=[];
  for(let i=0;i<200;i++) {
    const q=createBalanceQuestion(level,()=>0,ids);
    if(ids.has(q.id))return questions;
    ids.add(q.id);
    questions.push(q);
  }
  throw new Error('Unbounded balance question bank');
}
const bank=([1,2,3,4] as const).map(catalogue);
const ranks=[1,2,3];
// Three ranks cover every possible weak order of three parcels, ties
// included. The oracle receives no parcel weights except the visible
// tilt signs and uses no internal answer or intermediate comparison.
const orders=ranks.flatMap(star=>ranks.flatMap(moon=>ranks.map(heart=>({star,moon,heart}))));
type Order=Record<Cargo,number>;
const read=(clue:Scale,o:Order)=>Math.sign(o[clue.left.cargo!]-o[clue.right.cargo!]);
const tilt=(r:number)=>r===0?'even':r>0?'left':'right';
const fits=(o:Order,clues:readonly Scale[])=>clues.every(b=>tilt(read(b,o))===lowerPan(b));
const names=(b:Scale)=>[b.left.cargo!,b.right.cargo!];

describe('シーソー けいりょうじょ',()=>{
  it('enumerates each visible prompt, one valid tap, deterministic seeding and the exact recordings',()=>{
    expect(bank.map(b=>b.length)).toEqual([12,18,48,132]);
    const voices=new Set<string>();
    for(const q of bank.flat()){
      expect(isBalance(q)).toBe(true);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.map((_,i)=>i).filter(i=>balanceCorrect(q,i))).toEqual([q.answer]);
      expect(q.correct).toBe(q.answer);
      for(const i of [undefined,null,false,{},[q.answer],String(q.answer),NaN,Infinity,-1,.5,q.options.length]){
        if(balanceValidChoice(q,i)||balanceCorrect(q,i))throw Error('Bad choice '+q.id);
      }
      expect(q.prompt).toBe(q.voice);
      for(const text of [q.voice,q.hint,q.win])voices.add(text);
    }
    for(const text of voices)expect(text).toMatch(/^[ぁ-んー 、！？]{1,24}$/u);
    expect(voices).toEqual(new Set(balanceVoices()));
    for(const level of [1,2,3,4] as const)for(const x of [-1,0,.38,.992,1,NaN,Infinity]){
      const avoid=new Set(bank[level-1].slice(0,4).map(q=>q.id));
      const q=createBalanceQuestion(level,()=>x,avoid);
      expect(avoid.has(q.id)).toBe(false);
      expect(createBalanceQuestion(level,()=>x,avoid)).toEqual(JSON.parse(JSON.stringify(q)));
    }
  });

  it('Lv1 changes both side and relative weight for every pair, independently of visual size',()=>{
    for(const q of bank[0]) {
      const b=q.clues[0],pair=names(b);
      expect(q.options).toEqual(pair);
      expect(q.proof).toEqual(b);
      const interpretations=orders.filter(o=>fits(o,q.clues));
      expect(new Set(interpretations.map(o=>o[pair[0]]>o[pair[1]]?pair[0]:pair[1]))).toEqual(new Set([q.options[q.answer]]));
      const matching=bank[0].filter(t=>t.options.every(n=>pair.includes(n as Cargo)));
      expect(matching.map(t=>t.options[0]+':'+t.answer).sort()).toEqual(pair.flatMap(n=>[n+':0',n+':1']).sort());
    }
  });

  it('Lv2 adds the selected count to the lighter end, even when it starts partially loaded',()=>{
    const amounts=new Set<number>();
    for(const q of bank[1]){
      const b=q.clues[0],a=Math.min(b.left.weight,b.right.weight),z=Math.max(b.left.weight,b.right.weight);
      expect(q.proof.left.weight).toBe(z);
      expect(q.proof.right.weight).toBe(z);
      expect(z).toBeLessThanOrEqual(5);
      expect(q.options.filter(n=>a+Number(n)===z)).toEqual([q.options[q.answer]]);
      expect(bank[1].some(t=>t.clues[0].right.weight===b.left.weight&&t.clues[0].left.weight===b.right.weight)).toBe(true);
      amounts.add(z-a);
    }
    expect([...amounts].sort()).toEqual([2,3,4,5]);
    expect(bank[1].some(q=>q.clues[0].right.weight===2)).toBe(true);
  });

  it('Lv3 and Lv4 prove the unseen endpoint relation for every consistent assignment; neither clue alone suffices',()=>{
    for(const q of [...bank[2],...bank[3]]){
      const [a,c]=names(q.proof);
      const both=orders.filter(o=>fits(o,q.clues));
      expect(both.length).toBeGreaterThan(0);
      expect(a).not.toBe(c);
      const [one,two]=q.clues;
      expect(new Set([...names(one),...names(two)]).size).toBe(3);
      for(const b of q.clues){
        expect(names(b).includes(a)).not.toBe(names(b).includes(c));
        const oneClue=orders.filter(o=>fits(o,[b]));
        expect(new Set(oneClue.map(o=>read(q.proof,o))).size).toBeGreaterThan(1);
      }
      const directions=new Set(both.map(o=>tilt(read(q.proof,o))));
      expect(directions).toEqual(new Set([lowerPan(q.proof)]));
      if(q.level===3){
        // The newly displayed endpoint comparison is A versus C, not a
        // repeat of a witness beam and not merely two arbitrary cargos.
        expect(both).toHaveLength(1);
        const o=both[0],heavy=Object.keys(o).filter(n=>o[n as Cargo]===3);
        expect(heavy).toEqual([q.options[q.answer]]);
        expect([o[a],o[c]].sort()).toEqual([1,3]);
        for(const clue of q.clues){
          const possible=orders.filter(o=>fits(o,[clue]));
          expect(possible.some(o=>o[heavy[0] as Cargo]<3)).toBe(true);
        }
      }else{
        expect(q.clues.some(b=>lowerPan(b)==='even')).toBe(true);
        expect(directions).toEqual(new Set([q.options[q.answer]]));
      }
    }
    expect(new Set(bank[3].map(q=>q.options[q.answer]))).toEqual(new Set(['left','even','right']));
  });
});
