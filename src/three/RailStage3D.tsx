import { createContext, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { WorldId } from '../game/worlds';
import { installNight, starlightCar } from './railScenes/NightRail';
import { nightPalette } from './railScenes/NightPalette';
import { kaijuFor } from '../game/kaiju';
import { spawn } from '../game/enemyAI';
import type { Robot } from '../game/parts';
import { boardEnd, currentBoardChallenge, diceOrigin, isGoal, questionKind, type BoardState, type Branch, type DiceMark } from '../game/sugoroku';
import { BOARD_EVENTS, boardEventAt } from '../game/sugoroku-events';
import { buildRailEvents, toyAnchors } from './railScenes/RailEvents';
import { combat } from './Combat';
import { hero } from './Hero';
import type { Battle } from './Encounter';
import { Kaiju3D } from './Kaiju3D';
import { P, Robot3D, buildTrain, morph, animateFlames } from './Robot3D';
import { disposeTree } from './geometry';
import { mount, useSurface } from './Stage3D';
import type { RailMotion, RailScene } from './RailScene';
import { boardRail, cutaway, forkAt } from './railScenes/RailMap';
import { fitFlag, frameRail } from './railScenes/RailView';
import { RailPlates, placePlates, placeTitle, rollFrame, syncPlates } from './railScenes/RailPlates';
import { oceanCamera, type MarkerBox, type ScreenPoint } from './RailOceanCamera';

export const RailBattle = createContext<MutableRefObject<Battle | undefined> | null>(null);
export const railFlags = {
  reward: { text:'★', caption:'ごほうび', color:'#ffe291', dark:'#52391f' },
  thrill: { text:'◆', caption:'どきどき', color:'#e0b0ff', dark:'#39265e' },
} as const;
export type RailStageMode = 'loading' | '3d' | 'fallback';

type Props = {
  state: BoardState; robot: Robot; stars: number; weaponLevel: number; reduced: boolean; spec: RailScene; wide: boolean;
  night?:boolean; worldId?:WorldId;
  eventBits?:number; eventAt?:number; elapsed?:()=>number;
  duration: number; paused: boolean; landed: boolean; marks: readonly DiceMark[];
  battle: MutableRefObject<Battle | undefined>;
  onMode: (mode: RailStageMode) => void; onOrder: (first: Branch) => void;
};

const limit = (t: number) => THREE.MathUtils.clamp(t, 0, 1);
const smooth = (t: number) => limit(t)**2 * (3 - 2*limit(t));
const opposite = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
function RouteFlag({branch}:{branch:Branch}) {
  const {color,dark,caption,text}=railFlags[branch];
  return <g visibility="hidden" data-rail-flag={branch}>
    <title>{caption}</title>
    <circle r="3.2" fill={color}/>
    <line data-leader="" stroke={color} strokeWidth="1.6" strokeLinecap="round"/>
    <g data-marker-body="">
      <circle data-badge-dot="" r="15" fill={dark} stroke={color} strokeWidth="1.7"/>
      <text dominantBaseline="central" textAnchor="middle" y=".4" fill={color}>{text}</text>
    </g>
  </g>;
}

// The two shapes are short geometric fins, attached to the actual rig
// group. They swing from folded position only for the locomotive's middle
// boss transformation; no equipment or persistent loadout is changed.
function kaiserBoost(bot:THREE.Group, actor:THREE.Group) {
  const gold=new THREE.MeshStandardMaterial({color:0xf8ba4d,emissive:0x8b4209,emissiveIntensity:.52,roughness:.44,metalness:.30});
  const shell=new THREE.MeshStandardMaterial({color:0x283552,roughness:.53,metalness:.28});
  const pulse=new THREE.MeshBasicMaterial({color:0xffce6d,side:THREE.DoubleSide,transparent:true,opacity:.65,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false});
  const outline=new THREE.Shape().moveTo(0,0).lineTo(.54,.51).lineTo(1.08,.94).lineTo(.91,.32)
    .lineTo(.56,-.20).lineTo(.29,-.26).closePath();
  const trim=new THREE.Shape().moveTo(.18,.05).lineTo(.57,.42).lineTo(.93,.73).lineTo(.72,.28)
    .lineTo(.44,-.10).closePath();
  const blade = new THREE.ExtrudeGeometry(outline,{depth:.115,bevelEnabled:false});
  const face = new THREE.ShapeGeometry(trim);
  const fins = ([-1,1] as const).map(side=>{
    const pivot=new THREE.Group();
    pivot.position.set(.92*side,2.08,.32);
    const frame=new THREE.Mesh(blade,shell);
    const ornament = new THREE.Mesh(face,gold);
    ornament.position.z = -.008;
    ornament.material.side = THREE.DoubleSide;
    pivot.add(frame,ornament);
    bot.add(pivot);
    pivot.visible=false;
    return {side,pivot};
  });
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.32,1.40,36),pulse);
  ring.rotation.x=-Math.PI/2;
  ring.position.y=.038;
  ring.visible=false;
  actor.add(ring);
  return (strength:number, sequence:number, active:boolean)=>{
    for(const { side,pivot } of fins){
      pivot.visible=active && strength>.02;
      pivot.scale.set(strength*side,Math.max(.18,strength),Math.max(.18,strength));
      pivot.rotation.y=side*(1-strength)*1.25;
      pivot.rotation.z=side*(1-strength)*.49;
    }
    ring.visible=active && sequence>.055;
    ring.scale.setScalar(1 + .43*Math.sin(Math.PI*sequence));
    pulse.opacity=.41 + .23*Math.sin(Math.PI*sequence);
  };
}

export function RailStage3D({ robot, stars, weaponLevel, reduced, spec, night=false, worldId, ...props }: Props) {
  const version=props.state.v, endOfLine=boardEnd(props.state);
  const modern=version!==1, forkStart=forkAt(version), flagAt=forkStart+1.65;
  const rail=useMemo(()=>boardRail(spec,version),[spec,version]);
  const {point:railPoint, pose:railPose, build:buildTrack} = rail;
  const { host, canvas, id, recovery } = useSurface('sg-rail-canvas', robot, stars);
  const hud = useRef<SVGSVGElement>(null);
  const plane = useRef<SVGGElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const { branch,phase } = props.state;
  const plates=useMemo(()=>placePlates(rail,version,branch,props.wide),[rail,version,branch,props.wide]);
  const showTiles=version===3 && props.eventBits!==undefined;
  const anchors=useMemo(()=>showTiles ? toyAnchors(plates,props.wide) : [],[plates,props.wide,showTiles]);
  const live = useRef({...props,plates,anchors});
  useLayoutEffect(() => { live.current = {...props,plates,anchors}; });
  const [mode, setMode] = useState<RailStageMode>('loading');

  useLayoutEffect(() => {
    const element = canvas.current!;
    element.setAttribute('aria-label',(night?'ほしぞらごう、':'')+spec.title+'の ミニチュアてつどう');
    const framing = oceanCamera();
    const { camera } = framing;
    function publish(mode: RailStageMode) {
      setMode(mode);
      live.current.onMode(mode);
    }
    return mount(element, recovery, ({ scene, cleanup }) => {
      scene.background = new THREE.Color(night && worldId ? nightPalette[worldId].sky : spec.background);
      const world = new THREE.Group();
      scene.add(world);
      const roof=modern ? new THREE.Group() : undefined;
      if(roof) world.add(roof);
      const tickScenery = spec.scenery(world,roof);
      const tickNight=night && worldId ? installNight(world,spec,worldId) : undefined;
      buildTrack(world);

      const actor = new THREE.Group();
      scene.add(actor);
      const motion:RailMotion = { position:actor.position, along:0, branch:null, moving:false, reduced, question:false };
      const rig = Robot3D(robot, stars, weaponLevel);
      const train = buildTrain(rig.loadout);
      if(night && worldId) starlightCar(train.pieces[0].g);
      rig.M.gold.metalness = .27;
      rig.M.steel.metalness = .32;
      const trainScale = .54;
      const carrier = new THREE.Group();
      const bot = new THREE.Group();
      carrier.quaternion.copy(opposite);
      carrier.scale.set(.94*spec.route.gauge/1.20, .58, trainScale);
      train.group.position.z = -1.2; // midpoint between its actual two bogies
      train.group.position.y = -.025;
      carrier.add(train.group);
      bot.quaternion.copy(opposite);
      bot.scale.setScalar(.83);
      bot.add(rig.root);
      actor.add(carrier, bot);
      const stageEvents=showTiles ? buildRailEvents(world,carrier) : undefined;
      const power = version===3 ? kaiserBoost(bot,actor) : undefined;
      const revealPose = { ...hero(robot.weapon), wingR:[0,.62,.24], wingL:[0,-.62,-.24] };
      const poweredPose = { ...P.idle, shR:[.28,0,.31], shL:[.15,0,-.32], wingR:[0,.52,.19], wingL:[0,-.52,-.19] };
      let previousKaiser=false, kaiserElapsed=0;

      const contact = new THREE.Group();
      const ring = new THREE.CircleGeometry(1,24);
      for (let i = 0; i < 3; i++) {
        const pad = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({
          color:'#193040', transparent:true, opacity:.075 + .027*i, depthWrite:false,
          polygonOffset:true, polygonOffsetFactor:-1, toneMapped:false,
        }));
        pad.rotation.x = -Math.PI/2;
        pad.scale.set(1.09 - .16*i, 2.4 - .39*i, 1);
        pad.position.y = -.028 + .002*i;
        contact.add(pad);
      }
      scene.add(contact);
      const hazard = new THREE.Group();
      const rock = new THREE.DodecahedronGeometry(.82,0);
      const stone = new THREE.MeshStandardMaterial({color:'#8b7570',roughness:.96,flatShading:true});
      for (let i=0;i<4;i++) {
        const boulder = new THREE.Mesh(rock,stone);
        boulder.position.set(.47*(i%2-.56),.33, .62*(Math.floor(i/2)-.5));
        boulder.rotation.set(i, i*1.59, -i*.4);
        boulder.scale.set(i===0 ? 1.23 : .65, i===0 ? 1.12 : .55, .86);
        hazard.add(boulder);
      }
      hazard.position.copy(railPoint(forkStart+2,'thrill'));
      hazard.visible = false;
      scene.add(hazard);

      let enemy: ReturnType<typeof Kaiju3D> | undefined;
      let enemyAI: ReturnType<typeof spawn> | undefined;
      let enemyVariant = -1, lastSlot = '', lastBattlePhase = '', previousMiss = 0, previousBarrier = 0, attackAt = -10;
      let lastStep = '', since = 0, transform = 1, firstFrame = true, lastOrder: Branch | undefined;
      let lastW = 0, lastH = 0, lockedShot = '';
      const spot = new THREE.Vector3(), screen = new THREE.Vector3();
      const bodyForward = new THREE.Vector3();
      const write = (el:Element|undefined|null,n:string,v:string) => {
        if (el && el.getAttribute(n)!==v) el.setAttribute(n,v);
      };
      cleanup(() => {
        // The shared Stage3D owns attached scene objects and GPU disposal.
        if (hud.current) hud.current.removeAttribute('viewBox');
        delete element.dataset.railEvents;
        delete element.dataset.eventBits;
        delete element.dataset.rideStar;
      });

      function project(point: THREE.Vector3, w:number, h:number): ScreenPoint {
        screen.copy(point).project(camera);
        return [(screen.x*.5+.5)*w, (.5-screen.y*.5)*h];
      }

      return (time, dt) => {
        const { state, paused, landed, duration, battle, plates, wide, anchors, eventBits, eventAt, elapsed } = live.current;
        const { pos, phase, branch } = state;
        const events=state.v===3 ? state.events : undefined;
        const direction=events?.direction??1;
        const w = element.clientWidth, h = element.clientHeight;
        const key = `${pos}|${phase}|${branch}|${paused}`;
        if (lastStep !== key) { lastStep = key; since = time; }
        const age = Math.max(0, time-since);
        const ms=elapsed && phase==='moving' && !paused ? elapsed() : age*1000;
        const ageFrac = limit(ms/Math.max(1,duration));
        const travel = !paused && phase==='moving' ? direction*(landed ? 1 : reduced ? 0 : smooth(ageFrac))
          : phase==='rock' ? reduced ? -1 : -smooth((ageFrac-.26)/.56)
          : phase==='repair' ? reduced ? (ageFrac>.63 ? 1 : 0) : smooth((ageFrac-.66)/.34) : 0;
        const along = Math.min(endOfLine, Math.max(0,pos+travel));
        if (roof) roof.visible=!cutaway(state,paused) && !(showTiles && along>=32 && along<38);
        const at = railPose(along,branch,4.2*trainScale);
        const wantsRobot = phase==='question' || phase==='complete' || (phase==='repair' && ageFrac<.63)
          || (phase==='rock' && (reduced || ageFrac<.28));
        const target = wantsRobot ? 0 : 1;
        const encounter = phase === 'question' ? battle.current : undefined;
        const challenge = version===3 && phase==='question' ? currentBoardChallenge(state) : undefined;
        const boss = challenge?.kind ?? questionKind(state);
        const kaiser = challenge?.kind==='middle';
        if(kaiser) {
          if(!previousKaiser) kaiserElapsed=challenge.index>0 || reduced ? 1.08 : 0;
          else kaiserElapsed+=dt;
          // Stage3D caps delta time, so a slow frame cannot skip the folds.
          // Answers never wait: a quick attack immediately deploys the rig.
          if(reduced || encounter?.phase==='attack') kaiserElapsed=1.08;
        }
        const sequence=kaiser ? limit(kaiserElapsed/1.08) : 1;
        const fins=kaiser ? smooth((sequence-.37)/.52) : 0;
        previousKaiser=kaiser;
        transform = kaiser ? 1-smooth((sequence-.14)/.49) :
          reduced || firstFrame ? target : transform + Math.sign(target-transform)*Math.min(Math.abs(target-transform),dt/0.44);
        morph(rig,train,smooth(transform));
        bot.scale.setScalar(.83+.105*fins);
        power?.(fins,sequence,kaiser);
        // The rail's surface equals the rail head. Follow both bogies on slope/cant;
        // only the vehicle tilts: a robot standing in the same spot remains upright.
        actor.position.copy(at.position);
        // A rigid body rides the bogie chord; at the stop the robot stands on
        // the very same track reference, not in a second, floating scene.
        carrier.position.copy(at.front).add(at.back).multiplyScalar(.5).sub(at.position).multiplyScalar(smooth(transform));
        carrier.quaternion.copy(at.quaternion).multiply(opposite);
        const eventFrac=phase==='moving' ? landed ? 1 : ageFrac : limit(age/.24);
        stageEvents?.(plates,wide,eventBits,eventAt,!!events?.star,!wantsRobot,eventFrac,reduced,anchors);
        if(!reduced && (eventAt===12 || eventAt===23)) {
          const hop=Math.sin(Math.PI*eventFrac);
          carrier.position.y+=hop*(eventAt===12 ? .33 : .61);
          carrier.rotateZ(hop*(eventAt===12 ? -.19 : .13));
        }
        bodyForward.copy(at.forward).setY(0).normalize();
        bot.rotation.set(0,Math.atan2(-bodyForward.x,-bodyForward.z),0);
        bot.position.y = -.04 + (kaiser && !reduced ? .36*Math.sin(Math.PI*sequence)**2 : 0);
        contact.position.copy(at.position);
        contact.quaternion.copy(at.quaternion);
        contact.scale.z = transform < .5 ? .61 : 1;
        animateFlames(train.fx.flames,reduced ? 0 : time, phase==='moving' && !paused ? .26 : .06);

        // Reuse the rig and retain its position when the second card appears;
        // only the enemy's fresh barrier and response animation reset.
        const slot=challenge?.slotId ?? '';
        if(slot!==lastSlot) {
          lastSlot=slot;
          lastBattlePhase='';
          previousMiss=0;
          previousBarrier=encounter?.barriers ?? 0;
        }
        if (encounter && encounter.variant !== enemyVariant) {
          if (enemy) disposeTree(enemy.g);
          enemy = Kaiju3D(kaijuFor(encounter.variant));
          enemyAI = spawn(encounter.variant,time);
          enemyVariant = encounter.variant;
          scene.add(enemy.g);
        }
        let enemySpot: THREE.Vector3 | undefined;
        let strike: ReturnType<typeof combat> | undefined;
        if (enemy && enemyAI && encounter) {
          write(element,'data-mission-pair','rail');
          write(element,'data-enemy',String(encounter.variant));
          write(element,'data-weapon-level',String(rig.loadout.weaponLevel));
          enemy.g.visible = true;
          enemySpot = rail.enemy(pos,branch);
          enemy.g.position.copy(enemySpot);
          if(modern) bodyForward.copy(enemySpot).sub(actor.position).setY(0).normalize();
          bot.rotation.y = Math.atan2(actor.position.x-enemySpot.x, actor.position.z-enemySpot.z);
          if (encounter.phase === 'attack' && lastBattlePhase !== 'attack') attackAt = time;
          if (encounter.phase === 'attack') strike = combat(encounter.move,rig.kind,limit((time-attackAt)/.78),reduced);
          if (encounter.miss > previousMiss) enemyAI.start = time;
          if (encounter.barriers < previousBarrier) enemyAI.hitAt = time;
          enemyAI.hp = encounter.barriers; enemyAI.max = encounter.total;
          enemyAI.act = encounter.miss > previousMiss || time-enemyAI.start < .7 ? 'roar' : 'idle';
          enemyAI.now = time;
          enemy.update(reduced ? 0 : time, dt, enemyAI, actor.position, reduced);
          enemy.g.scale.multiplyScalar((boss==='final' ? version===3 ? .76 : .72 : boss==='middle' && version===3 ? .66 : .57)/enemy.base);
          lastBattlePhase = encounter.phase; previousMiss = encounter.miss; previousBarrier = encounter.barriers;
        } else {
          if (element.dataset.missionPair) {
            delete element.dataset.missionPair;
            delete element.dataset.enemy;
            delete element.dataset.weaponLevel;
          }
          if (enemy) enemy.g.visible = false;
          lastBattlePhase = ''; previousMiss = 0; previousBarrier = 0;
        }
        const working = phase==='repair' || phase==='rock' && ageFrac<.28;
        const restPose = working ? P.guard : phase==='complete' ? P.land :
          kaiser ? reduced || sequence>=1 ? poweredPose : sequence<.44 ? P.tuck : revealPose : P.idle;
        // A motion-reduced frame still shows the full deployed silhouette.
        rig.update(reduced ? 0 : time,reduced && kaiser ? Math.max(dt,.25) : dt,strike?.pose ?? restPose,
          kaiser ? .24 : wantsRobot ? .14 : .02,18);
        rig.hover.rotation.set(strike?.pitch ?? 0,strike?.yaw ?? 0,strike?.roll ?? 0);
        bot.position.x=0; bot.position.z=0;
        if (strike) bot.position.addScaledVector(bodyForward,.30*strike.advance);
        hazard.visible = (phase==='rock' || (phase==='repair' && ageFrac<.63) && ageFrac<.64);
        hazard.scale.setScalar(phase==='repair' && !reduced ? Math.max(.03,1-smooth((ageFrac-.39)/.25)) : 1);
        motion.along=along;
        motion.branch=branch;
        motion.question=phase==='question';
        motion.moving=phase==='moving' && !landed && !paused && !reduced;
        tickScenery(reduced ? 0 : time, motion);
        tickNight?.(time,motion);

        const actorHeight=kaiser ? 3.85 : wantsRobot ? 3.0 : 1.4;
        const overlay=hud.current;
        const snap=firstFrame || reduced || w!==lastW || h!==lastH;
        // Lock the shot for the ENTIRE leg, including each landing hold.
        // The camera neither follows the train nor fits shrinking pip lists.
        // Rotation, a new roll or dismissal of the large die opens a new shot.
        const eventShot=eventAt!==undefined && !wantsRobot;
        const leg=phase==='moving'||phase==='idle'||eventShot;
        const stop=pos+direction*state.remaining;
        const shot=leg ? `${phase}/${stop}/${eventAt}/${branch}/${paused}/${wide}/${w}/${h}` : '';
        if(!shot || shot!==lockedShot) {
          lockedShot=shot;
          if(leg) {
            const origin=eventShot ? eventAt : diceOrigin(undefined,state) ?? pos;
            const start=eventShot ? Math.min(origin,origin+(boardEventAt(origin)?.delta??0),stop) : origin;
            const end=Math.min(endOfLine,Math.max(start+(eventShot ? 3 : modern ? 6 : 3),stop));
            const inset=Number(modern && paused);
            const points=rollFrame(rail,plates,start,end,branch);
            anchors.forEach(({center},i)=>{
              const n=BOARD_EVENTS[i].pos;
              if(n>=start && n<=end) points.push(center);
            });
            frameRail(framing,points,w,h,wide,true,dt,inset,false);
          } else {
            const points=[at.position.clone(),at.position.clone().add(new THREE.Vector3(0,actorHeight,0))];
            if(kaiser) {
              const width = new THREE.Vector3(bodyForward.z,0,-bodyForward.x);
              for(const side of [-1,1]) points.push(at.position.clone().addScaledVector(width,2.2*side).add(new THREE.Vector3(0,2.4,0)));
            }
            if (phase === 'branch') {
              for (const lane of ['reward','thrill'] as const) {
                for (let i=forkStart;i<=forkStart+3;i+=.5) points.push(railPoint(i,lane));
              }
            } else {
              points.push(railPoint(Math.max(0,pos-(phase==='question' ? .6 : .85)),branch));
              const end = Math.min(endOfLine,pos+(phase==='question' || phase==='complete' ? .75 : 3));
              for (let i=pos; i<=end; i+=.5) points.push(railPoint(i,branch));
              if (phase!=='question' || !modern && isGoal(state)) points.push(...rail.landmarks(pos));
            }
            const enemyHeight=version===3 && (boss==='middle' || boss==='final') ? 3.20 : 2.55;
            if (enemySpot) points.push(enemySpot,enemySpot.clone().add(new THREE.Vector3(0,enemyHeight,0)));
            let sideView=wide && (phase!=='question' || w>=h*1.32);
            if(modern && enemySpot) {
              // The two authored camera bearings are nearly perpendicular. Use
              // whichever separates this landing's opponents across the screen.
              const x=enemySpot.x-at.position.x, z=enemySpot.z-at.position.z;
              sideView=Math.abs(.848*x+.53*z)>Math.abs(.60*x-.80*z);
            }
            frameRail(framing,points,w,h,sideView,snap,dt,0,modern && phase==='question');
          }
          firstFrame = false;
          lastW = w; lastH = h;
          write(overlay,'viewBox',`0 0 ${w} ${h}`);
          if(plane.current && phase!=='question') syncPlates(plane.current,camera,w,h);
          if(title.current) placeTitle(title.current,plates,camera,w,h);
        }
        if(phase==='branch' && overlay) {
          // Only the two *choice flags* dodge obstacles. Numbers stay put.
          const [cx,cy]=project(at.position,w,h);
          const [tx,ty]=project(spot.copy(at.position).add(new THREE.Vector3(0,actorHeight-.1,0)),w,h);
          const blocks: MarkerBox[] = [[Math.min(cx,tx)-13,Math.min(cy,ty)-8,Math.max(cx,tx)+13,Math.max(cy,ty)+9]];
          const flags={reward:project(railPoint(flagAt,'reward'),w,h),thrill:project(railPoint(flagAt,'thrill'),w,h)};
          const i=wide ? 1:0;
          const first=flags.reward[i]<=flags.thrill[i]?'reward':'thrill';
          const mid=(flags.reward[i]+flags.thrill[i])/2;
          if (first !== lastOrder) { lastOrder = first; live.current.onOrder(first); }
          for(const [x,y] of Object.values(flags)) blocks.push([x-4,y-4,x+4,y+4]);
          const reserved:MarkerBox[]=[];
          for(const plate of plates) {
            const [x,y]=project(plate.sign,w,h);
            reserved.push([x-13,y-13,x+13,y+13]);
          }
          for(const g of overlay.querySelectorAll<SVGGElement>('[data-rail-flag]')) {
            const lane=g.dataset.railFlag as Branch;
            const [x,y]=flags[lane];
            const badge=fitFlag(flags[lane],lane===first,mid,wide,w,h,[...blocks,...reserved])
              ?? fitFlag(flags[lane],lane===first,mid,wide,w,h,[...blocks]);
            if(!badge) { write(g,'visibility','hidden'); continue; }
            const [mx,my]=badge;
            blocks.push([mx-17,my-17,mx+17,my+17]);
            write(g,'visibility','visible');
            write(g,'transform',`translate(${x.toFixed(2)} ${y.toFixed(2)})`);
            const dx = (mx-x).toFixed(2), dy = (my-y).toFixed(2);
            write(g.querySelector('[data-leader]'),'x2',dx);
            write(g.querySelector('[data-leader]'),'y2',dy);
            write(g.querySelector('[data-marker-body]'),'transform',`translate(${dx} ${dy})`);
          }
        }
        const vehicle = transform < .03 ? 'robot' : transform > .97 ? 'train' : 'transform';
        if (element.dataset.railVehicle !== vehicle) element.dataset.railVehicle = vehicle;
        if(kaiser) {
          write(element,'data-rail-form','kaiser');
          write(element,'data-rail-transform',sequence<1 ? 'deploy' : 'ready');
        } else if(element.dataset.railForm) {
          delete element.dataset.railForm;
          delete element.dataset.railTransform;
        }
        if(showTiles) {
          write(element,'data-rail-events',String(BOARD_EVENTS.length));
          write(element,'data-event-bits',String(eventBits));
          write(element,'data-ride-star',String(!!events?.star));
        }
        write(element,'data-rail-at',along.toFixed(3));
        write(element,'data-rail-knot',rail.native(along).toFixed(3));
        if(roof) write(element,'data-rail-cutaway',String(!roof.visible));
      };
    }, 'rail', reduced, undefined, {
      camera, onFallback: () => publish('fallback'), onReady: () => publish('3d'),
    });
  }, [id, reduced, recovery, stars, weaponLevel, spec, rail, showTiles, night, worldId]);

  return <div className="sg-rail-stage" data-rail-stage={mode} data-rail-branch={branch??undefined} data-rail-scene={spec.title}
    data-rail-night={night ? worldId : undefined} data-night-effect={night && worldId ? nightPalette[worldId].effect : undefined}
    aria-hidden={mode!=='3d' || undefined}>
    <div ref={host} className="sg-rail-surface"/>
    <svg ref={hud} className="sg-rail-hud" aria-hidden="true">
      <RailPlates eventBits={props.eventBits} eventAt={props.eventAt} high={props.state.v===3 ? props.state.events?.high : undefined}
        version={version} plates={plates} marks={props.marks} plane={plane}/>
      {phase==='branch' && (['reward','thrill'] as const).map(b=><RouteFlag key={b} branch={b}/>)}
    </svg>
    {phase==='idle' && props.state.pos===0 && <div className="sg-rail-plate" ref={title}>
      <span>{spec.title}</span><small>{spec.startLabel} → {spec.endLabel}</small>
    </div>}
  </div>;
}
