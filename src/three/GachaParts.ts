import * as THREE from 'three';
import type { CapsuleDrop } from '../game/gacha';
import type { Category, Robot } from '../game/parts';
import { disposeTree } from './geometry';
import { animateFlames, Robot3D } from './Robot3D';

type Rig = ReturnType<typeof Robot3D>;

function mounts(rig: Rig, slot: Category): THREE.Group[] {
  switch (slot) {
    case 'head': return [rig.J.head];
    case 'wing': return [rig.J.wingL, rig.J.wingR];
    case 'weapon': return [rig.J.weapon];
    case 'shield': return [rig.J.shieldMt];
    case 'color': return [rig.fx.core];
    case 'shoulder': return [rig.J.arL,rig.J.arR];
    case 'aura': case 'nose': case 'livery': return [rig.fx.garment[slot]];
  }
}

// Object3D.clone shares geometry and materials. Give the presentation model
// its own resources so it may leave the scene before (or after) the robot.
// Keep aliases within the copy, e.g. the emblem's map and emissiveMap.
function extract(rig: Rig, slot: Category, installed: THREE.Group[]) {
  const model = new THREE.Group();
  const geometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const materials = new Map<THREE.Material, THREE.Material>();
  const textures = new Map<THREE.Texture, THREE.Texture>();
  const moving: [THREE.Object3D, THREE.Object3D][] = [];
  const material = (original: THREE.Material) => {
    const found = materials.get(original);
    if (found) return found;
    const copy = original.clone();
    materials.set(original,copy);
    for (const [key,value] of Object.entries(original)) if (value instanceof THREE.Texture) {
      const map = textures.get(value) ?? value.clone();
      textures.set(value,map);
      Reflect.set(copy,key,map);
    }
    return copy;
  };
  function copy(source: THREE.Object3D): THREE.Object3D {
    const node = source.clone(false);
    if (source instanceof THREE.Mesh && node instanceof THREE.Mesh) {
      const geo = geometries.get(source.geometry) ?? source.geometry.clone();
      geometries.set(source.geometry,geo);
      node.geometry = geo;
      node.material = Array.isArray(source.material) ? source.material.map(material) : material(source.material);
    } else moving.push([source,node]);
    for (const child of source.children) node.add(copy(child));
    return node;
  }

  // Pairs travel about their common parent (backpack or chest). For the other
  // slots the mount itself is the pivot, so copy *its contents*, not its offset.
  const sources = installed.length===2 ? installed : installed[0].children;
  for (const source of sources) model.add(copy(source));
  if (slot==='weapon') {
    model.rotation.x = rig.kind==='saber' ? Math.PI/2 : Math.PI;
    // The cross-hand's illuminated X is on the positive-Z face.
    if (rig.kind==='cross') model.rotation.y=Math.PI;
  }
  if (slot==='shield') model.rotation.y = Math.PI;
  if (slot==='color') {
    // The real chest emblem is retained, including its texture. Concentric
    // samples made from its own bezel carry the three actual finish materials.
    const bezel = model.children.find(o => o instanceof THREE.Mesh && o.geometry instanceof THREE.TorusGeometry);
    if (bezel instanceof THREE.Mesh) {
      for (const [ink,scale] of [[rig.M.shell,1.35],[rig.M.main,1.85],[rig.M.accent,2.28]] as const) {
        const enamel = ink.clone();
        enamel.emissive.copy(ink.color).multiplyScalar(.22);
        const swatch = new THREE.Mesh(bezel.geometry,enamel);
        swatch.scale.set(scale,scale,.64);
        swatch.position.z=.015;
        model.add(swatch);
      }
    }
  }

  const box = new THREE.Box3().setFromObject(model,true);
  const size = box.getSize(new THREE.Vector3());
  const unit = 1 / Math.max(size.x,size.y,size.z);
  model.scale.setScalar(unit);
  box.getCenter(model.position).multiplyScalar(-unit);
  model.updateMatrix();
  const undo = model.matrix.clone().invert();
  const item = new THREE.Group();
  item.add(model);

  function sync() {
    // Keep the animated antenna, paired wing hinges and nozzle groups aligned.
    for (const [source,target] of moving) {
      target.position.copy(source.position);
      target.quaternion.copy(source.quaternion);
      target.scale.copy(source.scale);
      target.visible = installed.includes(source as THREE.Group) || source.visible;
    }
  }
  return { item, undo, sync };
}

/** Read-only preview of a previously awarded drop. Add robot.root and item to
 * the Stage3D scene. fit() returns the live docking transform in item.parent's
 * coordinates; its scratch vectors are reused. Stage3D disposes both trees. */
export function makeGachaParts(current: Robot, stars: number, drop: CapsuleDrop,
  fittedStars = Math.max(stars,drop.stars), weaponLevel = 1,
  fittedWeaponLevel = drop.category==='weapon' ? drop.stars : weaponLevel) {
  const slot = drop.category;
  const previous = Robot3D(current,stars,weaponLevel);
  const fitted = Robot3D({ ...current,[slot]:drop.index,
    shine:{...current.shine,[slot]:drop.stars} },fittedStars,fittedWeaponLevel);
  const old = mounts(previous,slot), installed = mounts(fitted,slot);
  const socket = slot==='wing' ? fitted.J.back : slot==='shoulder' ? fitted.J.chest : installed[0];
  // Size the capsule to the hardware, not full-thrust exhaust.
  animateFlames(fitted.fx.flames,0,.13);
  const { item, undo, sync } = extract(fitted,slot,installed);
  item.name = 'gacha-item:' + drop.key;
  item.userData.part = drop.key;
  const root = new THREE.Group();
  root.name = 'gacha-robot';
  root.add(previous.root,fitted.root);

  let attached = false;
  const robot: Rig = {
    ...fitted, root,
    update(...args) {
      fitted.update(...args);
      if (!attached) {
        previous.update(...args);
        // A different held accessory can select a different idle stance.
        // Use the same arm pose on both sides of the snap.
        if (slot==='weapon') for (const key of ['shR','arR','elR','wrR']) {
          previous.J[key].quaternion.copy(fitted.J[key].quaternion);
        }
      }
    },
    dispose: () => disposeTree(root),
  };
  const dock = { position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),scale:new THREE.Vector3() };
  const matrix = new THREE.Matrix4();
  function fit() {
    sync();
    socket.updateWorldMatrix(true,false);
    if (item.parent) {
      item.parent.updateWorldMatrix(true,false);
      matrix.copy(item.parent.matrixWorld).invert();
    } else matrix.identity();
    matrix.multiply(socket.matrixWorld).multiply(undo).decompose(dock.position,dock.quaternion,dock.scale);
    return dock;
  }
  function openSocket(open: boolean) {
    for (const joint of old) joint.visible = !open;
  }
  function reveal(shown: boolean) {
    if (shown!==attached) openSocket(false);
    attached = shown;
    item.visible = !shown;
    previous.root.visible = !shown;
    fitted.root.visible = shown;
    for (const joint of installed) joint.visible = shown;
    const visible = (shown ? fitted : previous).root.userData;
    root.userData.loadout = visible.loadout;
    root.userData.visualKey = visible.visualKey;
  }
  reveal(false);
  return { robot, item, socket, installed, fit, reveal, openSocket };
}
