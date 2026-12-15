import { expect, test } from 'vitest';
import { Mesh } from 'three';
import { parts } from '../game/parts';
import { setIndex, sets, setSlots } from '../game/sets';
import { Robot3D, P, buildTrain, morph } from './Robot3D';
import { disposeTree } from './geometry';

for (const series of sets)
  test(
    series.name + ' 全35パーツ × 7色の組み立て・換装・解放',
    () => {
      const preset = {
        head: setIndex(series, 'head'),
        wing: setIndex(series, 'wing'),
        shield: setIndex(series, 'shield'),
        weapon: setIndex(series, 'weapon'),
      };
      for (const color of parts.color.keys()) {
        for (const slot of setSlots)
          for (const index of parts[slot].keys()) {
            const robot = { ...preset, [slot]: index, color, emblem: 'あ' };
            const rig = Robot3D(robot, 1 + (index % 4));
            expect(rig.joints).toHaveLength(25);
            expect(rig.loadout.awake).toBe(index === preset[slot]);
            if (rig.loadout.awake) expect(rig.loadout.light).toBe(series.color);
            expect(rig.fx.funnels.length).toBe(robot.wing === 2 ? 7 : 0);
            rig.update(0, 0.1, P.idle);
            if (index === preset[slot]) {
              const train = buildTrain(rig.loadout);
              for (const k of [0, 0.5, 1]) morph(rig, train, k);
              expect(train.group.visible).toBe(true);
              disposeTree(train.group);
            }
            let count = 0;
            rig.root.traverse((o) => {
              if (o instanceof Mesh) {
                count++;
                o.geometry.addEventListener('dispose', () => count--);
              }
            });
            rig.dispose();
            expect(count).toBe(0);
          }
      }
    },
    120000,
  );

test('v9.1: the equipped tool gets its own light rails and aura, independent of armor stars',()=>{
  for (const weapon of parts.weapon.keys()) {
    const robot={head:0,wing:0,shield:0,color:0,emblem:'あ',weapon};
    const basic=Robot3D(robot,4,1);
    expect(basic.J.weapon.getObjectByName('tuning-rails')).toBeUndefined();
    basic.dispose();
    for (const level of [2,3,4]) {
      const rig=Robot3D(robot,1,level);
      const rails=rig.J.weapon.getObjectByName('tuning-rails')!;
      expect(rails.parent).toBe(rig.fx.tip.parent);
      expect(rails.children.length).toBe([0,0,4,5,8][level]);
      const meshes = rails.children as Mesh[];
      expect(meshes.some(m=>!Array.isArray(m.material)&&m.material.depthWrite)).toBe(true);
      expect(meshes.some(m=>!Array.isArray(m.material)&&m.material.transparent)).toBe(true);
      let clean=0;
      for (const mesh of meshes) mesh.geometry.addEventListener('dispose',()=>clean++);
      rig.update(0,.02,P.idle);
      expect(rails.rotation.y).toBe(0);
      rig.update(1,.02,P.idle);
      expect(rails.rotation.y).toBeGreaterThan(0);
      rig.dispose();
      expect(clean).toBe(meshes.length);
    }
  }
},30000);
