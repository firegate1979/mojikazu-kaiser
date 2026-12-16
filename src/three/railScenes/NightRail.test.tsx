import { renderToStaticMarkup } from 'react-dom/server';
import { Group, Line, Mesh, Raycaster, ShaderMaterial, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { newEventBoard } from '../../game/sugoroku';
import { worldOrder, worlds } from '../../game/worlds';
import { RailDiorama } from '../../ui/RailDiorama';
import { disposeTree } from '../geometry';
import { railPlane } from '../RailOceanCamera';
import { railSceneFor } from './index';
import { boardRail } from './RailMap';
import { installNight } from './NightRail';
import { nightPalette } from './NightPalette';

test('夜の11景：固有の灯り・負荷上限・静止・車両の見通し・GPU資源の回収',()=>{
  expect(new Set(worldOrder.map(id=>nightPalette[id].effect)).size).toBe(11);
  for(const id of worldOrder) {
    const spec=railSceneFor(id),world=new Group(),roof=new Group(),rail=boardRail(spec,3);
    world.add(roof);
    const scene=spec.scenery(world,roof);
    const tick=installNight(world,spec,id);
    const group=world.getObjectByName('night-'+nightPalette[id].effect)!;
    const lamps=group.getObjectByName('night-lanterns') as Mesh;
    const mat=lamps.material as ShaderMaterial;
    expect(mat.depthWrite).toBe(false);
    expect(mat.depthTest).toBe(true);
    const positions=lamps.geometry.getAttribute('position');
    expect(positions.count).toBeGreaterThanOrEqual(84*4);
    let count=0,disposed=0;
    group.traverse(node=>{
      if(!(node instanceof Mesh || node instanceof Line)) return;
      count++;
      for(const obj of [node.geometry,...[node.material].flat()]) {
        obj.addEventListener('dispose',()=>{disposed++;});
      }
    });
    expect(count).toBeLessThanOrEqual(4);
    try {
      const m={position:rail.point(14,'reward'),along:14,branch:'reward' as const,moving:false,reduced:true,question:false};
      scene(0,m); tick(12,m);
      expect(mat.uniforms.elapsed.value).toBe(0);
      const before=positions.array.slice();
      scene(0,m); tick(29,m);
      expect(positions.array.every((n,i)=>n===before[i]&&Number.isFinite(n))).toBe(true);
      m.reduced=false;
      scene(1.8,m); tick(1.8,m);
      expect(mat.uniforms.elapsed.value).toBe(1.8);
      if(['abyss','dino','skyrail','moon'].includes(id)) {
        expect(positions.array.some((n,i)=>n!==before[i]),id).toBe(true);
      }
      m.question=true;
      tick(8,m);
      expect(mat.uniforms.elapsed.value).toBe(0);
      // No opaque decoration in a line of sight to either train route.
      const ray=new Raycaster();
      group.updateWorldMatrix(true,true);
      for(const wide of [false,true]) {
        const {right,down}=railPlane(wide),eye=down.cross(right);
        for(const lane of ['reward','thrill'] as const) {
          for(let n=0;n<=43;n+=.5) {
            if(lane==='thrill' && (n<=13||n>=16)) continue;
            const p=rail.point(n,lane);
            ray.set(p.add(new Vector3(0,.86,0)),eye);
            const first=ray.intersectObject(group,true)[0];
            if(first) throw Error(id+' '+n+' '+first.object.name);
          }
        }
      }
    } finally { disposeTree(world); }
    expect(disposed).toBe(count*2);
  }
},30000);

test('WebGLなしでも夜の11個のモチーフは線路・列車・イベントの背面。昼は残らない',()=>{
  for(const worldId of worldOrder) {
    const props={state:newEventBoard(),worldId,theme:worlds[worldId].theme,color:0,eventBits:0,duration:180,reduced:true};
    const print=renderToStaticMarkup(<RailDiorama {...props} night/>);
    const at=print.indexOf('data-night-effect="'+nightPalette[worldId].effect+'"');
    expect(at).toBeGreaterThan(print.indexOf('data-layer="foundations"'));
    for(const layer of ['rails','train','event-pins']) expect(print.indexOf('data-layer="'+layer+'"')).toBeGreaterThan(at);
    expect(print).not.toContain('NaN');
    expect(renderToStaticMarkup(<RailDiorama {...props}/>)).not.toContain('data-night-effect');
  }
});
