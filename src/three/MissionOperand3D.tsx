import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { Box3, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { visualKey, type Robot } from '../game/parts';
import { spawn } from '../game/enemyAI';
import { kaijuFor } from '../game/kaiju';
import { Robot3D, P } from './Robot3D';
import { Kaiju3D } from './Kaiju3D';
import { disposeTree } from './geometry';
import { software3D } from './Software3D';

type Actors = { robot:Robot; stars:number; weaponLevel:number; variant:number };
export const MissionActors = createContext<Actors|null>(null);
type Model = { card:number } | Actors;

// Picture operands are not another stage. They must stay still so that
// comparing sizes or counting from Kaiser is fair. Rasterise the actual
// rig once at a repeatable pose without acquiring a second GL context.
// Cache only the finished pixels, never the meshes or a profile's save.
const poses = new Map<string,string>();
let sheet:HTMLCanvasElement|undefined;
function pose(key:string, model:Model) {
  const hit=poses.get(key);
  if(hit) return hit;
  const canvas=sheet??=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx) return '';
  const scene=new Scene();
  try {
    if ('card' in model) {
      const k=Kaiju3D(kaijuFor(model.card)), e=spawn(model.card);
      scene.add(k.g);
      e.act='idle';
      k.update(0,1,e,new Vector3(.67,0,-1),true);
    } else {
      const actor=Robot3D(model.robot,model.stars,model.weaponLevel);
      scene.add(actor.root);
      actor.root.rotation.y=.33;
      actor.update(0,1,P.idle);
    }
    // Fit only the opaque geometry, not invisible FX rigs or helper bones.
    scene.updateMatrixWorld();
    const bounds=new Box3();
    scene.traverseVisible(node=>{
      if(!(node instanceof Mesh) || !node.material.visible || !node.material.depthWrite || node.material.opacity<.5) return;
      const g=node.geometry;
      if(!g.boundingBox) g.computeBoundingBox();
      if(g.boundingBox) bounds.union(g.boundingBox.clone().applyMatrix4(node.matrixWorld));
    });
    if(bounds.isEmpty()) return '';
    const centre=bounds.getCenter(new Vector3()), size=bounds.getSize(new Vector3());
    const camera=new PerspectiveCamera(15,1,.1,300);
    camera.position.copy(centre);
    camera.position.z-=size.z/2+Math.max(size.x,size.y)*3.85;
    camera.lookAt(centre);
    const paint=software3D(ctx);
    paint.resize(192,192);
    paint.render(scene,camera);
    const pixels=canvas.toDataURL();
    if(poses.size>=16) poses.delete(poses.keys().next().value!);
    poses.set(key,pixels);
    return pixels;
  } finally {
    disposeTree(scene);
  }
}

type Props = { model:'pilot'|'enemy'|number; at?:{x:number;y:number} };
export function MissionOperand3D({model,at}:Props) {
  const actors=useContext(MissionActors);
  const subject=model==='pilot'?actors:{card:model==='enemy'?actors?.variant??2:model};
  const key=!subject?'': 'card' in subject ? 'k'+subject.card :
    [visualKey(subject.robot),subject.stars,subject.weaponLevel].join(':');
  const [stamp,setStamp]=useState({key:'',pixels:''});
  useLayoutEffect(()=>{
    if (!subject) return;
    // Missing canvas support must leave the exercise operable.
    try { setStamp({key,pixels:pose(key,subject)}); }
    catch { setStamp({key,pixels:''}); }
  },[key]);
  const pixels=stamp.key===key?stamp.pixels:'';
  if(at) return pixels?<image data-model-operand={model} x={at.x-28} y={at.y-28} width="56" height="56" href={pixels}/>
    :<text className="maze-emoji" x={at.x} y={at.y+14} fontSize="38" textAnchor="middle">{model==='pilot'?'⚡':'🐾'}</text>;
  return pixels?<img data-model-operand={model} alt="" src={pixels} draggable={false}/>
    :<span aria-hidden="true">{model==='pilot'?'⚡':'🐾'}</span>;
}
