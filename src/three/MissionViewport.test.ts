// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Camera, Scene, WebGLRenderer } from 'three';
import { missionRects, missionViewport } from './MissionViewport';

describe('v9.3 two views in the shared canvas', () => {
  const rect=(x:number,y:number,w:number,h:number)=>new DOMRect(x,y,w,h);

  it('uses a bottom-left GPU origin with stable CSS alignment in portrait', () => {
    const result=missionRects(rect(14,58,347,64),rect(193,203,168,148));
    expect(result).toEqual({
      left:-179,top:-145,width:347,height:293,
      header:{x:0,y:229,width:347,height:64},
      art:{x:179,y:0,width:168,height:148},
    });
    expect(missionRects(rect(14,-42,347,64),rect(193,103,168,148))).toEqual(result);
  });

  it('accepts side-by-side and fractional layouts without clipping the bounds', () => {
    const result=missionRects(rect(70.2,92.5,173.5,115),rect(297.5,73.2,384.4,196.5));
    expect(result.width).toBe(612);
    expect(result.height).toBe(197);
    expect(result.art.x+result.art.width).toBeLessThanOrEqual(result.width);
    expect(result.header.y+result.header.height).toBeLessThanOrEqual(result.height);
    expect(result.art.x).toBeGreaterThan(result.header.x+result.header.width);
  });

  it('positions the shared sheet in screen coordinates without widening either panel', () => {
    const canvas=document.createElement('canvas');
    const art=document.createElement('div');
    const header=document.createElement('div');
    const pair=document.createElement('div');
    pair.dataset.sampleWorkspace='';
    pair.append(art);
    let offset=0;
    vi.spyOn(art,'getBoundingClientRect').mockImplementation(()=>rect(42,195-offset,170,148));
    vi.spyOn(header,'getBoundingClientRect').mockImplementation(()=>rect(80,55-offset,560,64));
    const split=missionViewport(canvas,art,()=>header);
    expect(split.measure()).toBe(true);
    expect(canvas.style.position).toBe('fixed');
    expect(canvas.style.left).toBe('42px');
    expect(canvas.style.top).toBe('55px');
    expect(canvas.style.width).toBe('598px');
    offset=20;
    expect(split.measure()).toBe(false);
    expect(canvas.style.top).toBe('35px');
    split.dispose();
    expect(canvas.style.position).toBe('');
  });

  it('clears the gutter, draws exactly twice and restores the full viewport', () => {
    const canvas=document.createElement('canvas');
    const art=document.createElement('div');
    const header=document.createElement('div');
    vi.spyOn(art,'getBoundingClientRect').mockReturnValue(rect(193,203,168,148));
    vi.spyOn(header,'getBoundingClientRect').mockReturnValue(rect(14,58,347,64));
    const split=missionViewport(canvas,art,()=>header);
    expect(split.measure()).toBe(true);
    expect(split.measure()).toBe(false);
    expect(canvas.style.width).toBe('347px');
    const renderer={
      clear:vi.fn(), render:vi.fn(), setViewport:vi.fn(), setScissor:vi.fn(), setScissorTest:vi.fn(),
    };
    split.render(renderer as unknown as WebGLRenderer,{} as Scene,{} as Camera,{} as Scene,{} as Camera);
    expect(renderer.clear).toHaveBeenCalledTimes(1);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    expect(renderer.setScissor.mock.calls).toEqual([[0,229,347,64],[179,0,168,148]]);
    expect(renderer.setScissorTest.mock.calls).toEqual([[false],[true],[false]]);
    expect(renderer.setViewport).toHaveBeenLastCalledWith(0,0,347,293);
    split.dispose();
    expect(canvas.style.width).toBe('');
  });
});
