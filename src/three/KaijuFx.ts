import * as THREE from 'three';
import { age, sceneTime, flightTime, sceneCue, warningTime, type Enemy } from '../game/enemyAI';
import { attacks, ground, kaijuFor } from '../game/kaiju';
import type { Kaiju3D } from './Kaiju3D';
import type { particles } from './particles';
import { laserBeam } from './Effects';
import { V, PI, TAU, grp, mesh, ext, glowMat, seg, disposeTree } from './geometry';

type Vector = THREE.Vector3;
const world = (o: THREE.Object3D) => o.getWorldPosition(V());
const star = () =>
  ext(
    Array.from({ length: 10 }, (_, i) => {
      const a = (i * PI) / 5,
        r = i % 2 ? 0.48 : 1;
      return [r * Math.sin(a), r * Math.cos(a)];
    }),
    0.16,
  );

// These meshes live for exactly one encounter. Bursts use the stage particle pool.
export function KaijuFx(
  scene: THREE.Scene,
  k: ReturnType<typeof Kaiju3D>,
  fx: ReturnType<typeof particles>,
  light: string,
  reduced: boolean,
  floorY = 0,
) {
  const root = grp(scene),
    color = k.palette;
  const solid = (c: string) => new THREE.MeshBasicMaterial({ color: c });
  const incoming = laserBeam(root, color.beam, reduced),
    reflected = laserBeam(root, light, reduced);
  const pillar = mesh(new THREE.CylinderGeometry(2.6, 3, 13, 24), glowMat(color.glow2, 1), root);
  const ball = mesh(new THREE.SphereGeometry(1, 20, 14), solid(color.beam2), root);
  mesh(new THREE.SphereGeometry(1.35, 18, 12), glowMat(color.beam, 1.6, 0.42), ball);
  const ring = mesh(new THREE.TorusGeometry(1, 0.036, 8, 56), solid(color.glow), root, [0, 0, 0], [PI / 2, 0, 0]);
  const arcs = Array.from({ length: 48 }, (_, i) => {
    const a = (i * TAU) / 48,
      r = 1 + (i % 2 ? 0.035 : -0.035);
    return V(Math.cos(a) * r, Math.sin(a) * r, 0);
  });
  const electric = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(arcs),
    new THREE.LineBasicMaterial({ color: '#ffed41' }),
  );
  ring.add(electric);
  const piyo = grp(root);
  for (let i = 0; i < 3; i++) mesh(star(), solid('#ffe536'), piyo, undefined, undefined, 0.34);
  const shots = Array.from({ length: 6 }, () => {
    const missile = k.type === 'mecha',
      cosmic = k.type === 'cosmic';
    const m = mesh(
      missile ? new THREE.CapsuleGeometry(0.16, 0.58, 4, 8) : cosmic ? star() : new THREE.SphereGeometry(0.36, 14, 10),
      solid(cosmic ? color.horn : color.beam),
      root,
    );
    if (k.card === 15)
      for (let i = 0; i < 4; i++)
        mesh(
          new THREE.TorusGeometry(0.17, 0.04, 5, 10),
          solid(color.glow),
          m,
          [0, 0.18 - i * 0.14, 0],
          [PI / 2, 0.16, 0],
        );
    if (k.card === 23) {
      m.geometry.dispose();
      m.geometry = new THREE.TorusGeometry(0.64, 0.1, 6, 28);
    } else if (k.card === 18 || k.card === 4) {
      m.geometry.dispose();
      m.geometry = new THREE.DodecahedronGeometry(k.card === 18 ? 0.88 : 0.45);
      m.material.color.set(k.card === 18 ? color.skin : color.glow);
    } else if (k.card === 9) {
      m.geometry.dispose();
      m.geometry = ext(
        [
          [0, -0.6],
          [0.25, 0],
          [0, 0.62],
          [-0.25, 0],
        ],
        0.08,
      );
      m.material.color.set(color.plate);
    } else if (k.card === 8) {
      m.material.transparent = true;
      m.material.opacity = 0.38;
      m.scale.setScalar(2);
      mesh(new THREE.SphereGeometry(0.08), solid('#fff'), m, [0.13, 0.14, 0.26]);
    } else if (k.el === 'mist')
      for (let i = 0; i < 5; i++)
        mesh(new THREE.SphereGeometry(0.27, 8, 6), m.material, m, [
          0.29 * Math.sin(i * 1.26),
          0.29 * Math.cos(i * 1.26),
          0,
        ]);
    if (missile) mesh(new THREE.ConeGeometry(0.17, 0.32, 8), solid('#ff7143'), m, [0, 0.43, 0]);
    else if (cosmic && k.card !== 23) m.scale.setScalar(0.48);
    else mesh(new THREE.SphereGeometry(0.54, 12, 8), glowMat(color.glow, 1.6, 0.44), m);
    return m;
  });
  const spikes = Array.from({ length: 9 }, () => mesh(new THREE.ConeGeometry(0.55, 2.8, 6), solid(color.beam2), root));
  const fist = grp(root);
  mesh(new THREE.BoxGeometry(0.8, 0.8, 1.6), solid(color.skin), fist);
  mesh(new THREE.BoxGeometry(0.85, 0.85, 0.22), solid(color.glow), fist, [0, 0, 0.35]);
  if (k.card === 15) {
    mesh(new THREE.TorusGeometry(0.55, 0.21, 6, 20, PI), solid(color.glow), fist, [0, 0, 0.81], [PI / 2, 0, 0]);
    for (const s of [-1, 1])
      mesh(new THREE.BoxGeometry(0.42, 0.42, 0.67), solid(color.plate), fist, [0.55 * s, 0, 0.55]);
  }
  if (k.card === 32) mesh(new THREE.ConeGeometry(0.3, 2, 4), solid('#ff1850'), fist, [0, 0, 1.36], [PI / 2, 0, 0]);
  if (k.card === 9)
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16;
      mesh(star(), solid(i % 2 ? '#fff590' : '#ff80ce'), ring, [Math.cos(a), Math.sin(a), 0], undefined, 0.12);
    }
  if (k.card === 10 || k.card === 20)
    for (let i = 1; i < 4; i++)
      mesh(new THREE.TorusGeometry(1 - i * 0.14, 0.024, 6, 40), solid(color.glow2), ring, [0, 0, -i * 0.13]);
  let last = '',
    spark = -1;
  function update(e: Enemy, time: number, center: Vector, contact: Vector, target: Vector) {
    const t = age(e),
      cue = sceneCue(e, reduced),
      changed = last !== cue;
    last = cue;
    const src = world(k.anchors.src),
      foot = k.g.position.clone().setY((floorY > 1 ? k.g.position.y : floorY) + 0.12);
    const end = contact.clone();
    const charge = e.act === 'charge' ? seg(t, 0, warningTime(e.card, e.misses)) : 0;
    const block = e.act === 'block',
      orb = kaijuFor(e.card).special.form === 'orb';
    let shake = 0;
    pillar.visible = e.act === 'spawn' || (e.act === 'roar' && t < 0.55);
    pillar.position.copy(foot).setY(floorY + 6);
    pillar.material.opacity = (reduced ? 0.12 : 0.38) * (e.act === 'spawn' ? 1 : 1 - seg(t, 0, 0.55));
    if (changed && e.act === 'roar') {
      fx.ring(world(k.anchors.mouth), color.glow2, { rot: [0, 0, 0], r1: 4, outline:'#122745' });
      fx.emit(foot, 48, color.glow, { ring: true, up: 3 });
    }
    if (changed && block) {
      fx.ring(contact, light, { rot: [0, 0, 0], r1: 3, dur: 0.4 });
      fx.emit(contact, reduced ? 8 : 60, [light, '#fff']);
    }
    piyo.visible = e.act === 'stun';
    if (piyo.visible) {
      piyo.position.copy(world(k.J.head)).add(V(0, 1.2 * k.base, 0));
      piyo.children.forEach((m, i) => {
        const a = (i * TAU) / 3 + time * 4;
        m.position.set(Math.cos(a), 0.15 * Math.sin(a * 2), Math.sin(a));
        m.rotation.z = time * 3;
      });
    }
    electric.visible = e.act === 'attack' && e.attack === 'ring';
    electric.rotation.z = time * 2;
    ring.visible = charge > 0;
    ring.material.color.set('#ff473b');
    ring.position.copy(foot);
    ring.scale.setScalar(3 + Math.sin(t * 9) * 0.25);
    ball.visible = charge > 0;
    ball.position.copy(src);
    ball.scale.setScalar(charge * (orb ? 1.65 : 0.85));
    if (charge && !reduced) {
      const offset = V(Math.cos(time * 20), Math.sin(time * 20), Math.sin(time * 11));
      fx.emit(src.clone().addScaledVector(offset, 2), 3, color.glow2, {
        dir: offset.negate(),
        speed: 6,
        spread: 0.05,
        life: 0.55,
      });
    }
    let laser = 0;
    if (e.special && (e.act === 'fire' || e.act === 'dodge' || e.act === 'push' || block)) {
      const travel = e.act === 'fire' ? seg(t, 0, flightTime(e.card)) : 1;
      if ((e.airborne && !e.guard) || e.act === 'dodge')
        end.setY(floorY + 1).addScaledVector(end.clone().sub(src).setY(0).normalize(), 3 * travel);
      if (k.card === 13) {
        ball.visible = false;
        fx.emit(foot, reduced ? 1 : 5, color.glow2, { up: 2, life: 0.4 });
      } else if (orb) {
        ball.visible = !block && (e.act === 'fire' || t < 0.28);
        ball.scale.setScalar(1.7);
        ball.position.lerpVectors(src, end, travel);
        ball.position.y += Math.sin(PI * travel) * 1.8;
      } else laser = e.act === 'fire' ? travel * 0.25 : 0.25 + seg(t, 0, block ? 0.3 : 0.72) * 0.65;
      if (changed && e.act === 'dodge') fx.emit(end, 50, color.beam, { up: 3 });
    }
    incoming(src, end, 7, laser);
    reflected(contact, target, 7, block && e.special ? seg(t, 0.22, 0.72) * 0.32 : 0);
    shots.forEach((m) => (m.visible = false));
    spikes.forEach((m) => (m.visible = false));
    fist.visible = false;
    if (!e.special && (block || e.act === 'push') && e.attack === 'arm' && t < 0.45) {
      fist.visible = true;
      fist.position.lerpVectors(contact, world(k.anchors.fistR), seg(t, 0, 0.45));
      fist.lookAt(target);
      fx.emit(fist.position, 3, block ? light : color.glow);
    } else if (block && !e.special) {
      ball.visible = true;
      ball.scale.setScalar(0.54);
      ball.material.color.set(light);
      ball.position.lerpVectors(contact, target, seg(t, 0, 0.48));
      fx.emit(ball.position, 3, light, { life: 0.25 });
    } else ball.material.color.set(color.beam2);
    if (e.act === 'attack' || e.act === 'practice') {
      const id = e.attack,
        impacts = e.act === 'practice' ? [0.9] : attacks[id].impacts;
      if (id === 'spike') {
        spikes.forEach((m, i) => {
          const v = seg(t, 0.55 + i * 0.12, 0.74 + i * 0.12);
          m.visible = v > 0;
          m.position.lerpVectors(foot, center, (i + 1) / 9).setY(floorY + 1.4 * v);
          m.scale.y = v;
        });
      } else if (ground(id)) {
        const u = seg(t, impacts[0] - 0.86, impacts[0]);
        ring.visible = u > 0;
        ring.material.color.set(color.beam);
        ring.scale.setScalar(0.2 + foot.distanceTo(center) * u);
        ring.position.y = floorY + 0.42;
      } else if (id === 'arm') {
        fist.visible = t > 0.45;
        fist.position.lerpVectors(world(k.anchors.fistR), contact, seg(t, 0.45, 1.1));
        fist.lookAt(contact);
        fx.emit(fist.position, 4, color.glow);
      } else if (id !== 'claw' && id !== 'tackle') {
        impacts.forEach((at, i) => {
          const missile = id === 'missile',
            u = seg(t, at - (missile ? 1.05 : 0.75), at);
          const m = shots[i];
          if (u <= 0 || u >= 1) return;
          const origin = missile
            ? k.x.pods![i % 2].muzzles[i >> 1]
            : id === 'star'
              ? k.anchors[i % 2 ? 'handL' : 'handR']
              : k.anchors.mouth;
          m.visible = true;
          m.position.lerpVectors(world(origin), contact, u);
          const arc = Math.sin(PI * u);
          m.position.y += arc * (missile ? 3 : 1.3);
          if (id === 'rain') {
            m.position.copy(contact).addScaledVector(V((i - 2) * 2, 10, 2), 1 - u);
            m.rotation.z = time * 6;
          }
          if (id === 'rock') {
            m.position.y = floorY + 0.85;
            m.rotation.x = time * 9;
          }
          if (missile) {
            m.position.x += arc * (i % 2 ? -1 : 1) * (2 + i * 0.4);
            m.quaternion.setFromUnitVectors(V(0, 1, 0), contact.clone().sub(m.position).normalize());
          } else m.rotation.z = time * 4;
          fx.emit(m.position, 2, color.glow2, { speed: 0.6, life: 0.25 });
        });
      }
    }
    if (changed && e.act === 'push') fx.emit(center, reduced ? 6 : 28, color.glow2, { grav: 5 });
    if (e.act === 'down' || e.act === 'knock') {
      const tl = e.act === 'down' ? sceneTime(e, reduced) : t + 1.3;
      const chest = world(k.J.chest);
      if (changed && cue === 'thud') {
        fx.ring(foot, '#ffdfae', { r1: 6 });
        fx.emit(foot, reduced ? 12 : 100, '#eec8a4', { ring: true, up: 1.4, speed: 8, size: 0.52 });
      }
      shake = 0.36 * (1 - seg(tl, 1.9, 2.35)) * Number(tl >= 1.9);
      if (cue === 'sparks' && !reduced && spark !== Math.floor((tl - 2.2) / 0.2)) {
        spark = Math.floor((tl - 2.2) / 0.2);
        const p = world([k.J.chest, k.J.head, k.J.shL ?? k.J.hips][spark % 3]);
        fx.emit(p, 34, ['#fff', '#ffd34d', color.glow], { speed: 7 });
      }
      if (changed && cue === 'explode') {
        fx.emit(chest, reduced ? 36 : 260, ['#fff', '#ffe678', '#ff9adf', color.glow2, light], {
          speed: 14,
          life: 1.1,
          size: 0.45,
        });
        if (!reduced) {
          fx.flash(chest, '#fff', 5.5, 0.26);
          fx.flash(chest, color.glow2, 4, 0.68);
          fx.ring(chest, '#ffe87a', { r1: 8, dur: 0.7 });
          fx.ring(chest, light, { rot: [PI / 4, 0, 0], r1: 7, dur: 0.7 });
        }
      }
      if (cue === 'explode') shake = 0.42 * (1 - seg(tl, 3.5, 4));
      if (tl >= 3.8)
        fx.emit(foot, reduced ? 1 : 5, [light, '#ffe996', '#fff'], { jitter: 4, up: 4, speed: 1, life: 1.4 });
    }
    return reduced ? 0 : shake;
  }
  return { update, dispose: () => disposeTree(root) };
}
