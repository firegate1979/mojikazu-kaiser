import { expect,it } from 'vitest';
import { seek } from '../../browser-tests/tier1';
import { newPilotSave,pilotSaveKey,readPilotSave } from '../game/pilotProfiles';
import { currentSugorokuQuestion,makeSugorokuRun,prepareBoardStudy,prepareCognitiveFoundation,startCognitive,commitSugorokuAnswer } from '../game/save';
import { boardFoundationId,frozenFoundation,rememberFoundationChoice,settleFoundation } from '../game/foundationSlots';
import { currentBoardChallenge } from '../game/sugoroku';
import { commitFoundation,energyPlacement,foundationMode,newFoundation,planLesson,supportedKana,type FoundationV1 } from './foundation';
import { recordLearning, learningOffer } from './learningEngine';

it.each([1,4,4073])('blocks abstract complements for seed %i at every mandatory/flexible entry',seed=>{
  const ao=newPilotSave('ao');
  for(const policy of ['auto','on'] as const) for(const fixed of [false,true]) {
    const initial={...newFoundation('ao'),policy:{numbers:policy,kana:policy}};
    const base={...ao,foundationV1:initial,progressSettings:fixed?{preset:'auto' as const,perTheme:{numbers:4 as const,compose:4 as const}}:undefined};
    const run={...makeSugorokuRun(base,()=>0,undefined,3,6),seed};
    const final=seek(run,'final-charge');
    expect(currentSugorokuQuestion(final)).toMatchObject({kind:'complement'});
    for (const revision of [0,1,2]) {
      const started=prepareBoardStudy({...base,sugoroku:{...final,study:{ordinal:final.board.solved,revision,level:3,initialLevel:3,guide:0,fixed}}});
      expect(frozenFoundation(started,'board',boardFoundationId(final))?.plan).toMatchObject({kind:'fill',stage:'A',total:3});
    }
    for (const kind of ['compose','complement','teens'] as const)
      expect(planLesson('ao',initial,{kind},seed)).toMatchObject({kind:'fill',stage:'A',total:3});
    const practice=prepareCognitiveFoundation(startCognitive(base,'compose',()=>0));
    expect(frozenFoundation(practice,'practice',practice.cognitiveRun?.id)?.plan).toMatchObject({kind:'fill',stage:'A',total:3});
  }
});

it.each([[1,1,1,0],[2,2,0,0],[3,2,0,1]])('6枠4個で %i を選んだときの配置と過不足', (selected,placed,open,spill) => {
  expect(energyPlacement(6,4,selected)).toEqual({placed,open,spill});
});

it('walks 3→4→5 and requires distinct sessions, exact matches and separate numeric probes',()=>{
  let s=newFoundation('ao');
  for(const [i,total] of [3,4,5].entries()) {
    const plan=planLesson('ao',s,{kind:'compose'},i)!;
    expect(plan).toMatchObject({kind:'fill',stage:'A',total});
    s=commitFoundation(s,{id:'A:'+i,source:'compose',plan},'same','filled');
  }
  expect(s.stage).toBe('B');
  const solve=(state:FoundationV1,i:number,session:string)=>{
    const plan=planLesson('ao',state,{kind:'compose'},i*523)!;
    return commitFoundation(state,{id:'B:'+i,source:'compose',plan},session,plan.kind==='probe'?'probe-correct':'independent');
  };
  for(let i=0;i<5;i++)s=solve(s,i,'first');
  expect(s.stage).toBe('B');
  expect(planLesson('ao',s,{kind:'compose'},9)?.kind).toBe('fill');
  for(let i=5;i<12&&s.stage==='B';i++)s=solve(s,i,'second');
  expect(s.coverage.objectToNumber).toEqual([1,2,3]);
  expect(s.stage).toBe('B-fade');
});

it('preserves the frozen lesson and first card across a save, learns once, and leaves legacy mastery and parts intact',()=>{
  const base=newPilotSave('ao');
  const run=seek({...makeSugorokuRun(base,()=>0,undefined,3,6),seed:4073},'final-charge');
  let s=prepareBoardStudy({...base,plays:7,stamps:5,sugoroku:run,foundationV1:{...newFoundation('ao'),stage:'B',total:5}});
  const id=boardFoundationId(run), lesson=frozenFoundation(s,'board',id)!;
  const plan=lesson.plan;
  if(plan.kind!=='fill')throw Error('Expected an energy slot');
  const wrong=plan.choices.find(n=>n!==plan.total-plan.held)!;
  s=rememberFoundationChoice(s,'board',id,wrong);
  s=readPilotSave('ao',{getItem:key=>key===pilotSaveKey('ao')?JSON.stringify(s):null});
  expect(frozenFoundation(s,'board',id)).toMatchObject({...lesson,firstChoice:wrong});
  s=settleFoundation(s,'ao',lesson,'day:1','spill');
  expect(settleFoundation(s,'ao',lesson,'day:1','independent')).toBe(s);
  const updated=commitSugorokuAnswer({...s,sugoroku:{...s.sugoroku!,pending:{index:run.board.solved,
    slotId:currentBoardChallenge(run.board)!.slotId,first:false,charge:1,eligible:false}}});
  expect(updated.sugoroku?.board.solved).toBe(run.board.solved+1);
  expect(updated).toMatchObject({plays:7,stamps:5,owned:base.owned,numbers:base.numbers});
  expect(updated.foundationV1?.window).toHaveLength(1);
});

it('does not use starter kana or old mastery as grounds for an audio-only challenge',()=>{
  const read={kind:'read',value:'あ',support:false,options:['い','あ','し','の'],prompt:'',voice:''} as const;
  const q={...read,options:[...read.options]};
  expect(supportedKana(q,'ao')).toMatchObject({support:true,value:'あ'});
  expect(supportedKana(q,'riku')).toBe(q);
  expect(foundationMode(undefined,'ao','kana')).toBe('auto');
  expect(foundationMode(undefined,'riku','numbers')).toBe('off');
});

it.each(['ao','riku'] as const)('lowers %s one level per two misses, then offers the cue at the floor',owner=>{
  let engine:ReturnType<typeof recordLearning>;
  const seen=[];
  for(let i=0;i<6;i++) {
    engine=recordLearning(engine,{owner,skill:'compose',id:'q'+i,fact:'f'+i,
      level:learningOffer(engine,'compose',3).level,session:'s',outcome:'supported'});
    seen.push(learningOffer(engine,'compose',3));
  }
  expect(seen.map(o=>[o.recommended,o.level,o.guide])).toEqual([[3,3,0],[2,2,0],[2,2,0],[1,1,0],[1,1,0],[1,1,2]]);
});
