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
  expect(startPatrol(true, {hp:0,defeated:true})).toMatchObject({wanted:false,armor:false,hp:36});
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
