import { expect,test } from '@playwright/test';
import { makeSugorokuRun, newSave, questionsForSugoroku, type Save } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { boardReducer } from '../src/game/sugoroku';

for (const kind of ['compose','mora'] as const) test(`v7.6 ${kind}：盤の短問を一度だけ保存`,async ({page,viewport})=>{
  test.skip(!viewport || !['375x560','844x320'].includes(viewport.width+'x'+viewport.height),
    'すごろくの狭い縦・横の表示を代表検証');
  const initial={...newSave(),sound:true,voice:true,reducedFx:true};
  const run=makeSugorokuRun(initial,()=>.583,undefined,2);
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
    if(exercise.task!=='first') throw Error('Expected migrated Lv1 first-sound question');
    await expect(panel.locator('.mora-pick')).toHaveCount(2);
    await expect(panel.locator('.mora-lamps,.mora-confirm')).toHaveCount(0);
    action=panel.locator('.mora-pick[data-option="'+exercise.answer+'"]');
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

test('v7.8 旧v2の保留済み音節回答：盤を一度進め、新しりとりに加点しない',async ({page},info)=>{
  test.skip(!/^(chromium-375x560|webkit-844x320)$/.test(info.project.name),'旧盤は代表縦横');
  const initial={...newSave(),sound:true,voice:true,reducedFx:true};
  const current=makeSugorokuRun(initial,()=>.583,true,2);
  const index=questionsForSugoroku(current).findIndex(q=>q.kind==='mora');
  expect(index).toBeGreaterThanOrEqual(0);
  let board=current.board;
  for(let i=0;i<80 && !(board.phase==='question'&&board.solved===index);i++){
    if(board.phase==='idle') board=boardReducer(board,{type:'roll',value:1});
    else if(board.phase==='moving') board=boardReducer(board,{type:'step'});
    else if(board.phase==='branch') board=boardReducer(board,{type:'choose',branch:'reward'});
    else if(board.phase==='question') board=boardReducer(board,{type:'solve',index:board.solved});
  }
  expect(board).toMatchObject({v:2,phase:'question',solved:index});
  const {moraVersion:_newMarker,...original}=current;
  const {moraCourse:_newCourse,...oldSave}=initial;
  const stored={...oldSave,sound:false,sugoroku:{...original,board,pending:{index,charge:2,first:true,eligible:true}}};
  await page.addInitScript(({save,key})=>{
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));
  },{save:stored,key:saveKey});
  const boardView=page.locator('[data-screen=sugoroku]');
  const get=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as Save,saveKey);
  await page.goto('/');
  for(let visit=0;visit<2;visit++){
    await page.locator('.launch').tap();
    await page.locator('.patrol').tap();
    await expect(boardView).toHaveAttribute('data-version','2');
    const after=await get();
    expect(after.sugoroku?.board.solved).toBe(index+1);
    expect(after.sugoroku?.pending).toBeUndefined();
    expect(after.cognitiveProgress?.mora?.seen??0).toBe(0);
    await page.reload();
  }
});
