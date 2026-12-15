import * as T from 'three';
import { useLayoutEffect, type RefObject } from 'react';
import type { Robot } from '../game/parts';
import { orbArrival, rewardCues as cue, type RewardVisual } from '../game/rewardVisualV93';
import { makeGachaMachine } from './GachaMachine';
import { Robot3D } from './Robot3D';
import { hero, frameHero } from './Hero';
import { grp, mesh, seg, V, PI, TAU } from './geometry';
import { mount, useSurface, type Stage } from './Stage3D';

type Props = {
  visual:RewardVisual; time:RefObject<number>; robot:Robot; stars:number; weaponLevel:number;
  reduced:boolean; ticketOnly?:boolean;
};

const lamp=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false});
const glow=(color:string,opacity:number)=>new T.MeshBasicMaterial({
  color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
});
const ease=(t:number)=>t*t*(3-2*t);

/** A small comet of solid beads, with transparent bloom shells for the GPU.
 * Endpoints are the actual fitted robot sockets, not screen percentages. */
function comet(scene:T.Scene, tint:string, index:number, to:T.Vector3) {
  const group=grp(scene,undefined,undefined,index?'weapon-light':'chest-light');
  const head=grp(group);
  const sphere=new T.SphereGeometry(1,16,12);
  mesh(sphere,lamp('#fffbe1'),head,undefined,undefined,.116);
  mesh(sphere,glow(tint,.78),head,undefined,undefined,.19);
  mesh(sphere,glow(tint,.31),head,undefined,undefined,.28);
  const glints=lamp(tint);
  const trail=Array.from({length:6},(_,i)=>mesh(sphere,glints,group,undefined,undefined,.075-i*.009));
  const start=orbArrival(index)-.71;
  const sign=index%2?-1:1;
  const origin=V(sign*(1.42+(index%3)*.12),index===2?2.5:.3+index*.12,1.7);
  function place(out:T.Vector3,t:number) {
    out.lerpVectors(origin,to,ease(t));
    out.y+=Math.sin(t*PI)*.64;
    out.x+=sign*Math.sin(t*PI)*.35;
    out.z+=Math.sin(t*PI)*.74;
  }
  return (age:number)=>{
    const u=seg(age,start,start+.71);
    group.visible=u>0 && u<1;
    if(!group.visible)return;
    head.scale.setScalar(Math.min(1,7*u,9*(1-u)));
    place(head.position,u);
    for(let i=0;i<trail.length;i++) {
      const v=u-(i+1)*.038;
      trail[i].visible=v>0;
      if(v>0)place(trail[i].position,v);
    }
  };
}

/** One scene, one camera and one shared canvas. The presentation consumes
 * the same loadout as Pilot. It owns neither currency nor capsule choices. */
export function rewardScene({scene,camera,key}:Pick<Stage,'scene'|'camera'|'key'>,
  {robot,stars,visual,weaponLevel,reduced,ticketOnly}:Omit<Props,'time'>,software=false) {
  const rig=Robot3D(robot,stars,weaponLevel);
  const pose=hero(robot.weapon);
  scene.add(rig.root);
  rig.root.rotation.y=PI-.23;
  rig.update(0,1,pose);
  rig.root.traverse(o=>{
    if(o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial)
      o.material.metalness=Math.min(.49,o.material.metalness);
  });
  const machine=visual.issued?makeGachaMachine(scene,software?'golden-cpu':'golden').cabinet:undefined;
  key.position.set(-5,7,8);
  key.intensity=2.85;
  const rim=new T.DirectionalLight(0x83f3ff,2.15);
  rim.position.set(4,4,-5);
  scene.add(rim);
  const core=V(), tip=V(), blade=V();
  const halo=new T.PointLight(0xffd35a,0,4);
  const coil=new T.PointLight(0x53eaff,0,4);
  scene.add(halo,coil);
  const comets=Array.from({length:2+visual.tier},(_,i)=>comet(scene,i?'#49eaff':'#ffcf43',i,i?blade:core));
  const ring=mesh(new T.TorusGeometry(1,.031,6,36),glow('#ffe248',.75),scene);
  const light=mesh(new T.SphereGeometry(.24,16,10),glow('#ffce33',.38),rig.fx.core);
  const spiral=grp(rig.fx.tip.parent!,undefined,undefined,'power-rails');
  const length=rig.fx.tip.position.y;
  const rail=lamp('#fff1a3'), aura=glow('#69cfff',.58);
  for(const dir of [-1,1]){
    // Branching angular rails wrap the actual gun, lance, drill or sword.
    const path=Array.from({length:11},(_,n)=>{
      const a=n*.44, radius=dir*(n%2?.22:.31);
      return V(radius*Math.cos(a),length*n/10,radius*Math.sin(a));
    });
    const curve=new T.CatmullRomCurve3(path);
    mesh(new T.TubeGeometry(curve,36,.018,4),rail,spiral);
    mesh(new T.TubeGeometry(curve,36,.061,5),aura,spiral);
  }
  const plinth=grp(scene);
  mesh(new T.CylinderGeometry(1.75,1.9,.12,48),new T.MeshStandardMaterial({color:'#122f63'}),plinth,[0,-.04,0]);
  for(const r of [1.51,1.78])mesh(new T.TorusGeometry(r,.028,5,48),lamp('#7afaff'),plinth,[0,.02,0],[PI/2,0,0]);
  const glitter=Array.from({length:17},(_,i)=>mesh(new T.OctahedronGeometry(.072),
    lamp(i%2?'#fff1a4':'#7ffff5'),scene));
  const aim=V(0,1.99,0);
  return (age:number,dt:number)=>{
    const t=reduced?cue.finish:age;
    const entry=machine?ease(seg(t,cue.party,cue.party+.39)):0;
    const powered=seg(t,cue.chest,cue.chest+.23);
    const burst=seg(t,cue.weapon-.035,cue.weapon+.45);
    const size=ticketOnly?.74*(1-entry):1-.4*entry;
    rig.root.scale.setScalar(size);
    rig.root.position.set(-1.03*entry,.69*entry+.11*Math.sin(burst*PI),0);
    rig.root.visible=size>0;
    plinth.visible=rig.root.visible;
    plinth.position.copy(rig.root.position);
    plinth.scale.copy(rig.root.scale);
    rig.update(t,reduced||t>=cue.finish?0:dt,pose,.18+.4*Math.sin(burst*PI));
    rig.fx.core.getWorldPosition(core);
    rig.fx.tip.getWorldPosition(tip);
    rig.J.weapon.getWorldPosition(blade).lerp(tip,.57);
    halo.position.copy(core); halo.position.z+=.33;
    coil.position.copy(blade); coil.position.z+=.43;
    halo.intensity=powered*(.41+3.6*(1-burst));
    coil.intensity=burst*(.89+4.25*Math.sin(PI*burst));
    rig.fx.coreMat.emissiveIntensity=1.35+1.15*powered;
    light.visible=!ticketOnly && powered>0;
    light.material.opacity=powered*(.29+.62*(1-burst));
    light.scale.setScalar(1+.92*powered*(1-burst));
    ring.visible=!ticketOnly && powered>0 && burst<1;
    ring.position.copy(core); ring.position.z+=.29;
    ring.scale.setScalar(.22+powered*.55+burst*.91);
    ring.material.opacity=.74*(1-burst);
    spiral.visible=!ticketOnly && burst>0;
    spiral.rotation.y=burst*6;
    spiral.scale.set(1-.45*burst,1,1-.45*burst);
    for(const animate of comets)animate(t);
    if(machine){
      const elapsed=Math.max(0,t-cue.party);
      const shake=Math.sin(elapsed*24)*Math.max(0,1-elapsed/1.04);
      machine.visible=entry>0;
      const machineScale=(ticketOnly?.51:.426)*entry;
      machine.scale.setScalar(machineScale);
      machine.position.set(ticketOnly?0:1.16,1.91-3.28*machineScale+.1*Math.abs(shake),.11);
      machine.rotation.set(0,-.21,.094*shake);
    }
    glitter.forEach((o,i)=>{
      const phase=machine?entry:burst;
      const a=TAU*(i+.08)/glitter.length;
      const focus=machine?(ticketOnly?0:1.16):0;
      const reach=machine?1.51:1.96;
      o.visible=phase>0;
      o.scale.setScalar(phase*(.8+.28*Math.sin(7*t+i*4)));
      o.position.set(focus+reach*.82*Math.cos(a),1.92+reach*Math.sin(a),1);
      o.rotation.z=t*2+i;
    });
    camera.fov=33;
    camera.position.set(0,2.71,8.33);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    // Never crop the longest lance on a narrow phone.
    if(!ticketOnly)frameHero(camera,rig.fx.tip,aim,2.22);
    const wide=(ticketOnly?1.87:2.34+.59*entry)/camera.aspect;
    camera.translateZ(Math.max(0,wide/Math.tan(camera.fov*PI/360)+.7-camera.position.distanceTo(aim)));
    return entry>0?'machine':'kaiser';
  };
}

export function RewardStage3D(props:Props) {
  const {robot,stars,weaponLevel,time,reduced,ticketOnly,visual}=props;
  const {host,canvas,id,recovery}=useSurface('reward-canvas',robot,stars);
  useLayoutEffect(()=>{
    const surface=canvas.current!;
    surface.dataset.weaponLevel=String(weaponLevel);
    surface.dataset.rewardOrbs=String(ticketOnly?0:2+visual.tier);
    return mount(surface,recovery,stage=>{
      const draw=rewardScene(stage,props,surface.dataset.sharedWebgl===undefined);
      return (_,dt)=>{
        const age=time.current;
        const name=draw(age,dt);
        if(surface.dataset.rewardModel!==name) {
          surface.dataset.rewardModel=name;
          surface.setAttribute('aria-label',name==='machine'?'きんの ガチャ':'ひかる カイザー');
        }
        const phase=age<cue.chest?'fly':age<cue.weapon?'chest':'weapon';
        if(surface.dataset.absorption!==phase)surface.dataset.absorption=phase;
      };
    },'home',reduced);
  },[id,stars,weaponLevel,time,recovery,reduced,ticketOnly,visual.issued,visual.tier]);
  return <div ref={host} style={{display:'contents'}}/>;
}
