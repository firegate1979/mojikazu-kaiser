import { createContext, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { kaijuFor } from '../game/kaiju';
import { spawn } from '../game/enemyAI';
import type { Robot } from '../game/parts';
import { boardEnd, boardGoal, currentBoardChallenge, isGoal, questionCount, questionKind, type BoardState, type Branch, type DiceMark } from '../game/sugoroku';
import { combat } from './Combat';
import { hero } from './Hero';
import type { Battle } from './Encounter';
import { Kaiju3D } from './Kaiju3D';
import { P, Robot3D, buildTrain, morph, animateFlames } from './Robot3D';
import { disposeTree } from './geometry';
import { mount, useSurface } from './Stage3D';
import type { RailScene } from './RailScene';
import { boardRail, cutaway, forkAt, gateInk, railGateAt, stationIcon, type RailGateVisual } from './railScenes/RailMap';
import { fitFlag, fitRing, frameRail } from './railScenes/RailView';
import { oceanCamera, fitBadge, type MarkerBox, type ScreenPoint } from './RailOceanCamera';

export const RailBattle = createContext<MutableRefObject<Battle | undefined> | null>(null);
export const railFlags = {
  reward: { text:'★', caption:'ごほうび', color:'#ffe291', dark:'#52391f' },
  thrill: { text:'◆', caption:'どきどき', color:'#e0b0ff', dark:'#39265e' },
} as const;
export type RailStageMode = 'loading' | '3d' | 'fallback';

type Props = {
  state: BoardState; robot: Robot; stars: number; reduced: boolean; spec: RailScene;
  duration: number; paused: boolean; landed: boolean; marks: readonly DiceMark[];
  battle: MutableRefObject<Battle | undefined>; rollDisplay: 'prelude'|'moving'|null;
  onMode: (mode: RailStageMode) => void; onOrder: (first: Branch) => void;
};

const sizeOf = (type: string, compact: boolean) => type === 'flag' ? 15 : type === 'gate' ? (compact ? 11 : 15) : type === 'ring' ? 13 : compact ? 9 : 12;
const limit = (t: number) => THREE.MathUtils.clamp(t, 0, 1);
const smooth = (t: number) => limit(t)**2 * (3 - 2*limit(t));
const opposite = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const stationNames: Record<number,string> = {
  0:'🚉', 3:'⚡', 4:'🌉', 5:'⑂', 8:'👾', 9:'☁', 10:'🚉', 11:'⚡', 12:'🔒', 13:'🎁', 15:'⤒', 18:'🏁',
};
const notes: Record<number,string> = {
  4:'はし', 5:'ふたつの せんろ', 8:'ごうりゅうえき',
  10:'みちの うえ', 15:'くぐる せんろ',
};

function Badge({ n, mark, branch, gate, current, text, label }: {
  n:number; branch?:Branch; gate?:RailGateVisual; mark?:DiceMark; current?:boolean; text:string; label?:string;
}) {
  const type = branch ? 'flag' : mark ? 'ring' : gate ? 'gate' : 'station';
  const f = branch && railFlags[branch];
  const ink = f ? f.color : gate ? gateInk(gate) : mark?.reached ? '#b8ffdd' : mark?.kind === 'bonus' ? '#bceeff' : mark ? '#fff0a7' : current ? '#a6f7ff' : '#e9f6f4';
  return <g visibility="hidden" data-rail-glyph={type} data-rail-at={n}
    data-rail-mark={type==='station' || gate ? n : undefined} data-rail-gate={gate?.pos} data-rail-gate-id={gate?.id} data-rail-ring={mark ? '' : undefined}
    data-rail-flag={branch} data-current={current || undefined}
    data-step={mark?.count} data-step-pos={mark?.pos} data-step-kind={mark?.kind}
    data-step-reached={mark?.reached || undefined} className={mark ? 'sg-step' : undefined}>
    <title>{branch ? railFlags[branch].caption : gate?.label ?? label ?? notes[n] ?? `${n} ますめ`}</title>
    <circle data-origin="" r={mark ? 7 : 3.2} fill={mark ? 'none' : ink} stroke={ink} strokeWidth={mark ? 2.4 : 1} />
    <line data-leader="" stroke={ink} strokeWidth="1.6" strokeLinecap="round"/>
    <g data-marker-body="">
      {mark && <circle className="sg-step-halo" r="16" fill={ink} opacity=".30"/>}
      {gate && <path d="M-7 -6 -4 -11H4L7 -6Z" fill={ink} transform="translate(0 -4)"/>}
      <circle data-badge-dot="" r={sizeOf(type,false)} fill={f ? f.dark : mark?.reached ? '#075442' : mark ? '#142845' : '#152b44'}
        stroke={ink} strokeWidth={current ? 2.8 : 1.7}/>
      <text dominantBaseline="central" textAnchor="middle" y=".4" fill={mark || f || gate ? ink : '#fff'}>{text}</text>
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

export function RailStage3D({ robot, stars, reduced, spec, ...props }: Props) {
  const version=props.state.v, endOfLine=boardEnd(props.state);
  const modern=version!==1, forkStart=forkAt(version), flagAt=forkStart+1.65;
  const rail=useMemo(()=>boardRail(spec,version),[spec,version]);
  const {point:railPoint, pose:railPose, tangent:railTangent, build:buildTrack} = rail;
  const { host, canvas, id, recovery } = useSurface('sg-rail-canvas', robot, stars);
  const hud = useRef<SVGSVGElement>(null);
  const live = useRef(props);
  const syncHud = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    live.current = props;
    // Paint newly revealed dice pips immediately against the last presented
    // camera. Even a slow GPU must not drop a DOM number between two RAFs.
    syncHud.current?.();
  });
  const [mode, setMode] = useState<RailStageMode>('loading');
  const { pos, phase, branch } = props.state;
  const fork = phase === 'branch';
  const showStops = phase==='question' || phase==='complete' ? [pos]
    : [...new Set([Math.max(0,pos-1),pos, ...Array.from({length:modern?5:3},(_,i)=>Math.min(endOfLine,pos+i+1))])];
  function icon(n:number) {
    if(modern) {
      if(n===pos && isGoal(props.state)) return '🏁';
      if(n===pos && (version===3 ? currentBoardChallenge(props.state)?.kind : questionKind(props.state))==='middle') return '👾';
      return stationIcon(n,branch,version) ?? String(n);
    }
    return n===7 ? branch==='thrill' ? props.state.rockCleared ? '🔧' : '🪨' : '⚡' :
      stationNames[n] ?? (questionCount(n,branch)>0 ? '◇' : String(n));
  }

  useLayoutEffect(() => {
    const element = canvas.current!;
    element.setAttribute('aria-label',spec.title+'の ミニチュアてつどう');
    const framing = oceanCamera();
    const { camera } = framing;
    function publish(mode: RailStageMode) {
      setMode(mode);
      live.current.onMode(mode);
    }
    return mount(element, recovery, ({ scene, cleanup }) => {
      scene.background = new THREE.Color(spec.background);
      const world = new THREE.Group();
      scene.add(world);
      const roof=modern ? new THREE.Group() : undefined;
      if(roof) world.add(roof);
      const tickScenery = spec.scenery(world,roof);
      buildTrack(world);

      const actor = new THREE.Group();
      scene.add(actor);
      const rig = Robot3D(robot, stars);
      const train = buildTrain(rig.loadout);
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
      let lastW = 0, lastH = 0, reserve = 0;
      const spot = new THREE.Vector3(), screen = new THREE.Vector3();
      const bodyForward = new THREE.Vector3();
      const write = (el:Element|undefined|null,n:string,v:string) => {
        if (el && el.getAttribute(n)!==v) el.setAttribute(n,v);
      };
      const media = window.matchMedia?.('(orientation: landscape)');
      cleanup(() => {
        // The shared Stage3D owns attached scene objects and GPU disposal.
        syncHud.current = undefined;
        if (hud.current) hud.current.removeAttribute('viewBox');
      });

      function project(point: THREE.Vector3, w:number, h:number): ScreenPoint {
        screen.copy(point).project(camera);
        return [(screen.x*.5+.5)*w, (.5-screen.y*.5)*h];
      }

      return (time, dt) => {
        const { state, paused, landed, duration, battle } = live.current;
        const { pos, phase, branch } = state;
        const w = element.clientWidth, h = element.clientHeight, wide = media?.matches ?? w > h;
        const key = `${pos}|${phase}|${branch}|${paused}`;
        if (lastStep !== key) { lastStep = key; since = time; }
        const age = Math.max(0, time-since);
        const ageFrac = limit(age * 1000 / duration);
        const travel = !paused && phase==='moving' ? (landed ? 1 : reduced ? 0 : smooth(ageFrac))
          : phase==='rock' ? reduced ? -1 : -smooth((ageFrac-.26)/.56)
          : phase==='repair' ? reduced ? (ageFrac>.63 ? 1 : 0) : smooth((ageFrac-.66)/.34) : 0;
        const along = Math.min(endOfLine, Math.max(0,pos+travel));
        if (roof) roof.visible=!cutaway(state,paused);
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
        tickScenery(reduced ? 0 : time);

        const actorHeight=kaiser ? 3.85 : wantsRobot ? 3.0 : 1.4;
        const points = [at.position.clone(), at.position.clone().add(new THREE.Vector3(0,actorHeight,0))];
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
          // Open the frame before the numbers appear. The first drawn frame
          // of a six must already contain the entire measured six-step run.
          const ahead = modern ? Math.max(5,state.remaining) : 3;
          const end = Math.min(endOfLine,pos+(phase==='question' || phase==='complete' ? .75 : ahead));
          for (let i=pos; i<=end; i+=.5) points.push(railPoint(i,branch));
          if (pos===0 && phase==='idle') points.push(railPoint(rail.logical(3.5),branch));
          for (const mark of live.current.marks) points.push(railPoint(mark.pos,branch));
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
        const snap=firstFrame || reduced || w!==lastW || h!==lastH;
        const inset=Number(modern && live.current.rollDisplay==='prelude');
        reserve=snap || phase!=='moving' ? inset : THREE.MathUtils.damp(reserve,inset,15,dt);
        if(Math.abs(inset-reserve)<.01) reserve=inset;
        frameRail(framing,points,w,h,sideView,snap,dt,reserve,modern && phase==='question');
        firstFrame = false;
        lastW = w; lastH = h;
        syncHud.current = () => {
          const overlay = hud.current;
          if (!overlay || w<=0 || h<=0) return;
          const { state:{pos,phase,branch}, rollDisplay } = live.current;
          const view = `0 0 ${w} ${h}`;
          if (overlay.getAttribute('viewBox') !== view) overlay.setAttribute('viewBox',view);
          const [cx,cy] = project(at.position,w,h);
          const [tx,ty] = project(spot.copy(at.position).add(new THREE.Vector3(0,actorHeight-.1,0)),w,h);
          const blocks: MarkerBox[] = [[Math.min(cx,tx)-13,Math.min(cy,ty)-8,Math.max(cx,tx)+13,Math.max(cy,ty)+9]];
          if(modern && enemySpot) {
            const [ex,ey]=project(enemySpot,w,h);
            const [,top]=project(spot.copy(enemySpot).add(new THREE.Vector3(0,enemyHeight,0)),w,h);
            blocks.push([ex-18,top-7,ex+18,ey+6]);
          }
          if (rollDisplay === 'moving') blocks.push(!wide && pos>=12 ? [0,h-44,228,h] : [0,0,228,44]);
          if (rollDisplay === 'prelude') {
            const edge = Math.max(38,Math.min(w*.20,h*.22,108));
            const readout = Math.min(modern ? 112 : 245,w-8);
            blocks.push([w-10-edge*1.5,0,w,12+edge*1.52]);
            blocks.push([w-readout-4,edge*1.48,w,edge*1.48+46]);
          } else if (phase === 'idle' && pos===0) {
            blocks.push([0,0,224,53]);
          }
          let flagOrder: Branch | undefined;
          let flagMid = 0;
          if (phase==='branch') {
            const a = project(railPoint(flagAt,'reward'),w,h), b = project(railPoint(flagAt,'thrill'),w,h);
            const i = wide ? 1 : 0;
            const first = a[i] <= b[i] ? 'reward' : 'thrill';
            flagOrder = first;
            flagMid = (a[i]+b[i])/2;
            if (first !== lastOrder) { lastOrder = first; live.current.onOrder(first); }
          }
          const elements = [...overlay.querySelectorAll<SVGGElement>('[data-rail-glyph]')];
          // Flags and dice numbers have priority over decorative stop badges.
          elements.sort((a,b) => priority(a) - priority(b));
          function priority(g: SVGGElement) { return g.dataset.railFlag ? 0 : g.hasAttribute('data-rail-ring') ? 1 : g.dataset.current || g.hasAttribute('data-rail-gate') ? 2 : 3; }
          const anchors = elements.map(g => {
            const flag = g.dataset.railFlag as Branch | undefined;
            const n = Number(g.dataset.railAt);
            const point = railPoint(n,flag ?? branch);
            const xy = project(point,w,h);
            const inside = xy[0]>=9 && xy[0]<=w-9 && xy[1]>=9 && xy[1]<=h-9;
            if (inside) {
              const [x,y] = xy, r = g.hasAttribute('data-rail-ring') ? 8 : 4;
              blocks.push([x-r,y-r,x+r,y+r]);
            }
            return {g,n,flag,point,xy,inside};
          });
          for (const { g,n,flag,point,xy,inside } of anchors) {
            if (!inside) { write(g,'visibility','hidden'); continue; }
            const type = g.dataset.railGlyph!;
            spot.copy(point).addScaledVector(railTangent(n,flag ?? branch),1);
            const [sx,sy] = project(spot,w,h);
            const len = Math.hypot(sx-xy[0],sy-xy[1]) || 1;
            const side = Math.floor(n)%2 ? 1 : -1;
            const normal: ScreenPoint = [-(sy-xy[1])*side/len,(sx-xy[0])*side/len];
            const radius = sizeOf(type,h<170);
            const badge = flag ? fitFlag(xy,flag===flagOrder,flagMid,wide,w,h,blocks)
              : modern && type==='ring' ? fitRing(xy,normal,w,h,blocks)
              : fitBadge(xy,normal,type==='ring' ? 16 : radius,w,h,blocks);
            const nextVisibility = inside && badge ? 'visible' : 'hidden';
            if (g.getAttribute('visibility') !== nextVisibility) g.setAttribute('visibility',nextVisibility);
            if (!badge || !inside) continue;
            const [x,y] = xy, [mx,my] = badge;
            // Exact projected rail position remains the origin; only its badge moves.
            write(g,'transform',`translate(${x.toFixed(2)} ${y.toFixed(2)})`);
            const dx = (mx-x).toFixed(2), dy = (my-y).toFixed(2);
            write(g.querySelector('[data-leader]'),'x2',dx);
            write(g.querySelector('[data-leader]'),'y2',dy);
            write(g.querySelector('[data-marker-body]'),'transform',`translate(${dx} ${dy})`);
            write(g.querySelector('[data-badge-dot]'),'r',String(radius));
          }
        };
        syncHud.current();
        const vehicle = transform < .03 ? 'robot' : transform > .97 ? 'train' : 'transform';
        if (element.dataset.railVehicle !== vehicle) element.dataset.railVehicle = vehicle;
        if(kaiser) {
          write(element,'data-rail-form','kaiser');
          write(element,'data-rail-transform',sequence<1 ? 'deploy' : 'ready');
        } else if(element.dataset.railForm) {
          delete element.dataset.railForm;
          delete element.dataset.railTransform;
        }
        write(element,'data-rail-at',along.toFixed(3));
        write(element,'data-rail-knot',rail.native(along).toFixed(3));
        if(roof) write(element,'data-rail-cutaway',String(!roof.visible));
      };
    }, 'rail', reduced, undefined, {
      camera, onFallback: () => publish('fallback'), onReady: () => publish('3d'),
    });
  }, [id, reduced, recovery, stars, spec, rail]);

  return <div className="sg-rail-stage" data-rail-stage={mode} data-rail-scene={spec.title} aria-hidden={mode!=='3d' || undefined}>
    <div ref={host} className="sg-rail-surface"/>
    <svg ref={hud} className="sg-rail-hud" aria-hidden="true">
      {showStops.filter(n=>!props.marks.some(m=>m.pos===n) &&
        !(modern && !branch && n>forkStart && n<forkStart+3)).map(n=>
        <Badge key={n} n={n} gate={railGateAt(version,n)} current={n===pos} text={icon(n)}
          label={n===0 ? spec.startLabel : n>=boardGoal(props.state) ? spec.endLabel : modern ? `${n} ますめ` : undefined}/>)}
      {props.marks.map(m => <Badge key={'r'+m.pos} n={m.pos} mark={m}
        text={(m.kind==='bonus' ? '+' : '') + m.count}/>)}
      {fork && (['reward','thrill'] as const).map(b=><Badge key={b} n={flagAt} branch={b} text={railFlags[b].text}/>)}
    </svg>
  </div>;
}
