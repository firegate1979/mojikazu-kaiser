import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { useLayoutEffect, useRef } from 'react';
import type { Robot } from '../game/parts';
import { categories } from '../game/parts';
import { showcase } from './Hero';
import { mount, useSurface } from './Stage3D';
import { Robot3D, P } from './Robot3D';
import { cyl, mesh, PI } from './geometry';

export default function Hangar3D({
  robot, reduced,
  stars, weaponLevel = 1,
  pose,
  onPose,
}: {
  robot: Robot; reduced: boolean;
  stars: number; weaponLevel?: number;
  pose: number;
  onPose: () => void;
}) {
  const {canvas, host, id, recovery} = useSurface('robot', robot, stars);
  const front = useRef(() => {});
  const next = useRef({ robot: {...robot}, stars, weaponLevel, pose, id });
  useLayoutEffect(() => {
    next.current = { robot: {...robot}, stars, weaponLevel, pose, id };
  }, [id, stars, weaponLevel, pose]);
  useLayoutEffect(
    () =>
      mount(canvas.current!, recovery, ({ camera, scene, cleanup, key }) => {
        scene.background = new THREE.Color('#0b1833');
        const hangar = new THREE.Group();
        hangar.scale.set(.88,1,.88);
        scene.add(hangar);
        mesh(
          cyl(2.4, 2.6, 0.16, 48),
          new THREE.MeshStandardMaterial({ color:'#315671', emissive:'#173c56', emissiveIntensity:.58, metalness:.25, roughness:.42 }),
          hangar,
          [0, 0.08, 0],
        );
        mesh(
          new THREE.RingGeometry(.3,2.38,64,8),
          new THREE.ShaderMaterial({
            transparent:true,depthWrite:false,
            vertexShader:'varying vec2 local;void main(){local=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader:'varying vec2 local;void main(){float light=exp(-.65*length(local-vec2(-.7,.5)));gl_FragColor=vec4(.34,.78,1.,.34*light);}',
          }), hangar, [0,.161,0], [-PI/2,0,0], null, false,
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
        let changed = -10;
        let slot: typeof categories[number] | 'emblem' = 'emblem';
        front.current = () => {
          changed = -10;
          controls.enableDamping = false;
          controls.update();
          camera.position.set(0, 3.15, -6.6);
          controls.update();
          controls.enableDamping = true;
        };
        front.current();
        let current = next.current, rig = Robot3D(current.robot, current.stars, current.weaponLevel);
        canvas.current!.dataset.weaponLevel = String(rig.loadout.weaponLevel);
        scene.add(rig.root);
        rig.root.position.y = 0.17;
        rig.update(0, 1, P.idle);
        return (t, dt) => {
          if (current !== next.current) {
            const tuned = next.current.weaponLevel !== current.weaponLevel;
            slot = categories.find(k => next.current.robot[k] !== current.robot[k] || next.current.robot.shine?.[k] !== current.robot.shine?.[k]) ?? (tuned ? 'weapon' : 'emblem');
            if (tuned || next.current.id !== current.id || next.current.stars !== current.stars) {
              front.current();
              rig.dispose();
              rig = Robot3D(next.current.robot, next.current.stars, next.current.weaponLevel);
              canvas.current!.dataset.weaponLevel = String(rig.loadout.weaponLevel);
              rig.root.position.y = 0.17;
              rig.update(t, 1, P.idle);
              scene.add(rig.root);
            }
            current = next.current;
            changed = t;
          }
          const age = t - changed;
          const show = showcase(slot, age, reduced);
          rig.update(reduced ? 0 : t, dt, show.pose, age < .5 ? .46 : .22);
          rig.root.rotation.y = show.yaw;
          controls.target.y = 2.08 + show.zoom * .88;
          key.intensity = 2.2 + show.flash * 5;
          hangar.rotation.y = reduced ? 0 : t * .28;
          controls.minDistance = controls.maxDistance = 6.75 / Math.min(1, camera.aspect);
          controls.update();
          // Keep long blades in view when orbiting above or below the turntable.
          const tip = camera.worldToLocal(rig.fx.tip.getWorldPosition(new THREE.Vector3()));
          const slope = (Math.max(Math.abs(tip.y), Math.abs(tip.x) / camera.aspect) + 0.26) / Math.max(1, -tip.z);
          camera.fov = THREE.MathUtils.lerp(Math.max(40, 2 * THREE.MathUtils.radToDeg(Math.atan(slope))), 25, show.zoom);
          camera.updateProjectionMatrix();
          if (canvas.current!.dataset.pose !== String(current.pose)) canvas.current!.dataset.pose = String(current.pose);
        };
      }, 'stage', reduced),
    [recovery, reduced],
  );
  const down = useRef([0, 0]);
  return (
    <div className="hangar-3d">
      <div ref={host} style={{display:"contents"}}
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
