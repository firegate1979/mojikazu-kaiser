// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { boardReducer, diceLeg, newBoard, type BoardState } from '../game/sugoroku';
import { RailDiorama } from './RailDiorama';

it.each(['x','y'] as const)('SVG森 %s：分岐の印と番号を分離し、走行中は同じ番号を残す',axis=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div'),root=createRoot(el);
  const draw=(state:BoardState,dino=true)=>act(()=>root.render(
    <RailDiorama state={state} theme={1} dino={dino} duration={400} color={0} reduced
      forkAxis={axis} diceMarks={diceLeg(state,12)}/>
  ));
  const signs=()=>[...el.querySelectorAll('[data-rail-number] text')];
  const translated=(node:Element)=>node.getAttribute('transform')!.split(')')[0].slice(10).split(' ').map(Number);
  const at=(node:Element)=>translated(node.closest('[data-rail-number]')!).map((v,i)=>v+translated(node.parentElement!.parentElement!)[i]);
  try {
    const before={...newBoard(3),phase:'branch' as const,pos:12,batch:'switch' as const};
    draw(before,false);
    expect(el.querySelector('[data-dino-landmark]')).toBeNull();
    draw(before);
    for (const landmark of ['family','falls','nest','ruins']) expect(el.querySelector('[data-dino-landmark='+landmark+']')).toBeTruthy();
    const numbers=signs();
    expect(numbers.map(n=>n.textContent)).toEqual(Array.from({length:38},(_,i)=>String(i+1)));
    const flags=(side:string)=>translated(el.querySelector('[data-rail-flag='+side+']')!);
    const dim=axis==='x'?0:1;
    expect(flags('thrill')[dim]).toBeLessThan(flags('reward')[dim]);
    for(const [x,y] of numbers.map(at)) for(const [a,b] of [flags('thrill'),flags('reward')])
      expect(Math.hypot(x-a,y-b)).toBeGreaterThan(23.2);
    for(const branch of ['reward','thrill'] as const) {
      let state=boardReducer({...before,phase:'idle',branch},{type:'roll',value:6});
      draw(state);
      const coords=numbers.map(at);
      for(let n=12;n<18;n++){
        draw(state);
        expect(el.querySelector('svg')?.dataset.railBranch).toBe(branch);
        expect(signs().every((node,i)=>node===numbers[i])).toBe(true);
        expect(signs().map(at)).toEqual(coords);
        expect(Number(el.querySelector('[data-train]')?.getAttribute('data-rail-at'))).toBe(n);
        state=boardReducer(state,{type:'step',pos:n,turn:1});
      }
    }
  } finally {
    act(()=>root.unmount());
    vi.unstubAllGlobals();
  }
});
