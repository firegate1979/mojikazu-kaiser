import { expect,test } from '@playwright/test';
import { boardReducer, currentBoardChallenge, type BoardAction } from '../src/game/sugoroku';
import { makeSugorokuRun, type Save } from '../src/game/save';
import { empty, prepare, run, screen } from './tier1';

// Exercise a real resumed patrol across the fork or the last six squares.
// No rail coordinates, redraws or stage components are mocked.
function saved(start:number,theme:number,reducedFx:boolean):Save {
  const save={...empty('ao'),reducedFx};
  const course=makeSugorokuRun(save,()=>.583);
  let b=course.board;
  for(let i=0;i<100 && (b.pos!==start || b.phase!=='idle');i++){
    if(b.v!==3) throw Error('v3 route required');
    const action:BoardAction=b.phase==='idle'?{type:'roll',value:Math.min(6,start-b.pos)}:
      b.phase==='moving'?{type:'step',turn:b.turn,pos:b.pos}:
      b.phase==='branch'?{type:'choose',branch:'thrill'}:
      {type:'solve',index:b.solved,slotId:currentBoardChallenge(b)?.slotId};
    b=boardReducer(b,action);
  }
  expect(b).toMatchObject({pos:start,phase:'idle'});
  return {...save,sugoroku:{...course,theme,board:b}};
}

for(const cpu of [false,true]) test(`v9.3 固定プレート ${cpu?'SVG':'WebGL'}：実走6マスで番号が消えず再配置されない`,async({page},info)=>{
  const start=cpu?37:12;
  const errors=await prepare(page,saved(start,cpu?4:1,cpu),cpu);
  await page.locator('.patrol').press('Enter');
  const board=screen(page,'sugoroku');
  await expect(board).toHaveAttribute('data-phase','idle');
  const stage=board.locator('[data-rail-stage="3d"],[data-rail-stage="fallback"]');
  await expect(stage).toBeVisible({timeout:22000});
  test.skip(!cpu && await stage.getAttribute('data-rail-stage')!=='3d','端末にWebGL2がない場合はSVG試験で検証');
  // Obtain a second live frame after the first shader setup; do not mistake
  // the temporary SVG visible during renderer negotiation for the tested board.
  if(!cpu) await expect(stage.locator('canvas[data-rail-at]')).toHaveAttribute('data-rail-fps',/\d+/,{timeout:22000});
  await expect(stage.locator('[data-rail-number] text')).toHaveText(Array.from({length:38},(_,i)=>String(i+1)));
  const check=await board.evaluateHandle((board,start)=>{
    const map=board.querySelector('.sg-map')!;
    const layer=map.querySelector('[data-rail-plates]')!;
    const signs=Array.from(layer.querySelectorAll('[data-rail-number] text'));
    const vehicle=map.querySelector('canvas[data-rail-at], [data-train]')!;
    const landed=new Set<number>(), failures=new Set<string>();
    let prior='', samples=0;
    const observer=new MutationObserver(()=>{
      if(board.getAttribute('data-phase')!=='moving')return;
      if(!layer.isConnected) {
        const to=map.querySelector('[data-rail-stage]')?.getAttribute('data-rail-stage');
        failures.add('map replaced: '+to);return;
      }
      if(!signs.every((node,i)=>node.isConnected&&node.textContent===String(i+1)))failures.add('remounted or renumbered');
      const at=Number(vehicle.getAttribute('data-rail-at'));
      if(at<=start || !Number.isFinite(at))return;
      samples++;
      const geometry=layer.getAttribute('transform') || layer.closest('svg')!.getAttribute('viewBox')!;
      if(prior && geometry!==prior) failures.add('camera moved');
      prior=geometry;
      const bounds=map.getBoundingClientRect();
      const current=layer.querySelector<SVGGElement>('[data-step-reached]');
      if(current && Number(current.dataset.stepPos)===at)landed.add(at);
      for(const node of signs.slice(start,start+6)) {
        const box=node.getBoundingClientRect();
        if(getComputedStyle(node).visibility!=='visible' || box.width<3 || box.height<6 ||
          box.left<bounds.left || box.right>bounds.right || box.top<bounds.top || box.bottom>bounds.bottom)
          failures.add('missing '+node.textContent);
      }
    });
    observer.observe(board,{subtree:true,childList:true,attributes:true,characterData:true});
    return ()=>{observer.disconnect();return {landed:[...landed],samples,failures:[...failures]};};
  },start);
  // Only the synchronous roll uses the deterministic six. Leave RAF/time live.
  await board.getByLabel('さいころを ふる').evaluate(button=>{
    const old=Math.random;
    try{ Math.random=()=>.99; (button.querySelector('input')??button as HTMLElement).click(); }
    finally{ Math.random=old; }
  });
  if(process.env.MK_SHOTS) {
    await expect(board.locator('.sg-dice[data-read="moving"]')).toBeVisible({timeout:30000});
    await page.screenshot({path:process.env.MK_SHOTS+'/'+info.project.name+'-'+(cpu?'svg':'gl')+'-plates.png',scale:'css'});
  }
  await expect(board).toHaveAttribute('data-phase','question',{timeout:35000});
  const observed=await check.evaluate(get=>get());
  expect(observed.failures).toEqual([]);
  expect(observed.samples).toBeGreaterThanOrEqual(6);
  expect(observed.landed).toEqual(Array.from({length:6},(_,i)=>start+i+1));
  expect((await run(page)).board).toMatchObject({phase:'question',pos:start+6,remaining:0});
  expect(errors).toEqual([]);
});
