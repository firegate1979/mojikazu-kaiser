import { titanWeapon } from './Titan3D';
import type { TitanId } from '../game/titan';
import { SUPER_CONTACT, SUPER_DURATION, styles, type Technique } from '../anim/fightStyles';
import { liveryPaint, paint } from '../game/parts';
import type { StrikeKind } from '../game/fight';
import { type Arena } from '../game/stages';
import { buildStage } from './stages';
import * as THREE from 'three';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Robot } from '../game/parts';
import { Enemy as RivalPortrait } from '../ui/Enemy';
import { weaponAction, type WeaponClass } from '../game/weaponActionV92';
import { breakArmor } from './BreakArmorV92';
import { weakAction3D } from './WeakAction3D';
import './armorV92.css';
import { Kaiju3D } from './Kaiju3D';
import { KaijuFx } from './KaijuFx';
import { ground, kaijuFor } from '../game/kaiju';
import { age, sceneCue, warning, type Enemy } from '../game/enemyAI';
import type { Action } from '../ui/Pilot';
import { combat, directCombat } from './Combat';
import { heightBands, type Bands, type Height } from '../game/fight';
import type { Move } from '../anim/moves';
import { mount, useSurface } from './Stage3D';
import { Robot3D, P, morph, buildTrain, animateFlames } from './Robot3D';
import { hexShader } from './City';
import { particles } from './particles';
import { trail, laserBeam } from './Effects';
import { PI, TAU, V, grp, mesh, clamp, damp, ease, lerp, seg, disposeTree, glowMat } from './geometry';

export type PickTarget = ((x: number, y: number) => 'attack' | 'jump' | 'dash') | null;
type Snapshot = {
  action: Action;
  titan?: TitanId;
  move: Move;
  combo: number;
  foe: Enemy;
  train: boolean;
  epoch: number;
  shield: number;
  power: number;
  duration: number;
  bossId?: 1 | 2 | 3;
  partBreakBits?: number;
  weaponClass?: WeaponClass;
  weakAge?: number;
  direct?: { height?: Height; finish: boolean; contact?: number; technique?: Technique; kind?: StrikeKind; power?: number;
    practice:boolean; retreatAge?:number; style:keyof typeof styles; set?:string; shieldRaised:boolean; counterForm:boolean; exposed?:boolean; superAge?:number; superColor:string; full:boolean; tier:number; star:boolean; paused:boolean;
    clash:boolean; dodge:boolean; airborne:boolean; age: number; hitAge: number; stopped: boolean };
};
type Props = { arena: Arena; night?: boolean; onImpact: (word: string) => void; reduced: boolean; robot: Robot; stars: number; weaponLevel?: number; state: Snapshot; pick?: RefObject<PickTarget>; projection?: RefObject<Bands | null> };
const world = (o: THREE.Object3D) => o.getWorldPosition(V());

export default function Pilot3D({ onImpact, arena, robot, reduced, night=false, stars, weaponLevel = 1, state, pick, projection }: Props) {
  const { canvas, host, id, recovery } = useSurface('pilot-3d', robot, stars);
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  useLayoutEffect(
    () =>
      mount(
        canvas.current!,
        recovery,
        ({ scene, camera, pink, cleanup }) => {
          const screen = canvas.current!;
          const fx = particles(scene);
          const stage = buildStage(arena,scene,'full',reduced,fx,night);
          if(arena==='volcano') {
            const edge=new THREE.DirectionalLight('#9edbff',2.7);
            edge.position.set(-3,5,2);
            const fill=new THREE.DirectionalLight('#bac4ff',1.45);
            fill.position.set(4,3,-7);
            scene.add(edge,fill);
          }
          if(night)screen.dataset.arenaTour='night';
          else delete screen.dataset.arenaTour;
          let fallen = false;
          function hitStage(at: THREE.Vector3, kind: 'land'|'ram'|'fall') {
            screen.dataset.impact = kind;
            onImpact(stage.impact(at,kind === 'fall' ? 2 : kind === 'ram' ? 1.3 : 1,kind === 'fall' ? 'fall' : 'land'));
          }
          const unit = grp(scene),
            rig = Robot3D(robot, stars, weaponLevel),
            train = buildTrain(rig.loadout);
          const styleAtStart = latest.current.direct?.style ?? rig.kind;
          screen.dataset.weaponStyle = styleAtStart;
          screen.dataset.weaponIndex = String(robot.weapon);
          screen.dataset.weaponLevel = String(rig.loadout.weaponLevel);
          unit.add(rig.root, train.group);
          const { light } = rig.loadout;
          const paintAccent = paint[robot.color][2];
          const weaponLight = ({0:'#ff6fcf',5:'#73ff8b',8:'#a4e94d',9:'#6ecfff',10:'#ffc73a',
            11:'#c4a4ff',12:'#ffb341',13:'#37e7ff'} as Record<number,string>)[robot.weapon] ?? paintAccent;
          const wingLight = ['#5eeeff','#f16aff','#ffe380','#ff9d43','#61faff','#7bed6a','#f73b8a',
            '#f8e8ff','#dab9ff','#a7ef50','#74aaff','#ff8331','#e5deff'][robot.wing];
          const shoulderLight = ['#aeeaff','#edff9a','#ffe36b','#9cfcff','#ff733a','#bda2ff'][robot.shoulder ?? 0];
          const noseLight = ['#d8f4ff','#96defc','#7cefec','#f8e8d2','#ff8339','#beb0ff'][robot.nose ?? 0];
          const ribbon = trail(scene,rig.loadout.awake ? light : weaponLight);
          const jetTrail = trail(scene,wingLight);
          const hornBeam = laserBeam(scene,paintAccent,reduced);
          const slashBeam = mesh(new THREE.TorusGeometry(1,.057,5,26,PI*1.18),glowMat(weaponLight,2.2,.75),scene);
          slashBeam.visible = false;
          const superColor = latest.current.direct?.superColor ?? '#ffcf59';
          const superRays = Array.from({length:Math.max(3,rig.fx.muzzles.length)},()=>laserBeam(scene,superColor,reduced));
          const auraLight = new THREE.PointLight('#ffd661',0,6);
          unit.add(auraLight);
          auraLight.position.set(0,1.8,-1.2);
          const blade = mesh(new THREE.TorusGeometry(1,.085,7,32,PI*1.35),glowMat(superColor,2.5,.8),scene);
          const eyeColor = rig.M.eye.emissive.clone();
          const armorMaterials = [rig.M.shell,rig.M.frame,rig.M.accent];
          const armorGlow = armorMaterials.map(mat=>mat.emissive.clone());
          const gold = '#ffce55';
          let nextEnergySpark = 0;
          let previousSuperAge = -1;
          let nextClashSpark = 0;
          const fireTrail = trail(scene, '#ff8b20');
          const beam = laserBeam(scene, light, reduced);
          const weakEffect = weakAction3D(scene, robot.weapon, reduced);
          const tool = weaponAction(robot.weapon);
          screen.dataset.weaponClass = tool.kind;
          const barrier = mesh(new THREE.SphereGeometry(2.3, 48, 32), hexShader(light), scene);
          const home = V(0, 0, 4),
            goal = home.clone(),
            from = home.clone();
          let enemy = latest.current.foe.card,
            boss = Kaiju3D(kaijuFor(enemy),latest.current.titan),
            effects = KaijuFx(scene, boss, fx, light, reduced, stage.floorY);
          const shell = mesh(new THREE.SphereGeometry(1, 32, 20), hexShader('#cc73ff'), scene);
          scene.add(boss.g);
          const counterId = latest.current.direct?.counterForm ? latest.current.titan : undefined;
          const counterTool = counterId ? titanWeapon(counterId === 3 ? rig.J.shieldMt : rig.J.weapon,counterId) : undefined;
          if (counterTool) {
            const mount = counterTool.parent!;
            for (const child of mount.children) if (child !== counterTool)
              child.traverse(object=>{ if (object instanceof THREE.Mesh) object.layers.disableAll(); });
            counterTool.scale.setScalar(1.22);
          }
          const dummy = grp(scene);
          dummy.visible = false;
          const stand = new THREE.MeshStandardMaterial({color:'#315580',metalness:.38,roughness:.53});
          mesh(new THREE.CylinderGeometry(.92,1.15,.3,16),stand,dummy,[0,.15,0]);
          mesh(new THREE.CylinderGeometry(.19,.28,2.7,12),stand,dummy,[0,1.4,0]);
          const shield = grp(dummy,[0,2.55,0],[PI/2,0,0]);
          for (const [radius,depth,color] of [[1.29,.24,'#203957'],[1.09,.25,'#ffcc6b'],[.82,.265,'#cc5143'],
            [.56,.28,'#ffe4ad'],[.3,.3,'#cc5143']] as const)
            mesh(new THREE.CylinderGeometry(radius,radius,depth,32),new THREE.MeshStandardMaterial({color}),shield);

          let bossId = latest.current.bossId;
          // Persistent rematch signal, physically attached to the active
          // rival. The same low-poly puffs are visible on the CPU renderer.
          const smoke=grp(scene,undefined,undefined,'rival-smoke');
          const cloud=new THREE.IcosahedronGeometry(1,1);
          const plumes=Array.from({length:5},(_,i)=>mesh(cloud,new THREE.MeshBasicMaterial({
            color:i%2?0xbccfdb:0x839bac,transparent:true,opacity:.7,
          }),smoke));
          const suit = () => bossId ? breakArmor(scene,boss,latest.current.partBreakBits ?? 0,reduced,fx) : undefined;
          let armor = suit();
          let track: ReturnType<typeof stage.rail> | undefined;
          let action: Action | undefined,
            combo = -1,
            impact = latest.current.foe.impact,
            started = 0,
            flash = 0,
            moveStarted = -1;
          const bolts: { object: THREE.Group; start: THREE.Vector3; birth: number }[] = [];
          let exploded = false,
            volley = 0,
            wasTrain = false;
          const ray = new THREE.Raycaster(),
            groundPlane = new THREE.Plane(V(0, 1, 0), -stage.floorY);
          if (pick) pick.current = (x, y) => {
            const box = screen.getBoundingClientRect();
            ray.setFromCamera(
              new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2),
              camera,
            );
            if (ray.intersectObject(boss.hover, true).length) return 'attack';
            const hit = ray.ray.intersectPlane(groundPlane, V());
            if (!hit || hit.z < -10 || hit.distanceTo(home) > 26) return 'jump';
            goal.copy(hit).clamp(V(-9, 0, -5), V(9, 0, 10));
            return 'dash';
          };
          cleanup(() => {
            armor?.dispose();
            if (pick) pick.current = null;
            if (projection) projection.current = null;
          });
          rig.update(0, 1, P.idle);
          const look = V(),
            eye = V();
          let first = true;
          return (now, dt) => {
            const s = latest.current;
            if (enemy !== s.foe.card || bossId !== s.bossId) {
              armor?.dispose();
              bossId = s.bossId;
              impact = s.foe.impact;
              effects.dispose();
              boss.dispose();
              enemy = s.foe.card;
              boss = Kaiju3D(kaijuFor(enemy),latest.current.titan);
              effects = KaijuFx(scene, boss, fx, light, reduced, stage.floorY);
              scene.add(boss.g);
              armor = suit();
            }
            // Interpolate visual time between AI ticks without advancing gameplay.
            const e = { ...s.foe, now: s.foe.now + (s.direct?.paused ? 0 : clamp(now - s.epoch / 1000 - s.foe.now, 0, 0.04)) };
            const guarding = e.act === 'block' || (e.guard && (warning(e) || e.act === 'attack'));
            const dodging =
              e.act === 'dodge' || (e.airborne && !e.guard && (warning(e) || (e.act === 'attack' && ground(e.attack))));
            const pushing = e.act === 'push';
            boss.g.position.set(1.6 * Math.sin(now * 0.55), stage.altitude(now + 1), -9.3 + Math.cos(now * 0.4));
            if (s.direct?.airborne) boss.g.position.y += reduced ? .55 : 1.5;
            const jointDt = !reduced && s.direct?.stopped && impact === s.foe.impact ? 0 : dt;
            boss.update(now, jointDt, e, home, reduced, arena === 'sky',!!s.direct,s.titan ? s.shield : 0,s.direct?.exposed);
            boss.g.scale.multiplyScalar(s.titan ? 1.75 : 1.34);
            dummy.visible = !!s.direct?.practice;
            if (dummy.visible) {
              boss.g.visible = false;
              dummy.position.copy(boss.g.position).setY(stage.floorY);
              dummy.rotation.x = Math.max(0,1-(e.now-e.hitAt)*4.5)*.19;
            }
            if (armor) {
              // The save and HUD update on acceptance. Only new animated
              // parts wait until contact; a restored suit is already bare.
              const windingUp = !reduced && s.weakAge !== undefined && s.weakAge < tool.hits[0];
              armor.update(windingUp ? armor.bits : s.partBreakBits ?? 0, s.foe.now);
              screen.dataset.bossId = String(bossId);
              screen.dataset.armorBits = String(armor.bits);
              screen.dataset.visibleArmor = String(armor.attached);
              screen.dataset.armorFlight = String(armor.flying);
            } else if (screen.dataset.bossId !== undefined) {
              delete screen.dataset.bossId;
              delete screen.dataset.armorBits;
              delete screen.dataset.visibleArmor;
              delete screen.dataset.armorFlight;
            }
            const target = world(boss.J.chest);
            smoke.visible=!!bossId && boss.g.visible && e.hp>0 && e.hp<e.max;
            if(smoke.visible){
              smoke.position.copy(target);
              for(const [i,puff] of plumes.entries()){
                const f=(i/plumes.length+(reduced?0:e.now*.53))%1;
                puff.position.set(1.02+f*.89+Math.sin(f*10)*.22,.37+f*2,.35);
                puff.scale.setScalar((.24+.26*f)*(.92-.66*e.hp/e.max));
                puff.material.opacity=.84-.31*f;
              }
            }
            if(screen.dataset.rematchSmoke!==String(smoke.visible))screen.dataset.rematchSmoke=String(smoke.visible);
            if (dummy.visible) target.copy(world(dummy)).add(V(0,2.55,0));
            else if (!boss.g.visible) target.copy(boss.g.position).add(V(0, 2, 0));
            const direction = target.clone().sub(home).setY(0).normalize();
            const side = V(-direction.z, 0, direction.x);
            const currentMoveStarted = s.direct ? s.foe.now*1000-s.direct.age : -1;
            if (action !== s.action || combo !== s.combo || Math.abs(currentMoveStarted-moveStarted) > .5) {
              moveStarted = currentMoveStarted;
              combo = s.combo;
              if (action === 'dash' && !s.direct) home.copy(goal);
              track?.dispose();
              track = undefined;
              action = s.action;
              started = now;
              exploded = false;
              volley = 0;
              from.copy(s.direct && !first ? unit.position : home).setY(0);
              wasTrain = train.group.visible && !first;
              if (action === 'ram')
                track = stage.rail(home.clone(), target.clone().addScaledVector(direction, -4.2));
            }
            const superAge = s.direct?.superAge === undefined ? -1 : s.direct.superAge + (e.now-s.foe.now)*1000;
            const cinematic = superAge >= 0;
            const launch = ease(seg(superAge,900,SUPER_CONTACT));
            const recovery = ease(seg(superAge,1690,SUPER_DURATION));
            const setLook = {liner:'saber',rising:'cross',zenith:'cannon',plasma:'beam'} as const;
            const style = cinematic && s.direct?.set ? setLook[s.direct.set as keyof typeof setLook] : s.direct?.style ?? rig.kind;
            const profile = styles[style];
            const elapsed = now - started,
              u = seg(s.direct ? s.direct.age + (e.now - s.foe.now) * 1000 : elapsed * 1000, 0, s.duration || 1),
              arc = Math.sin(PI * u);
            let pose: Record<string, number[]> = P.idle,
              thrust = arena === 'sky' ? 1.1 : .26,
              bank = 0,
              fov = 53;
            let fold = s.train ? 1 : 0;
            let yaw = Math.atan2(-direction.x, -direction.z);
            const firing = !cinematic && (action === 'beam' || action === 'victory');
            const elevation = Math.atan2(target.y-home.y-2,Math.max(1,target.distanceTo(home))) +
              (s.direct?.height === 'high' ? .32 : s.direct?.height === 'low' ? -.72 : 0);
            const strike = action === 'attack' ? (s.direct?.height && s.direct.technique ?
              directCombat(s.direct.height,s.direct.technique,u,profile.reach,elevation,reduced) : combat(s.move,rig.kind,u,reduced)) : null;
            const armed = !!strike && (s.direct || s.move === 'weapon');
            const melee = !armed || (rig.kind !== 'cannon' && (s.direct || rig.kind !== 'cross'));
            const pos = unit.position.copy(home);
            rig.hover.rotation.set(strike?.pitch ?? 0, strike?.yaw ?? 0, strike?.roll ?? 0);
            if (action === 'dash') {
              if (s.direct?.dodge) pos.copy(from).lerp(home,ease(u)).addScaledVector(side,arc*2.5).addScaledVector(direction,-arc*1.7);
              else pos.lerpVectors(from, goal, ease(u));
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
              if (s.direct) {
                const contact = (s.direct.contact ?? 125) / s.duration;
                pos.copy(from).lerp(target.clone().addScaledVector(direction, -strike.reach).setY(0), ease(seg(u,0,contact)));
                pos.lerp(home,ease(seg(u,contact + .24,1)));
              } else pos.lerp(target.clone().addScaledVector(direction, -strike.reach).setY(0), strike.advance);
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
              const run = ease(seg(u, 0.14, s.direct ? (s.direct.contact ?? 245)/s.duration : .54)),
                back = ease(seg(u, 0.65, 1));
              track.curve.getPointAt(run, pos);
              pos.lerp(home, back);
              pos.y += Math.sin(fold * PI) + Math.sin(back * PI) + back * stage.altitude(now);
              track.set(now,seg(u,0,.32));
              if (run > 0 && back === 0) stage.wake(pos);
              const tangent = track.curve.getTangentAt(run);
              yaw += Math.sin(PI * run) * (Math.atan2(-tangent.x, -tangent.z) - yaw + 0.32);
              fx.emit(pos, 5, [...liveryPaint[robot.livery ?? 0],noseLight,shoulderLight], { life: 0.35, up: 1 });
            } else if (action === 'charge') {
              pose = P.charge;
              pos.y = 0.65 * seg(u, 0, 0.35);
              thrust = 1;
            } else if (firing) {
              pose = rig.kind === 'cannon' ? P.aim : P.beam;
              if (s.weakAge !== undefined) {
                pose = s.weaponClass === 'sword' ? (s.weakAge < tool.hits[0] && !reduced ? P.saberUp : P.saberDown)
                  : s.weaponClass === 'cannon' ? P.aim : P.thrust;
              }
              thrust = 1.35;
            }
            if (s.direct?.clash) {
              pose = P.guard;
              pos.copy(target).addScaledVector(direction,-3).setY(0);
              thrust = 1.2;
            }
            if (cinematic) {
              const technique = s.direct!.technique!;
              const poseAge = superAge < 1500 ? launch * (SUPER_CONTACT/SUPER_DURATION) : u;
              pose = directCombat('mid',technique,poseAge,profile.reach,0,reduced).pose;
              thrust = 1.15;
              fold = 0;
              if (style === 'cannon' || style === 'beam') {
                pos.addScaledVector(direction,-.9*Math.sin(PI*seg(superAge,1390,2060)));
              } else {
                const finish = target.clone().addScaledVector(direction,style === 'saber' ? 1.4 : -2.5).setY(0);
                if (style === 'cross') pos.addScaledVector(side,4*Math.sin(PI*launch));
                pos.lerp(home.clone().lerp(finish,launch),1-recovery);
                const lift = Math.sin(PI*seg(superAge,790,SUPER_CONTACT));
                pos.y += lift*({saber:.55,lance:1.2,drill:6.5,hammer:5.2,cross:6.8,thunder:4.6}[style])*(reduced ? .65 : 1);
                if (!reduced && style === 'lance') rig.hover.rotation.z = TAU*launch;
                if (!reduced && style === 'drill') rig.hover.rotation.set(.8*Math.sin(PI*launch),0,TAU*2*launch);
                if (style === 'cross') rig.hover.rotation.x = .36*Math.sin(PI*launch);
              }
            } else if (guarding || pushing) {
              if (!s.direct || !strike) pose = P.guard;
              if (pushing) pos.addScaledVector(direction, -1.35 * Math.sin(PI * seg(age(e), 0, e.special ? 1.45 : 0.48)));
            } else if (dodging) {
              pose = P.tuck;
              const rise = action === 'jump' ? ease(seg(u, 0, 0.33)) : 1;
              pos.y = Math.max(
                pos.y,
                (e.special ? 5.5 : 3.6) * rise * (e.act === 'dodge' ? 1 - ease(seg(age(e), 0.28, 1.1)) : 1),
              );
              thrust = 1.8;
            }
            if (action !== 'ram') pos.y += stage.altitude(now);
            unit.rotation.y = yaw;
            if (s.direct?.retreatAge !== undefined) {
              const age = s.direct.retreatAge;
              const leaving = ease(seg(age,700,2800));
              pose = P.guard;
              fold = ease(seg(age,600,1150));
              pos.copy(home).addScaledVector(direction,-leaving*12).addScaledVector(side,-leaving*4)
                .add(V(0,Math.sin(leaving*PI*.68)*3.1,0));
              unit.rotation.y = yaw + PI*fold;
              if (age > 700 && !reduced && now >= nextEnergySpark) {
                nextEnergySpark = now+.075;
                fx.ring(pos.clone().add(V(0,.4,0)),['#faafee','#96f5fc','#ffe477'][Math.floor(age/75)%3],
                  {r1:2.3,dur:.49,rot:[PI/2,0,0]});
              }
            } else if (s.direct?.shieldRaised && !strike && !cinematic) pose = P.guard;
            if (counterTool) counterTool.rotation.z = s.titan === 3 && (s.direct?.shieldRaised || s.direct?.kind === 'counter') ? now*7 : 0;
            morph(rig, train, fold);
            const weaponVisible = String(rig.root.visible && rig.J.weapon.visible);
            if (screen.dataset.weaponVisible !== weaponVisible) screen.dataset.weaponVisible = weaponVisible;
            rig.update(reduced ? 0 : now, jointDt, pose, thrust, action === 'attack' ? 32 : 14);
            animateFlames(train.fx.flames, now, thrust);
            if (s.direct) {
              rig.M.flame.color.copy(new THREE.Color(wingLight)).multiplyScalar(2.2);
              const speed = 1 + (robot.aura ?? 0)*.1 + Math.min(12,s.combo)*.035;
              rig.fx.coreMat.emissiveIntensity = 2.4 + (1+Math.sin(now*7*speed))*.33*speed;
            }
            if (action === 'charge' || !s.direct) rig.fx.coreMat.emissiveIntensity = action === 'charge' ? 3 + s.power*1.55 : 2.4;
            const center = pos.clone().add(V(0, 1.85 - fold * 0.8, 0));
            const tip = world(rig.fx.tip);
            const trailTip = tip.clone();
            const cutinLight = cinematic ? Math.sin(PI*seg(superAge,320,900)) : 0;
            rig.M.eye.emissive.copy(eyeColor).lerp(new THREE.Color(superColor),cutinLight*.52);
            rig.M.eye.emissiveIntensity = 7 + cutinLight*(reduced ? 2 : 7 + robot.head%4);
            const energized = s.direct?.full || cinematic || !!s.direct?.tier || s.direct?.star;
            auraLight.color.set(cinematic ? superColor : gold);
            if (!cinematic && !s.direct?.full && s.direct?.tier === 2)
              auraLight.color.setHSL((now*.35)%1,.9,.66);
            const auraColor = '#'+auraLight.color.getHexString();
            auraLight.intensity = energized ? (s.direct?.full || cinematic ? 11 : 6) : 0;
            armorMaterials.forEach((mat,i)=>{
              mat.emissive.copy(armorGlow[i]);
              if (energized) mat.emissive.lerp(auraLight.color,s.direct?.full || cinematic ? .20 : .08);
            });
            if (energized && now >= nextEnergySpark) {
              nextEnergySpark = now + (reduced ? .19 : .10);
              const origin = center.clone().add(V(Math.sin(now*12)*1.4,Math.sin(now*8)*1.25,Math.cos(now*12)*1.1));
              fx.emit(origin,reduced ? 1 : 4,[auraColor],{speed:2,life:.32,up:1});
              if (s.direct?.star) fx.flash(origin,'#fff1a0',.22,.22);
            }
            blade.visible = cinematic && style === 'saber' && superAge >= 960 && superAge < 1660;
            if (blade.visible) {
              blade.position.copy(center).lerp(tip,.55);
              blade.lookAt(target);
              blade.rotateZ(PI*(launch-.45));
              blade.scale.setScalar(1.8+1.3*launch);
            }
            const firingAge = cinematic && (style === 'cannon' || style === 'beam') && superAge >= 1090 ? seg(superAge,1090,1790) : 0;
            superRays.forEach((ray,i)=>{
              const muzzle = rig.fx.muzzles[i];
              const origin = muzzle ? world(muzzle) : center.clone().addScaledVector(side,(i%2 ? 1 : -1)*1.55);
              ray(origin,target,style === 'beam' ? 21 : 13,style === 'beam' && i > 0 ? 0 : firingAge);
            });
            if (cinematic && superAge >= 900 && superAge < SUPER_CONTACT && now >= nextClashSpark) {
              nextClashSpark = now+.06;
              if (style === 'lance') fx.laser(tip.clone().addScaledVector(side,Math.cos(launch*TAU)*1.4),target,superColor);
              if (style === 'drill' || style === 'cross') fx.emit(center,reduced ? 3 : 12,[superColor,'#fff'],{speed:5,life:.25});
            }
            if (cinematic && superAge >= SUPER_CONTACT && previousSuperAge < SUPER_CONTACT) {
              fx.ring(target,superColor,{r1:style === 'hammer' ? 8 : 4.2,dur:.54,rot:[PI/2,0,0]});
              if (style === 'saber') for (const angle of [-.66,.66]) {
                const spread = V(Math.cos(angle)*3,Math.sin(angle)*3,0);
                fx.laser(target.clone().sub(spread),target.clone().add(spread),superColor);
              }
              if (style === 'thunder') for (let i=-1;i<=1;i++) {
                const point=target.clone().addScaledVector(side,i*.82);
                fx.laser(point.clone().add(V(i*.55,6,0)),point,superColor);
              }
              if (style === 'hammer') fx.ring(target.clone().setY(stage.floorY+.1),superColor,{r1:11,dur:.78,rot:[PI/2,0,0]});
              fx.emit(target,reduced ? 9 : 46,[superColor,'#fff4cc'],{speed:11,life:.48});
            }
            previousSuperAge = superAge;
            screen.dataset.superCamera = cinematic ? superAge < 900 ? 'orbit' : superAge < SUPER_CONTACT ? 'strike' : 'return' : '';
            screen.dataset.superStyle = cinematic ? style : '';
            if (strike && s.direct?.height === 'low') {
              const clearance = Math.max(0,stage.floorY+.06-tip.y);
              pos.y += clearance;
              trailTip.y += clearance;
            }
            jetTrail(!!s.direct?.dodge && u < .88 && !reduced,pos.clone().add(V(0,.2,0)),pos.clone().add(V(0,2.1,0)));
            if (s.direct?.clash && now >= nextClashSpark) {
              nextClashSpark = now+.095;
              fx.emit(world(rig.J.shL).lerp(target,.4),reduced ? 4 : 15,[robot.shield === 2 || robot.shield === 8 ? '#74efff' : '#ffbd49','#fff'],{speed:7,life:.25});
            }
            const limb = strike && !armed ? world(rig.J[strike.joint]) : tip;
            const striking = !!strike && !armed && u > 0.16 && u < 0.78 && !reduced;
            fireTrail(striking, limb.clone().lerp(center, 0.24), limb);
            if (striking) {
              fx.emit(limb, s.move === 'dive' ? 12 : 4, ['#ff4921', '#ffc132', '#fff'], { speed: 1.6, life: 0.18 });
            }
            if (!exploded && ((strike && ['high','axe','dive','spin'].includes(s.move) && u >= .73) ||
                (action === 'ram' && u >= .53) || (action === 'jump' && u >= .9))) {
              exploded = true;
              hitStage(pos, action === 'ram' ? 'ram' : 'land');
            }
            const fall = e.act === 'down' ? sceneCue(e,reduced) === 'thud' :
              e.act === 'knock' && age(e) >= .5 || e.act === 'stun';
            if (first) hitStage(home, 'land');
            if (fall && !fallen) hitStage(boss.g.position, 'fall');
            fallen = fall;
            const bladeBase = world(rig.fx.bladeBase);
            ribbon(!!armed && !!melee && u > .22 && u < .85 && (!s.direct || profile.fx === 'slash' || profile.fx === 'shockwave'),
              bladeBase.lerp(trailTip,-.12*(weaponLevel-1)),trailTip);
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
                if (!s.direct || s.direct.finish && [2,4,8].includes(robot.wing))
                  rig.fx.funnels.forEach((pod) => fx.laser(world(pod),target,wingLight));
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
            if (s.foe.impact !== impact) {
              impact = s.foe.impact;
              // The local release sparkle replaces the old generic burst.
              if (s.weakAge === undefined) {
                flash = 1;
                const point = target.clone().addScaledVector(direction, -1.6);
                fx.emit(point, reduced ? 8 : 48, ['#ffd34d', light, '#fff'], { speed: 9 });
                if (s.direct) {
                  const kind = s.direct.kind;
                  const shockwave = profile.fx === 'shockwave' || kind === 'rush' || kind === 'clashWin';
                  screen.dataset.contactFx = shockwave ? 'shockwave' : profile.fx;
                  if (shockwave) {
                    const floor = point.clone().setY(stage.floorY+.12);
                    fx.ring(floor,weaponLight,{rot:[PI/2,0,0],r1:5.4,dur:.65});
                    if (!reduced) fx.ring(floor.clone().add(V(0,.1,0)),paintAccent,{rot:[PI/2,0,0],r1:4.25,dur:.46});
                  } else if (profile.fx === 'thrust') fx.laser(trailTip,point,weaponLight);
                  else if (profile.fx === 'multi') fx.emit(trailTip,11,[weaponLight,'#ffbc56'],{speed:5,life:.18});
                  else if (profile.fx === 'blast') fx.ring(point,weaponLight,{r1:2.7,dur:.4});
                  if (s.direct.height === 'high' && s.direct.finish && robot.head && robot.head%2 === 0)
                    fx.laser(world(rig.J.head),target,wingLight);
                  if (s.direct.height === 'high') fx.ring(pos.clone().setY(stage.floorY+.1),wingLight,{rot:[PI/2,0,0],r1:3.1,dur:.4});
                  if (s.direct.finish && weaponLevel >= 3) fx.ring(point,weaponLight,{r1:3,dur:.35});
                  if (s.combo === 1 || kind === 'rush') fx.emit(center,10,[shoulderLight,wingLight],{speed:5,life:.22});
                  if (kind === 'counter') fx.laser(trailTip,point,'#fffebd');
                  if (kind === 'special') fx.flash(world(rig.J.head),paintAccent,.7,.15);
                } else if (!reduced) fx.ring(point,light,{rot:[0,0,0],r1:2.4,dur:.35});
              }
            }
            const core = world(rig.fx.core);
            if (action === 'charge') {
              fx.emit(core, 4, [light, '#fff'], { life: 0.3, speed: 3 });
            }
            const active = weakEffect(s.weakAge, tip, target);
            screen.dataset.weakAction = active ? screen.dataset.weaponClass : '';
            const shot = s.direct?.kind === 'shot';
            const shotPower = shot ? (s.direct?.power ?? 1)*(rig.kind === 'cannon' ? 15 : 6) : s.power;
            const shotAge = firing && s.weakAge === undefined ? u : 0;
            const wave = shot && rig.kind === 'saber' && !robot.wing;
            beam(shot && robot.wing ? world(rig.fx.muzzles[0] ?? rig.J.shL) : rig.kind === 'cannon' ? tip : core,target,shotPower,wave ? 0 : shotAge);
            hornBeam(world(rig.J.head).add(V(0,.16,0)),target,shotPower*.27,shot && [1,2,7,8,11].includes(robot.head) ? shotAge : 0);
            slashBeam.visible = !!wave && shotAge > 0 && shotAge < .88;
            if (slashBeam.visible) {
              slashBeam.position.copy(core).lerp(target,ease(seg(u,0,.35)));
              slashBeam.lookAt(target);
              slashBeam.rotateZ(-.7);
              slashBeam.scale.setScalar(1.3+shotPower*.19);
            }
            flash = Math.max(0, flash - dt * 4);
            shell.visible = !s.titan && s.shield > 0 && e.hp > 0;
            shell.position.copy(target);
            shell.scale.setScalar(3.25 * boss.base);
            shell.material.uniforms.uTime.value = now;
            shell.material.uniforms.uHit.value = reduced ? 0 : flash * 0.4;
            shell.material.uniforms.uAlpha.value = 0.08 + s.shield * 0.045;
            barrier.visible = !!s.direct?.shieldRaised || s.direct?.retreatAge !== undefined && s.direct.retreatAge < 780 || action === 'guard' && s.direct?.retreatAge === undefined || guarding || (!!s.direct && pushing);
            barrier.position.copy(center);
            barrier.rotation.y = now * 0.6;
            barrier.material.uniforms.uTime.value = now;
            barrier.material.uniforms.uHit.value = e.act === 'block' && !reduced ? 1 - seg(age(e), 0, 0.32) : 0;
            const contact = center.clone().addScaledVector(target.clone().sub(center).normalize(), barrier.visible ? 2.3 : 0.5);
            const shake = effects.update(e, now, center, contact, target);

            // Keep both actors in frame on tall phones. Orbit around the hero for the close-up.
            const narrow = Math.max(1, 0.86 / camera.aspect);
            const focus = warning(e) || e.act === 'down';
            const aim = center.clone().lerp(target, focus ? 0.54 : 0.42);
            const offset = center
              .clone()
              .addScaledVector(direction, -(fold ? 10 : 6) * narrow)
              .addScaledVector(side, fold ? 3 : focus ? 6 : 4.6)
              .add(V(0, fold ? 3.7 : 2.3, 0));
            if (s.titan && !cinematic) {
              aim.lerp(target,.28).add(V(0,.55,0));
              offset.addScaledVector(direction,-6.2*narrow).addScaledVector(side,3.3).add(V(0,2.5,0));
            }
            if (s.direct?.retreatAge !== undefined) {
              aim.copy(home).lerp(target,.32).add(V(0,1.9,0));
              offset.copy(home).addScaledVector(direction,-(s.titan ? 22 : 19)*narrow).addScaledVector(side,10).add(V(0,6.0,0));
            }
            if (s.direct?.height === 'high') offset.y -= .75 * arc;
            if (s.direct?.clash && !reduced) { offset.addScaledVector(side,-1.4); fov = 45; }
            if (!reduced && action === 'attack' && melee && (!s.direct || s.direct.finish)) {
              offset.addScaledVector(side, 4.6 * arc).addScaledVector(direction, 3 * arc);
            }
            if (action === 'ram') {
              offset.addScaledVector(side,4*arc);
              if (s.direct && !reduced) aim.lerp(pos.clone().addScaledVector(direction,2).add(V(0,.6,0)),arc*.7);
            }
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
            const closeup = cinematic ? (reduced ? .72 : 1) *
              ease(seg(superAge,0,650))*(1-ease(seg(superAge,825,1160))) : 0;
            if (closeup > 0) {
              const face = world(rig.J.head);
              const angle = (PI-.20)*ease(seg(superAge,0,690));
              const radius = lerp(6.2*narrow,2.45, ease(seg(superAge,120,740)));
              const orbit = face.clone().addScaledVector(direction,-Math.cos(angle)*radius)
                .addScaledVector(side,Math.sin(angle)*radius).add(V(0,.16,0));
              offset.lerp(orbit,closeup);
              aim.lerp(face.clone().add(V(0,.13,0)),closeup);
              fov = lerp(fov,39,closeup);
              if (!reduced) bank = -.11*closeup;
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
                [center, fold ? 3.15 : barrier.visible ? 2.5 : 2.42],
                [fold ? pos : limb, 0.22],
                [target, dummy.visible ? 1.65 : boss.base * 1.34 * (boss.type === 'wyvern' ? 4.8 : 3.65)],
              ] as const) {
                const p = point.clone().applyMatrix4(camera.matrixWorldInverse);
                back = Math.max(
                  back,
                  p.z + (radius + Math.abs(p.x) * Math.cos(horizontal)) / Math.sin(horizontal),
                  p.z + (radius + Math.abs(p.y) * Math.cos(half)) / Math.sin(half),
                );
              }
              camera.translateZ(back*(1-closeup));
              if (s.direct && s.direct.hitAge < 140) {
                const t = s.direct.hitAge / 140;
                const shortSideAtHero = 2*Math.tan(half)*camera.position.distanceTo(center)*Math.min(1,camera.aspect);
                const fraction = reduced ? .005 : cinematic ? .03 : s.direct.finish ? .01 : .006;
                const displacement = Math.sin(t*PI)*(1-t)*shortSideAtHero*fraction*profile.shake;
                if (s.direct.height === 'mid') camera.translateX(displacement);
                else camera.translateY(displacement);
              } else if (!s.direct) {
                camera.position.y += shake * Math.sin(now * 63);
                camera.position.x += shake * Math.cos(now * 35);
              }
            }

            if (projection && screen.parentElement) {
              const stageBox = screen.closest('.pilot-stage')?.getBoundingClientRect();
              if (stageBox?.height) {
                camera.updateMatrixWorld();
                const box = screen.getBoundingClientRect();
                const neck = world(boss.J.neck ?? boss.J.head).add(V(0,-.35,0)).project(camera);
                const knees = boss.J.knL && boss.J.knR
                  ? world(boss.J.knL).lerp(world(boss.J.knR),.5).add(V(0,.3,0))
                  : boss.g.position.clone().lerp(target,.45);
                knees.project(camera);
                const y = (projected: number) => (box.top - stageBox.top + box.height * (1 - projected) / 2) / stageBox.height;
                const projected = target.clone().project(camera);
                const x = (box.left-stageBox.left+box.width*(projected.x+1)/2)/stageBox.width;
                projection.current = heightBands(y(neck.y),y(knees.y),x,y(projected.y));
              }
            }
            pink.position.copy(target).add(V(0, 1, 3));
            stage.update(now,dt,screen.height,camera.fov,pos,boss.g.position);
            fx.update(dt, screen.height, camera.fov);
            if (strike && screen.dataset.move !== s.move) screen.dataset.move = s.move;
            if (screen.dataset.action !== action) screen.dataset.action = action;
            screen.dataset.cue = sceneCue(e, reduced);
            screen.dataset.rig = boss.type;
          };
        },
        'stage',
        reduced, arena, undefined, night,
      ),
    [id, stars, weaponLevel, pick, projection, recovery, reduced, arena, onImpact, night],
  );
  return <>
    <div ref={host} style={{ display: 'contents' }} />
    {state.bossId && <div className="armor-diagram" data-static={reduced || undefined}>
      <RivalPortrait variant={state.foe.card} bossId={state.bossId} partBreakBits={state.partBreakBits}/>
    </div>}
  </>;
}
