// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Group, Mesh, MeshBasicMaterial } from 'three';
import { expect, test, vi } from 'vitest';
import { BOARD_EVENTS, newEventBoard } from '../../game/sugoroku';
import { EventDock } from '../../ui/EventDock';
import { RailDiorama } from '../../ui/RailDiorama';
import { disposeTree } from '../geometry';
import { dino, railScenes } from './index';
import { buildRailEvents, toyAnchors } from './RailEvents';
import { boardRail } from './RailMap';
import { placePlates } from './RailPlates';

test('6景・両線・縦横で7個の立体玩具と駅番号を分離し、全ビット消灯後も台座を残す',()=>{
  for(const spec of [...railScenes,dino]) {
    const rail=boardRail(spec,3);
    const world=new Group(), train=new Group();
    world.add(train);
    const draw=buildRailEvents(world,train);
    try {
      for(const lane of ['reward','thrill'] as const) for(const wide of [true,false]) {
        const plates=placePlates(rail,3,lane,wide), anchors=toyAnchors(plates,wide);
        expect(anchors).toHaveLength(7);
        draw(plates,wide,0,undefined,false,true,0,false,anchors);
        const occupied=plates.slice(1,39).map(p=>[p.x+p.dx,p.y+p.dy]);
        for(const [i,tile] of BOARD_EVENTS.entries()) {
          const p=plates[tile.pos], a=anchors[i], x=p.x+a.dx, y=p.y+a.dy;
          const gap=Math.min(...occupied.map(([u,v])=>Math.hypot(u-x,v-y)));
          expect(gap).toBeGreaterThan(2.62);
          const clearance=Math.min(...plates.flatMap(t=>t.quarters).map(q=>
            Math.hypot(q.x-x,Math.max(0,y-q.y,q.y-.92-y))));
          expect(clearance).toBeGreaterThan(2.1);
          occupied.push([x,y]);
          const foot=world.getObjectByName('event-tie-'+tile.pos)!;
          expect(foot.position.distanceTo(rail.point(tile.pos,lane))).toBeLessThan(.001);
          const obj=world.getObjectByName('rail-event-'+tile.pos)!;
          expect(obj.position.distanceTo(a.center)).toBeLessThan(.001);
          const rim=obj.getObjectByName('enamel-rim') as Mesh;
          if(!(rim instanceof Mesh) || !(rim.material instanceof MeshBasicMaterial)) throw Error('missing 3D socket');
          draw(plates,wide,127,tile.pos,true,true,.5,false,anchors);
          expect(rim.material.color.r).toBeGreaterThan(1);
          if(tile.kind==='gate') {
            const arm=obj.getObjectByName('crossing-arm')!, cap=obj.getObjectByName('conductor-cap')!;
            const halfway=arm.rotation.z, top=cap.position.y;
            draw(plates,wide,127,34,false,true,1,false,anchors);
            expect(arm.rotation.z).toBeGreaterThan(halfway);
            expect(cap.position.y).toBeLessThan(top);
          }
          draw(plates,wide,127,undefined,true,true,1,true,anchors);
          expect(rim.material.color.r).toBeLessThan(.3);
          expect(obj.visible).toBe(true);
        }
        expect(train.getObjectByName('ride-star')?.visible).toBe(true);
        draw(plates,wide,127,29,false,true,.5,true,anchors);
        expect(train.children.some(c=>c.visible)).toBe(false);
      }
      world.traverse(node=>{
        if(node instanceof Mesh) expect([...node.geometry.attributes.position.array].every(Number.isFinite)).toBe(true);
      });
    } finally { disposeTree(world); }
  }
});

test('虹は文字なしの2択。それ以外は追加の操作なし。SVGの後退でも番号を描き直さない',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div'), root=createRoot(host);
  const choose=vi.fn();
  try {
    for(const tile of BOARD_EVENTS) {
      act(()=>root.render(<EventDock at={tile.pos} reduced onChoose={choose}/>));
      expect(host.textContent).toBe('');
      const buttons=host.querySelectorAll<HTMLButtonElement>('[data-lucky]');
      expect(buttons).toHaveLength(tile.pos===10?2:0);
      buttons.forEach(b=>b.click());
    }
    expect(choose.mock.calls).toEqual([['star'],['roll']]);
    const b=newEventBoard();
    const state={...b,pos:23,phase:'moving' as const,roll:1,remaining:2,
      events:{...b.events!,high:23,used:16,segment:'forced' as const,direction:-1 as const,distance:2}};
    function draw(pos:number) {
      act(()=>root.render(<RailDiorama state={{...state,pos,remaining:pos-21}} dino theme={1} color={0}
        duration={150} reduced landed eventBits={16} eventAt={23}/>));
    }
    draw(23);
    expect(host.querySelectorAll('[data-svg-event]')).toHaveLength(7);
    expect(host.querySelector('[data-train]')?.getAttribute('data-rail-at')).toBe('22.000');
    const numbers=()=>[...host.querySelectorAll('[data-rail-number] text')];
    const original=numbers();
    draw(22);
    expect(host.querySelector('[data-train]')?.getAttribute('data-rail-at')).toBe('21.000');
    expect(host.querySelectorAll('[data-rail-mark="23"][data-high-reached][data-event-used="true"]')).toHaveLength(1);
    expect(original).toHaveLength(38);
    expect(numbers().every((n,i)=>n===original[i] && n.textContent===String(i+1))).toBe(true);
  } finally {
    act(()=>root.unmount()); vi.unstubAllGlobals();
  }
});
