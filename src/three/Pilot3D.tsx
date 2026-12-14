import * as THREE from 'three';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Robot } from '../game/parts';
import type { Ball, Action } from '../ui/Pilot';
import { combat } from './Combat';
import type { Move } from '../anim/moves';
import { mount, useSurface } from './Stage3D';
import { Robot3D, P, morph, buildTrain, animateFlames } from './Robot3D';
import { city, hexShader, buildBoss } from './City';
import { particles } from './particles';
import { rails, trail, laserBeam } from './Effects';
import { PI, TAU, V, grp, mesh, clamp, damp, ease, lerp, seg, disposeTree, glowMat } from './geometry';

export type PickTarget = ((x: number, y: number) => 'attack' | 'jump' | 'dash') | null;
type Snapshot = {
  action: Action; move: Move; combo: number;
  ball: Ball;
  train: boolean;
  impact: number;
  enemy: number;
  shield: number;
  power: number;
  duration: number;
};
type Props = { reduced: boolean; robot: Robot; stars: number; state: Snapshot; pick: RefObject<PickTarget>; fail: () => void };
const world = (o: THREE.Object3D) => o.getWorldPosition(V());

export default function Pilot3D({ robot, reduced, stars, state, pick, fail }: Props) {
  const { canvas, host, id } = useSurface('pilot-3d', robot, stars);
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  useLayoutEffect(
    () =>
      mount(canvas.current!, fail, ({ scene, camera, key, pink, cleanup }) => {
        const screen = canvas.current!;
        const lane = city(scene),
          fx = particles(scene);
        const unit = grp(scene),
          rig = Robot3D(robot, stars),
          train = buildTrain(rig.loadout);
        unit.add(rig.root, train.group);
        const { light } = rig.loadout;
        const ribbon = trail(scene, rig.loadout.awake ? light : robot.weapon === 0 ? '#ff6fcf' : light);
        const fireTrail = trail(scene, '#ff8b20');
        const beam = laserBeam(scene, light);
        const barrier = mesh(new THREE.SphereGeometry(2.3, 48, 32), hexShader(light), scene);
        const home = V(0, 0, 4),
          goal = home.clone(),
          from = home.clone();
        let enemy = latest.current.enemy,
          boss = buildBoss(enemy);
        scene.add(boss.g);
        let track: ReturnType<typeof rails> | undefined;
        let action: Action | undefined,
          ball: Ball = 'none',
          combo = -1, impact = 0,
          started = 0,
          thrown = 0,
          flash = 0;
        const bounce = V(),
          rebound = V();
        const bolts: { object: THREE.Group; start: THREE.Vector3; birth: number }[] = [];
        let projectile: THREE.Group | undefined;
        let exploded = false,
          volley = 0,
          wasTrain = false;
        const ray = new THREE.Raycaster(),
          ground = new THREE.Plane(V(0, 1, 0), 0);
        pick.current = (x, y) => {
          const box = screen.getBoundingClientRect();
          ray.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera);
          if (ray.intersectObject(boss.body, true).length) return 'attack';
          const hit = ray.ray.intersectPlane(ground, V());
          if (!hit || hit.z < -10 || hit.distanceTo(home) > 26) return 'jump';
          goal.copy(hit).clamp(V(-9, 0, -5), V(9, 0, 10));
          return 'dash';
        };
        cleanup(() => {
          pick.current = null;
        });
        rig.update(0, 1, P.idle);
        const look = V(),
          eye = V();
        let first = true;
        return (now, dt) => {
          const s = latest.current;
          if (enemy !== s.enemy) {
            disposeTree(boss.g);
            enemy = s.enemy;
            boss = buildBoss(enemy);
            scene.add(boss.g);
          }
          boss.g.position.set(1.6 * Math.sin(now * 0.55), 0.18 + 0.17 * Math.sin(now * 1.6), -12 + Math.cos(now * 0.4));
          const target = boss.g.position.clone().add(V(0, 2.6, 0));
          const direction = target.clone().sub(home).setY(0).normalize();
          const side = V(-direction.z, 0, direction.x);
          if (action !== s.action || combo !== s.combo) {
            combo = s.combo;
            if (action === 'dash') home.copy(goal);
            track?.dispose();
            track = undefined;
            action = s.action;
            started = now;
            exploded = false;
            volley = 0;
            from.copy(home);
            wasTrain = train.group.visible && !first;
            if (action === 'ram') track = rails(scene, home.clone(), target.clone().addScaledVector(direction, -4.2).setY(0), light);
          }
          const elapsed = now - started,
            u = seg(elapsed * 1000, 0, s.duration || 1),
            arc = Math.sin(PI * u);
          let pose: Record<string, number[]> = P.idle,
            thrust = 0.26,
            bank = 0,
            fov = 53;
          let fold = s.train ? 1 : 0;
          let yaw = Math.atan2(-direction.x, -direction.z);
          const firing = action === 'beam' || action === 'victory';
          const strike = action === 'attack' ? combat(s.move, rig.kind, u, reduced) : null;
          const armed = !!strike && s.move === 'weapon';
          const melee = !armed || (rig.kind !== 'cannon' && rig.kind !== 'cross');
          const pos = unit.position.copy(home);
          rig.hover.rotation.set(strike?.pitch ?? 0, strike?.yaw ?? 0, strike?.roll ?? 0);
          rig.J.weapon.visible = !strike || armed;
          if (action === 'dash') {
            pos.lerpVectors(from, goal, ease(u));
            pos.y = arc * 1.6;
            thrust = 1.4;
            pose = P.dash;
            fov = 68;
            bank = clamp((goal.x - from.x) * 0.035, -0.23, 0.23) * arc;
          } else if (action === 'jump' || action === 'unfold') {
            fold = action === 'unfold' ? 1 - seg(u, 0, 0.68) : 0;
            pos.y = arc * (action === 'jump' ? 3.6 : 1.9);
            if (action === 'jump') rig.hover.rotation.x = -TAU * ease(seg(u, 0.13, 0.8));
            pose = fold > 0.1 ? P.fold : u < 0.76 ? P.tuck : P.land;
            thrust = 1.55;
            fov = 64;
          } else if (strike) {
            pose = strike.pose;
            pos.lerp(target.clone().addScaledVector(direction, -strike.reach).setY(0), strike.advance);
            pos.y = strike.height;
            thrust = 1.12;
            fov = 58;
          } else if (action === 'guard') {
            pose = P.guard;
          } else if (action === 'ram' && track) {
            fold = wasTrain ? 1 : seg(u, 0, 0.31);
            pose = P.fold;
            thrust = 1.75;
            fov = 78;
            const run = ease(seg(u, 0.25, 0.54)),
              back = ease(seg(u, 0.65, 1));
            track.curve.getPointAt(run, pos);
            pos.lerp(home, back);
            pos.y = Math.sin(fold * PI) + Math.sin(back * PI);
            const tangent = track.curve.getTangentAt(run);
            yaw += Math.sin(PI * run) * (Math.atan2(-tangent.x, -tangent.z) - yaw + 0.32);
            fx.emit(pos, 5, [light, '#ffcf47'], { life: 0.35, up: 1 });
          } else if (action === 'charge') {
            pose = P.charge;
            pos.y = 0.65 * seg(u, 0, 0.35);
            thrust = 1;
          } else if (firing) {
            pose = rig.kind === 'cannon' ? P.aim : P.beam;
            thrust = 1.35;
          }
          unit.rotation.y = yaw;
          morph(rig, train, fold);
          rig.update(now, dt, s.ball === 'splat' ? P.hit : pose, thrust, action === 'attack' ? 32 : 14);
          animateFlames(train.fx.flames, now, thrust);
          rig.fx.coreMat.emissiveIntensity = action === 'charge' ? 3 + s.power * 1.55 : 2.4;
          const center = pos.clone().add(V(0, 1.85 - fold * 0.8, 0));
          boss.g.rotation.y = PI + yaw;
          boss.body.rotation.z = Math.sin(now * 2.2) * 0.06;
          const tip = world(rig.fx.tip);
          const limb = strike && !armed ? world(rig.J[strike.joint]) : tip;
          const striking = !!strike && !armed && u > .16 && u < .78 && !reduced;
          fireTrail(striking, limb.clone().lerp(center, .24), limb);
          if (striking) {
            fx.emit(limb, s.move === 'dive' ? 12 : 4, ['#ff4921','#ffc132','#fff'], { speed: 1.6, life: .18 });
            if (u >= .7 && !exploded && (s.move === 'dive' || s.move === 'axe')) {
              exploded = true;
              fx.ring(pos.clone().setY(.1), '#ffbb38', { r1: 4, dur: .32 });
            }
          }
          ribbon(armed && melee && u > 0.22 && u < 0.85, world(rig.fx.bladeBase), tip);
          if (action === 'attack' && u > 0.16 && u < 0.85) {
            if (armed && rig.fx.spin) fx.emit(tip, 7, ['#fff', '#ffb733'], { speed: 6, life: 0.3 });
            if (u > 0.18 + volley * 0.13) {
              if (armed && !melee) {
                for (const muzzle of rig.fx.muzzles) {
                  const start = world(muzzle);
                  fx.flash(start, light, 0.42, 0.15);
                  const object = grp(scene);
                  object.position.copy(start);
                  object.lookAt(target);
                  if (rig.kind === 'cross') {
                    for (const sign of [-1, 1])
                      mesh(
                        new THREE.CapsuleGeometry(0.1, 1.15, 4, 8),
                        glowMat('#ff7bae', 3),
                        object,
                        [0, 0, 0],
                        [0, 0, (sign * PI) / 4],
                        null,
                        false,
                      );
                  } else {
                    mesh(
                      new THREE.CapsuleGeometry(0.14, robot.weapon === 4 ? 2.1 : 0.85, 4, 8),
                      glowMat(light, 3),
                      object,
                      [0, 0, 0],
                      [PI / 2, 0, 0],
                      null,
                      false,
                    );
                  }
                  bolts.push({ object, start, birth: now });
                }
              }
              rig.fx.funnels.forEach((pod) => fx.laser(world(pod), target, light));
              volley++;
            }
          }
          for (let i = bolts.length - 1; i >= 0; i--) {
            const { object, start, birth } = bolts[i];
            const progress = seg(now - birth, 0, 0.21);
            object.position.lerpVectors(start, target, progress);
            if (progress >= 1) {
              fx.emit(target, 10, [light, '#fff']);
              disposeTree(object);
              bolts.splice(i, 1);
            }
          }
          if (s.impact !== impact) {
            flash = 1;
            impact = s.impact;
            const point = target.clone().addScaledVector(direction, -1.6);
            fx.emit(point, 48, ['#ffd34d', light, '#fff'], { speed: 9 });
            fx.ring(point, light, { rot: [0, 0, 0], r1: 2.4, dur: 0.35 });
          }
          const core = world(rig.fx.core);
          if (action === 'charge') {
            fx.emit(core, 4, [light, '#fff'], { life: 0.3, speed: 3 });
          }
          beam(rig.kind === 'cannon' ? tip : core, target, s.power, firing ? u : 0);
          if (firing && elapsed > 0.31 && !exploded) {
            exploded = true;
            flash = 1;
            fx.emit(target, 230, [light, '#ffe678', '#ff9adf', '#fff'], { speed: 13, life: 1, size: 0.43 });
            fx.ring(target, light, { r1: 7 });
            fx.ring(target, '#ffe87a', { rot: [PI / 4, 0, 0], r1: 6 });
            fx.flash(target, '#fff', 3, 0.35);
          }
          boss.g.scale.setScalar(firing ? 1 - 0.999 * ease(seg(u, 0.38, 0.88)) : 1);
          flash = Math.max(0, flash - dt * 4);
          boss.skin.emissive.setRGB(flash * 0.6, flash * 0.65, flash * 0.85);
          boss.barrier.visible = boss.cage.visible = s.shield > 0;
          const bu = boss.barrier.material.uniforms;
          bu.uTime.value = now;
          bu.uHit.value = flash;
          bu.uAlpha.value = 0.1 + s.shield * 0.06;
          boss.cage.rotation.y += dt * 0.3;
          barrier.visible = action === 'guard';
          barrier.position.copy(center);
          barrier.rotation.y = now * 0.6;
          barrier.material.uniforms.uTime.value = now;
          const mouth = world(boss.mouth);
          const contact = center.clone().addScaledVector(mouth.clone().sub(center).normalize(), barrier.visible ? 2.3 : 0.5);
          if (ball !== s.ball) {
            ball = s.ball;
            thrown = now;
            if (ball === 'incoming') {
              projectile = grp(scene);
              mesh(new THREE.SphereGeometry(0.3, 16, 12), glowMat(boss.C.shot, 4), projectile);
              mesh(new THREE.SphereGeometry(0.6, 16, 12), glowMat(boss.C.shot, 1.4, 0.4), projectile);
            } else if (ball === 'return') {
              // Specular reflection at the sphere, then guide the rebound to the moving boss.
              bounce.copy(contact);
              rebound.subVectors(contact, mouth).reflect(contact.clone().sub(center).normalize());
              fx.ring(contact, light, { rot: [0, 0, 0], r1: 2.6, dur: 0.35 });
              fx.emit(contact, 48, [light, '#fff']);
            } else if (projectile) {
              disposeTree(projectile);
              projectile = undefined;
              if (ball === 'splat') fx.emit(contact, 40, boss.C.shot, { grav: 6 });
            }
          }
          barrier.material.uniforms.uHit.value = ball === 'return' ? 1 - seg(now - thrown, 0, 0.32) : 0;
          if (projectile) {
            const t = now - thrown;
            if (ball === 'incoming') projectile.position.lerpVectors(mouth, contact, seg(t, 0, 0.9));
            else {
              const progress = seg(t, 0, 0.48);
              projectile.position
                .copy(bounce)
                .addScaledVector(rebound, progress)
                .lerp(target, progress * progress);
            }
            fx.emit(projectile.position, 2, ball === 'return' ? light : boss.C.shot, { life: 0.28, speed: 0.5 });
          }

          // Keep both actors in frame on tall phones. Orbit around the hero for the close-up.
          const narrow = Math.max(1, 0.86 / camera.aspect);
          const aim = center.clone().lerp(target, 0.36);
          const offset = center
            .clone()
            .addScaledVector(direction, -(fold ? 10 : 6) * narrow)
            .addScaledVector(side, fold ? 3 : 2.45)
            .add(V(0, fold ? 3.7 : 2.3, 0));
          if (!reduced && action === 'attack' && melee) {
            offset.addScaledVector(side, 4.6 * arc).addScaledVector(direction, 3 * arc);
          }
          if (action === 'ram') offset.addScaledVector(side, 4 * arc);
          if (action === 'charge') {
            const face = world(rig.J.head);
            const angle = PI * ease(seg(u, 0, 0.55));
            const radius = lerp(7, 3.6, seg(u, 0, 0.65)) * narrow;
            offset
              .copy(face)
              .addScaledVector(direction, -Math.cos(angle) * radius)
              .addScaledVector(side, Math.sin(angle) * radius + 0.4);
            aim.copy(face).add(V(0, -0.35, 0));
            fov = 38;
          }
          if (firing) {
            offset.addScaledVector(side, 2 + arc * 4).addScaledVector(direction, arc * 4);
            fov = 65;
          }
          const blend = first || (firing && elapsed === 0) ? 1 : damp(action === 'idle' ? 7 : 18, dt);
          first = false;
          eye.lerp(offset, blend);
          look.lerp(aim, blend);
          camera.position.copy(eye);
          camera.lookAt(look);
          camera.rotateZ(bank);
          camera.fov = lerp(camera.fov, fov, blend);
          camera.updateProjectionMatrix();
          // Fit the bounding spheres in the horizontal and vertical frustum planes.
          if (action !== 'charge') {
            camera.updateMatrixWorld();
            const half = (camera.fov * PI) / 360;
            const horizontal = Math.atan(Math.tan(half) * camera.aspect);
            let back = 0;
            for (const [point, radius] of [
              [center, fold ? 3.15 : barrier.visible ? 2.5 : 2.07],
              [fold ? pos : limb, 0.22],
              [target, 3.05],
            ] as const) {
              const p = point.clone().applyMatrix4(camera.matrixWorldInverse);
              back = Math.max(
                back,
                p.z + (radius + Math.abs(p.x) * Math.cos(horizontal)) / Math.sin(horizontal),
                p.z + (radius + Math.abs(p.y) * Math.cos(half)) / Math.sin(half),
              );
            }
            camera.translateZ(back);
          }
          key.target.position.copy(center);
          key.position.copy(pos).add(V(7, 14, 9));
          pink.position.copy(target).add(V(0, 1, 3));
          lane.offset.y -= dt * (action === 'ram' ? 3 : 0.25);
          fx.update(dt, screen.height, camera.fov);
          if (strike && screen.dataset.move !== s.move) screen.dataset.move = s.move;
          if (screen.dataset.action !== action) screen.dataset.action = action;
          if (screen.dataset.ball !== ball) screen.dataset.ball = ball;
        };
      }, 'stage', reduced),
    [id, stars, pick, fail, reduced],
  );
  return <div ref={host} style={{display:"contents"}}/>;
}
