import { test, expect } from '@playwright/test';
import { newSave, makeSugorokuRun } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { newBoard, boardReducer } from '../src/game/sugoroku';

import { legacyLabels, legacyScene, resumeLegacy } from './legacy-rail';

test('旧すごろくの5景、端末レイアウト、分岐と再開', async ({page}) => {
  const start=legacyScene('ao',0);
  const run=start.sugoroku;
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
  for (const [i,theme] of legacyLabels.entries()) {
    if (i>0) await resumeLegacy(page,i%2 ? 'riku' : 'ao',i);
    await expect(board.getByLabel(theme,{exact:true})).toHaveCount(0);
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

async function openDiceGame(page: import('@playwright/test').Page, position: number, draw: number, reducedFx: boolean) {
  const save = {...newSave(), reducedFx, sound:false};
  const run = {...makeSugorokuRun(save,()=>.3,undefined,2),board:newBoard(1)};
  let board = run.board;
  for (let i=0; (board.pos!==position || board.phase!=='idle') && i<95; i++) {
    board=boardReducer(board,board.phase==='idle'?{type:'roll',value:1}:board.phase==='moving'?{type:'step'}:
      board.phase==='branch'?{type:'choose',branch:'reward'}:board.phase==='question'?{type:'solve',index:board.solved}:{type:'resume'});
  }
  expect(board).toMatchObject({pos:position,phase:'idle'});
  await page.addInitScript(({key,data}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(data));
  },{key:saveKey,data:{...save,sugoroku:{...run,board}}});
  async function enter() {
    await page.getByRole('button',{name:/はっしん！/}).press('Enter');
    await page.getByRole('button',{name:/しゅつどう！/}).press('Enter');
    const board=page.locator('[data-screen="sugoroku"]');
    await expect(board).toBeVisible();
    return board;
  }
  await page.goto('/');
  const root=await enter();
  await page.evaluate(draw=>{Math.random=()=>draw;},draw);
  return {root,enter};
}

test('立体サイコロの目、数字、停車までのマスと到着が一致', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {root}=await openDiceGame(page,0,.99,false);
  const button=root.getByRole('button',{name:'さいころを ふる'});
  await page.evaluate(() => {
    const log:string[] = [];
    (window as unknown as { diceObservations: string[] }).diceObservations=log;
    new MutationObserver(() => {
      const current=document.querySelector('.sg-dice');
      for (const mark of document.querySelectorAll('[data-step-reached]')) {
        const value = [mark.getAttribute('data-step-pos'), current?.getAttribute('data-counted')].join(':');
        if (!log.includes(value)) log.push(value);
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true});
  });
  await button.click();
  const die=root.locator('.sg-dice');
  await expect(die).toHaveAttribute('data-dice-phase','rolling');
  await expect(button).toBeDisabled();
  await expect(die.locator('.sg-dice-cube .sg-dice-face')).toHaveCount(6);
  await expect(die).toHaveAttribute('data-dice-phase','counting');
  await expect(die.locator('[data-top]')).toHaveAttribute('data-value','3');
  await expect(die.locator('[data-top] .sg-dice-pip')).toHaveCount(3);
  await expect(die.locator('.sg-dice-roll')).toHaveText('3 が でた');
  await expect(die.locator('.sg-dice-travel')).toContainText('まず 2 ます');
  await expect(die.locator('.sg-dice-result')).toBeInViewport();
  await expect(root.locator('[data-step-pos="2"]')).toBeVisible();
  await expect(root.locator('[data-step-pos="3"]')).toHaveCount(0);
  await expect(root).toHaveAttribute('data-phase','question');
  await expect(root).toHaveAttribute('data-pos','2');
  const observations = await page.evaluate(()=>(window as unknown as {diceObservations:string[]}).diceObservations);
  expect(observations).toEqual(expect.arrayContaining(['1:1','2:2']));
  expect(observations.indexOf('1:1')).toBeLessThan(observations.indexOf('2:2'));
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).sugoroku.board.remaining,saveKey)).toBe(1);
});

test('OSの低モーションとモヤ。転がし中の再読込でも同じ出目を保存', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const {root,enter}=await openDiceGame(page,9,.99,false);
  const button=root.getByRole('button',{name:'さいころを ふる'});
  await button.click();
  const die=root.locator('.sg-dice');
  await expect(die).toHaveAttribute('data-face','2');
  await expect(die).toHaveAttribute('data-mist','true');
  await expect(die).toHaveAttribute('data-reduced','true');
  expect(await die.locator('.sg-dice-hop').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  const committed = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).sugoroku,saveKey);
  expect(committed).toMatchObject({diceOrigin:9,board:{roll:2}});
  await page.reload();
  const resumed=await enter();
  await expect(resumed).toHaveAttribute('data-phase','question');
  await expect(resumed).toHaveAttribute('data-pos','10');
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).sugoroku,saveKey)).toMatchObject({
    diceOrigin:9,board:{pos:10,roll:2,remaining:1}
  });
});

test('終点一歩手前の3は1マスだけを光らせる', async ({page}) => {
  const {root}=await openDiceGame(page,17,.99,true);
  await root.getByRole('button',{name:'さいころを ふる'}).click();
  const die=root.locator('.sg-dice');
  await expect(die).toHaveAttribute('data-face','3');
  await expect(die).toHaveAttribute('data-steps','1');
  await expect(die.locator('.sg-dice-travel')).toContainText('ここは 1 ます');
  await expect(root.locator('[data-step-pos="18"]')).toHaveCount(1);
  await expect(root.locator('[data-step-pos="19"]')).toHaveCount(0);
  await expect(root).toHaveAttribute('data-pos','18');
  await expect(root).toHaveAttribute('data-phase','question');
});
