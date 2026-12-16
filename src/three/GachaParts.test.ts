import { expect, test } from 'vitest';
import { Box3, Group, Mesh, MeshStandardMaterial, Texture, Vector3, type Object3D } from 'three';
import { loadoutKey, partCatalog, type Robot } from '../game/parts';
import { makeGachaParts } from './GachaParts';
import { P } from './Robot3D';
import { disposeTree } from './geometry';

const current:Robot = Object.freeze({ head:5, wing:5, shield:5, weapon:4, color:2, emblem:'あ' });
function meshes(root:Object3D) {
  const result:Mesh[]=[];
  root.traverse(o => { if (o instanceof Mesh) result.push(o); });
  return result;
}

test('全パーツの実体を中心に展示し、姿勢・親座標の異なる機体の装着位置に一致させる', () => {
  for (const part of partCatalog) {
    const drop = Object.freeze({ ...part, kind:'standard' as const, isNew:true, upgraded:false, stars:1 as const });
    const { robot,item,socket,installed,fit,openSocket,reveal } = makeGachaParts(current,4,drop,1);
    const slot=part.category;
    const expected={ ...current,[slot]:part.index };
    expect(robot.loadout[slot]).toBe(part.index);
    expect(robot.loadout.stars).toBe(1);
    expect(robot.root.userData.loadout).toBe(loadoutKey(current));
    expect(installed.every(o=>!o.visible)).toBe(true);
    expect(installed.length).toBe(slot==='wing'||slot==='shoulder'?2:1);
    expect(item.visible).toBe(true);
    const box = new Box3().setFromObject(item,true);
    expect(box.getCenter(new Vector3()).length()).toBeLessThan(.0001);
    expect(Math.max(...box.getSize(new Vector3()).toArray())).toBeCloseTo(1,5);

    const scene=new Group(), tray=new Group();
    scene.add(tray,robot.root);
    tray.add(item);
    tray.position.set(2,.3,-1.7); tray.rotation.set(.22,-.7,.1); tray.scale.setScalar(1.2);
    robot.root.position.set(1,2,3); robot.root.rotation.y=.97; robot.root.scale.setScalar(.84);
    robot.update(.83,.26,P.guard);
    openSocket(true);
    const target=fit();
    item.position.copy(target.position);
    item.quaternion.copy(target.quaternion);
    item.scale.copy(target.scale);
    scene.updateMatrixWorld(true);
    expect(socket.getWorldPosition(new Vector3()).length()).toBeGreaterThan(0);
    const preview=meshes(item), mounted=installed.flatMap(meshes);
    expect(mounted.length).toBeGreaterThan(0);
    expect(preview.length).toBe(mounted.length+(slot==='color'?3:0));
    for (const [i,source] of mounted.entries()) {
      const copy=preview[i];
      expect(copy.geometry).not.toBe(source.geometry);
      expect(copy.material).not.toBe(source.material);
      expect(copy.geometry.attributes.position.count).toBe(source.geometry.attributes.position.count);
      expect(copy.matrixWorld.elements.every((x,j)=>Math.abs(x-source.matrixWorld.elements[j])<1e-5)).toBe(true);
    }
    reveal(true);
    expect(robot.root.userData.loadout).toBe(loadoutKey(expected));
    expect(installed.every(o=>o.visible)).toBe(true);
    expect(item.visible).toBe(false);
    reveal(false);
    expect(robot.root.userData.loadout).toBe(loadoutKey(current));
    disposeTree(scene);
  }
},120000);

test('実コアの複製はエンブレムを共有せず、展示と機体を個別に解放できる', () => {
  const color=partCatalog.find(p=>p.key==='color:6')!;
  const {robot,item}=makeGachaParts(current,2,{...color,kind:'legend',stars:4,isNew:false,upgraded:true});
  expect(robot.loadout.stars).toBe(4);
  const enamel=meshes(item).flatMap(o=>[o.material].flat()).find((m):m is MeshStandardMaterial => m instanceof MeshStandardMaterial && m.map instanceof Texture)!;
  const actual=robot.fx.coreMat.map!;
  expect(enamel.map).toBe(enamel.emissiveMap);
  expect(enamel.map).not.toBe(actual);
  let copies=0,originals=0;
  enamel.map!.addEventListener('dispose',()=>copies++);
  actual.addEventListener('dispose',()=>originals++);
  disposeTree(item);
  expect([copies,originals]).toEqual([1,0]);
  robot.dispose();
  expect([copies,originals]).toEqual([1,1]);
});

test('展示は対象スロットの光沢を差し替え、機体の★と個別の装備レベルを混同しない',()=>{
  const part=partCatalog.find(p=>p.key==='weapon:11')!;
  const shine=Object.freeze({weapon:4,nose:2});
  const {robot,item}=makeGachaParts({...current,shine},4,
    {...part,kind:'standard',stars:2,isNew:false,upgraded:true},3,4,3);
  expect(robot.loadout).toMatchObject({weapon:11,stars:3,weaponLevel:3,shine:{weapon:2,nose:2}});
  expect(shine).toEqual({weapon:4,nose:2});
  disposeTree(item);
  robot.dispose();
});
