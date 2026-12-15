// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { sound } from '../audio/sound';
import { newPilotSave } from '../game/pilotProfiles';
import { station } from '../game/routes';
import { readWanted, type BossId, type WantedProgress } from '../game/wanted';
import { weaponAction, weaponClass } from '../game/weaponActionV92';
import { Pilot } from './Pilot';
import { WeaponActionV92 } from './WeaponActionV92';

vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));
// Exercise the renderer's recovery path, not the happy-path canvas.
vi.mock('../three/View',()=>({
  View:({fallback}:{fallback?:ReactNode})=>fallback ?? null, Pilot3D:()=>null,
}));
let host:HTMLDivElement, root:Root;
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('div');
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const tick=(ms:number)=>act(()=>vi.advanceTimersByTime(ms));
const hud=()=>host.querySelector<HTMLElement>('[data-screen=pilot]')!.dataset;
const tap=(name:string)=>act(()=>host.querySelector<HTMLButtonElement>('[data-action-v9='+name+']')!.click());
const write=vi.fn<(progress:WantedProgress)=>void>();
function sortie(key:number,weapon:number,wanted?:WantedProgress,pin?:BossId|0) {
  const save=newPilotSave('ao');
  save.robot={...save.robot,weapon};
  act(()=>root.render(<Pilot key={key} save={{...save,wanted}} trip={station(0)} arena="city"
    wantedBossId={pin} test={false} patrolSeconds={30} reduced={false}
    register={()=>{}} onWanted={write} exit={()=>{}}/>));
}
it.each(['sword','lance','drill','cannon'] as const)('%s: only an accepted star starts a move; pause, repeated taps and reload cannot multiply it', kind=>{
  const index=['sword','lance','drill','cannon'].indexOf(kind);
  sortie(0,index);
  tap('beam');
  expect(hud().weakAction).toBeUndefined();
  tick(2000);
  tap('guard');
  tap('weak');
  expect(hud().weakAction).toBeUndefined();
  tick(320);
  const prior=Number(hud().hp);
  const commits=write.mock.calls.length;
  tap('weak');
  expect(hud()).toMatchObject({weakAction:kind,partBreakBits:'1',breakBit:'1',hitStage:'0'});
  expect(prior-Number(hud().hp)).toBe(Number(hud().ap)+8);
  act(()=>{window.dispatchEvent(new Event('blur'));});
  tick(4000);
  expect(hud().hitStage).toBe('0');
  act(()=>{window.dispatchEvent(new Event('focus'));});
  let elapsed=0;
  const action=weaponAction(index);
  for (const [i,time] of action.hits.entries()) {
    const next=Math.ceil(time/40)*40;
    tick(next-elapsed);
    elapsed=next;
    tap('attack');
    expect(hud().hitStage).toBe(String(i+1));
  }
  expect(write).toHaveBeenCalledTimes(commits+1);
  const notes=write.mock.calls.at(-1)![0];
  expect(notes.observations?.normal).toEqual({reflect:1,weak:1});
  tick(1200);
  expect(hud().weakAction).toBeUndefined();
  sortie(1,index,notes);
  expect(hud()).toMatchObject({hp:String(notes.hp),armor:'true',partBreakBits:'1',breakBit:'0'});
  expect(host.querySelector('[data-armor-socket="1"]')).not.toBeNull();
  expect(host.querySelectorAll('[data-armor-plate]')).toHaveLength(2);
  expect(host.querySelector('[data-weak-caption]')).toBeNull();
  expect(vi.mocked(sound.effect).mock.calls.filter(([id])=>id==='crack')).toHaveLength(1);
});
it('launches the correct rival, never replacing a stale board pin with a newly unlocked one',()=>{
  const first=readWanted({hp:0,defeated:true});
  for(const pin of [0,1,3] as const) {
    sortie(pin,0,first,pin);
    expect(hud().wanted).toBe('false');
    expect(host.querySelector('[data-wanted-select]')).toBeNull();
  }
  sortie(4,0,first,2);
  expect(hud()).toMatchObject({bossId:'2',card:'20',hp:'88'});
  expect(sound.say).toHaveBeenLastCalledWith('つばさガードだ！');
  const second=readWanted({hp:0,defeated:true,bossId:2,completed:[{...first,bossId:1}]});
  sortie(5,0,second);
  expect(hud()).toMatchObject({bossId:'3',card:'26',hp:'104'});
  expect(sound.say).toHaveBeenLastCalledWith('ほしぞらキングだ！');
  expect(write).not.toHaveBeenCalled();
});
it('maps each actual catalog index and keeps one static, distinct reduced-motion pose per class',()=>{
  const order=['sword','lance','drill','cannon','cannon','sword','cannon','lance'];
  const poses=new Set<string>();
  order.forEach((kind,index)=>{
    expect(weaponClass(index)).toBe(kind);
    const frame=(time:number)=>act(()=>root.render(<WeaponActionV92 weapon={index} elapsed={time} reduced/>));
    frame(0);
    const svg=host.querySelector('svg')!;
    expect(svg.dataset.actionFx).toBe(kind);
    expect(svg.dataset.hitStage).toBe(kind==='drill'?'4':'1');
    const picture=svg.innerHTML;
    poses.add(picture);
    frame(weaponAction(index).duration-1);
    expect(svg.innerHTML).toBe(picture);
    frame(weaponAction(index).duration);
    expect(host.querySelector('svg')).toBeNull();
  });
  expect(poses.size).toBe(4);
});
