import { expect, test } from 'vitest';
import { Group, Raycaster, Vector3 } from 'three';
import { oceanCamera } from '../RailOceanCamera';
import { disposeTree } from '../geometry';
import { space } from './Space';

test('宇宙のゲートは時間で回り、奥行きで車体を遮る実ジオメトリを持つ',()=>{
  const model=new Group();
  const update=space.scenery(model);
  const ring=model.getObjectByName('warp luminous ring')!;
  const k=ring.parent!.rotation.z;
  update(2);
  expect(ring.parent!.rotation.z).not.toBe(k);
  model.updateMatrixWorld(true);
  for(const wide of [false,true]){
    const {camera,frame}=oceanCamera();
    frame([space.route.point(14),space.route.point(15),space.route.point(16)],wide?670:365,wide?210:460,wide,true,0);
    const ray=new Raycaster(), eye=camera.getWorldDirection(new Vector3()).negate();
    const covered=(point:Vector3)=>{
      ray.set(point.clone().add(new Vector3(0,.83,0)),eye);
      return ray.intersectObject(model,true).some(hit=>hit.distance>.03);
    };
    // The light rims, casing, and gaps are rendered objects, not a fade of the train.
    const segments=Array.from({length:23},(_,i)=>{
      const {front,back}=space.route.pose(14.05+i*.085,'reward',2.268);
      return [covered(front),covered(back)];
    });
    expect(segments.some(([a,b])=>a&&!b)).toBe(true);
    expect(segments.some(([a,b])=>!a&&b)).toBe(true);
    for(const n of [0,8,13,17,18]) expect(covered(space.route.point(n))).toBe(false);
  }
  disposeTree(model);
});
