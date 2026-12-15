// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newSave, type Save } from '../game/save';
import { battleStats, grantPatrol } from '../game/progressionV91';
import { pilotTap, readWanted, startPatrol, stepPatrol } from '../game/wanted';
import { HangarProgressV91 } from './HangarProgressV91';

vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));
let host:HTMLElement, root:ReturnType<typeof createRoot>, save:Save;
const query=(selector:string)=>host.querySelector<HTMLButtonElement>('[data-'+selector+']')!;
const tap=(selector:string)=>act(()=>query(selector).click());
const hit=(action:string)=>tap('dummy-action='+action);
const dialog=()=>query('screen=target-dummy');
const pause=(ms:number)=>act(()=>{ vi.advanceTimersByTime(ms); });
const edit=vi.fn((fn:(value:Save)=>Save)=>{
  save=fn(save);
  draw();
  return save;
});
const external=vi.fn();
function draw() {
  root.render(<HangarProgressV91 save={save} update={edit} onPose={external} onVoucher={external}/>);
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('main');
  document.body.append(host);
  root=createRoot(host);
  save={...newSave(),reducedFx:true};
  edit.mockClear();external.mockClear();
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['sword','lance','drill','cannon','cannon','sword','cannon','lance'].map((kind,weapon)=>({kind,weapon})))(
  'uses Pilot HP deltas once per tap for $kind ($weapon), even on a multi-flash',({kind,weapon})=>{
    save={...save,robot:{...save.robot,weapon,wing:5,shield:5}};
    const initial=JSON.stringify(save);
    act(draw);
    tap('dummy-open');
    const battle=startPatrol(true,undefined,battleStats(save));
    expect(dialog().dataset).toMatchObject({weaponClass:kind,ap:String(battle.power),
      shieldMs:String(battle.shieldMs),chargeStep:String(battle.chargeStep),charge:'0'});
    hit('beam');
    expect(+dialog().dataset.damage!).toBe(battle.hp-pilotTap(battle,'beam').hp);
    hit('attack');
    expect(query('action-fx='+kind)).toBeTruthy();
    expect(+dialog().dataset.damage!).toBe(battle.hp-pilotTap(battle,'attack').hp);
    expect(dialog().dataset.charge).toBe('1');
    const guard=pilotTap(stepPatrol(battle,2000),'guard');
    hit('guard');
    expect(+dialog().dataset.damage!).toBe(battle.hp-guard.hp);
    expect(+dialog().dataset.charge!).toBe(1+guard.charge);
    hit('weak');
    expect(dialog().dataset.armor).toBe('true');
    pause(60000);
    hit('weak');
    expect(dialog().dataset.armor).toBe('false');
    expect(+dialog().dataset.damage!).toBe(guard.hp-pilotTap(stepPatrol(guard,500),'weak').hp);
    hit('guard');
    expect(dialog().dataset.charge).toBe('5');
    hit('beam');
    expect(dialog().dataset).toMatchObject({charge:'0',special:'true',damage:String(2*battle.power)});
    expect(dialog().textContent).not.toMatch(/\p{Script=Han}/u);
    expect(dialog().querySelectorAll('[data-earned=true]')).toHaveLength(0);
    tap('dummy-close');
    expect(dialog()).toBeNull();
    expect(edit).not.toHaveBeenCalled();
    expect(external).not.toHaveBeenCalled();
    expect(JSON.stringify(save)).toBe(initial);
  },
);

it('opens from the newly equipped or tuned item, restores Workshop and never pays twice',()=>{
  save=grantPatrol(grantPatrol(save,2),2);
  act(draw);
  tap('workshop-open');
  tap('weapon-next');
  expect(query('workshop-dummy')).toBeNull();
  tap('workshop-equip');
  tap('workshop-dummy');
  expect(dialog().dataset.weaponClass).toBe('lance');
  const ap=+dialog().dataset.ap!;
  hit('guard');
  tap('dummy-close');
  expect(query('workshop')).toBeTruthy();
  tap('workshop-preview');
  tap('tune');
  expect(edit).toHaveBeenCalledTimes(2);
  tap('workshop-dummy');
  expect(dialog().dataset).toMatchObject({charge:'0',ap:String(ap+1)});
  pause(1000);
  expect(query('dummy-action=weak').disabled).toBe(true);
  act(()=>{dialog().dispatchEvent(new Event('cancel'));});
  expect(dialog()).toBeNull();
  expect(query('workshop-applied')).toBeTruthy();
  expect(edit).toHaveBeenCalledTimes(2);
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
    hit('guard');
    pause(400);
    tap('dummy-star');
    expect(dialog().dataset.armor).toBe('false');
    expect(query('medal=reflect').dataset.earned).toBe('true');
    for(const id of ['break','defeat']) expect(query('medal='+id).dataset.earned).toBe(String(current===first));
    tap('dummy-close');
    expect(JSON.stringify(save)).toBe(snapshot);
  }
  expect(edit).not.toHaveBeenCalled();
});
