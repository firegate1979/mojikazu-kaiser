import { expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { kaijuFor } from '../game/kaiju';
import { weaponAction } from '../game/weaponActionV92';
import { Enemy } from '../ui/Enemy';
import { Kaiju3D } from './Kaiju3D';
import { breakArmor } from './BreakArmorV92';
import { software3D } from './Software3D';
import { weakAction3D } from './WeakAction3D';
import { disposeTree, V } from './geometry';

function raster(scene: THREE.Scene) {
  const cam = new THREE.PerspectiveCamera(42,1,.1,40);
  cam.position.set(2,4,12);
  cam.lookAt(0,3,0);
  let pixels = new Uint8ClampedArray();
  const cpu = software3D({
    canvas:{}, putImageData:()=>{},
    createImageData(width: number, height: number) {
      pixels = new Uint8ClampedArray(width*height*4);
      return {width,height,data:pixels};
    },
  } as unknown as CanvasRenderingContext2D);
  cpu.resize(180,180);
  return () => { cpu.render(scene,cam); return pixels.slice(); };
}

for (const [bossId,card] of [[1,15],[2,20],[3,26]]) {
  test('Wanted #' + bossId + ' CPU and SVG lose the same real plates, without replay or motion', () => {
    const scene = new THREE.Scene();
    const boss = Kaiju3D(kaijuFor(card));
    scene.add(boss.g);
    boss.hover.position.y = boss.hoverBase;
    const draw = raster(scene);
    const emit = vi.fn();
    const rig = breakArmor(scene,boss,0,true,{emit});
    let prior = draw();
    for (const bits of [1,3,7]) {
      rig.update(bits,1);
      expect([rig.flying,rig.attached]).toEqual([0,7 ^ bits]);
      const after = draw();
      expect(after.some(x=>x>0)).toBe(true);
      expect(after.filter((x,i)=>prior[i]!==x).length).toBeGreaterThan(24);
      const svg = renderToStaticMarkup(<Enemy variant={card} bossId={bossId} partBreakBits={bits}/>);
      for (const bit of [1,2,4]) {
        const token = 'data-armor-plate="' + bit + '"';
        expect(svg.includes(token)).toBe(!(bits & bit));
        expect(boss.g.getObjectByName('armor-'+bit) !== undefined).toBe(!(bits & bit));
      }
      prior = after;
    }
    rig.dispose();
    const restored = breakArmor(scene,boss,7,false,{emit});
    restored.update(7,2);
    expect(restored.flying).toBe(0);
    expect(emit).not.toHaveBeenCalled();
    expect(draw().every((x,i)=>x===prior[i])).toBe(true);
    restored.dispose();
    boss.dispose();
  });

  test('Wanted #' + bossId + ' detach once in world space; removal midway disposes every resource',()=>{
    const scene = new THREE.Scene();
    const boss = Kaiju3D(kaijuFor(card));
    scene.add(boss.g);
    const emit = vi.fn();
    const rig = breakArmor(scene,boss,0,false,{emit});
    const resources = new Set<THREE.BufferGeometry|THREE.Material>();
    for (const bit of [1,2,4]) boss.g.getObjectByName('dock-'+bit)!.traverse(o=>{
      if (o instanceof THREE.Mesh) {
        resources.add(o.geometry);
        for (const m of [o.material].flat()) resources.add(m);
      }
    });
    const releases = vi.fn();
    for (const resource of resources) resource.addEventListener('dispose', releases);
    const plate = boss.g.getObjectByName('armor-1')!;
    const before = plate.getWorldPosition(V());
    rig.update(1,1);
    expect(plate.parent).toBe(scene);
    expect(plate.position.distanceTo(before)).toBeLessThan(.001);
    const rotation = plate.quaternion.clone();
    rig.update(1,1.35);
    expect(plate.position.distanceTo(before)).toBeGreaterThan(1);
    expect(plate.quaternion.angleTo(rotation)).toBeGreaterThan(.3);
    expect(emit).toHaveBeenCalledOnce();
    rig.update(1,2);
    expect(plate.parent).toBeNull();
    rig.update(3,3);
    expect(rig.flying).toBe(2);
    rig.dispose();
    expect(releases.mock.calls.length).toBe(resources.size);
    expect(scene.children).toEqual([boss.g]);
    expect(boss.J.chest.parent).not.toBeNull();
    boss.dispose();
  });
}

test('Four class cues share timing with the dummy; static pose is unchanged and ends on time',()=>{
  const signatures = new Set<string>();
  for (const index of [0,1,2,3]) {
    const scene = new THREE.Scene();
    const fx = weakAction3D(scene,index,true);
    const {duration} = weaponAction(index);
    const at = (t:number) => fx(t,V(0,0,10),V());
    expect(at(0)).toBe(true);
    const pose = () => { scene.updateMatrixWorld(); return scene.children[0].children.map(c=>c.matrixWorld.toArray()); };
    const start = pose();
    signatures.add(JSON.stringify(start));
    expect(at(duration-1)).toBe(true);
    expect(pose()).toEqual(start);
    expect(at(duration)).toBe(false);
    expect(scene.children[0].visible).toBe(false);
    disposeTree(scene);
  }
  expect(signatures.size).toBe(4);
});
