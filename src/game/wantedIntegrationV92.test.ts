import { describe, expect, it } from 'vitest';
import { newPilotSave, persistPilotSave, readPilotSave } from './pilotProfiles';
import { grantPatrol, progression, recordWantedVictory } from './progressionV91';
import { type Save } from './save';
import { readWanted, pilotTap, startPatrol, stepPatrol, wantedEntries, wantedMedals, wantedTarget } from './wanted';

function memory() {
  const disk=new Map<string,string>();
  return {getItem:(key:string)=>disk.get(key)??null,setItem:(key:string,value:string)=>{disk.set(key,value)}};
}
function finishFirst(s:Save) {
  let patrol=startPatrol(true,s.wanted,7,30,undefined,1);
  for(let i=0;i<4;i++){
    for(let frame=0;patrol.phase!=='reflect'&&frame<130;frame++)patrol=stepPatrol(patrol,40);
    expect(patrol.phase).toBe('reflect');
    patrol=pilotTap(patrol,'guard');
    patrol=pilotTap(stepPatrol(patrol,320),'weak');
  }
  expect(patrol.phase).toBe('won');
  return patrol.notes;
}

describe('v9.2 release persistence',()=>{
  it('retains the current reward checkpoint and next unlock without double acceleration',()=>{
    const disk=memory();
    const before=grantPatrol(grantPatrol(newPilotSave('ao'),0),0);
    const wanted=finishFirst(before);
    const won={...recordWantedVictory(before),wanted};
    const finished:Save={...won,sugorokuReward:{v:1,theme:1,atDistance:0,tripDistance:0,
      phase:'pilot',capsuleIndex:0,fullMovie:false,drops:[],ownedBefore:[],card:null,
      qualityTier:0,wantedBossId:1,boost:{charge:0,weakBonus:false}}};
    expect(persistPilotSave('ao',finished,disk)).toBe(true);
    const restored=readPilotSave('ao',disk), reward=restored.sugorokuReward;
    expect(reward?.wantedBossId).toBe(1);
    expect(wantedTarget(restored.wanted)?.id).toBe(2);
    expect(startPatrol(true,restored.wanted,7,30,undefined,1).wanted).toBe(false);
    expect(startPatrol(true,restored.wanted,7,30).hp).toBe(88);
    expect(wantedEntries(restored.wanted)[0]).toMatchObject({defeated:true,partBreakBits:7});
    expect(progression(restored)).toMatchObject({vouchers:1,bossDefeated:true,stamps:0,patrols:2});
    expect(recordWantedVictory(restored)).toBe(restored);
    expect(readPilotSave('riku',disk).sugorokuReward).toBeUndefined();
    expect(wantedMedals(readPilotSave('riku',disk).wanted)).toEqual({reflect:false,break:false,defeat:false});
  });

  it('moves an older cleared first boss forward but never fabricates a broken part',()=>{
    const disk=memory();
    const old={...newPilotSave('riku'),wanted:{hp:0,mode:'slow' as const,scans:3,reflected:true,breached:true,defeated:true}};
    persistPilotSave('riku',old,disk);
    const restored=readPilotSave('riku',disk);
    expect(readWanted(restored.wanted).observations).toBeUndefined();
    expect(wantedTarget(restored.wanted)?.id).toBe(2);
    expect(wantedMedals(restored.wanted)).toEqual({reflect:true,break:false,defeat:true});
    expect(progression(restored)).toMatchObject({bossDefeated:true,vouchers:0});
  });
});
