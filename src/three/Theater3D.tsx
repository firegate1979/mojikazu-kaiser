import { cues as timing } from '../anim/theater';
import { type Arena } from '../game/stages';
import { buildStage } from './stages';
import * as THREE from 'three';
import { useLayoutEffect } from 'react';
import type { Robot } from '../game/parts';
import { mount, useSurface } from './Stage3D';
import { Robot3D, P, buildTrain, morph, animateFlames } from './Robot3D';
import { hero, frameHero } from './Hero';
import { particles } from './particles';

import { ease, seg, lerp, V, PI, grp, glowMat, mesh, type XYZ } from './geometry';

type Props = { arena: Arena;
  robot: Robot; reduced: boolean; stars: number; weaponLevel?: number; speed: number;
  clock: { start: number; tapped: boolean }; cues: { at: number }[];
};

// Offset the existing joints in parent space. Armor follows the shoulder it covers.
const flights: [string[], XYZ, number][] = [
  [['pelvis'], [0, 2.3, 4], 0],
  [['waist'], [0, 4, 1], -.6],
  [['shR', 'arR'], [4, .4, 1.6], PI],
  [['shL', 'arL'], [-4, .4, 1.6], -PI],
  [['back'], [0, .8, 5], 0],
  [['neck'], [0, 3.5, -.6], .7],
];
const contacts: XYZ[] = [[0,.1,0], [0,2,-.2], [.62,2.55,0], [-.62,2.55,0], [0,2.62,.55], [0,2.94,0]];

export default function Theater3D({ arena, robot, reduced, stars, weaponLevel=1, speed, clock, cues }: Props) {
  const {canvas, host, id, recovery} = useSurface('movie-3d', robot, stars);
  useLayoutEffect(() => mount(canvas.current!, recovery, ({ scene, camera, pink }) => {
    const screen = canvas.current!;
    const rig = Robot3D(robot,stars,weaponLevel);
    screen.dataset.weaponLevel = String(rig.loadout.weaponLevel);
    const { light, awake } = rig.loadout;
    const train = buildTrain(rig.loadout);

    scene.add(train.group, rig.root);
    const fx = particles(scene);
    const stage = buildStage(arena,scene,'movie',reduced,fx);
    const track = stage.rail(V(0,0,30),V(0,0,-5));
    const salute = hero(robot.weapon);
    const docks = flights.map(([names, offset, turn], index) => {
      const joints = names.map(name => {
        const joint = rig.J[name];
        const pivot = grp(joint.parent!, [joint.position.x, joint.position.y, joint.position.z]);
        joint.position.set(0, 0, 0);
        pivot.add(joint);
        return { pivot, rest: pivot.position.clone() };
      });
      return { joints, offset: V(...offset), turn, at: cues[index].at };
    });
    const aura = grp(scene);
    if (awake) {
      for (let i = 0; i < 14; i++) {
        const a = PI * (i / 13 - .5);
        const shaft = new THREE.CylinderGeometry(.014, .11, 1, 6).translate(0, .5, 0);
        mesh(shaft, glowMat(light, 1.55, .38), aura, [1.7 * Math.sin(a), 0, 1.7 * Math.cos(a)], undefined, null, false);
      }
    }
    const target = V();
    const origin = track.curve.getPointAt(.86);
    const railHeight = origin.y;
    rig.root.position.copy(origin);
    aura.position.copy(origin);
    let joined = false, previous = -1;
    camera.fov = 46;
    return (now, delta) => {
      const t = Math.max(0, (now * 1000 - clock.start) / speed);
      const dt = delta / speed;
      const progress = (a: number, b: number) => ease(seg(t, a, b));
      const close = reduced ? 0 : progress(5240, 5550) * (1 - progress(5930, 6440));
      const finish = progress(timing.final, 6700);
      let angle: number, radius: number, height: number;
      if (t < timing.assemble) {
        const u = lerp(.18, .86, 1 - (1 - t / timing.assemble) ** 1.6);
        track.curve.getPointAt(u, train.group.position);
        const tangent = track.curve.getTangentAt(u);
        train.group.rotation.y = Math.atan2(-tangent.x, -tangent.z);
        rig.root.visible = false;
        animateFlames(train.fx.flames, now, 1.2);
        target.copy(train.group.position).y += .98;
        angle = 1.48 - progress(0, 2120) * 1.12 + train.group.rotation.y * -1;
        radius = Math.max(7.4, (3.9 + Math.abs(Math.sin(angle + train.group.rotation.y)) * 6.8) / camera.aspect + 2.4);
        height = 2.2 + progress(1150, 2800) * 1.64;
        stage.wake(train.group.position);
        fx.emit(train.group.position, 9, [light, '#ffdd91'], { speed: 9, life: .42, dir: V(0,.2,1), spread: .65 });
      } else {
        const fold = 1 - seg(t, timing.assemble, 3340);
        origin.y = lerp(railHeight,stage.altitude(now),progress(timing.assemble,4200));
        aura.position.copy(origin);
        morph(rig, train, fold);
        rig.root.position.add(origin);
        train.group.position.copy(origin);
        const wings = progress(4630, 4950);
        rig.update(t / 1000, dt, t >= 6080 ? salute : P.idle, t < 4760 ? 0 : t < 5060 ? 1.7 : .45);
        rig.J.wingR.rotation.y = lerp(-1.54, -.35 + .52 * finish, wings);
        rig.J.wingL.rotation.y = -rig.J.wingR.rotation.y;
        let shake = 0;
        docks.forEach(({ joints, at, turn, offset }, i) => {
          const remaining = 1 - progress(at - 320, at);
          for (const { pivot, rest } of joints) {
            pivot.visible = remaining < 1;
            pivot.position.copy(rest).addScaledVector(offset, remaining);
            pivot.rotation.y = remaining * turn;
          }
          if (previous < at && t >= at) {
            const hit = V(...contacts[i]).add(origin);
            fx.emit(hit, 72, ['#ffb12b','#fff',light], { speed: 7, up: 1, grav: 10, life: .48 });
            fx.ring(hit, light, { dur: .27, r1: i ? 1.25 : 2.5 });
          }
          if (!reduced && t >= at) shake = 1 - seg(t, at, at + 165);
        });
        if (previous < timing.eyes && t >= timing.eyes) {
          fx.ring(rig.fx.core.getWorldPosition(V()), light, { rot: [0,0,0], dur: .44, r1: 1.5 });
        }
        const glint = t < timing.eyes ? 0 : 1 - seg(t, 5540, 5930);
        rig.M.eye.emissiveIntensity = t < timing.eyes ? .15 : 6 + 22 * glint;
        rig.fx.coreMat.emissiveIntensity = t < timing.eyes ? .65 : 1.6 + 5 * glint;
        if (previous < 6330 && t >= 6330) {
          fx.ring(origin, light, { r1: 4.6 });
          fx.emit(origin, 120, [light, '#ffce6c'], { ring: true, speed: 5, up: 4, life: 1.6 });
        }
        aura.visible = finish > 0;
        aura.rotation.y = .16 * Math.sin(now * 2);
        aura.children.forEach((o, i) => { o.scale.y = finish * (4.2 + Math.sin(now * 4 + i * 3)); });
        target.copy(origin);
        target.y += lerp(1.22 + .81 * progress(3370, 4090), 2.91, close) + shake * .09 * Math.sin(t * .11);
        target.z -= close * .3;
        angle = lerp(1.1 - 1.9 * progress(timing.assemble, 4560) + .92 * progress(4560, 5420), -.25, finish);
        radius = lerp(Math.max(6.2 + finish * .6, 5.3 / camera.aspect), Math.max(2.32, 1.15 / camera.aspect), close);
        height = lerp(1 + 2.1 * Math.sin(PI * seg(t, 3250, 5360)), 2.78, close);
        height -= .44 * finish;
      }
      if (!joined && (clock.tapped || t >= timing.assemble)) {
        joined = true;
        fx.ring(target, light, { rot: [0,0,0], r1: 5 });
        fx.emit(target, 96, [light, '#fff'], { speed: 10 });
      }
      const at = t < timing.assemble ? train.group.position : origin;
      track.set(now,1);
      track.mesh.visible = t < 3400;
      stage.update(now,dt,screen.height,camera.fov,at);
      height += at.y;
      camera.position.set(target.x + Math.sin(angle) * radius, height, target.z - Math.cos(angle) * radius);
      camera.lookAt(target);
      if (t >= 6420) frameHero(camera, rig.fx.tip, target, 2.35);
      camera.updateProjectionMatrix();

      pink.position.copy(target).add(V(-4, 2, 3));

      fx.update(dt, screen.height, camera.fov);
      previous = t;
    };
  }, 'movie', reduced, arena), [arena,id, reduced, stars, weaponLevel, clock, speed, cues, recovery]);
  return <div ref={host} style={{display:"contents"}}/>;
}
