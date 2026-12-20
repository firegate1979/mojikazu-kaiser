import { expect, it } from 'vitest';
import { BUFFER_MS, fightAssist, fightClashProgress, fightFlick, fightHold, fightRelease, fightTap, flick, heightBands, hitHeight, startFight, stepFight, type Height } from './fight';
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
    expect(outcomes.every(s=>s.now < s.limit)).toBe(true);
    // Once the move and its buffer are saturated, more taps cannot multiply DPS.
    expect(outcomes[2].now / bot(8,'normal',['mid'],boss).now).toBeLessThan(1.65);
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

it.each([0,1,2,12,7,3])('keeps a complete four-tap cycle balanced at the same AP with weapon %i', weapon => {
  let s = startFight(false,undefined,5,45,undefined,undefined,false,weapon);
  for (let i=0; i<4; i++) s=stepFight(fightTap(s,'mid'),570);
  expect(s.combo).toBe(4);
  expect(36-s.exactHp).toBeCloseTo(8);
  expect(s.charge).toBe(4);
});

it('upgrades at 400ms, fires once on release or at 1050ms, and can cancel', () => {
  const start = fightHold(fightTap(startFight(false,undefined),'mid'));
  expect(stepFight(start,399).action).not.toBe('charge');
  const charging = stepFight(start,400);
  expect(charging.action).toBe('charge');
  expect(stepFight(fightRelease(charging,false),1200).impact).toBe(1);
  const released=stepFight(fightRelease(charging),520);
  expect(released).toMatchObject({impact:2,charge:2});
  expect(stepFight(start,1049).action).toBe('charge');
  const full=stepFight(start,1050);
  expect(full.hero).toMatchObject({kind:'shot',scale:1});
  expect(stepFight(full,1500).impact).toBe(2);
});

it('upgrades any cancellable windup into a forward rush and classifies short and lateral movement', () => {
  expect(flick(0,-27,0,-100,390)).toBeNull();
  expect(flick(0,-39,0,-100,390)).toBe('rush');
  expect(flick(80,0,0,-100,390)).toBe('dodge');
  expect(flick(0,39,0,-100,390)).toBe('dodge');
  const mid=stepFight(fightHold(fightTap(startFight(true,undefined),'mid')),30);
  const rush=fightFlick(mid,'rush');
  expect(rush).toMatchObject({action:'ram',holdAt:null,hero:{kind:'rush'}});
  const hit=stepFight(rush,260);
  expect(hit).toMatchObject({impact:1,plates:{1:2},stagger:3});
});

it('allows a dodge and a one-plate counter inside 1.7 seconds', () => {
  const tele=stepFight(startFight(true,undefined),4500);
  const dodge=fightFlick(tele,'dodge');
  expect(dodge).toMatchObject({foe:'idle',action:'dash',counterUntil:6200,hp:74});
  const committed=fightTap(stepFight(dodge,1650),'mid');
  expect(stepFight(committed,250)).toMatchObject({reflections:1,notes:{partBreakBits:4}});
  expect(fightTap(stepFight(dodge,1700),'mid').hero?.kind).toBe('tap');
});

it.each(['normal','slow','together'] as const)('%s clash guarantees a plate and down even without secondary input', mode => {
  const tele=stepFight(fightAssist(startFight(true,undefined),mode),mode==='normal'?5500:6250);
  let s=stepFight(fightTap(tele,'mid'),150);
  expect(s.clash).not.toBeNull();
  expect(fightClashProgress(s)).toBe(.5);
  const quick=s;
  s=stepFight(s,4201);
  expect(s).toMatchObject({foe:'down',clash:null,notes:{partBreakBits:4}});
  s=quick;
  for (let i=0;i<6;i++) s=fightTap(s,'mid');
  expect(s).toMatchObject({clash:null,foe:'down',reflections:1,notes:{partBreakBits:4}});
});

it('staggers with three lows, launches with a high and follows up at 1.3×', () => {
  let s=startFight(false,undefined,4);
  for (let i=0;i<3;i++) s=stepFight(fightTap(s,'low'),350);
  expect(s).toMatchObject({foe:'down',stagger:0});
  s=stepFight(fightTap(s,'high'),420);
  expect(s.airborneUntil).toBeGreaterThan(s.now);
  const before=s.exactHp;
  s=stepFight(fightTap(s,'high'),260);
  expect(s.hero?.air).toBe(true);
  expect(before-s.exactHp).toBeCloseTo(3*1.3);
});
