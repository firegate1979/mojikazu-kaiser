import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { useLayoutEffect, useRef } from 'react';
import type { Robot } from '../game/parts';
import { awakenedSet } from '../game/sets';
import { mount } from './Stage3D';
import { Robot3D, P } from './Robot3D';
import { cyl, mesh, PI } from './geometry';

export default function Hangar3D({
  robot,
  stars,
  pose,
  fail,
  onPose,
}: {
  robot: Robot;
  stars: number;
  pose: number;
  fail: () => void;
  onPose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const front = useRef(() => {});
  const next = useRef({ robot, stars, pose });
  useLayoutEffect(() => {
    next.current = { robot, stars, pose };
  }, [robot, stars, pose]);
  useLayoutEffect(
    () =>
      mount(canvas.current!, fail, ({ camera, scene, cleanup }) => {
        scene.background = new THREE.Color('#0b1833');
        const hangar = new THREE.Group();
        scene.add(hangar);
        mesh(
          cyl(2.4, 2.6, 0.16, 48),
          new THREE.MeshStandardMaterial({ color: '#1a2444', metalness: 0.9, roughness: 0.3 }),
          hangar,
          [0, 0.08, 0],
        );
        mesh(
          new THREE.TorusGeometry(2.5, 0.04, 8, 64),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.1, 1.8) }),
          hangar,
          [0, 0.17, 0],
          [PI / 2, 0, 0],
          null,
          false,
        );
        mesh(
          new THREE.TorusGeometry(1.8, 0.025, 8, 64),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.1, 0.3) }),
          hangar,
          [0, 0.17, 0],
          [PI / 2, 0, 0],
          null,
          false,
        );

        for (let i = 0; i < 48; i++) {
          const angle = (i * PI) / 24;
          mesh(
            new THREE.BoxGeometry(0.04, 0.012, i % 6 ? 0.13 : 0.34),
            new THREE.MeshBasicMaterial({ color: i % 6 ? '#3578c5' : '#fff19e' }),
            hangar,
            [2.2 * Math.sin(angle), 0.17, 2.2 * Math.cos(angle)],
            [0, angle, 0],
            null,
            false,
          );
        }
        const controls = new OrbitControls(camera, canvas.current!);
        cleanup(() => controls.dispose());
        controls.enablePan = false;
        controls.enableZoom = false;
        controls.enableDamping = true;
        controls.minPolarAngle = 0.72;
        controls.maxPolarAngle = PI * 0.56;
        controls.target.set(0, 2.08, 0);
        camera.fov = 40;
        front.current = () => {
          controls.enableDamping = false;
          controls.update();
          camera.position.set(0, 3.15, -6.6);
          controls.update();
          controls.enableDamping = true;
        };
        front.current();
        const show = { ...P.charge, shR: [0.68, 0, 0.44], elR: [1.04, 0, 0], shL: [0.43, 0, -0.78], shieldMt: [0, -2.65, 0] };
        let current = next.current,
          rig = Robot3D(current.robot, current.stars),
          changed = -10;
        scene.add(rig.root);
        rig.root.position.y = 0.17;
        rig.update(0, 1, P.idle);
        return (t, dt) => {
          if (current !== next.current) {
            if (next.current.robot !== current.robot || next.current.stars !== current.stars) {
              rig.dispose();
              rig = Robot3D(next.current.robot, next.current.stars);
              rig.root.position.y = 0.17;
              scene.add(rig.root);
            }
            current = next.current;
            changed = t;
          }
          const age = t - changed;
          rig.update(t, dt, age < 0.42 ? show : P.idle, age < 0.42 ? 0.46 : 0.22);
          hangar.rotation.y = t * 0.28;
          controls.minDistance = controls.maxDistance = 6.75 / Math.min(1, camera.aspect);
          controls.update();
          // Keep long blades in view when orbiting above or below the turntable.
          const tip = camera.worldToLocal(rig.fx.tip.getWorldPosition(new THREE.Vector3()));
          const slope = (Math.max(Math.abs(tip.y), Math.abs(tip.x) / camera.aspect) + 0.26) / Math.max(1, -tip.z);
          camera.fov = Math.max(40, 2 * THREE.MathUtils.radToDeg(Math.atan(slope)));
          camera.updateProjectionMatrix();
          if (canvas.current!.dataset.pose !== String(current.pose)) canvas.current!.dataset.pose = String(current.pose);
        };
      }),
    [fail],
  );
  const down = useRef([0, 0]);
  return (
    <div className="hangar-3d">
      <canvas
        className="robot"
        role="img"
        aria-label="カスタムしたカイザーロボ"
        ref={canvas}
        data-stars={stars}
        data-awakened={awakenedSet(robot)?.id}
        onPointerDown={(e) => {
          down.current = [e.clientX, e.clientY];
        }}
        onPointerUp={(e) => {
          if (Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) < 6) onPose();
        }}
      />
      <button className="front" onClick={() => front.current()}>
        ↻ まえ
      </button>
    </div>
  );
}
