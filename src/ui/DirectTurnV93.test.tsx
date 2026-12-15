// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialRobot } from '../game/save';
import { cleanSpatialInput } from '../game/spatialPractice';
import { createShape } from '../learning/shapes';
import { createTurntableQuestion } from '../learning/spatial';
import { rotateTurntable, rotorFits, rotorHouse, type RotorPose } from '../learning/spatialTurntable';
import { turntableTrain } from '../three/TurntableTrain';
import { AnswerScaffold } from './AnswerScaffold';
import { BrainMission } from './BrainMission';
import { SpatialMission } from './SpatialMission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
vi.mock('../three/SpatialStage3D',()=>({
  SpatialPresentation:({rotorDegrees,onRevealComplete}:{rotorDegrees:number;onRevealComplete:()=>void})=>
    <button data-view={rotorDegrees} onClick={onRevealComplete}/>,
  SpatialSvg:()=> <svg/>,
}));

describe('転車台は選択肢の位置ではなく実体を判定',()=>{
  it('どの型も正しく載せた列車の向きだけが一致し、外側のレールは動かない',()=>{
    for(const level of [1,2,3,4] as const) {
      const templates=new Set<string>();
      for(let seed=0;seed<80;seed++) {
        const q=createTurntableQuestion(level,seed);
        templates.add(q.id.split(':')[2]);
        const station=rotateTurntable(q.house,q.quarters);
        const ends=turntableTrain(station,station,false).filter(b=>!b.rotor);
        expect(ends.length).toBeGreaterThan(0);
        const fits:RotorPose[]=[];
        for(const bay of [0,1] as const) {
          const house=rotorHouse(q,bay);
          expect(turntableTrain(house,station,false).filter(b=>!b.rotor)).toEqual(ends);
          for(const angle of [0,90,180,270] as const) {
            if(rotorFits(q,{bay,angle,moved:true})) fits.push({bay,angle,moved:true});
          }
        }
        expect(fits).toEqual([{angle:q.quarters*90,bay:level<3?0:seed%2,moved:true}]);
        expect(rotorFits({...q,answer:-1,choices:[]},fits[0])).toBe(true);
        expect(rotorFits(q,{...fits[0],moved:false})).toBe(false);
      }
      expect(templates.size).toBe(6);
    }
  });

  it('再開できるのは同じ問題の、存在する車庫と確定角のみ',()=>{
    const q=createTurntableQuestion(4,1);
    const rotor={angle:270,bay:1,moved:true};
    expect(cleanSpatialInput(q,{id:q.id,rotor:{...rotor,arbitrary:1}})).toEqual({id:q.id,rotor});
    expect(cleanSpatialInput(q,{id:'older',rotor})).toBeUndefined();
    for(const invalid of [{angle:45},{angle:-90},{angle:NaN},{bay:2},{moved:'yes'}])
      expect(cleanSpatialInput(q,{id:q.id,rotor:{...rotor,...invalid}})).toEqual({id:q.id});
    const easy=createTurntableQuestion(1,1);
    expect(cleanSpatialInput(easy,{id:easy.id,rotor})).toEqual({id:easy.id});
  });
});

describe('手をはなしてカチッ、提出だけが回答',()=>{
  const host=document.createElement('main');
  const btn=(s:string)=>host.querySelector<HTMLButtonElement>('['+s+']')!;
  const solve=vi.fn(),commit=vi.fn(),miss=vi.fn(),save=vi.fn();
  const click=(s:string)=>act(()=>btn(s).click());
  const tick=(ms:number)=>act(()=>{vi.advanceTimersByTime(ms);});
  let root:ReturnType<typeof createRoot>;
  const pose=()=>btn('data-rotor-dial').dataset.rotorAngle;
  const q=createTurntableQuestion(4,1);
  function Train() {
    const [revision,set]=useState(0);
    const shown=revision?createTurntableQuestion(4,2):q;
    return <AnswerScaffold question={shown} onVariant={set}>
      <SpatialMission question={shown} onProgress={save} onCommit={commit} onSolve={solve}
        robot={initialRobot} stars={0} voiceAllowed={false} reduced/>
    </AnswerScaffold>;
  }
  function board() {
    act(()=>root.render(<Train/>));
    const dial=btn('data-rotor-dial');
    dial.getBoundingClientRect=()=>new DOMRect(0,0,100,100);
    const event=(type:string,x:number,y:number,id=1)=>act(()=>{
      dial.dispatchEvent(Object.assign(new MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:y}),
        {pointerId:id,isPrimary:id===1}));
    });
    return event;
  }
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    vi.useFakeTimers();
    document.body.append(host);
    root=createRoot(host);
  });
  afterEach(()=>{
    act(()=>root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('弧の途中は表示だけ回し、別の指・中断・フォーカス喪失で確定しない',()=>{
    const send=board();
    send('pointerdown',50,5);
    send('pointermove',95,50);
    expect(btn('data-view').dataset.view).toBe('90');
    expect(pose()).toBe('0');
    send('pointerdown',50,50,2); send('pointerup',95,50,2);
    send('pointercancel',95,50);
    expect(btn('data-view').dataset.view).toBe('0');
    send('pointerdown',50,50);
    act(()=>{window.dispatchEvent(new Event('blur'));});
    send('pointerup',92,50);
    expect(save).not.toHaveBeenCalled();
    // Cross the polar seam at the left, clockwise. The synthesized click
    // following pointerup is not a second turn.
    send('pointerdown',5,51); send('pointermove',5,49); send('pointerup',50,5);
    act(()=>{btn('data-rotor-dial').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));});
    expect(pose()).toBe('90');
    send('pointerdown',50,50); send('pointerup',12,50);
    expect(pose()).toBe('0');
    act(()=>{btn('data-rotor-dial').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));});
    expect(pose()).toBe('270');
    expect(save).toHaveBeenCalledTimes(3);
    expect(commit).not.toHaveBeenCalled();
  });

  it('鏡像は同じ角度でも不正解。観察、分解、同じ難度の再挑戦から一度だけ移行',()=>{
    board();
    expect(btn('data-spatial-choice')).toBeNull();
    for(let i=0;i<q.quarters;i++) click('data-rotor-dial');
    expect(btn('data-rotor-fit').disabled).toBe(true);
    tick(1000);
    act(()=>{btn('data-rotor-fit').click();btn('data-rotor-fit').click();});
    expect(commit).not.toHaveBeenCalled();
    expect(btn('data-answer-scaffold').dataset).toMatchObject({phase:'hint',misses:'1',assisted:'true'});
    expect(btn('data-rotor-swap').disabled).toBe(true);
    tick(2000);
    expect(btn('data-answer-scaffold').dataset.revision).toBe('1');
    expect(pose()).toBe('0');
    const second=createTurntableQuestion(4,2);
    for(let i=0;i<second.quarters;i++) click('data-rotor-dial');
    tick(1000);
    act(()=>{btn('data-rotor-fit').click();btn('data-rotor-fit').click();});
    expect(commit).toHaveBeenCalledExactlyOnceWith(true,1,0);
    click('data-view'); click('data-view'); tick(680);
    expect(solve).toHaveBeenCalledExactlyOnceWith(true,1,0);
  });

  it('かたちは45度。反転違いを回すだけでは入らず、入れ替えてから明示してはめる',()=>{
    const piece={...createShape(3,()=>0),target:'L@90',value:'L',options:['L~m','flag','L']};
    act(()=>root.render(<BrainMission question={piece} onMiss={miss} onSolve={solve} reduced/>));
    expect(host.querySelector('.choice,[data-correct]')).toBeNull();
    click('data-turntable-dial');
    expect(btn('data-turntable').dataset.turntableAngle).toBe('45');
    click('data-turntable-dial'); click('data-turntable-fit');
    expect(miss).toHaveBeenCalledTimes(1);
    click('data-turntable-swap');
    expect(solve).not.toHaveBeenCalled();
    click('data-turntable-fit'); click('data-turntable-fit');
    expect(solve).toHaveBeenCalledExactlyOnceWith(false,1);
  });
});
