import { cardName } from '../ui/labels';
import { useLayoutEffect, useRef } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cards } from '../game/routes';
import { initialRobot } from '../game/save';
import { sets, setParts } from '../game/sets';
import { kaiju } from '../game/kaiju';
import { spawn } from '../game/enemyAI';
import { sound } from '../audio/sound';
import { lines } from '../audio/lines';
import { mount, useSurface } from './Stage3D';
import { Robot3D, buildTrain, animateFlames, P } from './Robot3D';
import { Kaiju3D } from './Kaiju3D';
import { KaijuFx } from './KaijuFx';
import { hero } from './Hero';
import { laserBeam } from './Effects';
import { particles } from './particles';
import { cyl, mesh, grp, PI, V } from './geometry';

function drone() {
  const root = new T.Group();
  const shell = new T.MeshStandardMaterial({ color: '#eef6ff', roughness: 0.26 });
  const gold = new T.MeshStandardMaterial({ color: '#ffbf33' });
  const blue = new T.MeshBasicMaterial({ color: '#57fffc' });
  const sphere = new T.SphereGeometry(1, 28, 18);
  mesh(sphere, shell, root, undefined, undefined, [1.3, 1.02, 1]);
  mesh(sphere, new T.MeshStandardMaterial({ color: '#101c46' }), root, [0, 0.04, 0.46], undefined, [1.18, 0.78, 0.69]);
  for (const s of [-1, 1]) {
    mesh(sphere, blue, root, [0.43 * s, 0.12, 1.1], undefined, [0.1, 0.23, 0.1]);
    mesh(sphere, gold, root, [s * 1.34, 0.06, 0], undefined, [0.24, 0.51, 0.53]);
    mesh(sphere, shell, root, [s * 1.48, -0.56, 0.3], undefined, 0.28);
  }
  mesh(new T.TorusGeometry(0.19, 0.04, 8, 24, PI), blue, root, [0, -0.14, 1.14], [0, 0, PI]);
  mesh(cyl(0.04, 0.06, 0.57), gold, root, [0, 1.18, 0]);
  mesh(sphere, blue, root, [0, 1.54, 0], undefined, 0.2);
  mesh(new T.TorusGeometry(0.66, 0.1, 8, 32), blue, root, [0, -0.9, 0], [PI / 2, 0, 0]);
  return root;
}

type Props = { card: number; unlocked: boolean; reduced: boolean; close: () => void };
export default function Zukan3D({ card, unlocked, reduced, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const command = useRef({ action: 0 });
  const spec = Object.hasOwn(kaiju, card) ? kaiju[card] : undefined;
  const series = sets[card - 28];
  const trainIndex = [1, 5, 12, 17, 22, 27].indexOf(card);
  const robot = { ...initialRobot };
  if (series) for (const part of setParts(series)) robot[part.category] = part.index;
  if (card === 7) Object.assign(robot, { head: 2, weapon: 1, color: 4 });
  if (trainIndex >= 0)
    Object.assign(robot, {
      color: [0, 3, 1, 4, 2, 6][trainIndex],
      emblem: ['★', '◆', '☀', '⚡', '▲', '✦'][trainIndex],
    });
  const { host, canvas, recovery } = useSurface('zukan-3d', robot, 1);
  const [, name, detail] = cards[card];
  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useLayoutEffect(
    () =>
      mount(
        canvas.current!,
        recovery,
        ({ scene, camera, cleanup, key }) => {
          const screen = canvas.current!;
          screen.setAttribute('aria-label', unlocked ? cardName(card) : '🔒');
          const stage = grp(scene);
          mesh(cyl(2.45, 2.6, 0.18, 64), new T.MeshStandardMaterial({ color: '#18365f' }), stage, [0, -0.1, 0]);
          for (const r of [1.98, 2.35])
            mesh(
              new T.TorusGeometry(r, 0.028, 6, 64),
              new T.MeshBasicMaterial({ color: '#58eaff' }),
              stage,
              undefined,
              [PI / 2, 0, 0],
            );
          const pivot = grp(stage);
          const k = spec && Kaiju3D(spec);
          const train = trainIndex >= 0 ? buildTrain({ ...robot, stars: 1, light: '#ffe070', awake: false }) : null;
          const rig = !spec && !train && card !== 3 ? Robot3D(robot) : null;
          const model = k?.g ?? train?.group ?? rig?.root ?? drone();
          pivot.add(model);
          // Lightweight stages have no environment map for highly polished armour.
          model.traverse((part) => {
            if (part instanceof T.Mesh && part.material instanceof T.MeshStandardMaterial)
              part.material.metalness = Math.min(0.42, part.material.metalness);
          });
          if (k) pivot.scale.setScalar((k.type === 'quad' ? 0.68 : k.type === 'wyvern' ? 0.58 : 0.63) / k.base);
          if (rig) {
            model.rotation.y = PI;
            rig.update(0, 1, P.idle);
          }
          if (train) {
            pivot.scale.setScalar(0.57);
            model.position.z = 0.36;
            model.rotation.y = PI;
            pivot.position.y = 0.85;
          }
          const fx = particles(scene);
          const e = spawn(card);
          const light = series?.color ?? '#49efff';
          const effects = k && KaijuFx(scene, k, fx, light, reduced);
          const beam = !k && laserBeam(scene, light, reduced);
          const controls = new OrbitControls(camera, screen);
          cleanup(() => controls.dispose());
          controls.enablePan = false;
          controls.minDistance = 4;
          controls.maxDistance = 16;
          controls.maxPolarAngle = PI * 0.54;
          controls.target.set(0, 1.85, 0);
          const front = () => {
            camera.position.set(0, 3.1, 9);
            controls.update();
          };
          front();
          key.position.set(4, 7, 6);
          let last = command.current,
            start = -10;
          stage.rotation.y = train ? -0.9 : k?.type === 'wyvern' ? 0.72 : 0.36;
          let spinning = true,
            attackIndex = 0;
          controls.addEventListener('start', () => {
            spinning = false;
          });
          return (time, dt) => {
            if (last !== command.current) {
              last = command.current;
              start = time;
              if (last.action === 2 && spec) e.attack = spec.attacks[attackIndex++ % 2];
              if (last.action === 0) {
                stage.rotation.y = 0;
                spinning = false;
                front();
              }
            }
            const age = time - start;
            const action = age < 2.5 ? last.action : 0;
            screen.dataset.action = String(action);
            if (spinning && !reduced) stage.rotation.y += dt * 0.19;
            controls.update();
            screen.dataset.orbit = controls.getAzimuthalAngle().toFixed(2);
            screen.dataset.zoom = controls.getDistance().toFixed(2);
            camera.fov = (2 * Math.atan(2.85 / 9 / Math.min(1, camera.aspect)) * 180) / PI;
            camera.updateProjectionMatrix();
            const special = action === 3,
              attack = action === 2,
              pose = action === 1;
            const wave = Math.sin(PI * Math.min(1, age / 1.6));
            const aim = (attack ? V(1, 1, 3) : V(4, 7, 5)).applyQuaternion(stage.quaternion);
            if (k) {
              e.now = time;
              e.start = start;
              e.special = special;
              e.act = pose
                ? 'roar'
                : attack && age < 2
                  ? 'attack'
                  : special
                    ? age < 1.55
                      ? 'charge'
                      : 'fire'
                    : 'idle';
              if (special) e.start = time - (age < 1.55 ? age * 1.28 : age - 1.55);
              model.position.set(0, 0, 0);
              k.update(time, dt, e, V(0, 0, 6), reduced);
              model.position.x *= 0.12;
              model.position.z *= 0.25;
              effects?.update(e, time, aim, aim, V(0, 2, 0));
            } else {
              if (rig)
                rig.update(
                  time,
                  dt,
                  pose
                    ? hero(robot.weapon)
                    : attack
                      ? age < 0.55
                        ? P.saberUp
                        : P.saberDown
                      : special
                        ? age < 1
                          ? P.charge
                          : P.beam
                        : P.idle,
                  action ? 1 : 0.18,
                  16,
                );
              else {
                pivot.rotation.z = pose ? wave * 0.44 : 0;
                pivot.rotation.y = pose && !reduced ? (age * PI * 2) / 2.5 : 0;
                pivot.position.y = (train ? 0.85 : 1.86) + 0.12 * Math.sin(time * 3) + (special ? wave * 0.52 : 0);
                pivot.position.z = attack ? wave * 1.1 : 0;
                if (train) animateFlames(train.fx.flames, time, action ? 1 : 0.24);
              }
              if (beam) beam(rig?.fx.tip.getWorldPosition(V()) ?? V(0, 1.75, 0), aim, 4, special ? age - 1 : 0);
              if (attack && age < 1.1) fx.emit(model.getWorldPosition(V()).add(V(0, rig ? 2 : 0, 0)), 4, light);
            }
            fx.update(dt, screen.height, camera.fov);
          };
        },
        'home',
        reduced,
      ),
    [card, recovery, reduced],
  );
  const play = (action: number) => {
    command.current = { action };
    sound.effect(action === 3 ? 'beam' : action === 2 ? 'slash' : action === 1 && spec ? 'roar' : 'equip');
  };
  return (
    <dialog ref={dialog} className="zukan" aria-label="ずかん 360°" onCancel={close}>
      <div className="zukan-view" data-locked={!unlocked || undefined} ref={host} />
      <div className="zukan-info">
        <button className="utility zukan-close" aria-label="とじる" onClick={close}>
          ✖️
        </button>
        <div role="status">
          <h2>{unlocked ? cardName(card) : '🔒'}</h2>
          {unlocked && (
            <button className="zukan-read" aria-label="きく" onClick={() => sound.say(lines.card(name, detail))}>
              🔊
            </button>
          )}
        </div>

        <div className="zukan-actions">
          {['🔄 まえ', spec ? '📣 ほえる' : '📣 ポーズ', '🐾 わざ', '☄️ ひっさつ'].map((label, i) => (
            <button
              key={label}
              disabled={!unlocked && i > 0}
              className={'tap ' + ['', 'blue', 'purple', 'gold'][i]}
              onClick={() => play(i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}
