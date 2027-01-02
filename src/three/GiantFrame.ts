import * as THREE from 'three';
import { awake, spawn, type Enemy } from '../game/enemyAI';
import { heightBands, type Bands } from '../game/fight';
import { kaijuFor } from '../game/kaiju';
import { drain, ENTRANCE_MS, pinch, stepGiant, strikes, SUPER, superReady, type Giant, type GiantEvent, type GiantStrike, DODGE_MS } from '../game/giantFight';
import { trail } from './Effects';
import { Giant3D } from './Giant3D';
import { cometBeam, hitStars, starShots, starTunnel } from './GiantFx';
import { ARRIVE_MS, dodgeMotion, entranceMotion, hurtMotion, idleMotion, reachOf, strikeLimb, strikeMotion, superMotion, winPose, type Motion } from './GiantMoves';
import { Kaiju3D } from './Kaiju3D';
import { KaijuFx } from './KaijuFx';
import { PI, V, clamp, damp, ease, lerp, seg } from './geometry';
import { particles } from './particles';
import { buildStage } from './stages';
import type { Stage } from './Stage3D';

const HERO_X = -3.05, FOE_X = 3.05, FOE_FIT = .8;
const HOT = new THREE.Color('#ff7a2e');
/** The tunnel is a separate set, far above the town and outside its shadows. */
const TUNNEL = V(0, 320, 0);
const world = (o: THREE.Object3D) => o.getWorldPosition(V());
const recoil: Partial<Record<GiantStrike, Enemy['hit']>> = {
  handChop: 'high', straight: 'rush', roundKick: 'high', flyKick: 'weapon', highChop: 'axe', upper: 'high', highKick: 'high', axeKick: 'axe',
  lowKick: 'rush', bodyBlow: 'rush', sweep: 'high', toss: 'dive', flight: 'dive', boltChop: 'weapon', starDisc: 'weapon', shot: 'rush',
};

export type GiantView = { state: Giant; bands: Bands | null };

export function giantFrame(screen: HTMLCanvasElement, view: { current: GiantView }, reduced: boolean,
  onFrame: (state: Giant, events: GiantEvent[]) => void) {
  return ({ scene, camera }: Stage) => {
    const fx = particles(scene);
    const stage = buildStage('town', scene, 'full', reduced, fx);
    const hero = Giant3D();
    scene.add(hero.root);
    const tunnel = starTunnel(scene);
    const tunnelKey = new THREE.PointLight('#fff1dc', 18, 20);
    const tunnelRim = new THREE.PointLight('#a5cdff', 22, 20);
    tunnelKey.position.set(-2.5, 3, 3.4);
    tunnelRim.position.set(2.4, 1.2, -.7);
    tunnel.root.add(tunnelKey, tunnelRim);
    tunnel.root.position.copy(TUNNEL);
    const comet = cometBeam(scene, reduced);
    const shots = starShots(scene), stars = hitStars(scene);
    const ribbon = trail(scene, '#d98a24'), jet = trail(scene, '#1f7fd0');

    let card = view.current.state.card;
    let boss = Kaiju3D(kaijuFor(card),view.current.state.titan);
    let effects = KaijuFx(scene, boss, fx, '#ffe08a', reduced, stage.floorY);
    scene.add(boss.g);
    const enemy = spawn(card);
    enemy.act = 'idle';
    enemy.max = enemy.hp = 1e6;

    let state: Giant | undefined;
    let cursor = 0, previousPhase = '', still = 0, shake = 0, shakeAt = 0, engagedUntil = 0, tossAt = -9999;
    let foeShift = 0, flash = 0, first = true, planted = 1.9;
    const pos = V(HERO_X, 0, 0), eye = V(), look = V();
    let fov = 40, spark = 0;

    return (time: number, dt: number) => {
      const g = view.current.state;
      if (state !== g) {
        // A rematch swaps the state object; the renderer and the hero stay.
        state = g;
        cursor = 0;
        engagedUntil = 0;
        tossAt = -9999;
        foeShift = 0;
        previousPhase = '';
        first = true;
        if (card !== g.card) {
          effects.dispose();
          boss.dispose();
          card = g.card;
          boss = Kaiju3D(kaijuFor(card),view.current.state.titan);
          effects = KaijuFx(scene, boss, fx, '#ffe08a', reduced, stage.floorY);
          scene.add(boss.g);
          enemy.card = card;
        }
      }
      stepGiant(g, g.now + dt * 1000);
      const now = g.now, clock = now / 1000, phaseAge = now - g.phaseAt;
      const events: GiantEvent[] = [];
      cursor = drain(g, cursor, event => events.push(event));
      const pinched = pinch(g);
      const inSuper = g.phase === 'super';
      const tunnelView = g.phase === 'entrance' && phaseAge < ARRIVE_MS;
      const stopped = !reduced && now < g.stopUntil;
      const jointDt = stopped ? 0 : dt;
      if (previousPhase !== g.phase && !(previousPhase === '' && g.phase === 'entrance')) first ||= previousPhase === 'entrance' && !hero.root.visible;
      previousPhase = g.phase;

      /* Foe */
      enemy.now = clock;
      enemy.start = g.foeAt / 1000;
      enemy.act = 'idle';
      enemy.special = false;
      // Join the roar after its spawn pillar, which would hide the hero.
      if (g.foe === 'tele') { enemy.act = 'roar'; enemy.start -= .56; }
      else if (g.foe === 'attack') { enemy.act = 'attack'; enemy.attack = 'tackle'; }
      else if (g.foe === 'knock') {
        const t = now - g.foeAt;
        enemy.act = t < 600 ? 'knock' : t < 1400 ? 'stun' : 'getup';
        enemy.start = (g.foeAt + (t < 600 ? 0 : t < 1400 ? 600 : 1400)) / 1000;
      } else if (g.foe === 'down' && now >= g.foeAt) enemy.act = 'down';
      for (const event of events) if (event.type === 'hit' || event.type === 'superHit') {
        enemy.hitAt = clock;
        enemy.index = 1;
        enemy.hit = event.type === 'hit' ? recoil[event.strike] ?? 'high' : 'weapon';
        enemy.impact++;
      }
      const beamAge = inSuper ? phaseAge - SUPER.beam : -1;
      const burning = beamAge > SUPER.contact - SUPER.beam && phaseAge < SUPER.end - 350;
      boss.g.visible = true;
      boss.g.position.set(FOE_X, 0, 0);
      boss.update(clock, jointDt, enemy, V(HERO_X, 0, 2.4), reduced, false, true,g.barriers,now < g.exposedUntil);
      // Both giants share the frame, so the rival is a head taller at most.
      boss.g.scale.multiplyScalar(g.titan ? .98 : FOE_FIT);
      const pain = reduced ? 0 : 1 - seg(now - g.foeHitAt, 40, 150);
      if (pain > 0) for (const { mat } of boss.m.flashable) mat.emissive.lerp(HOT, .42 * pain);
      const shift = boss.g.position.x - FOE_X;
      foeShift = Math.abs(shift) < Math.abs(foeShift) ? lerp(foeShift, shift, damp(9, dt)) : shift;
      const tossed = seg(now - tossAt, 0, 620);
      boss.g.position.set(FOE_X + foeShift + (burning ? .35 + Math.sin(time * 70) * (reduced ? 0 : .07) : 0), tossed > 0 && tossed < 1 ? 2.1 * Math.sin(PI * tossed) : 0, 0);
      if (tossed > 0 && tossed < 1 && !reduced) boss.g.rotation.y += PI * 2 * ease(tossed);
      if (burning) for (const { mat } of boss.m.flashable) mat.emissive.lerp(new THREE.Color('#ffd58a'), .38 + .14 * Math.sin(time * 40));
      boss.g.updateMatrixWorld(true);
      const chest = world(boss.J.chest);

      /* Hero */
      let motion: Motion, depth = 0, drop = 0;
      const strike = g.hero?.strike;
      if (g.phase === 'entrance') ({ depth, drop, ...motion } = entranceMotion(phaseAge, reduced));
      else if (g.phase === 'won') motion = { pose: winPose, speed: 7, lift: 0, pitch: 0, yaw: 0, roll: 0, air: .5 };
      else if (inSuper) motion = superMotion(phaseAge);
      else if (g.hero) motion = strikeMotion(g.hero.strike, now - g.hero.at, reduced);
      else if (g.dodge) motion = dodgeMotion(g.dodge.dir, now - g.dodge.at, DODGE_MS, reduced);
      else if (now - g.hurtAt < 360) motion = hurtMotion(now - g.hurtAt);
      else motion = idleMotion(time, pinched, reduced);
      const melee = g.hero && Number.isFinite(reachOf(g.hero.strike)) ? g.hero : null;
      if (melee) engagedUntil = now + 420;
      const goal = V(HERO_X, 0, 0);
      if (melee || (now < engagedUntil && !g.dodge && !inSuper && g.phase === 'fight'))
        goal.x = Math.max(HERO_X, chest.x - (melee ? reachOf(melee.strike) : 2.4));
      if (g.dodge) {
        const u = seg(now - g.dodge.at, 0, DODGE_MS);
        goal.x -= g.dodge.dir === 'back' ? .8 * Math.sin(PI * u) : .3;
        if (g.dodge.dir === 'side') goal.z = 2.2 * Math.sin(PI * Math.min(1, u * 1.1));
      }
      if (now - g.hurtAt < 260) goal.x -= .9;
      if (g.phase === 'entrance' || first) pos.copy(goal);
      else if (!stopped) pos.lerp(goal, damp(strike === 'flight' ? 13 : melee ? 26 : 11, dt));

      const speed = first && g.phase !== 'entrance' ? 900 : motion.speed;
      const force = inSuper ? seg(phaseAge, 500, SUPER.beam) * (1 - seg(phaseAge, SUPER.end - 500, SUPER.end)) : 0;
      const charged = superReady(g) ? .35 + .15 * Math.sin(time * 6) : 0;
      hero.update(reduced ? 0 : time, jointDt, motion.pose, speed, motion.air, Math.max(force, charged, tunnelView ? .5 : 0), pinched);
      hero.root.visible = true;
      hero.body.rotation.set(motion.pitch, motion.yaw, 0);
      if (tunnelView) {
        hero.root.position.copy(TUNNEL).add(V(0, -.15, -17 * depth));
        hero.root.rotation.set(0, 0, 0);
        hero.body.rotation.set(motion.pitch, 0, motion.roll);
        hero.body.position.y = 0;
      } else {
        hero.root.position.copy(pos).setY(drop);
        // Roll happens around the direction of travel, before facing the foe.
        const face = g.phase === 'won' ? PI / 2 - .35 : PI / 2;
        hero.root.rotation.set(0, face, 0);
        hero.body.rotation.z = motion.roll;
        if (!stopped) {
          hero.body.rotation.set(0, 0, 0);
          planted = lerp(planted, hero.plant(), first ? 1 : damp(26, dt));
          hero.body.rotation.set(motion.pitch, motion.yaw, motion.roll);
        }
        hero.body.position.y = planted + motion.lift;
      }
      hero.root.updateMatrixWorld(true);
      tunnel.root.visible = tunnelView;
      if (tunnelView) tunnel.update(reduced ? time * .2 : time, seg(phaseAge, 0, ARRIVE_MS));

      const core = world(hero.core), limb = world(hero.J[strike ? strikeLimb(strike) : 'haR']);
      const contact = chest.clone().add(V(-1.0, .1, .7));

      /* Event-driven sparks */
      const burst = reduced ? .25 : 1;
      const jolt = (amount: number) => { if (!reduced) { shake = amount; shakeAt = now; } };
      for (const event of events) {
        if (event.type === 'land') { stage.impact(pos, 1.5, 'land'); jolt(.3); flash = 1;
          fx.ring(pos.clone().setY(.12), '#ffc23a', { r1: 8, dur: .7, thick: .03, k: 1.3 });
          fx.ring(pos.clone().setY(.16), '#36c8ff', { r1: 5.5, dur: .55, thick: .03, k: 1.3 });
          fx.emit(pos.clone().setY(.4), 70 * burst, ['#ffe08a', '#7fe9ff', '#ffffff'], { ring: true, speed: 9, up: 2, life: .8 });
        } else if (event.type === 'hit') {
          const spec = strikes[event.strike], heavy = !!spec.heavy;
          const at = strikeLimb(event.strike) === 'anR' || event.strike === 'shot' || event.strike === 'toss' ? contact.clone() : limb.clone().lerp(contact, .6);
          fx.emit(at, (heavy ? 64 : event.strike === 'shot' ? 9 : 28) * burst, ['#ffffff', '#ffd64f', '#ff8f3a'], { speed: heavy ? 11 : 7, life: .42, size: heavy ? .34 : .26 });
          stars.hit(at, time, heavy ? 1.05 : event.strike === 'shot' ? .5 : .72);
          if (heavy && camera.aspect > .9) fx.ring(at, '#ffb93d', { rot: [0, PI / 2 - .5, 0], r1: 2, dur: .3, thick: .026, k: 1.2 });
          if (heavy) jolt(.17);
          if (event.strike === 'boltChop') for (let i = 0; i < 4 * burst; i++)
            fx.laser(at.clone().add(V((i - 1.5) * .5, 3.4, 0)), at.clone().add(V((i % 2 - .5) * .7, -.6, 0)), '#7ff0ff');
          if (event.strike === 'axeKick' || event.strike === 'toss') stage.impact(V(FOE_X, 0, 0), 1, 'land');
          if (event.strike === 'toss') tossAt = now;
        } else if (event.type === 'swing' && event.strike === 'shot') {
          shots.shoot(limb.clone().add(V(.35, 0, 0)), time);
                  } else if (event.type === 'hurt') {
          fx.emit(core, 34 * burst, ['#ffffff', '#ff9a5a', '#ffd36b'], { speed: 7, life: .4 });
          fx.ring(core, '#ffb48a', { rot: [0, PI / 2, 0], r1: 2.2, dur: .3, thick: .03, k: 1.2 });
          jolt(.2);
        } else if (event.type === 'evade') {
          fx.emit(core, 40 * burst, ['#8ff2ff', '#ffffff'], { speed: 6, up: 2, life: .6 });
          fx.ring(core, '#8ff2ff', { rot: [0, .3, 0], r1: 3, dur: .45, thick: .03, k: 1.2 });
        } else if (event.type === 'full') {
          fx.ring(pos.clone().setY(.15), '#ffc23a', { r1: 4, dur: .6, thick: .03, k: 1.2 });
          fx.emit(core, 40 * burst, ['#ffd25e', '#7fe9ff'], { speed: 5, up: 2, life: .7 });
        } else if (event.type === 'knock') { stage.impact(V(FOE_X + 1, 0, 0), 1.4, 'fall'); jolt(.24);
        } else if (event.type === 'superHit') { jolt(.42); flash = .85;
          fx.emit(contact, 90 * burst, ['#ffb01f', '#ff7a1a', '#38b6ff'], { speed: 15, life: .8, size: .36, bright: 1.2 });
          for (const [i, r] of [5, 3.4].entries()) fx.ring(contact, i % 2 ? '#59dcff' : '#ffd25e', { rot: [0, PI / 2 - .4 * i, 0], r1: r, dur: .5 + i * .12, thick: .03, k: 1.4 });
        }
      }
      if (burning && time > spark) {
        spark = time + (reduced ? .2 : .045);
        fx.emit(contact, reduced ? 2 : 6, ['#ffb01f', '#ff6a1a', '#38b6ff'], { speed: 13, life: .45, size: .3, bright: 1.2, dir: V(-.4, .3, .2), spread: 1 });
      }
      if (inSuper && phaseAge > 520 && phaseAge < SUPER.beam && time > spark) {
        spark = time + (reduced ? .15 : .03);
        const a = Math.random() * PI * 2, from = core.clone().add(V(Math.sin(a) * .8, Math.cos(a) * 2.6, Math.sin(a) * 2.6));
        fx.emit(from, 2, ['#ffe08a', '#7fe9ff'], { dir: core.clone().sub(from).normalize(), spread: .05, speed: 6, life: .45, size: .2 });
      }

      /* Ribbons, thrown stars and the comet beam */
      const swing = g.hero && !strikes[g.hero.strike].ranged ? seg(now - g.hero.at, 0, strikes[g.hero.strike].ms) : 0;
      const center = pos.clone().add(V(0, 2.1 + motion.lift, 0));
      ribbon(!reduced && swing > .12 && swing < .72 && strike !== 'flight', limb.clone().lerp(center, .13), limb);
      jet(!reduced && (strike === 'flight' && swing < .7 || !!g.dodge), center.clone().add(V(0, .5, 0)), center.clone().add(V(0, -.7, 0)));
      const disc = strike === 'starDisc' ? now - g.hero!.at : -1;
      shots.disc.visible = disc > 60 && disc < strikes.starDisc.hit + 90;
      if (shots.disc.visible) {
        const u = ease(seg(disc, 215, strikes.starDisc.hit));
        shots.disc.position.copy(limb).add(V(.15, .3, 0)).lerp(contact, u);
        shots.disc.scale.setScalar(seg(disc, 60, 200) * 1.25);
        if (u > 0) fx.emit(shots.disc.position, reduced ? 1 : 4, ['#ffd25e', '#7fe9ff'], { speed: 1.5, life: .3 });
      }

      /* Camera */
      const aspect = camera.aspect;
      const tall = clamp((1.15 - aspect) / .65, 0, 1);
      // Landscape watches from the side; a phone looks past the hero's shoulder.
      const turn = lerp(-.24, -1.24, tall);
      const aim = V(), offset = V(), side = V(Math.sin(turn), 0, Math.cos(turn));
      let wantFov = lerp(38, 47, tall), blend = damp(7, dt), fit = 0;
      let crossClose = 0;
      const foeRadius = 2.45 * FOE_FIT * boss.base * (boss.type === 'wyvern' ? 1.35 : 1.1);
      const titanHalfHeight = g.titan ? (g.titan === 3 ? 3.95 : 4.65)*boss.g.scale.y/2 : 0;
      const mid = pos.clone().lerp(boss.g.position, .5);
      if (tunnelView) {
        const u = seg(phaseAge, 0, ARRIVE_MS), narrow = Math.max(1, .83 / aspect);
        const close = ease(seg(u, .43, .94)), follow = -17 * depth * close;
        aim.copy(TUNNEL).add(V(-.17, 1.01, .10 + follow));
        offset.copy(TUNNEL).add(V(-.84, .68, lerp(4.5, 1.98, close) * narrow + follow));
        wantFov = 58;
        blend = 1;
      } else if (g.phase === 'entrance') {
        aim.copy(pos).add(V(1.0, 1.7 + drop * .35, 0));
        offset.copy(pos).add(V(3.4, 1.0, 7.4 * Math.max(1, .82 / aspect)));
        wantFov = 44;
        blend = first || phaseAge - ARRIVE_MS < 60 ? 1 : damp(9, dt);
      } else if (inSuper && phaseAge < SUPER.beam - 40) {
        // Swing around to the hero's front-quarter face (+x front, +z right side).
        const u = ease(seg(phaseAge, 0, SUPER.swing)), narrow = Math.max(1, .8 / aspect);
        const wide = ease(seg(phaseAge, 950, 1450)), radius = lerp(lerp(6.8, 2.75, u), 5.6, wide) * narrow;
        // angle=PI/2 is dead-front (+x); PI/2 - .38 is front-right 3/4 view showing mask, fin, eyes, and timer!
        const angle = lerp(PI / 2 - .82, PI / 2 - .34, u);
        aim.copy(pos).add(V(0, lerp(3.15, 2.8, wide), 0));
        offset.copy(pos).add(V(Math.sin(angle) * radius, lerp(3.05, 2.35, wide), Math.cos(angle) * radius));
        wantFov = 40;
        blend = damp(10, dt);
      } else if (inSuper) {
        const back = seg(phaseAge, SUPER.end - 300, SUPER.end);
        const orbit = lerp(lerp(.56, .19, seg(phaseAge, SUPER.beam, SUPER.end)), lerp(turn, -1.02, tall * (1 - back)), Math.max(back, tall));
        side.set(Math.sin(orbit), 0, Math.cos(orbit));
        aim.copy(mid).add(V(-.1, 2.25, 0));
        offset.copy(aim).addScaledVector(side, 7.8).setY(2.1 + tall * 2.2);
        wantFov = lerp(40, 47, tall);
        fit = 1;
        crossClose = (1 - tall) * (1 - ease(seg(beamAge, 380, 850))) * (reduced ? .43 : 1);
        blend = beamAge < 60 && beamAge > -45 ? 1 : damp(8, dt);
      } else if (g.phase === 'won') {
        const u = ease(seg(phaseAge, 1300, 2700));
        aim.copy(mid.clone().lerp(pos, u)).add(V(0, 2.25, 0));
        offset.copy(aim).add(V(lerp(side.x * 9, 3.1, u), lerp(-.3, -.75, u), lerp(side.z * 9, 6.6 * Math.max(1, .8 / aspect), u)));
        fit = 1 - u;
        blend = damp(5, dt);
      } else {
        aim.copy(mid).add(V(0, Math.max(2.05,titanHalfHeight*.88) + motion.lift * .2, 0));
        offset.copy(aim).addScaledVector(side, 7).setY(2.0 + tall * 2.5);
        fit = 1;
      }
      if (fit) {
        // Back off until both bodies fit between the frustum planes.
        const dir = offset.clone().sub(aim).normalize(), right = V().crossVectors(V(0, 1, 0), dir).normalize(), up = V().crossVectors(dir, right);
        const v = Math.tan(wantFov * PI / 360), h = v * aspect;
        let need = 0;
        const foeMid = g.titan ? boss.g.position.clone().add(V(0,titanHalfHeight,0)) : chest.clone().setY(2);
        for (const [p, r, top] of [[center, lerp(2.15, 1.25, tall), 2.35],
          [foeMid, foeRadius * lerp(1, .86, tall), Math.max(foeRadius,titanHalfHeight+.55)]] as const) {
          const d = p.clone().sub(aim), z = d.dot(dir);
          need = Math.max(need, z + (Math.abs(d.dot(right)) + r) / h, z + (Math.abs(d.dot(up)) + top) / (v * .86));
        }
        offset.lerp(aim.clone().addScaledVector(dir, need), fit);
      }
      if (crossClose > 0) {
        // Let the crossed wrists read before easing out to the beam impact.
        aim.lerp(pos.clone().add(V(1.32, 2.40, 0)), crossClose);
        offset.lerp(pos.clone().add(V(4.0, 2.40, 3.30)), crossClose);
      }
      if (first || g.titan && g.phase === 'fight' && phaseAge < 100) blend = 1;
      eye.lerp(offset, blend);
      look.lerp(aim, blend);
      fov = lerp(fov, wantFov, blend);
      first = false;
      camera.position.copy(eye);
      const tremor = shake * (1 - seg(now - shakeAt, 0, 330));
      camera.position.x += tremor * Math.sin(now * .081);
      camera.position.y += tremor * Math.cos(now * .067);
      camera.lookAt(look);
      if (inSuper && phaseAge < SUPER.beam && !reduced) camera.rotateZ(-.09 * ease(seg(phaseAge, 200, SUPER.swing)));
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      const front = ease(seg(phaseAge, SUPER.beam - 400, SUPER.beam - 150));
      const away = pos.clone().sub(camera.position).setY(0).normalize();
      const emitterStart = world(hero.J.elR);
      const emitterEnd = world(hero.J.haR);
      const crossOrigin = emitterStart.clone().lerp(emitterEnd, .52);
      const sigilAt = pos.clone().addScaledVector(away, 1.1).add(V(0, 3.05, 0)).lerp(crossOrigin.clone().add(V(.7, 0, 0)), front);
      const edge = emitterEnd.clone().sub(emitterStart);
      const muzzle = crossOrigin.clone().add(V(.105, 0, 0));
      const aimAt = chest.clone().add(V(-.3, .1, 0));
      comet.update(time, sigilAt, aimAt, camera, inSuper ? seg(phaseAge, SUPER.draw, SUPER.beam - 420) : 0,
        inSuper ? seg(phaseAge, SUPER.beam, SUPER.end - 250) : 0, front, muzzle, edge);
      shots.update(time, contact, camera);
      stars.update(time, camera);

      const quake = effects.update(enemy, time, center, center.clone().add(V(1, 0, 0)), chest);
      if (quake) { camera.position.y += quake * .6 * Math.sin(now * .063); camera.updateMatrixWorld(); }
      stage.update(time, dt, screen.height, camera.fov, pos, boss.g.position);
      fx.update(dt, screen.height, camera.fov);

      if (g.phase === 'fight') {
        const y = (p: THREE.Vector3) => (1 - p.project(camera).y) / 2;
        const middle = chest.clone().project(camera);
        view.current.bands = heightBands(y(world(boss.J.neck ?? boss.J.head)), y(V(FOE_X, 1.0, 0)), (middle.x + 1) / 2, (1 - middle.y) / 2);
      }

      flash = Math.max(0, flash - dt * 3.2);
      still = tunnelView ? Math.max(flash, seg(phaseAge, ARRIVE_MS - 150, ARRIVE_MS), 1 - seg(phaseAge, 0, 180)) : flash;
      if (g.phase === 'entrance' && !tunnelView) still = Math.max(still, 1 - seg(phaseAge, ARRIVE_MS, ARRIVE_MS + 260));
      screen.parentElement?.style?.setProperty('--giant-flash', (still * (reduced ? .4 : .9)).toFixed(3));
      const data: Record<string, string> = {
        phase: g.phase, phaseAge: String(Math.round(phaseAge)), strike: strike ?? '', foe: g.foe, foeHp: String(g.foeHp),
        gauge: String(Math.round(g.gauge)), hits: String(g.hits), superCamera: !inSuper ? '' : phaseAge < SUPER.beam ? 'orbit' : 'beam',
        entrance: g.phase !== 'entrance' ? '' : phaseAge < ARRIVE_MS ? 'tunnel' : phaseAge < ENTRANCE_MS ? 'landing' : '',
        awakeFoe: String(awake(enemy)),
      };
      for (const [key, value] of Object.entries(data)) if (screen.dataset[key] !== value) screen.dataset[key] = value;
      onFrame(g, events);
    };
  };
}
