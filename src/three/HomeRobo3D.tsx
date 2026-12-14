import { useLayoutEffect, useRef } from 'react';
import type { Robot } from '../game/parts';
import { awakenedSet } from '../game/sets';
import { V } from './geometry';
import { mount } from './Stage3D';
import { Robot3D, P } from './Robot3D';
import { frameHero, hero } from './Hero';

type Props = { robot: Robot; stars: number; pose: number; fail: () => void };

export default function HomeRobo3D({ robot, stars, pose, fail }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
    const salute = hero(robot.weapon);
    let last = 0, start = -10;
    return (time, dt) => {
      if (signal.current !== last) {
        last = signal.current;
        start = time;
      }
      const age = time - start;
      const posing = age < 1.45;
      rig.update(time, dt, posing ? age < .16 ? P.land : salute : P.idle, posing ? .78 : .2, posing ? 16 : 6);
      rig.root.rotation.y = .14 * Math.sin(time * .65) + .12;
      rig.root.position.y = .045 * Math.sin(time * 1.6);
      rig.J.neck.rotation.y = posing ? 0 : .16 * Math.sin(time * 1.1);
      rig.J.neck.rotation.x = .045 * Math.sin(time * 1.8);
      rig.fx.coreMat.emissiveIntensity = posing ? 3 : 1.4;
      camera.position.set(0, 1.55, -6.6);
      camera.lookAt(target);
      frameHero(camera, rig.fx.tip, target, 2.14);
      camera.updateProjectionMatrix();
      const state = posing ? 'salute' : 'idle';
      if (screen.dataset.pose !== state) screen.dataset.pose = state;
    };
  }, 'home'), [robot, stars, fail]);
  return <canvas ref={canvas} className="robot home-3d" role="img" aria-label="カスタムしたカイザーロボ"
    data-stars={stars} data-awakened={awakenedSet(robot)?.id} />;
}
