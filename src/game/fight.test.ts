import { expect, it } from 'vitest';
import { BUFFER_MS, fightAssist, fightTap, heightBands, hitHeight, startFight, stepFight, type Height } from './fight';
import { readWanted } from './wanted';

it('starts on input, buffers one latest height for 350ms, and cancels after contact', () => {
  let s = fightTap(startFight(true,undefined), 'mid');
  expect(s).toMatchObject({ combo:1, action:'attack', hp:74 });
  s = fightTap(fightTap(stepFight(s,20),'high'),'low');
  expect(s.buffer).toEqual({ height:'low', expires:20+BUFFER_MS });
  expect(stepFight(s,104).hp).toBe(74);
  expect(stepFight(s,105).hp).toBeLessThan(74);
  expect(stepFight(s,164).combo).toBe(1);
  expect(stepFight(s,165)).toMatchObject({ combo:2, buffer:null, hero:{height:'low'} });

  let n = startFight(false,undefined,4,45,{charge:2,weakBonus:false},undefined,true);
  for(let i=0;i<3;i++) n=stepFight(fightTap(n,'mid'),550);
  n=fightTap(n,'special');
  n=fightTap(n,'high');
  expect(stepFight(n,980)).toMatchObject({ buffer:null, hero:null, combo:3 });
});

it('keeps a wide projected middle and every height on the stage deals damage', () => {
  const bands=heightBands(.38,.45,.73);
  expect(bands.bottom-bands.top).toBeCloseTo(.34);
  expect([0,bands.top,.5,bands.bottom,1].map(y=>hitHeight(y,bands))).toEqual(['high','mid','mid','mid','low']);
  for(const y of [0,bands.top,.5,bands.bottom,1]) {
    const s=stepFight(fightTap(startFight(true,undefined),hitHeight(y,bands)),530);
    expect(s.hp).toBeLessThan(74);
  }
});

function bot(hz:number, assist:'normal'|'slow', heights:Height[], boss = 1 as 1|2|3) {
  const progress = boss===3 ? readWanted({
    bossId:3,hp:104,completed:[{bossId:1,hp:0,defeated:true},{bossId:2,hp:0,defeated:true}],
  }) : undefined;
  let s=fightAssist(startFight(true,progress,boss===1?5:8),assist);
  const dt=Math.round(1000/hz);
  for(let i=0;s.phase==='fight';i++) s=stepFight(fightTap(s,heights[i%heights.length]),dt);
  return s;
}

it.each<Height[][]>([[['mid']], [['high']], [['low']], [['mid','high','low','mid']]])(
  'wears down all three plates and can defeat the boss with %j', heights=>{
    const s=bot(4,'normal',heights);
    expect(s).toMatchObject({ phase:'won', hp:0, notes:{ hp:0, defeated:true, partBreakBits:7 } });
  },
);

it('caps the value of faster taps and lets slow assisted taps beat even the third boss', () => {
  for(const boss of [1,3] as const) {
    const outcomes=[bot(1.2,'slow',['mid'],boss),bot(2,'normal',['mid'],boss),bot(4,'normal',['mid'],boss)];
    expect(outcomes.map(s=>s.phase)).toEqual(['won','won','won']);
    expect(outcomes.map(s=>s.notes.partBreakBits)).toEqual([7,7,7]);
    expect(Math.max(...outcomes.map(s=>s.now)) / Math.min(...outcomes.map(s=>s.now))).toBeLessThan(1.65);
  }
});

it('auto-guards without costing HP, plates or taps, and persists integer progress at timeout', () => {
  const start=startFight(true,readWanted({hp:22,partBreakBits:1,breached:true,reflected:true}),4);
  const guard=stepFight(start,5650);
  expect(guard).toMatchObject({ hp:22, foe:'strike', guardAt:5650, notes:{partBreakBits:1} });
  expect(stepFight(fightTap(guard,'mid'),130).hp).toBeLessThan(22);
  const before=stepFight(fightTap(guard,'mid'),250);
  const end=stepFight(before,45000);
  expect(end).toMatchObject({phase:'escaped',now:45000});
  expect(end.notes).toEqual(before.notes);
  expect(startFight(true,end.notes).hp).toBe(before.hp);
  expect(startFight(true,end.notes).notes.partBreakBits).toBe(1);
});

it('resolves frame drops identically and discards queued attacks on a knockout', () => {
  const s=fightTap(fightTap(startFight(true,readWanted({hp:1})),'mid'),'high');
  const one=stepFight(s,45000);
  let chunks=s;
  for(let i=0;i<50;i++) chunks=stepFight(chunks,17);
  expect(one).toEqual(chunks);
  expect(one).toMatchObject({now:125,phase:'won',buffer:null,follow:null,hp:0});
});
