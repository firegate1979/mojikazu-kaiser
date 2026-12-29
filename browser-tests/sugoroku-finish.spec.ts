import { test, expect } from '@playwright/test';
import { FIGHT_SECONDS } from '../src/game/fight';
import { newSave, makeSugorokuRun } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { newBoard, boardReducer } from '../src/game/sugoroku';

test('10問目の途中から復帰し、3D合体と操縦・カプセルへ一度だけ進む', async ({page}) => {
  const initial={...newSave(),sound:false,reducedFx:true};
  const run={...makeSugorokuRun(initial,()=>.4,undefined,2),board:newBoard(1)};
  let board=run.board;
  for(let i=0;i<160 && !(board.phase==='question'&&board.pos===18);i++){
    const s=board;
    board=boardReducer(s,s.phase==='idle'?{type:'roll',value:3}:s.phase==='moving'?{type:'step'}:
      s.phase==='branch'?{type:'choose',branch:'thrill'}:
      s.phase==='question'?{type:'solve',index:s.solved}:{type:'resume'});
  }
  expect(board).toMatchObject({pos:18,solved:9,phase:'question'});
  await page.addInitScript(({key,save})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));
  },{key:saveKey,save:{...initial,sugoroku:{...run,board,earned:16,pending:{index:9,first:true,charge:2}}}});
  await page.goto('/');
  await page.getByText('はっしん！',{exact:false}).last().click();
  await page.getByText('しゅつどう！',{exact:false}).last().click();
  const finish=page.getByLabel('ごほうびを もらう');
  await expect(finish).toBeInViewport();
  await expect(page.getByRole('meter',{name:'できた もんだい'})).toHaveAttribute('aria-valuenow','10');
  await finish.click();
  await expect(page.locator('[data-screen="theater"]')).toBeVisible();
  // The short celebration can auto-advance while a software GPU waits for
  // two stable frames. Activate the visible control before it unmounts.
  const skip=page.getByLabel('スキップ');
  await expect(skip).toBeVisible();
  await skip.evaluate(el=>(el.querySelector('input')??el as HTMLElement).click());
  const pilot=page.locator('[data-screen="pilot"]');
  await expect(pilot).toBeVisible();
  expect(await pilot.locator('.fuel').evaluate(el=>(el as HTMLElement).style.getPropertyValue('--battle'))).toBe(FIGHT_SECONDS + 's');
  const battleSkip = pilot.getByLabel('ごほうびへ');
  await battleSkip.click();
  await expect(battleSkip).toHaveAttribute('data-confirm-skip','true');
  await battleSkip.click();
  await expect(page.locator('[data-screen="capsule"]')).toBeVisible();
  await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).distance,saveKey)).toBe(1);
});
