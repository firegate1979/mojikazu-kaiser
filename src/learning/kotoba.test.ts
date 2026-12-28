import {expect,it} from 'vitest';
import {merge3,stripLocal} from '../cloud/merge3';
import {kaiserRules} from '../cloud/kaiserCloud';
import {newPilotSave} from '../game/pilotProfiles';
import {settleFoundation} from '../game/foundationSlots';
import {kotobaDomains,planKotoba,recordKotoba,validKotobaPlan,type KotobaV1} from './kotoba';

it.each(kotobaDomains)('%s は2回のセッションで進級し、つまずきが続くと一段戻る',domain=>{
  let progress:KotobaV1|undefined;
  const answer=(session:string,independent:boolean)=>{
    const question=planKotoba(progress,domain,101);
    expect(validKotobaPlan(question)).toBe(true);
    progress=recordKotoba(progress,question,session,independent?'kotoba-independent':'kotoba-supported');
  };
  for(let i=0;i<5;i++)answer('morning',true);
  expect(progress?.domains[domain]?.stage).toBe(0);
  answer('evening',true);
  expect(progress?.domains[domain]?.stage).toBe(1);
  for(let i=0;i<5;i++)answer('evening',false);
  expect(progress?.domains[domain]?.stage).toBe(0);
});

it('端末の凍結プランを送らず、2台の別領域の進度と話題を保持する',()=>{
  const base=newPilotSave('ao');
  const listen={id:'tablet:1',source:'board',plan:planKotoba(undefined,'listen',10)};
  const word={id:'phone:1',source:'menu',plan:planKotoba(undefined,'reading',11)};
  const seed=settleFoundation(base,'ao',listen,'tablet','kotoba-independent');
  const local=settleFoundation(seed,'ao',word,'phone','kotoba-independent');
  const remote=settleFoundation(seed,'ao',{...listen,id:'tablet:2',plan:planKotoba(seed.kotobaV1,'dialogue',20)},'tablet','kotoba-independent');
  const merged=merge3(seed,local,remote,{rules:kaiserRules,preferLocal:false});
  expect(Object.keys(merged.kotobaV1!.domains).sort()).toEqual(['dialogue','listen','reading']);
  expect(Object.values(merged.foundationV1!.days!)[0]).toMatchObject({events:3,topics:[1,8,5]});
  const frozen={...merged,foundationV1:{...merged.foundationV1!,lessons:{board:listen}}};
  expect(stripLocal(frozen,kaiserRules).foundationV1?.lessons).toBeUndefined();
});
