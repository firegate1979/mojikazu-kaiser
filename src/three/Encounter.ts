import { Line, BufferGeometry, LineBasicMaterial, SphereGeometry, type Scene } from 'three';
import { awake, sceneCue, spawn } from '../game/enemyAI';
import { kaijuFor } from '../game/kaiju';
import type { Move } from '../anim/moves';
import { hexShader } from './City';
import { Kaiju3D } from './Kaiju3D';
import { KaijuFx } from './KaijuFx';
import { particles } from './particles';
import { V, glowMat, mesh, seg } from './geometry';

export type Battle = {
  variant: number;
  phase: string;
  move: Move;
  miss: number;
  total: number;
  barriers: number;
  power: number;
  awakenedBoss?: boolean;
};

export function encounter(scene: Scene, screen: HTMLCanvasElement, initial: Battle, reduced: boolean, sky = false, floorY = 0) {
  const k = Kaiju3D(kaijuFor(initial.variant));
  const e = spawn(initial.variant);
  e.awakened = initial.awakenedBoss;
  const fx = particles(scene);
  const effects = KaijuFx(scene, k, fx, '#77edff', reduced, floorY);
  scene.add(k.g);
  const shell = mesh(new SphereGeometry(1, 36, 24), hexShader(k.palette.glow, [18, 9]), scene);
  const shield = mesh(new SphereGeometry(1, 32, 20), hexShader('#58edff', [16, 8]), scene);
  const shot = mesh(new SphereGeometry(0.28), glowMat(k.palette.beam), scene);
  mesh(new SphereGeometry(0.45), glowMat(k.palette.glow, 2, 0.3), shot);
  const cracks = Array.from({ length: initial.total }, (_, i) => {
    const points = [
      V(0, 0, -1),
      V(0.14, 0.18, -0.97),
      V(0.08, 0.25, -0.96),
      V(0.35, 0.54, -0.77),
      V(0.32, 0.72, -0.62),
    ];
    const crack = new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: '#fff6ac' }));
    crack.rotation.z = (6.28 * i) / initial.total;
    shell.add(crack);
    return crack;
  });
  let previous = initial,
    missAt = -10,
    deflected = false;
  screen.dataset.enemy = String(e.card);
  return (battle: Battle, time: number, dt: number, elapsed: number, offset: number, fov: number, alt: number) => {
    const { phase, barriers, total, power } = battle;
    const down = phase === 'beam';
    const hit = barriers < previous.barriers;
    if (battle.miss > previous.miss) {
      missAt = time;
      deflected = false;
    }
    previous = battle;
    const age = time - missAt;
    const guard = phase === 'question' && age < 0.78;
    const center = V(-offset, alt+1.98, 0);
    const contact = V(offset - 1.65, alt+2, 0);
    e.now = time;
    e.hp = barriers;
    e.max = total;
    e.act = down ? 'down' : guard || (phase === 'question' && time % 6 < 1.6) ? 'roar' : 'idle';
    // The beam knockout plays the 4.2 s scene (sceneCue/sceneTime) in about 1.9 s.
    e.start = time - (down ? elapsed * 2.2 : guard ? age * 2 : time % 6);
    if (hit) {
      e.hit = battle.move;
      e.index = 2;
      e.hitAt = time;
      fx.emit(center, reduced ? 8 : 48, ['#fff', '#ffcb57', k.palette.glow], { speed: 6 });
      fx.ring(center, k.palette.glow, { rot: [0, 0, 0], r1: 2.1, dur: 0.32 });
    }
    const flinch = !down && time - e.hitAt < 0.46;
    k.g.position.set(-offset, alt+0.12, 0);
    k.update(time, dt, e, V(offset, 0, -1.4 * offset), reduced, sky);
    // Keep the full-size pilot knockback within this smaller stage.
    k.g.position.x = -offset + (k.g.position.x + offset) * 0.18;
    k.g.position.z = 0;
    const fit = k.type === 'quad' ? 0.79 : k.type === 'wyvern' ? 0.63 : k.type === 'biped' ? 0.59 : 0.67;
    k.g.scale.multiplyScalar((fit / k.base) * (0.92 + 0.08 * Number(!!kaijuFor(e.card).form)));
    if (k.type === 'quad') k.g.position.y += 0.55;
    if (!down && barriers <= 1) k.pivot.rotation.z += Math.sin(time * 6) * (reduced ? 0.025 : 0.14);
    if (phase === 'charge') for (const { mat } of k.m.flashable) mat.emissive.lerp(k.m.glow.emissive, power * 0.11);
    effects.update(e, time, center, contact, center);
    shell.position.copy(center);
    shell.visible = barriers > 0;
    shell.scale.setScalar(1.87 + 0.08 * barriers);
    cracks.forEach((c, i) => (c.visible = i < total - barriers));
    shield.visible = guard;
    shield.position.set(offset, alt+2, 0);
    shield.scale.set(1.65, 2.1, 1.8);
    shot.visible = guard && age < 0.36;
    shot.position.lerpVectors(k.anchors.mouth.getWorldPosition(V()), contact, seg(age, 0, 0.36));
    if (guard && age >= 0.36 && !deflected) {
      deflected = true;
      fx.emit(contact, reduced ? 8 : 36, ['#fff', '#71fbff']);
      fx.ring(contact, '#97ffff', { rot: [0, 0, 0], r1: 1.4, dur: 0.26 });
    }
    for (const orb of [shell, shield]) {
      const u = orb.material.uniforms;
      u.uTime.value = time;
      u.uAlpha.value = orb === shield ? 0.56 : 0.12 + 0.043 * barriers;
      u.uHit.value = orb === shield ? 1 - seg(Math.abs(age - 0.36), 0, 0.12) : 1 - seg(time - e.hitAt, 0, 0.22);
    }
    screen.dataset.cue = guard ? 'guard' : flinch ? 'flinch' : sceneCue(e, reduced);
    screen.dataset.awake = String(awake(e));
    screen.dataset.barriers = String(barriers);
    fx.update(dt, screen.height, fov);
    return guard;
  };
}
