import { places, type Arena } from '../game/stages';
import { buildStage } from './stages';
import { Mesh, RingGeometry, MeshBasicMaterial } from 'three';
import { useLayoutEffect, useRef } from 'react';
import type { Robot, Category } from '../game/parts';
import { attackDuration } from '../anim/moves';
import { encounter, type Battle } from './Encounter';
import { combat } from './Combat';
import { trail } from './Effects';
import { V } from './geometry';
import { mount, useSurface, type Stage } from './Stage3D';
import { Robot3D, P } from './Robot3D';
import { frameHero, hero, showcase } from './Hero';

type Props = { arena?: Arena; battle?: Battle; reduced: boolean; focus?: Category; robot: Robot; stars: number; weaponLevel?: number; pose: number; };

export default function HomeRobo3D({ arena, robot, stars, weaponLevel = 1, pose, focus, reduced, battle }: Props) {
  const {canvas, host, id, recovery} = useSurface(battle ? 'robot battle-3d' : 'robot home-3d', robot, stars);
  const hud = useRef(battle);
  useLayoutEffect(() => { hud.current = battle; }, [battle]);
  const signal = useRef(pose);
  useLayoutEffect(() => { signal.current = pose; }, [pose]);
  useLayoutEffect(() => mount(canvas.current!, recovery, roboFrame(canvas.current!,
    {arena,robot,stars,weaponLevel,pose,focus,reduced,battle},hud,signal), battle ? 'duel' : 'home', reduced, arena),
    [arena, id, stars, weaponLevel, recovery, reduced, focus, battle?.variant]);
  return <div ref={host} style={{display:"contents"}}/>;
}

/** Used by both a full HUD and the upper viewport of a spatial question.
 * The refs change attack poses without rebuilding the rigs or the arena. */
export function roboFrame(screen:HTMLCanvasElement,
  { arena, robot, stars, weaponLevel = 1, focus, reduced, battle }:Props,
  hud:{current:Battle|undefined},signal={current:0}, split=false) {
  return ({ scene, camera, key }:Stage) => {
    if (battle) screen.dataset.missionPair = split ? 'split' : 'battle';
    const stage = arena && !battle ? buildStage(arena, scene, 'lite', reduced, undefined, false, true) : undefined;
    const rig = Robot3D(robot, stars, weaponLevel);
    screen.dataset.weaponLevel = String(rig.loadout.weaponLevel);
    const pad = new Mesh(new RingGeometry(1.27, 1.32, 48), new MeshBasicMaterial({color: arena ? places[arena][4] : '#52caff'}));
    pad.rotation.x = -Math.PI / 2;
    scene.add(rig.root, pad);
    // Keep metallic trim legible without generating environment textures.
    rig.M.gold.metalness = .32;
    rig.M.gold.color.set('#ffcb42');
    rig.M.gold.emissive.set('#e5991b');
    rig.M.gold.emissiveIntensity = .34;
    rig.M.steel.metalness = .55;
    if (!stage) key.position.set(4, 6, -8);
    camera.fov = 37;
    const target = V(0, 1.92, 0);
    rig.update(0, 1, P.idle);
    const ribbon = battle && trail(scene, '#ff9a35');
    const enemy = battle && encounter(scene, screen, battle, reduced, arena === 'sky', stage?.floorY);
    let phase = '';
    let strikeNumber:number|undefined;
    const salute = hero(robot.weapon);
    let last = 0, start = -10;
    return (time:number, dt:number) => {
      if (hud.current && enemy) {
        const current = hud.current;
        if (current.phase !== phase || current.strikeNumber !== strikeNumber) {
          phase = current.phase;
          strikeNumber = current.strikeNumber;
          start = time;
          screen.dataset.action = phase;
          screen.dataset.move = current.move;
        }
        const u = Math.min(1, (time - start) * 1000 / attackDuration);
        const strike = phase === 'attack' ? combat(current.move, rig.kind, u, reduced) : null;
        const armed = !strike || current.move === 'weapon';
        rig.J.weapon.visible = armed;
        rig.hover.rotation.set(strike?.pitch ?? 0, strike?.yaw ?? 0, strike?.roll ?? 0);
        // Place both actors in the same perspective view, beside the centre HUD.
        // Allow room for the V crest, flared wings and the attack lift,
        // but use the full strip when both actors are at rest.
        const halfHeight = Math.max(2.48, 5.5 / camera.aspect);
        const offset = halfHeight * camera.aspect * .60;
        const distance = Math.max(15, offset * 3);
        camera.fov = 2 * Math.atan(halfHeight / distance) * 180 / Math.PI;
        const alt = stage?.altitude(time) ?? 0;
        pad.position.set(offset, (stage?.floorY ?? 0) + .03, 0);
        target.y = 1.92 + alt;
        rig.root.rotation.y = .74;
        rig.root.position.set(offset - .85 * (strike?.advance ?? 0), alt + .21 * (strike?.height ?? 0), 0);
        const guarding = enemy(current, time, dt, time-start, offset, camera.fov, alt);
        stage?.update(time,dt,screen.height,camera.fov,rig.root.position,V(-offset,alt,0));
        const firing = phase === 'beam';
        const aiming = rig.kind === 'cannon' ? P.aim : P.beam;
        rig.update(reduced ? 0 : time, dt, strike?.pose ?? (guarding ? P.guard : phase === 'charge' ? P.charge : firing ? aiming : P.idle),
          strike || firing || guarding ? 1 : .18, 32);
        rig.fx.coreMat.emissiveIntensity = firing ? 8 : 2;
        const limb = armed ? rig.fx.tip : rig.J[strike!.joint];
        const point = limb.getWorldPosition(V());
        ribbon?.(!!strike && !reduced && u > .16 && u < .8, point.clone().lerp(target, .28), point);
        camera.position.set(0, 2.6 + alt, -distance);
        camera.lookAt(target);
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
      rig.root.rotation.y = show?.yaw ?? (.27 * Math.sin(clock * .65) + .33);
      rig.root.position.y = .045 * Math.sin(clock * 1.6);
      rig.J.neck.rotation.y = posing ? 0 : .16 * Math.sin(clock * 1.1);
      rig.J.neck.rotation.x = .045 * Math.sin(clock * 1.8);
      rig.fx.coreMat.emissiveIntensity = posing ? 3 : 1.4;
      const height = stage ? Math.max(stage.floorY, stage.altitude(time)) : 0;
      rig.root.position.y = height;
      pad.position.y = height + .03;
      target.y = 1.92 + height;
      stage?.update(time, dt, screen.height, camera.fov, rig.root.position);
      camera.position.set(0, 1.55 + height, -6.6);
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
  };
}
