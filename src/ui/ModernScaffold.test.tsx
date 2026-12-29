// @vitest-environment jsdom
import {act, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {sound} from '../audio/sound';
import {initialRobot} from '../game/save';
import {createBridgeQuestion,createCargoQuestion} from '../learning/spatial';
import {createStoryQuestion} from '../learning/story';
import {createMora} from '../learning/mora';
import {AnswerScaffold,observeMs,decomposeMs,bridgeCompareMs} from './AnswerScaffold';
import {SpatialMission} from './SpatialMission';
import {StoryMission} from './StoryMission';
import {MoraMission} from './MoraMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),playStory:vi.fn(),cancelStory:vi.fn(),stopVoice:vi.fn()}}));
vi.mock('../three/SpatialStage3D',()=>({SpatialPresentation:()=>null,SpatialSvg:()=>null}));
let root:ReturnType<typeof createRoot>;
const host=document.createElement('main');
const button=(selector:string)=>host.querySelector<HTMLButtonElement>(selector)!;
const tick=(ms:number)=>act(()=>{vi.advanceTimersByTime(ms);});
const gate=()=>button('[data-answer-scaffold]').dataset;
const onCommit=vi.fn(),onSolve=vi.fn(),onProgress=vi.fn(),onVariant=vi.fn();
const props={onCommit,onSolve,onProgress,robot:initialRobot,stars:0,reduced:true,voiceAllowed:false};
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(host);root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());host.remove();
  vi.useRealTimers();vi.clearAllMocks();vi.unstubAllGlobals();
});

it('keeps bridge editing open but submits only after observation, once, regardless of accuracy',()=>{
  const q=createBridgeQuestion(4,()=>0);
  const first=q.target.stacks.findIndex((s,i)=>s.length>q.initial.stacks[i].length);
  const wrong=q.palette.find(color=>color!==q.target.stacks[first][q.initial.stacks[first].length]);
  act(()=>root.render(<AnswerScaffold question={q} onVariant={onVariant}><SpatialMission question={q} {...props}/></AnswerScaffold>));
  act(()=>button('[data-block-color="'+wrong+'"]').click());
  act(()=>button('[data-spatial-cell="'+first+'"]').click());
  const check=button('[data-bridge-tool=check]');
  expect(onProgress).toHaveBeenCalledTimes(1);
  expect(check.disabled).toBe(true);
  tick(observeMs);
  expect(check.disabled).toBe(false);
  act(()=>{check.click();check.click();});
  expect(gate().misses).toBe('1');
  expect(onProgress.mock.lastCall![0].wrong).toBe(1);
  expect(onCommit).not.toHaveBeenCalled();
  tick(bridgeCompareMs-1);
  expect(onVariant).not.toHaveBeenCalled();
  tick(1);
  expect(onVariant).toHaveBeenCalledExactlyOnceWith(1);
});

it('ignores a correct tap queued right behind a miss, then grades the new cargo by semantic index',()=>{
  const old=createCargoQuestion(2,91),fresh=createCargoQuestion(2,16);
  function Trial(){
    const [q,setQ]=useState(old);
    return <AnswerScaffold question={q} onVariant={()=>setQ(fresh)}>
      <SpatialMission key={q===old?'a':'b'} question={q} {...props}/>
    </AnswerScaffold>;
  }
  act(()=>root.render(<Trial/>));
  const choice=(i:number)=>button('[data-spatial-choice="'+i+'"]');
  tick(observeMs);
  act(()=>{choice((old.answer+1)%old.choices.length).click();choice(old.answer).click();});
  expect(onCommit).not.toHaveBeenCalled();
  expect(gate().phase).toBe('hint');
  tick(decomposeMs);
  expect(gate().revision).toBe('1');
  expect(choice(fresh.answer).disabled).toBe(true);
  expect(button('[data-spatial-choice]').dataset.spatialChoice).not.toBe('0');
  tick(observeMs);
  expect(button('[data-choice-state]')).toBeNull();
  act(()=>choice(fresh.answer).click());
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(true,1,0);
  expect(gate().assisted).toBe('true');
});

it('keeps story cards hidden while listening and replaying, even after the gate timer',async()=>{
  const q=createStoryQuestion(1,()=>.21);
  let end!:(ok:boolean)=>void;
  vi.mocked(sound.playStory).mockImplementation(()=>new Promise(resolve=>{end=resolve;}));
  await act(async()=>root.render(<AnswerScaffold question={q}><StoryMission {...props} voiceAllowed question={q}/></AnswerScaffold>));
  tick(observeMs);
  expect(button('[data-story-choice],[data-answer-help]')).toBeNull();
  await act(async()=>end(true));
  expect(button('[data-story-choice]')).not.toBeNull();
  await act(async()=>button('[data-story-replay]').click());
  expect(button('[data-story-choice],[data-answer-help]')).toBeNull();
  await act(async()=>end(false));
  expect(gate().practiceOnly).toBe('true');
  act(()=>button('[data-story-choice="'+q.answer[0]+'"]').click());
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(false,2,0,false);
});

it('records silent mora practice without placing a solution badge on any choice',()=>{
  const q=createMora(1,()=>.2);
  if(q.task!=='first')throw Error('expected first');
  const done=vi.fn();
  act(()=>root.render(<AnswerScaffold question={q}><MoraMission question={q} voiceAllowed={false}
    onSolve={onSolve} onMiss={vi.fn()} onPracticeComplete={done}/></AnswerScaffold>));
  expect(gate().practiceOnly).toBe('true');
  expect(button('.mora-pick[data-guide]')).toBeNull();
  tick(observeMs);
  act(()=>button('[data-option="'+q.answer+'"]').click());
  expect(done).toHaveBeenCalledTimes(1);
  expect(onSolve).not.toHaveBeenCalled();
});
