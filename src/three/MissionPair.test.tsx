import { useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DirectionalLight, PerspectiveCamera, PointLight, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { newPilotSave } from '../game/pilotProfiles';
import { loadoutKey } from '../game/parts';
import { brainKinds, createMission, type Question } from '../learning/curriculum';
import { cognitiveGames } from '../learning/cognitive';
import { createBridgeQuestion, createCameraQuestion, createTurntableQuestion, createCargoQuestion, isSpatial } from '../learning/spatial';
import { createShareQuestion } from '../learning/share';
import { createStoryQuestion } from '../learning/story';
import { createBalanceQuestion } from '../learning/balance';
import { createFoldQuestion } from '../learning/fold';
import { createGridMapQuestion } from '../learning/gridMap';
import { BattleMission } from '../ui/BattleMission';
import { PracticePair, SplitMission, type Duel } from './MissionPair';
import { RailBattle } from './RailStage3D';
import { roboFrame } from './HomeRobo3D';
import { disposeTree } from './geometry';

function Owner({owner,duel}:{owner:string;duel:Duel}) {
  return <i data-owner={owner} data-rig={loadoutKey(duel.robot)}
    data-level={duel.weaponLevel} data-card={duel.battle.variant}/>;
}
// Real SVG path measurements are browser-only; the mission itself stays mounted.
vi.mock('../ui/TracePad',()=>({TracePad:()=>null}));
vi.mock('./View',async importOriginal=>({
  ...await importOriginal<typeof import('./View')>(),
  HomeRobo3D:(duel:Duel)=><Owner owner="battle" duel={duel}/>,
}));
function Probe() {
  const split=useContext(SplitMission), rail=useContext(RailBattle);
  return <>{rail && <i data-owner="rail"/>}{split && <Owner owner="split" duel={split}/>}</>;
}

const rand=()=>.48;
const save=newPilotSave('riku');
const rig={robot:{...save.robot,weapon:2},stars:2,weaponLevel:3,arena:'ocean' as const,reduced:true,variant:8};
const workshop:Question[]=[
  cognitiveGames.compose.create(2,rand),cognitiveGames.mora.create(2,rand),
  createBridgeQuestion(2,rand),createCameraQuestion(2,rand),createTurntableQuestion(2,7),createCargoQuestion(2,8),
  createShareQuestion(2,rand),createStoryQuestion(2,rand),createBalanceQuestion(2,rand),createFoldQuestion(2,rand),createGridMapQuestion(2,rand),
];
const classic=createMission('brain',save,1,rand,1,false,
  ['count','pods','load','teens','complement','word','read','trace',...brainKinds]);
const all=[...classic,...workshop];
const idle=()=>{};
function mountQuestion(q:Question,onRail:boolean) {
  return renderToStaticMarkup(<RailBattle.Provider value={onRail?{current:undefined}:null}>
    <BattleMission {...rig} index={0} question={q} voiceAllowed={false} onSolve={idle} next={idle} finish={idle}
      wrapLesson={lesson=><><Probe/>{lesson}</>}/>
  </RailBattle.Provider>);
}
function verify(html:string,kind:string,owner:string) {
  expect(html.match(/data-owner=/g),kind).toHaveLength(1);
  expect(html,kind).toContain('data-owner="'+owner+'"');
  if(owner!=='rail') {
    expect(html,kind).toContain('data-rig="'+loadoutKey(rig.robot)+'"');
    expect(html,kind).toContain('data-level="3" data-card="8"');
  }
  expect(html,kind).not.toMatch(/🤖|👾|🦖|🦕|🐉|🐲|socket-robo|robot-svg/);
}

describe('v9.3 mission ownership',()=>{
  it('uses a single battle, split or rail owner across the entire question union',()=>{
    const kinds:Record<Question['kind'],true>={
      count:true,pods:true,load:true,teens:true,complement:true,word:true,read:true,trace:true,
      shape:true,pattern:true,memory:true,maze:true,dots:true,tangram:true,compare:true,order:true,odd:true,
      compose:true,mora:true,bridge:true,camera:true,turntable:true,cargo:true,share:true,story:true,balance:true,fold:true,gridMap:true,
    };
    expect(all.map(q=>q.kind).sort()).toEqual(Object.keys(kinds).sort());
    for(const q of all) {
      verify(mountQuestion(q,false),q.kind,isSpatial(q)?'split':'battle');
      if(!isSpatial(q)) verify(mountQuestion(q,true),q.kind,'rail');
    }
  });
  it('preserves the same equipment in every studio and after the workbench unmounts',()=>{
    for(const q of workshop) for(const answered of [false,true]) {
      const html=renderToStaticMarkup(<PracticePair {...rig} kind={q.kind} spatial={isSpatial(q)} answered={answered}><Probe/></PracticePair>);
      verify(html,q.kind,isSpatial(q)&&!answered?'split':'battle');
    }
  });
  it('builds real meshes once and reacts to guard / hit without replacing them',()=>{
    const scene=new Scene();
    const camera=new PerspectiveCamera(50,5,.1,500);
    const canvas={height:84,dataset:{} as DOMStringMap} as HTMLCanvasElement;
    const battle:Duel['battle']={variant:rig.variant,phase:'question',move:'weapon',miss:0,total:2,barriers:2,power:0};
    const hud={current:battle};
    try {
      const draw=roboFrame(canvas,{...rig,battle,pose:0},hud,undefined,true)({
        scene,camera,key:new DirectionalLight(),pink:new PointLight(),cleanup:idle,
      });
      draw(4,1/30);
      const robot=scene.getObjectByName('robot')!, enemy=scene.getObjectByName('kaiju')!;
      expect(robot.userData.loadout).toBe(loadoutKey(rig.robot));
      expect(enemy.children.length).toBeGreaterThan(0);
      expect(canvas.dataset).toMatchObject({enemy:'8',weaponLevel:'3',missionPair:'split'});
      hud.current={...battle,miss:1};
      draw(4.1,1/30);
      expect(canvas.dataset.cue).toBe('guard');
      hud.current={...battle,phase:'attack',barriers:1};
      draw(5,1/30);
      expect(canvas.dataset).toMatchObject({action:'attack',cue:'flinch',barriers:'1'});
      expect(scene.getObjectByName('robot')).toBe(robot);
      expect(scene.getObjectByName('kaiju')).toBe(enemy);
    } finally { disposeTree(scene); }
  });
});
