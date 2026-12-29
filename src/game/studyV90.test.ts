import { describe, expect, it } from 'vitest';
import { newPilotSave, persistPilotSave, pilotSaveKey, readPilotSave } from './pilotProfiles';
import { currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy, readSugorokuRun } from './save';
import { commitStudy, stateForStudy, studyOffer, updateStudyAttempt } from './studyV90';
import { learningFact } from '../learning/learningEngine';
import { createCompose } from '../learning/compose';
import type { Question } from '../learning/curriculum';
import { recordParentAnalyticsObservation } from './parentAnalyticsV1';

const cargoQuestion=(v:number):Question=>({kind:'count', value:v, options:[v,1,2], skin:'belt',
  prompt:'ひかる コアは いくつ？',voice:'ひかる コアは いくつ？',adaptiveLevel:3});

describe('v9.0 study in the saved game',()=>{
  it('same slot and owner get one fresh transfer, not a second award or a different pilot record',()=>{
    const q=createCompose(1,()=>.1), other=createCompose(1,()=>.87);
    expect(learningFact(q)).not.toBe(learningFact(other));
    const initial=newPilotSave('ao');
    const hinting=updateStudyAttempt(initial,'ao','practice:a',q,{revision:0,misses:1,assisted:true,hinting:true},{level:1});
    const during=stateForStudy(hinting,'practice:a');
    expect(during).toMatchObject({revision:0,misses:1,hinting:true});
    const changed=updateStudyAttempt(hinting,'ao','practice:a',q,{...during,revision:1,hinting:false});
    const recorded=commitStudy(changed,'ao','practice:a','practice-session:1',other,true,true);
    expect(recorded.learningEngineV1?.skills.compose.recoveredTransfer).toBe(1);
    expect(commitStudy(recorded,'ao','practice:a','practice-session:1',other,true,true)).toBe(recorded);
    expect(commitStudy(changed,'riku','practice:a','practice-session:1',other,true,true)).toBe(changed);
  });
  it('prepares a new deterministic Board offer, but does not reassign legacy questions',()=>{
    const s=newPilotSave('ao');
    const run=makeSugorokuRun(s,()=>.4);
    const legacy=currentSugorokuQuestion(run);
    expect(legacy?.kind).toBe('complement');
    expect(prepareBoardStudy({...s,sugoroku:run}).sugoroku?.study).toBeUndefined();
    const offered=prepareBoardStudy({...s,sugoroku:{...run,learningVersion:1}}).sugoroku!;
    expect(offered.study).toMatchObject({ordinal:0,revision:0});
    const fresh={...offered,study:{...offered.study!,revision:1}};
    const reloaded=readSugorokuRun(JSON.parse(JSON.stringify(fresh)));
    expect(reloaded?.study).toEqual(fresh.study);
    expect(learningFact(currentSugorokuQuestion(reloaded!)!)).toBe(learningFact(currentSugorokuQuestion(fresh)!));
    expect(learningFact(currentSugorokuQuestion(fresh)!)).not.toBe(learningFact(legacy!));
  });
  it('two struggles lower the next offer by one level for good; saved collections and other pilot are untouched',()=>{
    let a=newPilotSave('ao');
    a=commitStudy(a,'ao','first','session',cargoQuestion(7),false,true,3,false);
    a=commitStudy(a,'ao','second','session',cargoQuestion(8),false,true,3,false);
    expect(studyOffer(a,cargoQuestion(9))).toMatchObject({level:2,guide:0,recommended:2});
    expect(studyOffer(a,cargoQuestion(9),{preset:'auto',perTheme:{numbers:3}})).toMatchObject({level:3,fixed:true});
    const storage=new Map<string,string>();
    persistPilotSave('ao',a,{setItem:(k,v)=>void storage.set(k,v)});
    expect(readPilotSave('ao',{getItem:k=>storage.get(k)??null}).owned).toEqual(newPilotSave('ao').owned);
    expect(readPilotSave('riku',{getItem:k=>storage.get(k)??null}).learningEngineV1).toBeUndefined();
    storage.set(pilotSaveKey('riku'),JSON.stringify({...newPilotSave('riku'),learningEngineV1:a.learningEngineV1,distance:4}));
    expect(readPilotSave('riku',{getItem:k=>storage.get(k)??null})).toMatchObject({distance:4,learningEngineV1:undefined});
  });
});

it('starts teens at Lv1, resets a skipped track once, and preserves the totals and fixed offers',()=>{
  const initial=newPilotSave('ao');
  const hard={kind:'teens',value:19,options:[16,17,19],prompt:'',voice:''} as const;
  const q:Question={...hard,options:[...hard.options]};
  expect(studyOffer(initial,q)).toMatchObject({level:1,fixed:false});
  expect(studyOffer(initial,q,{preset:'auto',perTheme:{numbers:3}})).toMatchObject({level:3,fixed:true});
  const skipped=commitStudy(initial,'ao','q1','s1',q,true,true,4,false);
  const read=(s:typeof skipped)=>readPilotSave('ao',{getItem:()=>JSON.stringify(s)});
  const reset=read(skipped);
  expect(reset.learningEngineV1?.skills.teens).toMatchObject({recommended:1,guide:0,window:[],independent:1});
  expect(reset.learningEngineV1?.skills.teens.byMode).toHaveProperty('zpd:teens1');
  const advanced=structuredClone(reset);
  advanced.learningEngineV1!.skills.teens.recommended=3;
  expect(read(advanced).learningEngineV1?.skills.teens.recommended).toBe(3);

  const introduced=recordParentAnalyticsObservation(skipped,'ao',{
    day:'2025-01-02',kind:'teens',mode:'teens',level:2,lane:'fixed',source:'board',outcome:'supported',fact:'old',session:'s0',
  });
  const updated=recordParentAnalyticsObservation(introduced,'ao',{
    day:'2025-03-03',kind:'count',mode:'count',level:1,lane:'auto',source:'board',outcome:'independent',fact:'new',session:'s2',
  });
  expect(read(updated).learningEngineV1?.skills.teens.recommended).toBe(4);
});
