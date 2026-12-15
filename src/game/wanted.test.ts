import { expect, it } from 'vitest';
import {
  assist, patrolEnemy, pilotTap, readWanted, starReady, startPatrol, stepPatrol, type Patrol,
} from './wanted';

it('ignores invalid save fields and never converts malformed HP into a free win', () => {
  const fresh = { hp:74, mode:'normal', scans:0, reflected:false, breached:false, defeated:false };
  for (const hp of [NaN, -10, '0', 0, 5.1, null, 77, Infinity]) {
    expect(readWanted({hp,mode:'fast',scans:-1,reflected:1,breached:1})).toEqual(fresh);
  }
  expect(readWanted({hp:40,defeated:true}).defeated).toBe(false);
  // A genuine v9.1 win now opens the second rival on the next launch.
  expect(startPatrol(true, {hp:0,defeated:true})).toMatchObject({wanted:true,armor:true,hp:88});
});

it.each([true,false])('no input times out with full HP, no victory and no post-timeout damage (wanted=%s)', wanted => {
  const fresh = startPatrol(wanted, undefined);
  expect(fresh.hp).toBe(wanted ? 74 : 36);
  expect(fresh.limit).toBe(wanted ? 35000 : 30000);
  const end = stepPatrol(fresh, fresh.limit);
  expect(end).toMatchObject({ phase:'escaped', hp:fresh.hp, impact:0, action:'idle' });
  expect(patrolEnemy(end, 15).act).toBe('idle');
  for (const key of ['attack','guard','weak','beam','ram'] as const)
    expect(pilotTap(end, key)).toBe(end);
  expect(stepPatrol(end, 5000)).toBe(end);
  expect(stepPatrol(startPatrol(wanted, undefined, 1, 30), 30000).phase).toBe('escaped');
});

it('mashing every damaging control, including beam and train, stops at the armor floor even on max gear', () => {
  let s = startPatrol(true, undefined, 8);
  for (let frame=0; frame<900; frame++) {
    for (const key of ['attack','ram','beam','weak'] as const) s=pilotTap(s,key);
    s=stepPatrol(s,40);
    expect(s.hp).toBeGreaterThanOrEqual(12);
  }
  expect(s).toMatchObject({hp:12, phase:'escaped', armor:true, notes:{ hp:12, defeated:false, breached:false }});
  expect(s.impact).toBeLessThan(50);
  expect(s.notes.scans).toBeGreaterThan(0);
});

it('an early guard, a stale star, a same-instant double press and a guard by itself cannot bypass armor', () => {
  const s = startPatrol(true, {hp:12});
  const early = pilotTap(stepPatrol(s, 1600), 'guard');
  expect(early.phase).toBe('warning');
  const ring = stepPatrol(early, 400);
  expect(ring.phase).toBe('reflect');
  expect(pilotTap(ring, 'weak')).toBe(ring);
  const reflected = pilotTap(ring, 'guard');
  expect(reflected).toMatchObject({phase:'weak', hp:12, notes:{reflected:true,breached:false}});
  expect(pilotTap(reflected,'weak')).toBe(reflected);
  expect(pilotTap(reflected,'guard')).toBe(reflected);
  const missed = stepPatrol(reflected,3200);
  expect(missed.phase).toBe('approach');
  expect(pilotTap(missed,'weak')).toBe(missed);
  expect(pilotTap(missed,'attack').hp).toBe(12);
});

it('replays only HP and notes, enforces fresh timing in each fight, and emits one real knockout', () => {
  const opening = startPatrol(true, undefined);
  const blue = pilotTap(stepPatrol(opening,2000),'guard');
  expect(patrolEnemy(blue,15).act).toBe('block');
  const stunned = stepPatrol(blue,900);
  expect(patrolEnemy(stunned,15).act).toBe('stun');
  const hit = pilotTap(stunned,'weak');
  expect(hit).toMatchObject({hp:58, armor:false, notes:{hp:58,scans:1,reflected:true,breached:true}});
  expect(pilotTap(hit,'weak')).toBe(hit);
  const chipped = stepPatrol(hit,50000);
  expect(chipped.phase).toBe('escaped');
  const next = startPatrol(true,JSON.parse(JSON.stringify(chipped.notes)));
  expect(next).toMatchObject({hp:58, armor:true, phase:'approach', reflections:0});
  expect(pilotTap(next,'weak')).toBe(next);
  for (const hp of [1,8,12]) {
    const last = startPatrol(true, {...next.notes, hp});
    expect(pilotTap(last,'beam').hp).toBe(hp);
    const block = pilotTap(stepPatrol(last,2000),'guard');
    expect(block.hp).toBe(hp);
    const won = pilotTap(stepPatrol(block,300),'weak');
    expect(won).toMatchObject({phase:'won', hp:0, armor:false, notes:{defeated:true,hp:0}});
    expect(patrolEnemy(won,15,1000).act).toBe('down');
    expect(patrolEnemy(won,15,4900).act).toBe('victory');
    expect(pilotTap(won,'attack')).toBe(won);
  }
});

it('slow expands both timing windows; together waits for each deliberate input, not a free hit', () => {
  const normal = stepPatrol(startPatrol(true,undefined),2000);
  const slow = assist(normal,'slow');
  expect(stepPatrol(normal,3000).phase).toBe('approach');
  expect(stepPatrol(slow,3000).phase).toBe('reflect');
  expect(stepPatrol(pilotTap(normal,'guard'),4000).phase).toBe('approach');
  expect(stepPatrol(pilotTap(slow,'guard'),4000).phase).toBe('weak');
  const wait = stepPatrol(assist(normal,'together'),90000);
  expect(wait).toMatchObject({phase:'reflect', hp:74, now:2420});
  expect(pilotTap(wait,'beam')).toBe(wait);
  const ready = stepPatrol(pilotTap(wait,'guard'),90000);
  expect(ready).toMatchObject({phase:'weak', hp:70, now:3220});
  expect(starReady(ready)).toBe(true);
  expect(pilotTap(ready,'weak').hp).toBe(58);
  expect(stepPatrol(assist(ready,'normal'),50000).phase).toBe('escaped');
});

it('an ordinary enemy is winnable and cannot overwrite a saved rival', () => {
  const notes=readWanted({hp:12, reflected:true});
  let s=startPatrol(false,notes);
  expect(s.hp).toBe(36);
  for(let i=0;i<18;i++) s=stepPatrol(pilotTap(s,'attack'),780);
  expect(s.phase).toBe('won');
  expect(s.notes).toEqual(notes);
});

it('dropped frames and mode toggles preserve ring accounting, active time and the last guided star', () => {
  const s=startPatrol(true,undefined);
  let small=s;
  for (let i=0;i<731;i++) small=stepPatrol(small,40);
  expect(small).toEqual(stepPatrol(s,731*40));
  const during = stepPatrol(s,3600);
  expect(assist(assist(during,'slow'),'normal').since).toBeCloseTo(during.since);
  const late:Patrol = { ...assist(during,'together'),now:during.limit-1,since:during.limit-2 };
  const ready = stepPatrol(pilotTap(late,'guard'),10000);
  expect(starReady(ready)).toBe(true);
  expect(pilotTap(ready,'weak').armor).toBe(false);
});

const tier2 = {charge:2, weakBonus:true} as const;
function cycle(s:Patrol) {
  expect(s.phase).toBe('approach');
  const warning = stepPatrol(s, s.cycle ? 4400 : 2000);
  expect(warning.phase).toBe('reflect');
  const reflected = pilotTap(warning,'guard');
  expect(reflected.phase).toBe('weak');
  return pilotTap(stepPatrol(reflected,500),'weak');
}

it('AP7 finishes the full HP74 wanted rival on the fourth deliberate pair, not by waiting', () => {
  let s=startPatrol(true,undefined,7,30);
  for (const hp of [52,30,8,0]) {
    s=cycle(s);
    expect(s.hp).toBe(hp);
  }
  expect(s).toMatchObject({phase:'won',reflections:4,armor:false,notes:{hp:0,defeated:true}});
  expect(s.now).toBeLessThan(30000);
  let starter=startPatrol(true,undefined,4,30);
  for(let i=0;i<4;i++) starter=cycle(starter);
  expect(starter).toMatchObject({phase:'approach',hp:10});
  const escaped=stepPatrol(starter,30000);
  expect(escaped).toMatchObject({phase:'escaped',hp:10,notes:{hp:10,defeated:false}});
});

it.each([4,5,6,7,8,9,10,11])('AP%s scales actual damage and a charged beam, respecting armor', ap=>{
  const s=startPatrol(true,undefined,{ap,shield:2800,charge:3},30,tier2);
  expect(pilotTap(s,'attack').hp).toBe(74-(ap-2));
  expect(pilotTap(s,'ram').hp).toBe(74-(ap-1));
  expect(pilotTap(s,'beam').hp).toBe(74-(ap-1));
  const guard = pilotTap(stepPatrol(s,2000),'guard');
  expect(guard).toMatchObject({hp:74-ap,charge:5,boost:tier2});
  const weak=pilotTap(stepPatrol(guard,300),'weak');
  expect(weak).toMatchObject({hp:74-ap-(ap+8+1),charge:5,bonusHit:true,boost:{charge:2,weakBonus:false}});
  expect(pilotTap(weak,'beam')).toBe(weak);
  const full=pilotTap(stepPatrol(weak,1000),'beam');
  expect(full).toMatchObject({hp:weak.hp-2*ap,charge:0,special:true,boost:{charge:0,weakBonus:false}});
  expect(pilotTap(full,'beam')).toBe(full);
  const last=startPatrol(true,{hp:12},ap,30,tier2);
  expect(pilotTap({...last,charge:5},'beam')).toMatchObject({hp:12,armor:true,boost:{charge:0,weakBonus:true}});
});

it('T2 is two charge lights and a first genuine weak point, never a free guard or repeatable hit',()=>{
  const gear={ap:5,shield:2400,charge:1};
  const s=startPatrol(true,undefined,gear,30,tier2);
  expect(s).toMatchObject({charge:2,armor:true,impact:0});
  const repeated=pilotTap(s,'attack');
  expect(pilotTap(repeated,'attack')).toBe(repeated);
  expect(pilotTap(repeated,'guard').charge).toBe(3);
  const early=pilotTap(stepPatrol(s,2000),'guard');
  expect(pilotTap(early,'weak')).toBe(early);
  const missed=stepPatrol(early,3200);
  expect(missed).toMatchObject({charge:3,hp:69,boost:tier2});
  const hit=cycle(missed);
  expect(hit).toMatchObject({hp:50,boost:{charge:2,weakBonus:false}});
  const again=cycle(hit);
  expect(again).toMatchObject({hp:32,charge:5,bonusHit:false});
  const resumed=startPatrol(true,JSON.parse(JSON.stringify(hit.notes)),gear,30,JSON.parse(JSON.stringify(hit.boost)));
  expect(resumed).toMatchObject({charge:2,armor:true,reflections:0,boost:{weakBonus:false}});
  expect(cycle(resumed)).toMatchObject({hp:32,bonusHit:false});
});

it('T1 keeps the initial light until the full beam is actually used, then cannot refill by reload',()=>{
  let s=startPatrol(true,undefined,4,30,{charge:1,weakBonus:false});
  expect(s.charge).toBe(1);
  for (let i=0;i<4;i++) s=stepPatrol(pilotTap(s,'attack'),800);
  expect(s).toMatchObject({hp:66,charge:5,boost:{charge:1}});
  s=pilotTap(s,'beam');
  expect(s).toMatchObject({special:true,hp:58,charge:0,boost:{charge:0}});
  expect(startPatrol(true,s.notes,4,30,s.boost)).toMatchObject({charge:0,hp:58,armor:true});
});

it('the measured shield and charge numbers affect the same active-time machine as slow mode',()=>{
  const gear={ap:7,shield:2800,charge:3};
  const plus=startPatrol(true,undefined,gear);
  const standard=startPatrol(true,undefined,7);
  expect(stepPatrol(standard,4500).phase).toBe('approach');
  expect(stepPatrol(plus,4500).phase).toBe('reflect');
  expect(pilotTap(stepPatrol(plus,4500),'guard').charge).toBe(3);
  expect(stepPatrol(assist(plus,'slow'),8000).phase).toBe('reflect');
  expect(stepPatrol(assist(standard,'slow'),8000).phase).toBe('approach');
  expect(startPatrol(true,undefined,{ap:999,shield:99999,charge:99})).toMatchObject({power:11,shieldMs:3000,chargeStep:4});
  expect(startPatrol(true,undefined,{ap:NaN,shield:Infinity,charge:-1})).toMatchObject({power:4,shieldMs:2400,chargeStep:1});
});
