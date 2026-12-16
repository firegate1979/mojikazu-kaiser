import { describe, expect, it } from 'vitest';
import { partCatalog } from './parts';
import { newPilotSave, persistPilotSave, readPilotSave } from './pilotProfiles';
import { battleStats, consumeBoost, grantPatrol, mechLevel, progression, recordWantedVictory, redeemVoucher,
  setAcceleration, tuneWeapon, tuningCost, voucherChoices, voucherCoreMode, voucherDrop, type QualityTier } from './progressionV91';
import { newSave, readSave, saveKey, withToday, type Save } from './save';
import { readWanted } from './wanted';

const reload = (s: Save) => readSave({getItem:key => key===saveKey ? JSON.stringify(s) : null});
function patrols(s: Save, ...tiers: QualityTier[]) {
  return tiers.reduce((current,tier)=>grantPatrol(current,tier),s);
}
const voucher = (save: Save) => patrols(save,1,2);
const all = partCatalog.map(p=>p.key);
const initial = () => newPilotSave('ao');

describe('profile-local patrol ledger',()=>{
  it('guarantees the base payment, adds quality and carries only the best unconsumed boost',()=>{
    for (const tier of [0,1,2] as const) {
      const s = grantPatrol(initial(),tier);
      expect(progression(s)).toMatchObject({xp:4,cores:1+tier,patrols:1,stamps:1,boost:tier,vouchers:0});
      expect(progression(reload(s))).toEqual(progression(s));
      expect(s.owned).toEqual(initial().owned);
      expect(s.stamps).toBe(0); // daily counter is managed separately
    }
    const s = patrols(initial(),2,1,0);
    expect(progression(s)).toMatchObject({xp:12,cores:6,boost:2,vouchers:1,stamps:1});
    const spent = consumeBoost(s);
    expect(progression(reload(spent)).boost).toBe(0);
    expect(consumeBoost(spent)).toBe(spent);
    expect(progression(grantPatrol(spent,1)).boost).toBe(1);
  });

  it('enumerates all two-patrol quality pairs, with and without the parental switch',()=>{
    for (const enabled of [true,false]) for (const a of [0,1,2] as const) for (const b of [0,1,2] as const) {
      const one=grantPatrol(setAcceleration(initial(),enabled),a);
      const two=grantPatrol(reload(one),b);
      const early = enabled && a+b>=3;
      expect(progression(one).vouchers).toBe(0);
      expect(progression(two)).toMatchObject({vouchers:Number(early),stamps:early?0:2,xp:8,cores:2+a+b});
      const third=grantPatrol(withToday(two,'2099-1-1'),2);
      expect(progression(third)).toMatchObject({vouchers:1,stamps:early?1:0});
    }
  });

  it('can arm the first cycle before Board play, without granting one free patrol or carrying a late victory forward',()=>{
    const start=reload(recordWantedVictory(initial()));
    expect(progression(start)).toMatchObject({patrols:0,stamps:0,vouchers:0,bossStamp:true,cores:0,xp:0});
    const first=reload(grantPatrol(start,0));
    expect(progression(first)).toMatchObject({patrols:1,stamps:1,vouchers:0,bossStamp:true});
    expect(progression(grantPatrol(first,0))).toMatchObject({patrols:2,stamps:0,vouchers:1,bossStamp:false});
    const late=recordWantedVictory(patrols(initial(),0,0,0));
    expect(progression(patrols(late,0,0))).toMatchObject({patrols:5,stamps:2,vouchers:1,bossStamp:false});
  });

  it('first actual victory before/after the second patrol gives at most one bonus and never mints early',()=>{
    const afterOne=recordWantedVictory(grantPatrol(initial(),0));
    expect(progression(reload(afterOne))).toMatchObject({vouchers:0,bossStamp:true,bossDefeated:true});
    const issued=grantPatrol(reload(afterOne),0);
    expect(progression(issued)).toMatchObject({vouchers:1,bossStamp:false,stamps:0});
    expect(recordWantedVictory(issued)).toBe(issued);
    const next=patrols(issued,0,0);
    expect(progression(recordWantedVictory(next))).toMatchObject({vouchers:1,stamps:2});
    const late=recordWantedVictory(patrols(initial(),0,0));
    expect(progression(late)).toMatchObject({vouchers:1,stamps:0,bossStamp:false});
    const doubled=grantPatrol(recordWantedVictory(grantPatrol(initial(),2)),2);
    expect(progression(patrols(doubled,0,0))).toMatchObject({vouchers:1,stamps:2,bossStamp:false});
    const alreadyIssued=recordWantedVictory(voucher(initial()));
    expect(progression(patrols(alreadyIssued,0,0))).toMatchObject({vouchers:1,stamps:2,bossStamp:false});
  });

  it('switching the accelerator off and back on cannot revive a saved or disabled bonus',()=>{
    const one=grantPatrol(initial(),2);
    for(const off of [setAcceleration(recordWantedVictory(one),false),recordWantedVictory(setAcceleration(one,false))]){
      expect(progression(off)).toMatchObject({quality:0,bossStamp:false,boost:2,bossDefeated:true});
      const two=grantPatrol(setAcceleration(reload(off),true),1);
      expect(progression(recordWantedVictory(two))).toMatchObject({vouchers:0,stamps:2});
      expect(progression(grantPatrol(two,0))).toMatchObject({vouchers:1,stamps:0});
    }
  });

  it('exhausts every six-patrol sequence and possible first victory timing, with no cycle shorter than two or longer than three',()=>{
    for(let n=0;n<729;n++) for(let win=0; win<=6;win++){
      let s=initial(),issued=0,last=0;
      for(let i=1;i<=6;i++){
        s=grantPatrol(s, (Math.floor(n/3**(i-1))%3) as QualityTier);
        if(i===win) s=recordWantedVictory(s);
        const now=progression(s).vouchers;
        if(now!==issued){
          if(now!==issued+1 || i-last<2 || i-last>3) throw Error([n,win,i,issued,last].join('/'));
          last=i; issued=now;
        }
        if(i-last>2) throw Error('third patrol missed');
      }
    }
  });
});

describe('real equipment, not badge count',()=>{
  it('uses XP boundaries and exact AP including weapon rarity, set and cap',()=>{
    expect([0,3,4,7,8,11,12,19,20,24].map(mechLevel)).toEqual([1,1,2,2,3,3,4,4,5,5]);
    const save:Save={...initial(),owned:all,stars:{'shield:0':4,'weapon:1':4}};
    expect(battleStats(save)).toEqual({mechLv:1,weaponLv:1,ap:4,shield:2400,charge:1});
    expect(battleStats(save,{...save.robot,weapon:1}).ap).toBe(7);
    expect(battleStats(patrols(save,0,0,0)).ap).toBe(7);
    const rare={...save.robot,weapon:4,shield:4,wing:4};
    expect(battleStats(save,rare)).toMatchObject({ap:5,shield:2800,charge:3});
    const set={...save.robot,head:5,weapon:4,wing:5,shield:5};
    expect(battleStats(save,set)).toMatchObject({ap:6,shield:2800,charge:3});
    const max=patrols({...save,robot:set,stars:{'weapon:4':4}},0,0,0,0,0,0);
    expect(battleStats(max)).toMatchObject({mechLv:5,weaponLv:4,ap:11});
  });

  it('buys one level for the quoted price, ignores stale taps and unknown weapons, and never spends below zero',()=>{
    expect([1,2,3,4].map(tuningCost)).toEqual([2,3,4,0]);
    let s=grantPatrol(initial(),0);
    expect(tuneWeapon(s,0,1)).toBe(s);
    s=patrols(s,2,2,1); // 9 cores
    expect(tuneWeapon(s,5,1)).toBe(s);
    expect(tuneWeapon(s,-1,1)).toBe(s);
    for(const level of [1,2,3]){
      const before = progression(s);
      const next = tuneWeapon(s,0,level);
      expect(progression(s)).toEqual(before);
      expect(battleStats(next).weaponLv).toBe(level+1);
      expect(progression(next).cores).toBe(before.cores-level-1);
      expect(tuneWeapon(next,0,level)).toBe(next);
      s=reload(next);
    }
    expect(progression(s).cores).toBe(0);
    expect(tuneWeapon(s,0,4)).toBe(s);
    expect(battleStats(s,{...s.robot,weapon:1}).weaponLv).toBe(1);
  });
});

describe('voucher choice, receipt and idempotence',()=>{
  it('only offers missing weapons on first redemption; a stale token cannot spend the next saved voucher',()=>{
    const first = voucher(voucher(initial()));
    const choices = voucherChoices(first);
    expect(choices.map(c=>c.key)).toEqual(['weapon:2','weapon:3','weapon:4','weapon:5','weapon:6','weapon:7']);
    expect(voucherChoices(reload(first))).toEqual(choices);
    expect(redeemVoucher(first,{...choices[0],kind:'cores'})).toBe(first);
    expect(redeemVoucher(first,{...choices[0],key:'head:2'})).toBe(first);
    expect(redeemVoucher(first,{...choices[0],serial:2})).toBe(first);
    const pick = choices[4];
    expect(voucherDrop(first,pick)).toMatchObject({key:pick.key,isNew:true,stars:1,kind:'standard'});
    const after=reload(redeemVoucher(first,pick));
    expect(after.owned).toContain(pick.key);
    expect(after.stars[pick.key]).toBe(1);
    expect(progression(after)).toMatchObject({redeemed:1,vouchers:1});
    expect(redeemVoucher(after,pick)).toBe(after);
    expect(voucherDrop(after,pick)).toBeUndefined();
    expect(voucherChoices(after).map(c=>c.kind)).toEqual(['part','cores']);
    const pending=reload({...after,voucherRevealV91:{serial:1,drop:voucherDrop(first,pick)!}});
    expect(voucherChoices(pending)).toEqual([]);
    expect(redeemVoucher(pending,voucherChoices(after)[0])).toBe(pending);
  });

  it('freezes the old rotation and trophy goal even when a modern weapon is equipped',()=>{
    const catalogue = Object.entries({head:9,wing:9,weapon:8,shield:9,color:7}).flatMap(([slot,size]) =>
      Array.from({length:size},(_,index)=>slot+':'+index));
    const base:Save={...initial(),owned:[...catalogue,'weapon:8'],robot:{...initial().robot,weapon:8},
      stars:Object.fromEntries(catalogue.map(key=>[key,4 as const]))};
    const pending=voucher({...base,owned:base.owned.filter(key=>key!=='head:8' && key!=='wing:8')});
    const quoted=reload({...pending,progressionV91:{...progression(pending),patrols:14,vouchers:1,redeemed:6}});
    expect(voucherChoices(quoted)).toEqual([{kind:'part',key:'head:8',serial:7},{kind:'cores',key:'weapon:8',serial:7}]);
    expect(redeemVoucher(quoted,{kind:'part',key:'head:9',serial:7})).toBe(quoted);
    expect(voucherCoreMode(quoted)).toBe('universal');
    expect(progression(redeemVoucher(quoted,voucherChoices(quoted)[1])).cores).toBe(progression(quoted).cores+2);
    const max=reload(voucher(base));
    expect(voucherChoices(max)).toEqual([{kind:'cores',key:'weapon:8',serial:1}]);
    expect(voucherCoreMode(max)).toBe('crest');
    expect(progression(redeemVoucher(max,voucherChoices(max)[0])).foils).toBe(1);
  });

  it('binds the dedicated reward to the equipped weapon, consumes those cores first and returns any excess at Lv4',()=>{
    const inventory: Save={...initial(),owned:all,stars:{'weapon:0':3}};
    let s=voucher(voucher(voucher(inventory)));
    const pick=voucherChoices(s)[0];
    expect(pick).toMatchObject({kind:'cores',key:'weapon:0',serial:1});
    const other={...s,robot:{...s.robot,weapon:1}};
    expect(redeemVoucher(other,pick)).toBe(other);
    const wallet = progression(s).cores;
    for(let i=1;i<=3;i++){
      const current=voucherChoices(s)[0];
      s=reload(redeemVoucher(s,current));
      expect(redeemVoucher(s,current)).toBe(s);
      expect(progression(s).weaponCores).toMatchObject({'weapon:0':2*i,'weapon:1':0});
    }
    expect(progression(s).cores).toBe(wallet);
    const max=tuneWeapon(s,0,3);
    expect(progression(max)).toMatchObject({cores:wallet+2,weaponCores:{'weapon:0':0}});
    expect(voucherCoreMode(max)).toBe('universal');
    const next=voucher(max);
    expect(progression(redeemVoucher(next,voucherChoices(next)[0])).cores).toBe(progression(next).cores+2);
  });

  it('offers general cores at the current weapon cap and a cosmetic fallback only for a completed collection',()=>{
    const max:Save={...initial(),owned:all,stars:Object.fromEntries(all.map(key=>[key,4 as const]))};
    const fresh=voucher({...max,owned:all.filter(k=>k!=='head:3')});
    expect(voucherChoices(fresh)).toEqual([{kind:'part',key:'head:3',serial:1},{kind:'cores',key:'weapon:0',serial:1}]);
    expect(voucherCoreMode(fresh)).toBe('universal');
    expect(progression(redeemVoucher(fresh,voucherChoices(fresh)[1])).cores).toBe(progression(fresh).cores+2);
    const other = voucher({...fresh,stars:{...fresh.stars,'weapon:1':2},
      progressionV91:{...progression(fresh),weaponLevels:{...progression(fresh).weaponLevels,'weapon:1':2}}});
    expect(voucherCoreMode(other)).toBe('universal');
    expect(voucherChoices(other).map(choice=>choice.kind)).toEqual(['part','cores']);
    const full=voucher(max);
    expect(voucherCoreMode(full)).toBe('crest');
    const receipt=redeemVoucher(full,voucherChoices(full)[0]);
    expect(progression(reload(receipt))).toMatchObject({foils:1,vouchers:0,redeemed:1});
    expect(voucherChoices(receipt)).toEqual([]);
  });
});

describe('legacy, malformed and isolated saves',()=>{
  it('migrates each owned weapon and gauge once and never synthesizes first-victory rewards or rewrites the legacy queue',()=>{
    const legacy:Save={...newSave(),stars:{'weapon:0':3,'weapon:6':4},capsuleGauge:14,
      distance:30,plays:50,collected:[15],wanted:readWanted({defeated:true,hp:0}),
      sugorokuReward:{v:1,theme:0,phase:'capsule',tripDistance:0,atDistance:0,capsuleIndex:0,
        ownedBefore:[],card:null,fullMovie:false,drops:[{...partCatalog[0],kind:'standard',stars:1,isNew:true,upgraded:false}]}};
    const s=reload(legacy);
    expect(progression(s)).toMatchObject({xp:0,patrols:0,cores:1,vouchers:0,bossDefeated:true,weaponLevels:{'weapon:0':3}});
    expect(progression(s).weaponLevels['weapon:6']).toBeUndefined();
    expect(s.sugorokuReward?.drops[0].key).toBe(legacy.sugorokuReward?.drops[0].key);
    const changed=reload({...s,stars:{'weapon:0':4},capsuleGauge:20});
    expect(progression(changed)).toEqual(progression(s));
    const two=patrols(changed,0,0);
    expect(progression(recordWantedVictory(two))).toMatchObject({vouchers:0,cores:3});
    expect(two.sugorokuReward).toEqual(s.sugorokuReward);
  });

  it('bounds impossible spendable credits and rejects foreign or malformed map keys',()=>{
    const s=initial();
    const bad={...s,progressionV91:{v:1,xp:'20',cores:-1,patrols:1,vouchers:30,redeemed:5,stamps:1,
      boost:99,weaponLevels:{'weapon:0':100,'weapon:7':4},weaponCores:{'weapon:8':6,'weapon:0':1.5}}} as unknown as Save;
    expect(progression(reload(bad))).toMatchObject({vouchers:0,redeemed:0,xp:0,cores:0,boost:0,
      weaponLevels:{'weapon:0':1},weaponCores:{'weapon:0':0}});
    expect(voucherChoices(bad)).toEqual([]);
    expect(Object.keys(progression(bad).weaponLevels)).toEqual(['weapon:0','weapon:1']);
  });

  it('retains pending vouchers, levels, boosts and parent switch independently across the twin slots',()=>{
    const map=new Map<string,string>();
    const disk={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>{map.set(key,value);}};
    const ao=setAcceleration(tuneWeapon(voucher(initial()),0,1),false);
    const riku=grantPatrol(newPilotSave('riku'),1);
    persistPilotSave('ao',ao,disk);
    persistPilotSave('riku',riku,disk);
    expect(progression(readPilotSave('ao',disk))).toEqual(progression(ao));
    expect(progression(readPilotSave('riku',disk))).toEqual(progression(riku));
    expect(progression(readPilotSave('riku',disk))).toMatchObject({vouchers:0,boost:1,acceleration:true,weaponLevels:{'weapon:0':1}});
  });
});
