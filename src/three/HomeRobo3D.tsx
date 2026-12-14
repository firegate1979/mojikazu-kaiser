import { useLayoutEffect, useRef } from 'react';
import type { Robot, Category } from '../game/parts';
import { attackDuration, type Move } from '../anim/moves';
import { combat } from './Combat';
import { trail } from './Effects';
import { V } from './geometry';
import { mount, useSurface } from './Stage3D';
import { Robot3D, P } from './Robot3D';
import { frameHero, hero, showcase } from './Hero';

type Props = { battle?: {phase: string; move: Move}; reduced: boolean; focus?: Category; robot: Robot; stars: number; pose: number; fail: () => void };

export default function HomeRobo3D({ robot, stars, pose, fail, focus, reduced, battle }: Props) {
  const {canvas, host, id} = useSurface(battle ? 'robot battle-3d' : 'robot home-3d', robot, stars);
  const hud = useRef(battle);
  useLayoutEffect(() => { hud.current = battle; }, [battle]);
  const signal = useRef(pose);
  useLayoutEffect(() => { signal.current = pose; }, [pose]);
  useLayoutEffect(() => mount(canvas.current!, fail, ({ scene, camera, key }) => {
    const screen = canvas.current!;
    const rig = Robot3D(robot, stars);
    scene.add(rig.root);
    // Keep metallic trim legible without generating environment textures.
    rig.M.gold.metalness = .46;
    rig.M.steel.metalness = .55;
    key.position.set(4, 6, -8);
    camera.fov = 37;
    const target = V(0, 1.92, 0);
    rig.update(0, 1, P.idle);
    const ribbon = battle && trail(scene, '#ff9a35');
    let phase = '';
    const salute = hero(robot.weapon);
    let last = 0, start = -10;
    return (time, dt) => {
      if (hud.current) {
        const current = hud.current;
        if (current.phase !== phase) {
          phase = current.phase;
          start = time;
          screen.dataset.action = phase;
          screen.dataset.move = current.move;
        }
        const u = Math.min(1, (time - start) * 1000 / attackDuration);
        const strike = phase === 'attack' ? combat(current.move, rig.kind, u, reduced) : null;
        const armed = !strike || current.move === 'weapon';
        rig.J.weapon.visible = armed;
        rig.hover.rotation.set(strike?.pitch ?? 0, strike?.yaw ?? 0, strike?.roll ?? 0);
        rig.root.rotation.y = 1.02;
        rig.root.position.set(-.58 * (strike?.advance ?? 0), .21 * (strike?.height ?? 0), 0);
        const firing = phase === 'beam';
        const aiming = rig.kind === 'cannon' ? P.aim : P.beam;
        rig.update(reduced ? 0 : time, dt, strike?.pose ?? (phase === 'charge' ? P.charge : firing ? aiming : P.idle),
          strike || firing ? 1 : .18, 32);
        rig.fx.coreMat.emissiveIntensity = firing ? 8 : 2;
        const limb = armed ? rig.fx.tip : rig.J[strike!.joint];
        const point = limb.getWorldPosition(V());
        ribbon?.(!!strike && !reduced && u > .16 && u < .8, point.clone().lerp(target, .28), point);
        camera.position.set(0, 1.8, -6.6);
        camera.lookAt(target);
        frameHero(camera, limb, target, 2.2);
        camera.updateProjectionMatrix();
        return;
      }
      if (signal.current !== last) {
        last = signal.current;
        start = time;
      }
      const age = time - start;
      const posing = age < 1.45;
      const show = focus && posing ? showcase(focus, age, reduced) : undefined;
      const clock = reduced ? 0 : time;
      rig.update(clock, dt, show ? show.pose : posing ? age < .16 ? P.land : salute : P.idle, posing ? .78 : .2, posing ? 16 : 6);
      key.intensity = 2.2 + (show?.flash ?? 0) * 5;
      rig.root.rotation.y = show?.yaw ?? (.14 * Math.sin(clock * .65) + .12);
      rig.root.position.y = .045 * Math.sin(clock * 1.6);
      rig.J.neck.rotation.y = posing ? 0 : .16 * Math.sin(clock * 1.1);
      rig.J.neck.rotation.x = .045 * Math.sin(clock * 1.8);
      rig.fx.coreMat.emissiveIntensity = posing ? 3 : 1.4;
      camera.position.set(0, 1.55, -6.6);
      camera.lookAt(target);
      frameHero(camera, rig.fx.tip, target, 2.14);
      camera.updateProjectionMatrix();
      if (show?.zoom) {
        camera.position.lerp(V(0, 2.75, -4.3), show.zoom);
        camera.lookAt(V(0, 1.92 + show.zoom * .91, 0));
      }
      const state = posing ? 'salute' : 'idle';
      if (screen.dataset.pose !== state) screen.dataset.pose = state;
    };
  }, 'home', reduced), [id, stars, fail, reduced, focus, !!battle]);
  return <div ref={host} style={{display:"contents"}}/>;
}
