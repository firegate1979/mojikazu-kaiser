import { describe, expect, it, vi } from 'vitest';
import { consumeBoost, grantPatrol, progression, recordWantedVictory, redeemVoucher, tuneWeapon, voucherChoices, voucherDrop } from './progressionV91';
import { newPilotSave, persistPilotSave, readPilotSave } from './pilotProfiles';
import { type Save, type SugorokuRun, completeMission, completeSugoroku, makeSugorokuRun, readSave, withToday } from './save';
import { boardReducer, currentBoardChallenge } from './sugoroku';

const read=(s:Save)=>readSave({getItem:()=>JSON.stringify(s)});
function finished(previous:Save) {
  const run:SugorokuRun={...makeSugorokuRun(previous,()=>.31,false),learningVersion:1};
  let board=run.board;
  for(let i=0;i<200&&board.phase!=='complete';i++){
    const b=board;
    board=b.phase==='idle'?boardReducer(b,{type:'roll',value:6})
      : b.phase==='moving'?boardReducer(b,b.v===3?{type:'step',turn:b.turn,pos:b.pos}:{type:'step'})
      : b.phase==='branch'?boardReducer(b,{type:'choose',branch:'reward'})
      : b.phase==='question'?boardReducer(b,{type:'solve',index:b.solved,slotId:currentBoardChallenge(b)?.slotId})
      : boardReducer(b,{type:'resume'});
  }
  expect(board.phase).toBe('complete');
  return {...run,board};
}

describe('v9.1 across Board and persistence boundaries',()=>{
  it('grants fixed base once before the theater, with no random draft',()=>{
    const previous=newPilotSave('ao');
    const board=finished(previous);
    const random=vi.fn(()=>{throw Error('unexpected roll');});
    const end={...previous,sugoroku:board};
    const reward=completeSugoroku(end,random);
    expect(random).not.toHaveBeenCalled();
    expect(progression(reward)).toMatchObject({xp:4,cores:0,stamps:0,vouchers:0,boost:0});
    expect(reward.sugoroku).toBeUndefined();
    expect(reward.sugorokuReward).toMatchObject({phase:'theater',qualityTier:0,drops:[]});
    expect(completeSugoroku(read(reward)).sugorokuReward).toEqual(reward.sugorokuReward);
    expect(progression(completeSugoroku(read(reward)))).toEqual(progression(reward));
  });

  it('preserves legacy in-progress compatibility and queued drops',()=>{
    const s=newPilotSave('ao');
    const old={...finished(s),patrolQuality:undefined};
    const result=completeSugoroku({...s,sugoroku:old},()=>.15);
    expect(result.sugorokuReward).toMatchObject({phase:'theater',qualityTier:0,drops:[]});
    expect(read(result).sugorokuReward).toEqual(result.sugorokuReward);
    expect(progression(result)).toMatchObject({xp:4,patrols:1,vouchers:0});
    const quiet=completeMission(s,3,()=>{throw Error('must not roll');},undefined,undefined,'no-capsules');
    expect(quiet.drops).toEqual([]);
    expect(progression(quiet.save)).toMatchObject({xp:0,patrols:0,cores:0,stamps:0});
  });

  it('normalizes old boosts, inventory, pending reveals and economy separately per pilot',()=>{
    const map=new Map<string,string>();
    const disk={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,v:string)=>{map.set(key,v)}};
    const ao={...newPilotSave('ao'),capsuleGauge:19,stars:{'weapon:0':3 as const}};
    persistPilotSave('ao',ao,disk);
    const legacy=readPilotSave('ao',disk);
    expect(progression(legacy)).toMatchObject({cores:1,weaponLevels:{'weapon:0':3},xp:0});
    let next=grantPatrol(grantPatrol(legacy,1),2);
    expect(progression(next)).toMatchObject({cores:6,vouchers:1,boost:2});
    next=consumeBoost(next);
    const choice=voucherChoices(next)[0], drop=voucherDrop(next,choice)!;
    next={...redeemVoucher(next,choice),voucherRevealV91:{serial:choice.serial,drop}};
    persistPilotSave('ao',next,disk);
    const roundTrip=readPilotSave('ao',disk);
    expect(roundTrip.voucherRevealV91?.drop.key).toBe(choice.key);
    expect(progression(roundTrip)).toMatchObject({cores:6,xp:8,boost:0,vouchers:0,redeemed:1});
    expect(redeemVoucher(roundTrip,choice)).toBe(roundTrip);
    expect(progression(tuneWeapon(roundTrip,0,3))).toMatchObject({cores:2,weaponLevels:{'weapon:0':4}});
    expect(progression(withToday(roundTrip,'2030-1-1'))).toEqual(progression(roundTrip));
    expect(read({...next,voucherRevealV91:{serial:9,drop}}).voucherRevealV91).toBeUndefined();
    expect(progression(readPilotSave('riku',disk))).toMatchObject({cores:0,xp:0,vouchers:0,patrols:0,boost:0,redeemed:0});
    expect(readPilotSave('riku',disk).voucherRevealV91).toBeUndefined();
  });

  it('remembers only the first actual win, not the illustrated book card',()=>{
    const p={...newPilotSave('riku'),collected:[0,15]};
    const once=grantPatrol(p,0), won=recordWantedVictory(once);
    expect(progression(won)).toMatchObject({stamps:1,vouchers:0,bossStamp:true});
    expect(recordWantedVictory(won)).toBe(won);
    expect(progression(grantPatrol(won,0))).toMatchObject({stamps:0,vouchers:1});
  });
});
