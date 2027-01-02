// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newSave, type Save } from '../game/save';
import { grantPatrol } from '../game/progressionV91';
import { readWanted } from '../game/wanted';
import { HangarProgressV91 } from './HangarProgressV91';

vi.mock('../three/View',()=>({View:()=>null,Pilot3D:()=>null}));
vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));
let host:HTMLElement, root:ReturnType<typeof createRoot>, save:Save;
const query=(selector:string)=>host.querySelector<HTMLButtonElement>('[data-'+selector+']')!;
const tap=(selector:string)=>act(()=>query(selector).click());
const battle=()=>query('screen=pilot');
const strike=(y:number)=>act(()=>{
  const stage=host.querySelector('.pilot-stage')!;
  vi.spyOn(stage,'getBoundingClientRect').mockReturnValue({top:0,left:0,right:320,bottom:300,width:320,height:300,x:0,y:0,toJSON:()=>({})});
  for (const type of ['pointerdown','pointerup']) stage.dispatchEvent(new MouseEvent(type,{bubbles:true,clientX:50,clientY:y}));
});
const dialog=()=>query('screen=target-dummy');
const pause=(ms:number)=>act(()=>{ vi.advanceTimersByTime(ms); });
function draw() {
  root.render(<HangarProgressV91 save={save}/>);
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('main');
  document.body.append(host);
  root=createRoot(host);
  save={...newSave(),reducedFx:true};
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([[0,'saber'],[1,'lance'],[2,'drill'],[3,'cannon'],[7,'cross'],[12,'hammer'],[13,'thunder']] as const)(
  'uses the direct attack bands for weapon %i (%s)', (weapon,style)=>{
    const snapshot=JSON.stringify(save);
    act(draw);
    tap('dummy-open');
    const select=dialog().querySelector<HTMLButtonElement>(`[data-dummy-weapon="${weapon}"]`)!;
    act(()=>select.click());
    expect(select.getAttribute('aria-pressed')).toBe('true');
    expect(battle().dataset).toMatchObject({fightStyle:style,practice:'true'});
    for (const [y,zone] of [[35,'high'],[150,'mid'],[265,'low']] as const) {
      strike(y);
      expect(battle().dataset).toMatchObject({technique:'tap',zone});
      pause(620);
    }
    expect(Number(battle().dataset.impact)).toBeGreaterThanOrEqual(3);
    pause(60000);
    expect(battle().dataset.v90Phase).toBe('fight');
    tap('dummy-close');
    expect(dialog()).toBeNull();
    expect(JSON.stringify(save)).toBe(snapshot);
  },
);

it('reads newly equipped and evolved weapons without reopening a workshop or consuming any credit',()=>{
  save=grantPatrol(grantPatrol(save,2),2);
  save={...save,robot:{...save.robot,weapon:1}};
  act(draw);
  tap('dummy-open');
  expect(battle().dataset.weaponClass).toBe('lance');
  const ap=+battle().dataset.ap!;
  strike(150);
  tap('dummy-close');
  const p=save.progressionV91!;
  save={...save,progressionV91:{...p,weaponLevels:{...p.weaponLevels,'weapon:1':2}}};
  const snapshot=JSON.stringify(save);
  act(draw);
  tap('dummy-open');
  expect(battle().dataset).toMatchObject({charge:'0',ap:String(ap+1)});
  pause(1000);
  expect(battle().dataset.impact).toBe('0');
  act(()=>{dialog().dispatchEvent(new Event('cancel'));});
  expect(dialog()).toBeNull();
  expect(query('workshop')).toBeNull();
  expect(JSON.stringify(save)).toBe(snapshot);
});

it('pins belong only to the active pilot, not a practice break, even with an unfinished rematch',()=>{
  const first={...save,wanted:readWanted({hp:0,defeated:true,partBreakBits:1})};
  const second={...save,wanted:readWanted({hp:2,reflected:true})};
  for(const current of [first,second,first]){
    save=current;
    const snapshot=JSON.stringify(current);
    act(draw);
    expect(host.querySelectorAll('.v92-pins [data-earned=true]')).toHaveLength(current===first?3:1);
    tap('dummy-open');
    strike(150);
    pause(400);
    expect(battle().dataset.impact).toBe('1');
    expect(query('medal=reflect').dataset.earned).toBe('true');
    for(const id of ['break','defeat']) expect(query('medal='+id).dataset.earned).toBe(String(current===first));
    tap('dummy-close');
    expect(JSON.stringify(save)).toBe(snapshot);
  }
});
