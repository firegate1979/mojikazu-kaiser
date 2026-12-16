import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Save } from '../src/game/save';
import { boardReducer } from '../src/game/sugoroku';
import { empty, enter, home, prepare, questionSlot, screen, seek } from './tier1';

export const gate = (page:Page) => screen(page,'journey-gate');
export const shared = 'canvas[data-shared-webgl]';
const die = (field:Locator) => field.getByLabel('さいころを ふる');

// Every checkpoint is obtained from the real board reducer. No query string,
// developer switch, forged pos/roll fields or challenge callbacks.
export function completeBoard(save:Save):Save {
  const last=seek(save.sugoroku!,'final-charge');
  const board=boardReducer(last.board,{type:'solve',slotId:'final-charge',index:last.board.solved});
  expect(board.phase).toBe('complete');
  return {...save,sugoroku:{...last,board}};
}

export async function boot(page:Page, save:Save, cpu:boolean, riku=empty('riku')) {
  // Count successful context allocations, including detached canvases.
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    const seen=new Set<WebGL2RenderingContext>();
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]) {
      const value=Reflect.apply(get,this,[kind,...args]);
      if(value&&kind==='webgl2')seen.add(value);
      return value;
    } as typeof get;
    Object.defineProperty(window,'__contexts94',{get:()=>seen.size});
  });
  const errors=await prepare(page,save,cpu,riku);
  await expect(home(page).locator('.stage-picker,.sg-tabs')).toHaveCount(0);
  return errors;
}
export async function gpu(page:Page,cpu:boolean) {
  expect(await page.evaluate(()=>Reflect.get(window,'__contexts94'))).toBe(cpu?0:1);
  if(!cpu) {
    const surface=page.locator(shared);
    await expect(surface).toHaveCount(1);
    await expect(surface).toHaveAttribute('data-renderer',/^(webgl|bloom)$/);
    expect(await surface.evaluate((canvas:HTMLCanvasElement)=>{
      const gl=canvas.getContext('webgl2');
      return !!gl && !gl.isContextLost() && gl.drawingBufferWidth>0 && gl.drawingBufferHeight>0;
    })).toBe(true);
  }
}
export async function shot(page:Page,label:string,version='v94') {
  if(process.env.MK_SHOTS) await page.screenshot({
    path:process.env.MK_SHOTS+'/'+test.info().project.name+'-'+version+'-'+label+'.png',scale:'css',
  });
}
export async function reload(page:Page) {
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
}
export async function ready(field:Locator,slot:string) {
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot',slot,{timeout:35000});
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready',{timeout:20000});
}
export async function claim(field:Locator) {
  const page=field.page();
  await expect(field).toHaveAttribute('data-phase','complete',{timeout:35000});
  await expect(field.locator('.sg-goal')).toBeInViewport({ratio:.95});
  // A second activation in the same turn must not pay twice.
  const skipped=await field.locator('.sg-goal').evaluateHandle(node=>{
    let seen=false;
    const observer=new MutationObserver(()=>{
      const control=document.querySelector<HTMLElement>('[data-screen=theater] [aria-label="スキップ"]');
      if(control){
        seen=true; observer.disconnect();
        (control.querySelector('input')??control).click();
      }
    });
    observer.observe(document.body,{subtree:true,childList:true});
    const button=node.querySelector('input')??node as HTMLElement;
    button.click(); button.click();
    return ()=>{observer.disconnect();return seen;};
  });
  const pilot=screen(page,'pilot');
  await expect(pilot).toBeVisible({timeout:30000});
  expect(await skipped.evaluate(read=>read())).toBe(true);
  return pilot;
}
export async function receipt(page:Page) {
  const tray=screen(page,'capsule');
  // No input between battle completion and the first visible prize.
  await expect(tray).toHaveAttribute('data-automatic','true',{timeout:30000});
  await expect(tray).toHaveAttribute('data-total','1');
  await expect(tray).toHaveAttribute('data-index','0');
  await expect(tray).toHaveAttribute('data-phase',/^(reveal|equipped)$/,{timeout:30000});
  await expect(tray.locator('.gacha-next')).toBeInViewport({ratio:.95});
  await expect(gate(page)).toHaveCount(0);
  return tray;
}

export async function rollSix(field:Locator,start:number,until:'branch'|'question') {
  const plate=field.locator('[data-rail-plates]');
  await expect(plate.locator('[data-rail-number] text')).toHaveText(Array.from({length:38},(_,i)=>String(i+1)));
  const movement=await field.evaluateHandle((root,start)=>{
    const layer=root.querySelector('[data-rail-plates]')!;
    const signs=[...layer.querySelectorAll('[data-rail-number] text')];
    const reached=new Set<number>();
    let changes=0;
    const observer=new MutationObserver(()=>{
      if(root.getAttribute('data-phase')!=='moving')return;
      if(!layer.isConnected || !signs.every((node,i)=>node.isConnected && node.textContent===String(i+1)))changes++;
      const step=Number(root.querySelector('[data-step-reached]')?.getAttribute('data-step-pos'));
      const train=Number(root.querySelector('canvas[data-rail-at],[data-train]')?.getAttribute('data-rail-at'));
      if(step>start && train===step) reached.add(step);
    });
    observer.observe(root,{attributes:true,subtree:true,childList:true,characterData:true});
    return ()=>{observer.disconnect();return {changes,reached:[...reached]};};
  },start);
  await expect(die(field)).toBeInViewport({ratio:.95});
  await die(field).evaluate(node=>{
    const old=Math.random;
    try {Math.random=()=>.99; (node.querySelector('input')??node as HTMLElement).click();}
    finally {Math.random=old;}
  });
  await expect(field).toHaveAttribute('data-phase',until,{timeout:35000});
  expect(await movement.evaluate(read=>read())).toEqual({changes:0,reached:Array.from({length:6},(_,i)=>start+i+1)});
  await expect(field).toHaveAttribute('data-pos',String(start+6));
}
