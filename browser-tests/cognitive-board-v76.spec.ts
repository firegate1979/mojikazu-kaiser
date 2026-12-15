import { expect,test } from '@playwright/test';
import { makeSugorokuRun, newSave, questionsForSugoroku, type Save } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { boardReducer } from '../src/game/sugoroku';

for (const kind of ['compose','mora'] as const) test(`v7.6 ${kind}：盤の短問を一度だけ保存`,async ({page,viewport})=>{
  test.skip(!viewport || !['375x560','844x320'].includes(viewport.width+'x'+viewport.height),
    'すごろくの狭い縦・横の表示を代表検証');
  const initial={...newSave(),sound:true,voice:true,reducedFx:true};
  const run=makeSugorokuRun(initial,()=>.583);
  const deck=questionsForSugoroku(run);
  const index=deck.findIndex(q=>q.kind===kind);
  expect(index).toBeGreaterThanOrEqual(0);
  const exercise=deck[index];
  if(exercise.kind!==kind) throw Error('missing kind');
  let board=run.board;
  for(let k=0;k<80 && !(board.phase==='question' && board.solved===index);k++){
    if(board.phase==='idle')board=boardReducer(board,{type:'roll',value:1});
    else if(board.phase==='moving')board=boardReducer(board,{type:'step'});
    else if(board.phase==='branch')board=boardReducer(board,{type:'choose',branch:'reward'});
    else if(board.phase==='question')board=boardReducer(board,{type:'solve',index:board.solved});
  }
  expect(board).toMatchObject({phase:'question',solved:index});
  // The run was eligible when frozen. With voice now disabled, the exact
  // same mora question must be offered as unassessed practice, not redrawn.
  const seed:Save={...initial,sound:false,sugoroku:{...run,board}};
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({state,key})=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(state));
  },{state:seed,key:saveKey});
  await page.goto('/');
  await page.locator('.launch').tap();
  await page.locator('.patrol').tap();
  const field=page.locator('[data-screen=sugoroku]');
  await expect(field.locator('.sg-question')).toBeVisible();
  let action;
  if(exercise.kind==='compose'){
    action=field.locator(`[data-compose-value="${exercise.total}"] .tap`);
  } else {
    const panel=field.locator('[data-screen=mora]');
    await expect(panel).toHaveAttribute('data-practice','true');
    await expect(panel).toContainText('おと なし');
    if(exercise.task!=='count') throw Error('Expected short Lv1 mora');
    for(let i=0;i<exercise.answer;i++) await panel.locator('.mora-lamps').tap();
    action=panel.locator('.mora-confirm');
  }
  await expect(action).toBeInViewport({ratio:.93});
  await action.tap();
  await expect(field).toHaveAttribute('data-phase','idle');
  const get=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as Save,saveKey);
  const saved=await get();
  expect(saved.sugoroku?.board.solved).toBe(index+1);
  expect(saved.cognitiveProgress?.[kind]).toMatchObject({seen:kind==='compose'?1:0,exposed:true});
  expect(saved.cognitiveDaily).toBe(0);
  await page.reload();
  await page.locator('.launch').tap();
  await page.locator('.patrol').tap();
  expect((await get()).cognitiveProgress).toEqual(saved.cognitiveProgress);
  expect(errors).toEqual([]);
});
