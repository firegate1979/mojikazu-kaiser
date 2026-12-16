import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshPhongMaterial, Scene, Vector3 } from 'three';
import { partCatalog } from '../game/parts';
import type { GachaFrame } from './GachaContracts';
import { capsuleHeap, makeGachaMachine } from './GachaMachine';
import { disposeTree } from './geometry';

describe('メカガチャの球の動き',()=>{
  it('18球を固定刻みで攪拌し、排出・休止が決定的で詰まらない',()=>{
    const a=capsuleHeap(), b=capsuleHeap();
    expect(a.bodies).toHaveLength(18);
    expect(a.sleeping).toBeTruthy();
    const before=a.bodies.map(body=>body.p.toArray());
    let impulse=0;
    for(let i=0;i<105;i++) {
      const angle=2*Math.PI/105;
      impulse=Math.max(impulse,a.advance(1/90,angle));
      b.advance(1/90,angle);
    }
    expect(Math.max(...a.bodies.map((body,i)=>body.p.distanceTo(new Vector3(...before[i]))))).toBeGreaterThan(.10);
    expect(impulse).toBeGreaterThan(.4);
    expect(a.bodies.map(body=>body.p.toArray())).toEqual(b.bodies.map(body=>body.p.toArray()));
    const gate=new Vector3(0,4,-1.2);
    for(let i=0;i<5;i++) expect(a.removeAt(gate).gone).toBe(true);
    expect(a.bodies.filter(b=>!b.gone)).toHaveLength(13);
    for(let i=0;i<300;i++) a.advance(1/90,0);
    expect(a.sleeping).toBe(true);
    for(const body of a.bodies.filter(b=>!b.gone)) {
      expect(body.p.toArray().every(Number.isFinite)).toBe(true);
      expect(body.p.y).toBeGreaterThanOrEqual(3.98);
      expect(body.velocity.length()).toBe(0);
    }
  });
  it('機械・カプセルは共有シーン用のメッシュを作り、処分できる',()=>{
    const scene=new Scene(), wrapper=new Group();
    wrapper.add(scene);
    const created=makeGachaMachine(scene);
    expect(created.heap.bodies).toHaveLength(18);
    const geometries=new Set(), materials=new Set();
    scene.traverse(o=>{
      if(o instanceof Mesh){geometries.add(o.geometry); for(const m of [o.material].flat())materials.add(m);}
    });
    expect(geometries.size).toBeGreaterThan(15);
    expect(materials.size).toBeGreaterThan(10);
    disposeTree(scene);
    expect(wrapper.children).toHaveLength(0);
  });
});

it('確定済みの銀・金・虹は排出球そのものに反映し、次の銀へ光沢を持ち越さない',()=>{
  const scene=new Scene(), machine=makeGachaMachine(scene);
  const shell=scene.getObjectByName('gacha-prize-shell') as Mesh;
  const seal=scene.getObjectByName('gacha-prize-seal')!;
  const tiers=['silver','gold','rainbow','silver'] as const;
  const paints=tiers.map((tier,index)=>{
    const part=partCatalog.find(p=>p.rarity===tier)!;
    const frame:GachaFrame={
      phase:'unopened',rotation:2*Math.PI,index,total:4,remaining:4-index,reduced:true,
      drop:Object.freeze({...part,kind:'standard',stars:1,isNew:true,upgraded:false}),
    };
    machine.draw(frame,1,1,.016,6);
    expect(shell.userData.tier).toBe(tier);
    expect(seal.visible).toBe(tier!=='silver');
    const channels=new Set(shell.geometry.getAttribute('color').array);
    if(tier==='rainbow') expect(channels.size).toBeGreaterThan(32);
    else expect(channels.size).toBe(1);
    if (!(shell.material instanceof MeshPhongMaterial)) throw Error('missing curved shell material');
    return shell.material.color.getHex();
  });
  expect(new Set(paints).size).toBe(3);
  expect(paints[3]).toBe(paints[0]);
  expect(machine.heap.bodies.filter(b=>b.gone)).toHaveLength(4);
  disposeTree(scene);
});

it('そうび中の重複だけ、表示の星を見せてから磨いた機体へ移る',()=>{
  const scene=new Scene(), machine=makeGachaMachine(scene);
  const frame:GachaFrame={
    phase:'reveal',rotation:2*Math.PI,index:0,total:1,remaining:1,reduced:false,
    drop:Object.freeze({...partCatalog[0],kind:'standard',stars:3,isNew:false,upgraded:true}),
  };
  expect(machine.draw(frame,3,3,.016,6).equip).toBe(0);
  const shine={...frame,polish:true};
  expect(machine.draw(shine,.5,3,.016,6).equip).toBe(0);
  expect(machine.draw(shine,1.5,4,.016,6).equip).toBeGreaterThan(0);
  expect(machine.draw(shine,2,5,.016,6).equip).toBe(1);
  expect(machine.draw({...shine,reduced:true},2,5,.016,6).equip).toBe(0);
  disposeTree(scene);
});
