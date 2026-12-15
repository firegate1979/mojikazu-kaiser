import { test, expect } from '@playwright/test';
import { newSave, makeSugorokuRun, saveKey } from '../src/game/save';
import { boardReducer } from '../src/game/sugoroku';

test('すごろくの5景、端末レイアウト、分岐と再開', async ({page}) => {
  const start = {...newSave(), reducedFx:true, sound:false};
  const run = makeSugorokuRun(start,()=>.3);
  await page.addInitScript(({key,data}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(data));
  },{key:saveKey,data:{...start,sugoroku:run}});
  await page.goto('/');
  await page.getByText('はっしん！',{exact:false}).last().click();
  await page.getByText('しゅつどう！',{exact:false}).last().click();
  const board = page.locator('[data-screen="sugoroku"]');
  await expect(board).toBeVisible();
  const die=board.getByLabel('さいころを ふる');
  await expect(die).toBeInViewport();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await expect(board.locator('svg').first()).toBeVisible();
  for (const [i,theme] of ['まち','うみ','かざん','ゆきやま','うちゅう'].entries()) {
    await board.getByLabel(theme,{exact:true}).click();
    await expect(board).toHaveAttribute('data-theme',String(i));
    await expect(die).toBeInViewport();
  }
  // Persist an actual reducer-reachable state, including the charge pocket.
  let branchBoard = run.board;
  for (let hops=0; branchBoard.phase!=='branch' && hops<30; hops++) {
    const s=branchBoard;
    branchBoard=boardReducer(s,s.phase==='idle'?{type:'roll',value:1}:s.phase==='moving'?{type:'step'}:
      s.phase==='question'?{type:'solve',index:s.solved}:{type:'resume'});
  }
  expect(branchBoard.phase).toBe('branch');
  await page.evaluate(({key,branchBoard}) => {
    const s=JSON.parse(localStorage.getItem(key)!);
    s.sugoroku.board=branchBoard;
    localStorage.setItem(key,JSON.stringify(s));
  },{key:saveKey,branchBoard});
  await page.reload();
  await page.getByText('はっしん！',{exact:false}).last().click();
  await page.getByText('しゅつどう！',{exact:false}).last().click();
  await expect(board.getByLabel('どきどきせん')).toBeInViewport();
  await board.getByLabel('どきどきせん').click();
  await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).sugoroku.board.branch,saveKey)).toBe('thrill');
});
