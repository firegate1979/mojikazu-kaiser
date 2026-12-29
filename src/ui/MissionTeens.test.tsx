// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import { quantityLines } from '../audio/lines';
import { sound } from '../audio/sound';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Mission } from './Mission';

vi.mock('../audio/sound',()=>({sound:{effect:vi.fn(),say:vi.fn()}}));
const host=document.createElement('main');
let root:ReturnType<typeof createRoot>;
const solve=vi.fn();
function draw(value:number,level:1|2|3|4,voiceAllowed=true){
  act(()=>root.render(<Mission key={value+':'+level} question={{kind:'teens',value,
    options:level===4?[value-10,4,3]:[value,10,20],adaptiveLevel:level,smallStepV133:true,
    missingOnes:level===4?true:undefined,prompt:'',voice:''}}
    reduced={false} legacyGuidance voiceAllowed={voiceAllowed} onSolve={solve} onMiss={()=>{}}/>));
  act(()=>vi.advanceTimersByTime(1000));
}
const pick=(n:number)=>act(()=>host.querySelector<HTMLButtonElement>('[aria-label="'+n+'"]')!.click());

beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.useFakeTimers();
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('colors every filled addend core blue, including both rows',()=>{
  // The Playwright test verifies the computed colors in Chromium. Check that
  // the same declaration reaches all nine quantities in the rendered DOM.
  const css=readFileSync(join(process.cwd(),'src','journey.css'),'utf8');
  const blue=css.match(/^([^{}\n]+)\s*\{ --core:#30bbfa; /m)?.[1].trim();
  expect(blue).toBeTruthy();
  for(let n=11;n<=19;n++){
    draw(n,3);
    const cores=[...host.querySelectorAll('.ten-addend .filled')];
    expect(cores).toHaveLength(n-10);
    for(const core of cores)expect(core.closest('.core-row')!.matches(blue!)).toBe(true);
  }
});

it('confirms a one-digit answer with the recorded composition even in legacy guidance mode',()=>{
  draw(17,4);
  pick(4);
  expect(solve).not.toHaveBeenCalled();
  expect(sound.say).toHaveBeenCalledWith(quantityLines.group(17));
  expect(host.querySelector('[data-place-cards]')?.getAttribute('data-place-cards')).toBe('apart');
  pick(7);
  expect(solve).toHaveBeenCalledTimes(1);
  expect(sound.say).toHaveBeenCalledTimes(2);
});

it('opens the ten box briefly on a muted hint and shows two boxes for twenty',()=>{
  draw(13,1,false);
  act(()=>host.querySelector<HTMLButtonElement>('[data-teens-hint]')!.click());
  expect(host.querySelector('.ten-box[data-open]')).toBeTruthy();
  act(()=>vi.advanceTimersByTime(1500));
  expect(host.querySelector('.ten-box[data-open]')).toBeNull();
  expect(sound.say).not.toHaveBeenCalled();
  draw(20,4);
  expect(host.querySelectorAll('.ten-box')).toHaveLength(2);
});
