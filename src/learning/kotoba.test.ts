import {expect,it} from 'vitest';
import {merge3,stripLocal} from '../cloud/merge3';
import {kaiserRules} from '../cloud/kaiserCloud';
import {newPilotSave} from '../game/pilotProfiles';
import {freezeFoundation,settleFoundation} from '../game/foundationSlots';
import {advancedKotoba,kotobaDomains,planKotoba,recordKotoba,validKotobaPlan,type KotobaV1} from './kotoba';
import {newFoundation,planLesson} from './foundation';
import {familiarKana,kanaStart,planKana,recordKana} from './kanaFoundation';
import {readLearningEngine} from './learningEngine';
import type {Question} from './curriculum';

const word:Question={kind:'word',value:'いぬ',icon:'🐶',options:['い','ぬ'],prompt:'いぬ',voice:'いぬ。'};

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

it('plays R1 with limited kana, keeps the saved R2 result window, and opens a practised R2 contrast',()=>{
  const kotobaV1:KotobaV1={v:1,domains:{reading:{stage:1,count:0,window:[]}}};
  let kana={...kanaStart,letters:{あ:{level:8},お:{level:8},い:{level:2}}} as typeof kanaStart;
  const lessonMode={kanaEnabled:true};
  const saved=newPilotSave('ao');
  const foundationV1={...newFoundation('ao'),kanaProgress:kana};
  const oldPlan=planKotoba(kotobaV1,'reading',10,kana);
  const frozen=freezeFoundation({...saved,kotobaV1,foundationV1:{...foundationV1,lessons:{
    board:{id:'slot',plan:oldPlan,source:'station'},
  }}},'board','slot',word,'station');
  expect(frozen.foundationV1?.lessons.board?.plan).toMatchObject({stage:0});
  const board=planLesson('ao',foundationV1,{kind:'word'},10,{kotoba:kotobaV1,kotobaBoard:true});
  expect(board).toMatchObject({kind:'kotoba',stage:0});
  for(let i=0;i<6;i++){
    const plan=planKotoba(kotobaV1,'reading',i,kana,undefined,lessonMode);
    expect(plan.stage).toBe(0);
    const next=settleFoundation({...saved,kotobaV1,foundationV1},'ao',{id:'menu:'+i,source:'menu',plan},'s'+i,'kotoba-independent');
    expect(next.kotobaV1).toBe(kotobaV1);
  }
  const turns=Array.from({length:10},(_,i)=>{
    const plan=planKana(kana,'auto',()=>0,'s'+i);
    kana=recordKana(kana,plan,'s'+i,plan.level===0?'kana-explored':'kana-independent','auto');
    return plan.letter;
  });
  expect(turns.filter(letter=>letter==='あ'||letter==='お')).toHaveLength(3);
  expect(new Set(turns)).toEqual(new Set(['あ','お','い','ぬ']));
  expect(familiarKana(kana)).toEqual(['あ','お']);
  for(let i=10;i<100 && planKotoba(kotobaV1,'reading',10,kana,undefined,lessonMode).stage===0;i++){
    const plan=planKana(kana,'auto',()=>0,'s'+i);
    kana=recordKana(kana,plan,'s'+i,plan.level===0?'kana-explored':plan.comparison?'kana-compared':'kana-independent','auto');
  }
  const ready=planKotoba(kotobaV1,'reading',10,kana,undefined,lessonMode);
  expect(ready.stage).toBe(1);
  expect(ready.item).toBeLessThan(3);
  expect(recordKotoba(kotobaV1,ready,'next','kotoba-independent').domains.reading).toMatchObject({stage:1,count:1});
});

it('starts advanced domains only with kana foundation off',()=>{
  const engine=readLearningEngine({v:1,owner:'ao',skills:{word:{recommended:4,autoInitialized:true,independent:20}}})!;
  expect(advancedKotoba(engine,true)).toBe(false);
  expect(advancedKotoba(engine,false)).toBe(true);
  const base=newPilotSave('ao');
  const save={...base,learningEngineV1:engine};
  const frozen=freezeFoundation(save,'board','word',word,'station');
  const lesson=frozen.foundationV1!.lessons.board!;
  expect(lesson.plan).toMatchObject({kind:'kotoba',stage:0});
  expect(settleFoundation(frozen,'ao',lesson,'s','kotoba-independent').kotobaV1?.domains.reading)
    .toMatchObject({stage:0,count:1});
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
