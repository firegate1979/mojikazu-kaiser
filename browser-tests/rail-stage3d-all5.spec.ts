import { test, expect } from '@playwright/test';
import { makeSugorokuRun, newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { newBoard, boardReducer, type Branch } from '../src/game/sugoroku';

import {legacyScene, resumeLegacy} from './legacy-rail';
const scene='[data-rail-stage="3d"]';
const canvas='canvas[data-shared-webgl]';

test('旧保存の全5景を切り替えても共有コンテキストは一つ、旧景の資源は解放される', async ({page})=>{
  const initial=legacyScene('ao',1);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({key,initial})=>{
    localStorage.setItem(key,JSON.stringify(initial));
    const original=HTMLCanvasElement.prototype.getContext;
    const contexts=new Set<WebGL2RenderingContext>();
    (window as unknown as {railContexts:WebGL2RenderingContext[]}).railContexts=[];
    HTMLCanvasElement.prototype.getContext=function(this: HTMLCanvasElement,type:string,...args:unknown[]){
      const c=Reflect.apply(original,this,[type,...args]);
      if(type==='webgl2'&&c&&!contexts.has(c as WebGL2RenderingContext)){
        contexts.add(c as WebGL2RenderingContext);
        (window as unknown as {railContexts:WebGL2RenderingContext[]}).railContexts.push(c as WebGL2RenderingContext);
      }
      return c;
    } as typeof original;
  },{key:saveKey,initial});
  await page.goto('/');
  await page.getByRole('button',{name:/はっしん！/}).press('Enter');
  const home=page.locator('.home-screen canvas.home-3d');
  await expect(home).toHaveAttribute('data-renderer',/^(webgl|bloom|cpu)$/,{timeout:20000});
  const gl=await home.getAttribute('data-renderer')!=='cpu';
  const original=gl ? await home.evaluateHandle(el=>el) : undefined;
  await page.getByRole('button',{name:/しゅつどう！/}).press('Enter');
  const board=page.locator('[data-screen=sugoroku]');
  await expect(board).toHaveAttribute('data-theme','1');
  const releases = original && await original.evaluateHandle(el=>{
    const results:string[]=[];
    const observer=new MutationObserver(rs=>{
      for(const r of rs) if(r.oldValue!==null)results.push(r.oldValue);
      const v=el.getAttribute('data-released');
      if(v!==null)results.push(v);
    });
    observer.observe(el,{attributes:true,attributeFilter:['data-released'],attributeOldValue:true});
    return results;
  });
  const names=new Set<string>();
  for(const [index,i] of [1,0,2,3,4,1].entries()) {
    if(index>0) await resumeLegacy(page,index%2 ? 'riku' : 'ao',i);
    await expect(board.locator('.sg-tabs')).toHaveCount(0);
    await expect(board).toHaveAttribute('data-theme',String(i));
    if(gl) {
      const stage=board.locator(scene);
      await expect(stage).toBeVisible({timeout:20000});
      await expect(stage.locator(canvas)).toHaveAttribute('data-rail-vehicle','train');
      await expect(stage.locator('[data-rail-mark="2"]')).toBeVisible();
      names.add((await stage.getAttribute('data-rail-scene'))!);
      await expect(page.locator(canvas)).toHaveCount(1);
      expect(await original!.evaluate(c=>c===document.querySelector('canvas[data-shared-webgl]'))).toBe(true);
    } else {
      await expect(board.locator('[data-rail-stage="fallback"] svg')).toBeVisible();
    }
    await expect(board.getByLabel('さいころを ふる')).toBeInViewport({ratio:.98});
  }
  if(gl) {
    expect(names.size).toBe(5);
    expect(await page.evaluate(()=> (window as unknown as {railContexts:unknown[]}).railContexts.length)).toBe(1);
    const snapshots=await releases!.jsonValue();
    expect(snapshots).toContain('0,0');
    expect(snapshots.filter(v=>v==='0,0').length).toBeGreaterThanOrEqual(5);
  }
  expect(errors).toEqual([]);
});

for(const theme of [0,1,2,3,4]) {
  test(`景色${theme}：分岐・再表示・実投影と同一盤面での変形`,async ({page}, info)=>{
    test.skip(!/chromium-390x844|chromium-844x320|webkit-390x844/.test(info.project.name),'代表サイズで分岐と実出題を確認');
    const initial={...newSave(),sound:false,reducedFx:true};
    const run={...makeSugorokuRun(initial,()=>.3,undefined,2),board:newBoard(1)};
    run.theme=theme;
    for(let i=0;i<40 && run.board.phase!=='branch';i++){
      const b=run.board;
      run.board=boardReducer(b,b.phase==='idle'?{type:'roll',value:1}:b.phase==='moving'?{type:'step'}:
        b.phase==='question'?{type:'solve',index:b.solved}:{type:'resume'});
    }
    expect(run.board.phase).toBe('branch');
    await page.addInitScript(({key, initial, run})=>localStorage.setItem(key,JSON.stringify({...initial,sugoroku:run})),{key:saveKey,initial,run});
    await page.goto('/');
    await page.getByRole('button',{name:/はっしん！/}).press('Enter');
    await page.getByRole('button',{name:/しゅつどう！/}).press('Enter');
    const board=page.locator('[data-screen=sugoroku]');
    await expect(board).toHaveAttribute('data-phase','branch');
    const original=page.viewportSize()!;
    for(const v of [original,original.width>original.height ? {width:375,height:560} : {width:844,height:320},original]){
      await page.setViewportSize(v);
      await expect.poll(()=>board.evaluate((el,wide)=>{
        const rank=(attr:string,name:Branch)=>{
          const all=[...el.querySelectorAll(`[data-${attr}="${name}"]`)];
          const node=all.flatMap(n=>Array.from(n.querySelectorAll('[data-badge-dot],circle,.tap')).slice(0,1))
            .find(n=>getComputedStyle(n).visibility==='visible');
          const r=node?.getBoundingClientRect();
          return !r||r.width<=0?NaN:wide ? r.y+r.height/2 : r.x+r.width/2;
        };
        const f=rank('rail-flag','reward')-rank('rail-flag','thrill');
        const b=rank('route-choice','reward')-rank('route-choice','thrill');
        return Math.abs(f)>2 && f*b>0;
      },v.width>v.height),{timeout:15000}).toBe(true);
    }
    await board.getByLabel('どきどきせん').click();
    await expect(board).toHaveAttribute('data-phase','idle');
    const screen=board.locator(scene);
    const has3d=await screen.isVisible();
    const held=has3d ? await screen.locator(canvas).elementHandle() : null;
    await board.getByLabel('さいころを ふる').evaluate(el=>{
      const rng=Math.random; Math.random=()=>.04;
      try{(el.querySelector('input')??el as HTMLElement).click();} finally {Math.random=rng;}
    });
    await expect(board).toHaveAttribute('data-phase','question',{timeout:15000});
    await expect(board).toHaveAttribute('data-pos','6');
    if(held){
      await expect(screen.locator(canvas)).toHaveAttribute('data-rail-vehicle','robot');
      expect(await page.evaluate(c=>c===document.querySelector('canvas[data-shared-webgl]'),held)).toBe(true);
    }
  });
}
