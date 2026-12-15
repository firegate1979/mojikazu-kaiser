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
function tap(key:string) {
  const el=host.querySelector<HTMLButtonElement>('[data-action-v9="'+key+'"]')!;
  act(()=>el.click());
}

function setup(kind:'board'|'test'|'direct'|'ordinary') {
  const save=tuneWeapon(grantPatrol(newPilotSave('ao'),2),0,1);
  const updateWanted=vi.fn<(progress:WantedProgress, boost?:PatrolBoost)=>void>();
  const consume=vi.fn<(boost:PatrolBoost)=>void>();
  const display=(key:number,boost:PatrolBoost,wanted?:WantedProgress)=>act(()=>root.render(
    <Pilot key={key} reduced arena="city" save={{...save,wanted}} trip={station(0)}
      test={kind==='test'} forceWanted={kind==='direct'} patrolSeconds={kind==='ordinary'?undefined:30}
      patrolBoost={boost} onWanted={updateWanted} onBoostChange={consume} register={()=>{}} exit={()=>{}}/>));
  display(0,{charge:2,weakBonus:true});
  return {updateWanted,consume,display};
}

it('a tuned Board sortie spends one bonus on the actual star and saves HP together; reload cannot repeat it',()=>{
  const {updateWanted,consume,display}=setup('board');
  expect(hud()).toMatchObject({ap:'6',weaponLevel:'2',hp:'74',charge:'2',weakBonus:'true'});
  expect(host.querySelectorAll('.beam-cells i[data-lit=true]')).toHaveLength(2);
  tick(2000);
  tap('guard');
  tap('weak');
  expect(hud()).toMatchObject({hp:'68',charge:'3',weakBonus:'true'});
  tick(320);
  tap('weak');
  expect(hud()).toMatchObject({hp:'53',charge:'3',weakBonus:'false',bonusHit:'true'});
  expect(consume).not.toHaveBeenCalled();
  const [notes,boost]=updateWanted.mock.calls.at(-1)!;
  expect(notes.hp).toBe(53);
  expect(boost).toEqual({charge:2,weakBonus:false});
  display(0,boost!,notes);
  expect(hud()).toMatchObject({charge:'3',armor:'false'});
  display(1,boost!,notes);
  expect(hud()).toMatchObject({charge:'2',armor:'true',weakBonus:'false'});
  tick(2000);
  tap('guard');
  tick(320);
  tap('weak');
  expect(hud()).toMatchObject({hp:'33',bonusHit:'false'});
});

it('an ordinary full beam spends starting lights once and leaves the independent star bonus intact',()=>{
  const {updateWanted,consume}=setup('ordinary');
  for (let i=0;i<3;i++) {
    tap('attack');
    tick(800);
  }
  expect(hud()).toMatchObject({hp:'24',charge:'5',specialReady:'true'});
  tap('beam');
  tap('beam');
  expect(hud()).toMatchObject({hp:'12',charge:'0',weakBonus:'true',specialHit:'true'});
  expect(updateWanted).not.toHaveBeenCalled();
  expect(consume).toHaveBeenCalledExactlyOnceWith({charge:0,weakBonus:true});
});

it.each(['test','direct'] as const)('%s never borrows or debits the waiting Board boost',kind=>{
  const {updateWanted,consume}=setup(kind);
  expect(hud()).toMatchObject({ap:'6',charge:'0',weakBonus:'false'});
  tick(2000);
  tap('guard');
  tick(320);
  tap('weak');
  expect(hud()).toMatchObject({hp:'54',charge:'1',weakBonus:'false'});
  expect(consume).not.toHaveBeenCalled();
  if (kind==='test') expect(updateWanted).not.toHaveBeenCalled();
  else expect(updateWanted.mock.calls.at(-1)).toEqual([expect.objectContaining({hp:54}),undefined]);
});
