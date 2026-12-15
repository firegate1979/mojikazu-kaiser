import { expect, it } from 'vitest';
import { createSynth } from './instruments';
import { playEffect, recipes } from './sfx';

// Inspect the actual source scheduling, rather than replacing the recipes with
// spies. browser-tests/effects.spec.ts covers rendering the samples in Chromium.
function rig() {
  const starts:number[]=[], stops:number[]=[], peaks:number[]=[];
  const param=()=>({
    value:0, setValueAtTime() {}, exponentialRampToValueAtTime() {},
    linearRampToValueAtTime(level:number) { peaks.push(level); },
  });
  const node=()=>({
    connect:(destination:unknown)=>destination,
    frequency:param(), detune:param(), gain:param(), Q:param(),
    start(time:number) { starts.push(time); },
    stop(time:number) { stops.push(time); },
  });
  const synth=createSynth({
    sampleRate:8000,
    createBuffer:(_:number,n:number)=>({getChannelData:()=>new Float32Array(n)}),
    createGain:node, createBiquadFilter:node, createOscillator:node, createBufferSource:node,
  } as unknown as AudioContext);
  const SX={reg:new Set<AudioScheduledSourceNode>()};
  const fx=recipes(synth,{SX,sfx:synth.G(),revIn:synth.G()});
  return {fx,SX,starts,stops,peaks};
}

it('ガチャ7音はSEの停止対象に登録し、短い音源だけで作る',()=>{
  for(const key of ['gachaCoin','gachaRatchet','gachaGear','gachaCollision','gachaDrop','gachaOpen','gachaDock'] as const) {
    const {fx,starts,stops,SX,peaks}=rig();
    for(const power of [0,-1,NaN,Infinity]) playEffect(fx,0,key,{power});
    expect(starts).toHaveLength(0);
    playEffect(fx,0,key,{power:1});
    expect(starts.length).toBeGreaterThan(0);
    expect(stops).toHaveLength(starts.length);
    expect(SX.reg.size).toBe(starts.length);
    expect(Math.max(...stops)).toBeLessThan(.56);
    expect(Math.max(...peaks)).toBeLessThan(.2);
    if(key==='gachaCoin') expect([...new Set(starts)]).toEqual([0,.145]);
    if(key==='gachaDrop') expect(Math.max(...starts)).toBeGreaterThan(.36);
  }
});

it('球同士の接触はグラフごとに80ms間引き、クリック音を遮らない',()=>{
  const a=rig(),b=rig();
  playEffect(a.fx,0,'gachaCollision',{power:.5});
  const size=a.starts.length;
  for(const t of [0,.005,.044,.079]) playEffect(a.fx,t,'gachaCollision');
  expect(a.starts).toHaveLength(size);
  playEffect(b.fx,0,'gachaCollision',{power:100});
  expect(b.starts).toHaveLength(size);
  expect(Math.max(...b.peaks)).toBeCloseTo(2*Math.max(...a.peaks));
  playEffect(a.fx,.08,'gachaCollision');
  expect(a.starts).toHaveLength(size*2);
  playEffect(a.fx,.081,'gachaRatchet');
  expect(a.starts).toContain(.081);
});

it('90度の噛み合わせは30度のクリックより強く、遅れて爪が返る',()=>{
  const light=rig(), heavy=rig();
  playEffect(light.fx,0,'gachaRatchet');
  playEffect(heavy.fx,0,'gachaGear');
  expect(Math.max(...light.starts)).toBe(0);
  expect(Math.max(...heavy.starts)).toBeGreaterThan(.02);
  expect(Math.max(...heavy.peaks)).toBeGreaterThan(Math.max(...light.peaks));
});
