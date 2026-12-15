import { describe, expect, it } from 'vitest';
import { grantPatrol, progression, recordWantedVictory, setAcceleration } from './progressionV91';
import { punchAt, rewardCues as cue, rewardVisual } from './rewardVisualV93';
import { newSave,readSave,type Save,type SugorokuReward } from './save';

describe('v9.3 ごほうびは保存済みの内訳から描画するだけ',()=>{
  it('keeps a normal and an accelerated stamp on separate beats and resets only after use',()=>{
    const once=grantPatrol(newSave(),1);
    const twice=grantPatrol(once,2);
    const fast=rewardVisual(twice,2,true);
    expect(fast).toMatchObject({held:1,count:3,accelerated:true,issued:true});
    expect([0,cue.stamp,cue.extra].map(t=>punchAt(fast,t))).toEqual([1,2,3]);
    const held=grantPatrol(twice,1);
    expect(progression(held).vouchers).toBe(1);
    expect(rewardVisual(held,1)).toMatchObject({held:0,count:1,issued:false});
    const normal=grantPatrol(setAcceleration(once,false),2);
    expect(rewardVisual(normal,2)).toMatchObject({held:1,count:2,issued:false});
    expect(rewardVisual(grantPatrol(normal,2),2)).toMatchObject({held:2,count:3,issued:true});
    const boss=recordWantedVictory(grantPatrol(once,0));
    expect(rewardVisual(boss,0,true)).toMatchObject({held:1,count:3,issued:true});
  });

  it('only announces an actual mech threshold, never a weapon tune or a later max-level patrol',()=>{
    const levels=[];
    let s=newSave();
    for(let n=0;n<7;n++){
      s=grantPatrol(s,0);
      levels.push(rewardVisual(s,0).levelUp);
    }
    expect(levels).toEqual([true,true,true,false,true,false,false]);
  });

  it('never replays the full row for an unrelated remaining voucher; legacy receipts are still valid',()=>{
    const s=grantPatrol(grantPatrol(newSave(),1),2);
    const reward:SugorokuReward={v:1,theme:0,atDistance:1,tripDistance:1,phase:'patrol-rewards',capsuleIndex:0,
      qualityTier:2,stampBonus:true,fullMovie:false,drops:[],ownedBefore:s.owned,card:null};
    const read=(receipt?:string):Save=>readSave({getItem:()=>JSON.stringify({...s,sugorokuReward:{...reward,receipt}})});
    expect(read().sugorokuReward).toEqual(reward);
    const redeemed={...s,progressionV91:{...progression(s),vouchers:0,redeemed:1}};
    expect(rewardVisual(redeemed,2,true)).toMatchObject({issued:false,count:0,accelerated:false});
    expect(read('unknown').sugorokuReward?.receipt).toBeUndefined();
    expect(read('seen').sugorokuReward?.receipt).toBe('seen');
    const used=read('used');
    expect(progression(used)).toEqual(progression(s));
    expect(rewardVisual(used,2,true)).toMatchObject({held:0,count:0,issued:false,accelerated:false});
  });
});
