// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { newPilotSave, type PilotId } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import { assist, pilotTap, readWanted, startPatrol, stepPatrol, windowMs } from '../game/wanted';
import { recordLearning, type LearningOutcome } from '../learning/learningEngine';
import { Parent } from './Parent';

const host=document.createElement('div');
const find=(selector:string)=>host.querySelector<HTMLElement>(selector)!;
let root:ReturnType<typeof createRoot>;
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function mount(ao:Save,riku:Save=newPilotSave('riku')) {
  function Family() {
    const [active,onSelect]=useState<PilotId>('ao');
    const [slots,set]=useState({ao,riku});
    return <Parent save={slots[active]} pilot={{active,onSelect,onReset:()=>false}}
      update={change=>set(old=>({...old,[active]:change(old[active])}))}/>;
  }
  act(()=>root.render(<Family/>));
  expect(find('[data-parent-notes]')).toBeNull();
  const [a,b]=find('.gate label').textContent!.match(/\d+/g)!.map(Number);
  const input=find('#gate-answer');
  act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,String(a*b));
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  act(()=>host.querySelector('form')!.requestSubmit());
}

test('自力転移と練習を区別し、現在の出題設定で使う補助だけを選択中の枠に表示',()=>{
  const ao=newPilotSave('ao');
  const feed=(id:string,outcome:LearningOutcome,fixed=false)=>{
    ao.learningEngineV1=recordLearning(ao.learningEngineV1,{owner:'ao',skill:'count',
      level:fixed?4:3,session:'train',id,fact:id,outcome,fixed});
  };
  feed('a','independent'); feed('b','recoveredTransfer'); feed('c','practiceOnly');
  feed('d','supported',true); feed('e','supported',true);
  const riku={...newPilotSave('riku'),learningEngineV1:ao.learningEngineV1};
  mount(ao,riku);
  const row=()=>find('[data-adaptive-skill="count"]');
  expect(find('[data-zpd-transfer]').dataset.zpdTransfer).toBe('1');
  expect(row().textContent).toContain('最初から自力 1回');
  expect(row().textContent).toContain('練習のみ 1回');
  expect(row().dataset.guide).toBe('0');
  const level=host.querySelector<HTMLSelectElement>('[data-progress-theme="numbers"]')!;
  const change=(value:string)=>act(()=>{
    level.value=value;
    level.dispatchEvent(new Event('change',{bubbles:true}));
  });
  change('4');
  expect(row().dataset.guide).toBe('2');
  expect(find('[data-zpd-support]').textContent).toContain('1項目');
  expect(find('[data-parent-zpd]').textContent).toContain('積み木');
  change('3');
  expect(row().dataset.guide).toBe('0');
  act(()=>find('[data-pilot-choice="riku"]').click());
  expect(find('[data-parent-notes="riku"]').textContent).toContain('まだ記録がありません');
  expect(row()).toBeNull();
});

test('盾と弱点それぞれの支援を区別し、過去の勲章や最終モードから成功を推定しない',()=>{
  const old=readWanted({hp:12,mode:'slow',scans:1,reflected:true,breached:true});
  let battle=startPatrol(true,undefined);
  for (let i=0;i<2;i++) battle=stepPatrol(battle,windowMs(battle));
  battle=pilotTap(battle,'guard');
  battle=assist(battle,'together');
  battle=assist(battle,'normal');
  battle=pilotTap(stepPatrol(battle,460),'weak');
  mount({...newPilotSave('ao'),wanted:battle.notes},{...newPilotSave('riku'),wanted:old});
  const counts=()=>Array.from(host.querySelectorAll('[data-parent-battle] td'),t=>t.textContent);
  expect(counts()).toEqual(['1回','—','—','—','—','1回']);
  act(()=>find('[data-pilot-choice="riku"]').click());
  expect(counts()).toEqual(Array(6).fill('—'));
  act(()=>find('[data-pilot-choice="ao"]').click());
  expect(counts()).toEqual(['1回','—','—','—','—','1回']);
});
