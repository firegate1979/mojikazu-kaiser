import { expect, test } from 'vitest';
import { Group, InstancedMesh, Mesh, Raycaster, Vector3 } from 'three';
import { newBoard, type Branch } from '../../game/sugoroku';
import { disposeTree } from '../geometry';
import { oceanCamera } from '../RailOceanCamera';
import type { RailMotion } from '../RailScene';
import { dino, railScenes } from './index';
import { boardRail, cutaway } from './RailMap';

const line=boardRail(dino,3), up=new Vector3(0,1,0);
const frame=(along:number,branch:Branch|null=null,options:Partial<RailMotion>={}):RailMotion=>({
  along, branch, position:line.point(along,branch), moving:true, reduced:false, question:false, ...options,
});

test('恐竜の森：旧配列は五景のまま。親子が台車の進度に合わせて歩き、脚は線路外',()=>{
  expect(railScenes).toHaveLength(5);
  expect(railScenes).not.toContain(dino);
  const root=new Group();
  try {
    const tick=dino.scenery(root);
    const find=(id:string)=>root.getObjectByName(id)!;
    const lane=Array.from({length:53},(_,i)=>line.point(i/4));
    const family=['parent','calf'].map(id=>{
      const group=find('sauropod-'+id);
      const feet=group.children.filter(o=>o.name==='foot-'+id);
      expect(feet).toHaveLength(4);
      return {group,feet,start:group.position.x,neck:find('neck-'+id).rotation.y};
    });
    expect(family[0].group.scale.x).toBeGreaterThan(family[1].group.scale.x);
    let gap=Infinity;
    for(let n=0;n<=13;n+=.25) {
      tick(1.3,frame(n));
      root.updateMatrixWorld(true);
      for(const {feet} of family) for(const foot of feet) {
        const sole=foot.localToWorld(new Vector3(0,-1.13,0));
        for(const p of lane) gap=Math.min(gap,Math.hypot(sole.x-p.x,sole.z-p.z));
      }
      if(n===2) {
        for(const {group,feet,start} of family) {
          expect(group.position.x).toBeGreaterThan(start);
          expect(feet.some(f=>f.position.y>1.16)).toBe(true);
        }
        expect(find('dino-wheel-leaves').visible).toBe(true);
      }
      if(n===6) expect(find('neck-parent').rotation.y).not.toBe(family[0].neck);
    }
    expect(gap).toBeGreaterThan(2.25);
    // Do not send the animals backwards on the return leg of the S.
    const end=family.map(a=>a.group.position.x);
    tick(3.7,frame(32,'reward'));
    expect(family.map(a=>a.group.position.x)).toEqual(end);
    const reduced=(time:number)=>{
      tick(time,frame(5,null,{reduced:true}));
      root.updateMatrixWorld(true);
      return [...find('head-parent').matrixWorld.elements,...find('head-calf').matrixWorld.elements,
        ...(find('dino-spray') as InstancedMesh).instanceMatrix.array];
    };
    expect(reduced(.73)).toEqual(reduced(5.49));
    expect(find('dino-wheel-leaves').visible).toBe(false);
  } finally { disposeTree(root); }
});

test('外は揺れる卵、内は滝の裏。実際の滝と遺跡の門を通り、停車時は両者の姿を遮らない',()=>{
  const root=new Group(), roof=new Group(), ray=new Raycaster();
  try {
    const tick=dino.scenery(root,roof);
    const seal=root.getObjectByName('dino-waking-egg')!;
    const veil=root.getObjectByName('dino-waterfall-pass') as Mesh;
    const alpha=()=>[veil.material].flat()[0].opacity;
    tick(0,frame(14,'reward'));
    const y=seal.position.y;
    tick(.42,frame(14,'reward'));
    expect(seal.position.y).toBeGreaterThan(y);
    expect(alpha()).toBe(1);
    tick(.42,frame(14,'thrill'));
    expect(seal.position.y).toBe(y);
    expect(alpha()).toBe(1);
    tick(.42,frame(14,'thrill',{moving:false,question:true}));
    expect(alpha()).toBeLessThan(.12);
    const eyes=[false,true].map(wide=>{
      const {camera,frame}=oceanCamera();
      frame([line.point(15)],360,268,wide,true,0);
      return camera.getWorldDirection(new Vector3()).negate();
    });
    roof.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    ray.set(line.point(14.5,'thrill'),up);
    expect(ray.intersectObject(veil).length).toBeGreaterThan(0);
    ray.set(line.point(14.5,'reward'),up);
    expect(ray.intersectObject(veil)).toHaveLength(0);
    ray.set(dino.route.point(14.2),up);
    expect(ray.intersectObject(roof,true).length).toBeGreaterThan(0);
    for(const lane of ['thrill','reward'] as const) for(let n=0;n<=43;n++) {
      // The two paths coincide before and after the fork.
      if(lane==='reward' && (n<13||n>16)) continue;
      const visible=!cutaway({...newBoard(3),pos:n,phase:'question'},false);
      tick(0,frame(n,lane,{question:true,moving:false}));
      root.updateMatrixWorld(true);
      const figures=[line.point(n,lane),line.enemy(n,lane)];
      if(n>=38) figures.push(line.pose(n,lane,2.268).front);
      for(const target of figures) for(const eye of eyes) {
        ray.set(target.clone().addScaledVector(up,.89),eye);
        const hits=ray.intersectObject(root,true);
        if(visible) hits.push(...ray.intersectObject(roof,true));
        const blocked=hits.find(({object:o})=>o.visible && (o!==veil||alpha()>.12));
        if(blocked) throw Error(lane+' '+n+' '+blocked.object.name);
      }
    }
  } finally { disposeTree(root); disposeTree(roof); }
},30000);

test('有限の頂点と反復描画。シーン破棄時に親子の共有資源と全インスタンスを一度だけ回収',()=>{
  const root=new Group(), roof=new Group();
  root.add(roof);
  const tick=dino.scenery(root,roof);
  tick(.48,frame(3.35));
  tick(.97,frame(14.72,'thrill'));
  const assets=new Set<{dispose():void}>();
  let meshes=0,triangles=0,trees=0;
  root.traverse(m=>{
    if(!(m instanceof Mesh)) return;
    meshes++;
    const geometry=m.geometry;
    const instanced=m instanceof InstancedMesh;
    triangles+=(geometry.index?.count??geometry.attributes.position.count)/3*(instanced?m.count:1);
    if(!geometry.attributes.position.array.every(Number.isFinite)) throw Error('position: '+m.name);
    assets.add(geometry);
    for(const mat of [m.material].flat()) assets.add(mat);
    if(instanced) {
      if(m.name==='dino-tree-ferns') trees=m.count;
      if(!m.instanceMatrix.array.every(Number.isFinite)) throw Error('matrix: '+m.name);
      assets.add(m);
    }
  });
  expect(trees).toBeGreaterThan(30);
  expect(meshes).toBeLessThan(40);
  expect(triangles).toBeLessThan(58000);
  let disposed=0;
  for(const asset of assets) {
    const old=asset.dispose.bind(asset);
    asset.dispose=()=>{disposed++;old();};
  }
  disposeTree(root);
  expect(disposed).toBe(assets.size);
});
