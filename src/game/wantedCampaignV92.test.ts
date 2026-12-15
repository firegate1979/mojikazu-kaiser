import { expect, it } from 'vitest';
import { newPilotSave, persistPilotSave, readPilotSave, resetPilotSave } from './pilotProfiles';
import {
  assist, pilotTap, readWanted, startPatrol, stepPatrol, wantedBoss, wantedEntries, wantedMedals,
  wantedObservations, wantedTarget, type Patrol,
} from './wanted';

function pair(s:Patrol) {
  const ring=stepPatrol(s,s.cycle ? 4400 : 2000);
  expect(ring.phase).toBe('reflect');
  const guard=pilotTap(ring,'guard');
  expect(guard.phase).toBe('weak');
  return pilotTap(stepPatrol(guard,350),'weak');
}

it('three successive HP-zero wins, never scans or expired clocks, unlock exactly one rival each',()=>{
  let notes=readWanted(undefined);
  expect(wantedEntries(notes).map(x=>x.unlocked)).toEqual([true,false,false]);
  for (const [id,max,card] of [[1,74,15],[2,88,20],[3,104,26]] as const) {
    expect(wantedTarget(notes)).toMatchObject({id,hp:max,card});
    const start=startPatrol(true,notes,7,30,undefined,id);
    expect(start).toMatchObject({wanted:true,hp:max,max,armor:true,breakBit:0});
    expect(wantedBoss(start.notes).id).toBe(id);
    expect(start.notes.partBreakBits ?? 0).toBe(0);
    const first=pair(start);
    expect(first).toMatchObject({hp:max-22,breakBit:1,breakAt:first.now,notes:{partBreakBits:1}});
    const end=stepPatrol(first,30000);
    expect(end.phase).toBe('escaped');
    expect(wantedTarget(end.notes)?.id).toBe(id);
    const replay=startPatrol(true,JSON.parse(JSON.stringify(end.notes)),7);
    expect(replay).toMatchObject({hp:max-22,max,armor:true,breakBit:0,notes:{partBreakBits:1}});
    expect(pilotTap(replay,'weak')).toBe(replay);
    const second=pair(replay);
    expect(second).toMatchObject({breakBit:2,notes:{partBreakBits:3}});
    let final=pair(second);
    expect(final).toMatchObject({breakBit:4,notes:{partBreakBits:7}});
    for (let i=0;i<2 && final.hp;i++) final=pair(final);
    expect(final).toMatchObject({phase:'won',hp:0,breakBit:0,notes:{defeated:true,partBreakBits:7}});
    notes=readWanted(JSON.parse(JSON.stringify(final.notes)));
    expect(wantedBoss(notes).id).toBe(id);
    expect(wantedEntries(notes).filter(x=>x.defeated).map(x=>x.partBreakBits)).toEqual(Array(id).fill(7));
    expect(wantedEntries(notes).filter(x=>x.unlocked)).toHaveLength(Math.min(id+1,3));
    // Reopening a completed Board sortie cannot route that same ticket into the next rival.
    expect(startPatrol(true,notes,7,30,undefined,id)).toMatchObject({wanted:false,hp:36,notes});
    expect(pilotTap(final,'weak')).toBe(final);
  }
  expect(wantedTarget(notes)).toBeNull();
  expect(startPatrol(true,notes)).toMatchObject({wanted:false,notes});
  expect(wantedObservations(notes).normal).toEqual({reflect:13,weak:13});
});

it('v9.1 keeps a wounded rival and known discoveries; no invented assist observations or lost-plate history',()=>{
  const old={mode:'slow',scans:8,reflected:true,breached:true,defeated:false,hp:9};
  expect(readWanted(old)).toEqual(old);
  const won={...old,defeated:true,hp:0};
  expect(wantedMedals(won)).toEqual({reflect:true,break:false,defeat:true});
  const next=startPatrol(true,won);
  expect(next.notes).toMatchObject({mode:'slow',hp:88,bossId:2,reflected:false,scans:0,completed:[{bossId:1,scans:8}]});
  expect(wantedMedals(next.notes)).toEqual(wantedMedals(won));
  expect(wantedObservations(next.notes)).toEqual(wantedObservations(undefined));
  expect(readWanted(next.notes)).toEqual(next.notes);
});

it('rejects corrupt or skipped unlocks, illegitimate breaks and impossible counters',()=>{
  for (const completed of [undefined,[],[{bossId:2,hp:0,defeated:true}],[{bossId:1,hp:1,defeated:true}]]) {
    const notes=readWanted({completed,bossId:3,hp:0,defeated:true,partBreakBits:7});
    expect(notes).toEqual(readWanted(undefined));
    expect(startPatrol(true,notes,7,30,undefined,3).wanted).toBe(false);
  }
  for (const partBreakBits of [-1,'7',8,1.5]) {
    const notes=readWanted({partBreakBits,breached:true,observations:{normal:{reflect:-2,weak:NaN}}});
    expect(wantedMedals(notes).break).toBe(false);
    expect(wantedObservations(notes).normal).toEqual({reflect:0,weak:0});
  }
});

it('only accepted inputs emit discoveries; one real star can detach a plate even on the knockout frame',()=>{
  const idle=startPatrol(true,{hp:8});
  const spam=pilotTap(pilotTap(pilotTap(idle,'guard'),'weak'),'beam');
  expect(wantedMedals(spam.notes)).toEqual({reflect:false,break:false,defeat:false});
  const guard=pilotTap(stepPatrol(spam,2000),'guard');
  expect(wantedMedals(guard.notes)).toEqual({reflect:true,break:false,defeat:false});
  expect(pilotTap(guard,'weak')).toBe(guard);
  const missed=stepPatrol(guard,3200);
  expect(pilotTap(missed,'weak')).toBe(missed);
  expect(wantedObservations(missed.notes).normal).toEqual({reflect:1,weak:0});
  const won=pair(missed);
  expect(won).toMatchObject({phase:'won',breakBit:1,breakAt:won.now,hp:0});
  expect(wantedMedals(won.notes)).toEqual({reflect:true,break:true,defeat:true});
  expect(wantedObservations(won.notes).normal).toEqual({reflect:2,weak:1});
  expect(wantedObservations(missed.notes).normal.weak).toBe(0);
});

it('credits the strongest support used so far in that challenge and resets at the next warning',()=>{
  const normal=stepPatrol(startPatrol(true,undefined,4),2000);
  const guided=stepPatrol(assist(normal,'together'),30000);
  const guard=pilotTap(assist(guided,'normal'),'guard');
  const star=pilotTap(stepPatrol(guard,320),'weak');
  expect(wantedObservations(star.notes).together).toEqual({reflect:1,weak:1});
  expect(wantedObservations(star.notes).normal).toEqual({reflect:0,weak:0});
  const next=pilotTap(stepPatrol(star,4400),'guard');
  const helped=pilotTap(assist(stepPatrol(assist(next,'slow'),500),'normal'),'weak');
  const fresh=pair(helped);
  expect(wantedObservations(fresh.notes)).toEqual({
    together:{reflect:1,weak:1}, normal:{reflect:2,weak:1}, slow:{reflect:0,weak:1},
  });
});

it('a real ordinary reflection counts without touching rival HP, rival discoveries or plates',()=>{
  const before=readWanted({hp:60});
  const after=pair(startPatrol(false,before));
  expect(after.notes).toMatchObject(before);
  expect(wantedMedals(after.notes)).toEqual({reflect:true,break:false,defeat:false});
  expect(wantedObservations(after.notes).normal).toEqual({reflect:1,weak:1});
});

it('real pilot slots preserve separate campaigns, medals and observations, even across the other slot reset',()=>{
  const map=new Map<string,string>();
  const memory={getItem:(key:string)=>map.get(key) ?? null,setItem:(key:string,value:string)=>{map.set(key,value);}};
  const won=pair(startPatrol(true,{hp:12}));
  const second=pair(startPatrol(true,won.notes));
  persistPilotSave('ao',{...newPilotSave('ao'),wanted:second.notes},memory);
  persistPilotSave('riku',newPilotSave('riku'),memory);
  const ao=readPilotSave('ao',memory).wanted;
  expect(ao).toEqual(second.notes);
  expect(wantedMedals(ao)).toEqual({reflect:true,break:true,defeat:true});
  const riku=readPilotSave('riku',memory).wanted;
  expect(wantedMedals(riku)).toEqual({reflect:false,break:false,defeat:false});
  expect(wantedTarget(riku)?.id).toBe(1);
  expect(wantedObservations(riku).normal.reflect).toBe(0);
  resetPilotSave('riku',memory);
  expect(readPilotSave('ao',memory).wanted).toEqual(ao);
});
