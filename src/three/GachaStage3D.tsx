import { useLayoutEffect, useRef } from 'react';
import * as T from 'three';
import { mount, useSurface } from './Stage3D';
import { disposeTree } from './geometry';
import { makeGachaMachine } from './GachaMachine';
import { makeGachaParts } from './GachaParts';
import type { GachaHandle, GachaStageProps } from './GachaContracts';
import { P } from './Robot3D';
import { shortParts } from '../ui/labels';

const smooth=(x:number)=>T.MathUtils.smoothstep(x,0,1);
const mix=T.MathUtils.lerp;

/** No second drawing surface. The parent controls timing, inventory, and the
 * SVG fallback; this view only interpolates already accepted UI transitions. */
export function GachaStage3D(props:GachaStageProps) {
  const {robot,stars,frame:{reduced}}=props;
  const {host,canvas,recovery}=useSurface('gacha-canvas',robot,stars);
  const live=useRef(props);
  const epoch=useRef(0);
  useLayoutEffect(()=>{
    const before=live.current.frame, after=props.frame;
    if(before.phase!==after.phase || before.index!==after.index) epoch.current=performance.now()/1000;
    live.current=props;
  });
  useLayoutEffect(()=>{
    const surface=canvas.current!;
    if(surface.parentNode!==host.current) host.current?.appendChild(surface);
    const camera=new T.OrthographicCamera(-3,3,4,-4,.1,80);
    let lastHit:GachaHandle|undefined;
    const hitPoint=new T.Vector3();
    const spin=new T.Quaternion();
    const upright=new T.Euler();
    let parts:ReturnType<typeof makeGachaParts>|undefined;
    let activeDrop='', prepared=false;
    live.current.onMode('loading');
    return mount(surface,recovery,({scene})=>{
      const machine=makeGachaMachine(scene);
      // Restore a soft studio fill on the shaded side; no environment maps,
      // shadow passes, or post-processing allocations on this direct stage.
      const fill=new T.DirectionalLight(0xd0eeff,.68);
      fill.position.set(5,3,7);
      scene.add(fill);
      epoch.current=performance.now()/1000;
      return (time,dt)=>{
        const {frame,robot,stars,fittedStars,weaponLevel,fittedWeaponLevel,onHandle}=live.current;
        const {phase,index,drop}=frame;
        const age=Math.max(0,time-epoch.current);
        const key=index+':'+drop.key;
        if(!parts || activeDrop!==key) {
          if(parts) {
            disposeTree(parts.robot.root);
            disposeTree(parts.item);
          }
          parts=makeGachaParts(robot,stars,drop,fittedStars,weaponLevel,fittedWeaponLevel);
          parts.robot.root.name='robot'; // Stage3D reports this active loadout.
          scene.add(parts.robot.root,parts.item);
          // No PMREM on this surface: pure metals otherwise render black.
          for(const root of [parts.robot.root,parts.item]) root.traverse(obj=>{
            if(!(obj instanceof T.Mesh)) return;
            if(obj.material.transparent) obj.renderOrder=11;
            if(obj.material instanceof T.MeshStandardMaterial) {
              obj.material.metalness=Math.min(.47,obj.material.metalness);
            }
          });
          activeDrop=key;
          prepared=false;
          surface.dataset.gachaItem=drop.key;
          surface.dataset.gachaTier=drop.rarity;
          surface.dataset.gachaStars=String(drop.stars);
        }
        const w=surface.clientWidth, h=surface.clientHeight;
        const aspect=w/h;
        const height=Math.max(7.89,5.29/aspect), width=height*aspect;
        const {first,roll,reveal,equip,position,orientation,size}=machine.draw(frame,age,time,dt,width);
        const clock=reduced?0:time;
        const close=index?1:smooth((roll-.43)/.57);
        // Keep the hit centre stationary during both partial and automatic turns.
        const eye=1-close;
        // The cabinet's feet span 6.1 units. Fit them and the top cap
        // before the push-in, while retaining the larger reveal composition.
        const zoom=reduced||index?0:.035*Math.sin(Math.PI*roll);
        const viewHeight=mix(height,Math.max(8.54,6.6/aspect),eye)*(1-zoom);
        camera.left=-(camera.right=viewHeight*aspect/2);
        camera.bottom=-(camera.top=viewHeight/2);
        camera.position.set(-2.15*eye,3.19+3.06*eye,18);
        camera.lookAt(0,3.19-zoom*1.5,0);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        if(first) {
          machine.knob.localToWorld(hitPoint.set(0,0,.279)).project(camera);
          const x=.5+.5*hitPoint.x, y=.5-.5*hitPoint.y, r=.932*h/viewHeight;
          if(!lastHit || Math.abs(lastHit.x-x)+Math.abs(lastHit.y-y)>.0001 || Math.abs(lastHit.r-r)>.1) {
            lastHit={x,y,r};
            onHandle(lastHit);
          }
        }
        const {item,robot:rig}=parts;
        const snapped=equip>=.61/.85;
        const beside=smooth((reveal-.676)/.324);
        const landscape=smooth((width-5.29)/4.26);
        parts.reveal(snapped);
        rig.root.visible=beside>0;
        item.visible=!first&&!snapped;
        if(!first) {
          const lift=smooth(reveal/.875);
          const approach=smooth((equip-.082)/.635);
          const shown=mix(drop.category==='weapon'?4.18:3.51,4.19,landscape);
          // Inside the sealed capsule, the actual earned part is already
          // visible. The opening halves peel away while that same mesh rises.
          item.position.copy(position);
          item.position.y+=.081*size*(1-lift)+.312*Math.sin(Math.PI*lift);
          item.position.z+=.48*lift;
          item.scale.setScalar(mix(.658*size,shown,lift));
          spin.setFromEuler(upright.set(-.063*lift,reduced?Math.PI:
            Math.PI+.244*Math.sin(clock*1.59)*lift+Math.PI*2*lift,0));
          item.quaternion.copy(orientation).multiply(spin);
          if(beside>0) {
            // The robot waits to the right, one step below on narrow screens.
            // Keep the acquired piece full-sized until the player chooses it.
            const arrive=smooth((equip-.164)/.633);
            const robotScale=mix(mix(.502,.887,landscape)*beside,Math.min(1.36,(width-.27)/4.31),arrive);
            const angle=drop.category==='wing'?Math.PI*.566*smooth(equip/.46)*(1-smooth((equip-.72)/.28)):0;
            const x=mix(1.31,2.29,landscape)*(1-arrive);
            const y=mix(mix(1.21,3.15,landscape),3.19,arrive);
            rig.root.position.set(x,y-1.91*robotScale,7.09);
            rig.root.rotation.y=Math.PI+mix(-.358,.209,arrive)+angle;
            rig.root.scale.setScalar(robotScale);
            const pose=snapped && !reduced && phase==='equipping'?P.victory:P.idle;
            rig.update(clock,prepared?(reduced?0:dt):1,pose,.18,25);
            prepared=true;
            parts.openSocket(equip>.268);
            if(!snapped && approach>0) {
              const dock=parts.fit();
              item.position.lerp(dock.position,approach);
              item.position.y+=.672*Math.sin(Math.PI*approach);
              item.position.z+=1.086*Math.sin(Math.PI*approach);
              item.quaternion.slerp(dock.quaternion,approach);
              item.scale.lerp(dock.scale,approach);
            }
          }
        }
        if(surface.dataset.gachaPhase!==phase) {
          surface.dataset.gachaPhase=phase;
          surface.setAttribute('aria-label',first?'メカガチャの きかい':reveal===1?shortParts[drop.category][drop.index]:'メカカプセル');
        }
        const status=machine.heap.sleeping?'sleep':'moving';
        if(surface.dataset.gachaHeap!==status) surface.dataset.gachaHeap=status;
      };
    },'gacha',reduced,undefined,{camera,onFallback:()=>{
      if(surface.parentNode===host.current) surface.remove();
      live.current.onMode('fallback');
    },onReady:()=>live.current.onMode('3d')});
  },[recovery,reduced]);
  return <div ref={host} data-gacha-stage=""/>;
}
