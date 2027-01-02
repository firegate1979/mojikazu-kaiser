// @vitest-environment jsdom
import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {newPilotSave} from '../game/pilotProfiles';
import {grantPatrol,tuneWeapon} from '../game/progressionV91';
import {station} from '../game/routes';
import type {PatrolBoost,WantedProgress} from '../game/wanted';
import {Pilot} from './Pilot';

// Only the hardware boundary is replaced. Use the real input and battle clock.
vi.mock('../three/View',()=>({View:()=>null,Pilot3D:()=>null}));
vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));

let root:Root, host:HTMLDivElement;
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.useFakeTimers();
  host=document.createElement('div');
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const tick=(ms:number)=>act(()=>vi.advanceTimersByTime(ms));
const hud=()=>host.querySelector<HTMLElement>('[data-screen=pilot]')!.dataset;
function setup(kind:'board'|'test'|'direct'|'ordinary') {
  const save=tuneWeapon(grantPatrol(newPilotSave('ao'),2),0,1);
  const updateWanted=vi.fn<(progress:WantedProgress, boost?:PatrolBoost)=>void>();
  const consume=vi.fn<(boost:PatrolBoost)=>void>();
  const display=(key:number,boost:PatrolBoost,wanted?:WantedProgress)=>act(()=>root.render(
    <Pilot key={key} reduced arena="city" save={{...save,wanted}} trip={station(0)}
      test={kind==='test'} forceWanted={kind==='direct'} patrolSeconds={kind==='ordinary'?undefined:45}
      patrolBoost={boost} onWanted={updateWanted} onBoostChange={consume} register={()=>{}} exit={()=>{}}/>));
  display(0,{charge:2,weakBonus:true});
  return {updateWanted,consume,display};
}

function attack() {
  act(()=>{
    const stage=host.querySelector('.pilot-stage')!;
    for (const type of ['pointerdown','pointerup']) stage.dispatchEvent(new MouseEvent(type,{bubbles:true,clientY:-10}));
  });
  tick(560);
}

it('saves the first armor bonus with HP and retains the broken plate on remount',()=>{
  const {updateWanted,consume,display}=setup('board');
  expect(hud()).toMatchObject({ap:'6',weaponLevel:'2',hp:'74',charge:'4',weakBonus:'true'});
  for(let i=0;i<5 && hud().weakBonus==='true';i++) attack();
  const transaction=updateWanted.mock.calls.find(([,boost])=>boost?.weakBonus===false)!;
  const [notes,boost]=transaction;
  expect(notes.hp).toBeLessThan(74);
  expect(notes.partBreakBits).toBeGreaterThan(0);
  expect(consume).not.toHaveBeenCalled();
  display(1,boost!,notes);
  expect(hud()).toMatchObject({charge:'4',partBreakBits:String(notes.partBreakBits),weakBonus:'false'});
  expect(Number(hud().hp)).toBe(notes.hp);
  attack();
  expect(hud().bonusHit).toBe('false');
});

it('spends starting lights exactly once when firing the full special',()=>{
  const {updateWanted,consume}=setup('ordinary');
  for(let i=0;i<4;i++) attack();
  expect(hud()).toMatchObject({charge:'5',specialReady:'true'});
  const fire=host.querySelector<HTMLButtonElement>('.pilot-special')!;
  act(()=>{fire.click(); fire.click();});
  expect(hud()).toMatchObject({charge:'0',weakBonus:'true',specialHit:'true'});
  expect(updateWanted).not.toHaveBeenCalled();
  expect(consume).toHaveBeenCalledExactlyOnceWith({charge:0,weakBonus:true});
  const before=Number(hud().hp);
  tick(1530);
  expect(Number(hud().hp)).toBeLessThan(before);
});

it.each(['test','direct'] as const)('%s never borrows or debits the waiting Board boost',kind=>{
  const {updateWanted,consume}=setup(kind);
  expect(hud()).toMatchObject({ap:'6',charge:'0',weakBonus:'false'});
  const hp=Number(hud().hp);
  attack();
  attack();
  expect(Number(hud().hp)).toBeLessThan(hp);
  expect(hud()).toMatchObject({charge:'0',weakBonus:'false'});
  expect(consume).not.toHaveBeenCalled();
  if (kind==='test') expect(updateWanted).not.toHaveBeenCalled();
  else expect(updateWanted.mock.calls.at(-1)).toEqual([expect.objectContaining({hp:Number(hud().hp)}),undefined]);
});
