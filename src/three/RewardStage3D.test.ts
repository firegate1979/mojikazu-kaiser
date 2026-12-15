import { DirectionalLight, Mesh, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { grantPatrol } from '../game/progressionV91';
import { loadoutKey } from '../game/parts';
import { newSave } from '../game/save';
import { rewardVisual, rewardCues as cue } from '../game/rewardVisualV93';
import { rewardScene } from './RewardStage3D';
import { disposeTree } from './geometry';

function model(reduced:boolean, issued=true, weapon=0, software=false){
  const first=grantPatrol(newSave(),1);
  const save=issued?grantPatrol(first,2):first;
  const robot={...save.robot,weapon,color:2};
  const frame={camera:new PerspectiveCamera(33,.77,.1,400),scene:new Scene(),key:new DirectionalLight()};
  const draw=rewardScene(frame,{visual:rewardVisual(save,issued?2:1,issued),robot,
    stars:2,weaponLevel:3,reduced},software);
  return {draw,scene:frame.scene,robot};
}

describe('v9.3 実モデルの光とスタンプ連動',()=>{
  it('uses one fitted robot, chest + three weapon comets, then the actual gold cabinet',()=>{
    const {draw,scene,robot}=model(false);
    const cabinet=scene.getObjectByName('golden-gacha')!;
    const chest=scene.getObjectByName('chest-light')!;
    const beams=scene.children.filter(o=>o.name==='weapon-light');
    const rails=scene.getObjectByName('power-rails')!;
    expect(draw(.38,.03)).toBe('kaiser');
    expect(scene.getObjectByName('robot')?.userData.loadout).toEqual(loadoutKey(robot));
    expect(cabinet.visible).toBe(false);
    expect(chest.visible).toBe(true);
    expect(beams).toHaveLength(3);
    const position=chest.children[0].position.clone();
    draw(.68,.03);
    expect(position.distanceTo(chest.children[0].position)).toBeGreaterThan(.1);
    draw(1,.04);
    expect(chest.visible).toBe(false);
    expect(beams.every(o=>o.visible)).toBe(true);
    draw(cue.extra,.05);
    expect(beams.every(o=>!o.visible)).toBe(true);
    expect(rails.visible).toBe(true);
    expect(cabinet.visible).toBe(false);
    expect(draw(cue.party+.31,.03)).toBe('machine');
    expect(cabinet.visible).toBe(true);
    expect(cabinet.rotation.z).not.toBe(0);
    draw(cue.finish,.02);
    expect(Math.abs(cabinet.rotation.z)).toBe(0);
    disposeTree(scene);
  });
  it('preserves the full coloured capsule pile on the software-only path',()=>{
    const {scene,draw}=model(true,true,0,true);
    expect(draw(0,.03)).toBe('machine');
    const balls=scene.getObjectByName('golden-gacha')!.children.filter(o=>o.name==='display-capsule');
    expect(balls).toHaveLength(18);
    const colours=balls.map(ball=>(ball.children[0] as Mesh).material)
      .map(material=>'color' in material?material.color:null);
    expect(new Set(colours).size).toBe(6);
    disposeTree(scene);
  });
  it('draws a completed, motionless reward under reduced motion and skips an unearned machine',()=>{
    const {scene,draw}=model(true,true,2);
    expect(draw(0,.03)).toBe('machine');
    scene.updateMatrixWorld();
    const previous=scene.children.map(child=>child.matrixWorld.clone());
    draw(17,.04);
    scene.updateMatrixWorld();
    expect(scene.children.every((child,i)=>child.matrixWorld.equals(previous[i]))).toBe(true);
    expect(scene.getObjectByName('chest-light')?.visible).toBe(false);
    disposeTree(scene);
    const normal=model(false,false,1);
    expect(normal.draw(6,.02)).toBe('kaiser');
    expect(normal.scene.getObjectByName('golden-gacha')).toBeUndefined();
    disposeTree(normal.scene);
  });
});
