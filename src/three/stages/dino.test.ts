import { BufferGeometry, Mesh, MeshStandardMaterial, Raycaster, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { isStage, visit } from '../../game/stages';
import { newSave } from '../../game/save';
import { disposeTree } from '../geometry';
import { buildStage } from './index';

it('森は旅専用。練習の背景を選ぶ一覧と訪問記録には出さない',()=>{
  const save=newSave();
  expect(isStage('dino')).toBe(false);
  expect(visit(save,'dino')).toBe(save);
});

it.each(['lite','movie','full'] as const)('森の %s 表示：同じ地形・親子。動き軽減、着地と解放',mode=>{
  for(const reduced of [false,true]) {
    const scene=new Scene(), stage=buildStage('dino',scene,mode,reduced);
    const mesh = (name:string)=>scene.getObjectByName('dino-'+name) as Mesh<BufferGeometry,MeshStandardMaterial>;
    const large=mesh('silhouette'), small=mesh('calf');
    const release=vi.spyOn(large.geometry,'dispose');
    try {
      expect(small.geometry).toBe(large.geometry);
      expect(small.scale.x).toBeLessThan(large.scale.x);
      for(const name of ['ruins','fern-valley','blossoms']) expect(mesh(name)).toBeTruthy();
      const floor=mesh('footprint');
      // Depth is physical; flat-color software rendering can read the print.
      expect(floor.material.color.equals(mesh('soil').material.color)).toBe(false);
      expect(mesh('meadow').material.color.equals(mesh('soil').material.color)).toBe(false);
      scene.updateMatrixWorld();
      if(mode==='full'){
        const ray=new Raycaster(new Vector3(1.4,1,-1.3),new Vector3(0,-1,0));
        expect(ray.intersectObject(floor)[0].point.y).toBeLessThan(-.2);
      }
      const pos=new Vector3(0,0,4);
      stage.update(0,.01,600,50,pos);
      const start=large.rotation.z;
      stage.wake(pos);
      expect(stage.impact(pos,2,'fall')).toBe('ずしーん！');
      stage.update(1,.02,600,50,pos,new Vector3(0,0,-12));
      expect(large.rotation.z===start).toBe(reduced);
      expect(stage.altitude(1)).toBe(stage.floorY);
      expect(pos.toArray()).toEqual([0,0,4]);
    } finally {
      disposeTree(scene);
      expect(release).toHaveBeenCalledTimes(1);
    }
  }
});
