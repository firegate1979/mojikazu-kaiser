import { expect, it } from 'vitest';
import { newPilotSave, readPilotSave } from './pilotProfiles';
import { BOARD_SLOT_IDS } from './sugoroku';
import { currentSugorokuQuestion, readSugorokuRun, startJourney, type SugorokuRun } from './save';
import { newTier2Exercise, tier2QuestionFor } from './tier2Practice';
import { newSpatialExercise, spatialQuestionFor } from './spatialPractice';
import { adaptiveBoardKinds, createMission } from '../learning/curriculum';
import { commitStudy } from './studyV90';

it.each([false,true])('preserves saved board questions and practice poses (small steps %s)',small=>{
  const level=3,flag=small?true as const:undefined;
  const save={...newPilotSave('ao'),progressSettings:{preset:'auto',perTheme:{numbers:level,fold:level,turntable:level}}} as const;
  const run=startJourney(save,'ao',()=>.37).sugoroku!;
  for(const kind of ['fold','teens','turntable'] as const){
    const scheduledKinds={...run.scheduledKinds!};
    const prior=BOARD_SLOT_IDS.find(slot=>scheduledKinds[slot]===kind);
    if(prior)scheduledKinds[prior]=scheduledKinds.departure;
    scheduledKinds.departure=kind;
    const board:SugorokuRun={...run,smallStepV133:flag,scheduledKinds,
      study:{ordinal:0,revision:2,level,initialLevel:level,guide:0,fixed:true,opening:3}};
    const q=currentSugorokuQuestion(board);
    expect(q?.kind).toBe(kind);
    const reloaded=readSugorokuRun(JSON.parse(JSON.stringify(board)))!;
    expect(currentSugorokuQuestion(reloaded)).toEqual(q);
    expect(reloaded.smallStepV133).toBe(flag);
  }

  const foldExercise={...newTier2Exercise('fold',undefined,2,2,()=>.72),smallStepV133:flag};
  const fold=tier2QuestionFor('fold',foldExercise);
  const turntable={...newSpatialExercise('turntable',undefined,3,3,()=>.83),smallStepV133:flag};
  const rotor=spatialQuestionFor('turntable',turntable);
  const local={...save,foldExercise:{...foldExercise,progress:{id:fold.id,assisted:true}},
    spatialExercises:{turntable:{...turntable,progress:{id:rotor.id,rotor:{angle:90,bay:1,moved:true}}}}};
  const read=readPilotSave('ao',{getItem:()=>JSON.stringify(local)});
  expect(read.foldExercise?.progress).toEqual(local.foldExercise.progress);
  expect(read.spatialExercises?.turntable?.progress).toEqual(local.spatialExercises.turntable.progress);
  expect(tier2QuestionFor('fold',read.foldExercise!)).toEqual(fold);
  expect(spatialQuestionFor('turntable',read.spatialExercises!.turntable!)).toEqual(rotor);
  if(small&&rotor.kind==='turntable'){
    expect(rotor.house.cols).toBe(3);
    expect(rotor.house.stacks.flat().sort()).toEqual(['blue','blue','red','yellow']);
    expect(rotor.quarters).toBe(2);
  }
});

it('offers novice teens on odd rides while reserving the prerequisite',()=>{
  const save=newPilotSave('ao');
  const complement=createMission('numbers',save,0,()=>.7,0,false,['complement'])[0];
  const known=commitStudy(save,'ao','prior','s',complement,true,true,3,false).learningEngineV1;
  expect(Object.values(adaptiveBoardKinds(1,true,undefined,true))).not.toContain('teens');
  expect(Object.values(adaptiveBoardKinds(1,true,known,false))).not.toContain('teens');
  expect(Object.values(adaptiveBoardKinds(1,true,known,true))).toContain('teens');
});

it('generates unique choices for Lv4 subtraction, including the two-box case',()=>{
  const save=newPilotSave('ao'),seen=new Set<number>();
  for(let i=0;i<80;i++){
    let seed=i;
    const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
    const q=createMission('numbers',{...save,smallStepV133:true,progressSettings:{preset:'auto',perTheme:{numbers:4}}},
      0,random,0,false,['teens'])[0];
    if(q.kind!=='teens')throw Error('Expected teens');
    expect(q.missingOnes).toBe(true);
    expect(new Set(q.options).size).toBe(3);
    expect(q.options).toContain(q.value-10);
    seen.add(q.value);
  }
  expect([...seen].sort()).toEqual([15,16,17,18,19,20]);
});
