import { expect, test, type Page } from '@playwright/test';
import { currentSugorokuQuestion, makeSugorokuRun, type Save } from '../src/game/save';
import { BOARD_SLOT_IDS } from '../src/game/sugoroku';
import { rotatingKinds } from '../src/learning/curriculum';
import { spatialQuestionFor } from '../src/game/spatialPractice';
import { tier2QuestionFor } from '../src/game/tier2Practice';
import { bridgeHint, bridgeMatches, editBridge, type BridgeEdit } from '../src/learning/spatial';
import { learningFact, recordLearning } from '../src/learning/learningEngine';
import { choosePilot, empty, enter, genuineTarget, home, launchBoard, prepare, run, screen, seek, stored, tap, toHome } from './tier1';

const gate = (page:Page) => page.locator('[data-answer-scaffold]');
const ready = (page:Page) => expect(gate(page)).toHaveAttribute('data-phase','ready',{timeout:22000});
const pick = (page:Page,i:number) => page.locator('[data-balance-choice="'+i+'"]');
const spatial = (page:Page,kind:'bridge'|'cargo') => page.locator('[data-spatial-kind="'+kind+'"].spatial-mission');
async function open(page:Page,kind:'balance'|'bridge'|'cargo') {
  await home(page).locator('.brain-link').tap();
  const menu=screen(page,'brain');
  const target=menu.locator(kind==='balance'?'[data-balance-launch]':'[data-spatial-launch="'+kind+'"]');
  await target.scrollIntoViewIfNeeded();
  await tap(target);
  await ready(page);
}
function balance(s:Save|null) {
  const e=s?.balanceExercise;
  if(!e) throw Error('Missing balance exercise');
  const q=tier2QuestionFor('balance',e);
  if(q.kind!=='balance') throw Error('Expected balance');
  return q;
}

// Sample from the moment the gate is rendered. Deliberately submit every
// visible candidate during both protected phases, including a click dispatched
// directly to React. The graded tasks below still use real touch events.
type PhaseSample={phase:string; revision:number; at:number; count:number};
async function watchLocks(page:Page) {
  await page.addInitScript(()=>{
    const marks:PhaseSample[]=[];
    Reflect.set(window,'studyMarks',marks);
    new MutationObserver(()=>{
      const node=document.querySelector<HTMLElement>('[data-answer-scaffold]');
      if(!node) return;
      const phase=node.dataset.phase!,revision=Number(node.dataset.revision);
      if(marks.at(-1)?.phase===phase&&marks.at(-1)?.revision===revision)return;
      const controls=[...document.querySelectorAll<HTMLButtonElement>('[data-balance-choice]')];
      marks.push({phase,revision,at:performance.now(),count:controls.length});
      if(phase==='observing'||phase==='hint') for(const button of controls) {
        button.click();
        button.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      }
    }).observe(document,{attributes:true,childList:true,subtree:true,attributeFilter:['data-phase','data-revision']});
  });
  return ()=>page.evaluate(()=>Reflect.get(window,'studyMarks') as PhaseSample[]);
}

async function hint(page:Page,misses:number) {
  await expect(gate(page)).toHaveAttribute('data-phase','hint',{timeout:3600});
  await expect(gate(page)).toHaveAttribute('data-misses',String(misses));
  await expect(gate(page)).toHaveAttribute('data-assisted','true');
  const model=page.locator('[data-answer-hint]');
  await expect(model).toBeInViewport({ratio:.95});
  await expect(model.locator('.study-example i')).toHaveCount(3);
  await expect(model.locator('button')).toHaveCount(0);
}

test('v9.0 観察と分解の二重ロック、同じ難度の別問、再開後の転移は一度だけ',async({page})=>{
  test.setTimeout(150000);
  const marks=await watchLocks(page);
  const ao=empty('ao');
  ao.progressSettings={preset:'auto',perTheme:{balance:3}};
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit',empty('riku'));
  await expect(home(page).locator('.version')).toHaveText('v12.4 カイザーマン覚醒');
  await open(page,'balance');
  const original=await stored(page),q=balance(original);
  expect(q.level).toBe(3);
  await expect(gate(page)).toHaveAttribute('data-misses','0');
  await tap(pick(page,q.answer?0:1));
  await hint(page,1);
  if(process.env.MK_SHOTS && test.info().project.name==='chromium-375x667')
    await page.screenshot({path:process.env.MK_SHOTS+'/v90-antiguess-hint.png'});
  await expect(page.locator('[data-balance-choice]:enabled')).toHaveCount(0);
  await expect(page.locator('[data-balance-choice][data-retry]')).toHaveCount(0);
  expect((await stored(page))?.balanceProgress).toBeUndefined();
  await ready(page);
  const seen=await marks();
  expect(seen.map(m=>[m.phase,m.revision])).toEqual([['observing',0],['ready',0],['hint',0],['observing',1],['ready',1]]);
  expect(seen.every(m=>m.count>=2)).toBe(true);
  expect(seen[1].at-seen[0].at).toBeGreaterThanOrEqual(900);
  expect(seen[3].at-seen[2].at).toBeGreaterThanOrEqual(1850);
  expect(seen[4].at-seen[3].at).toBeGreaterThanOrEqual(900);
  const changed=await stored(page),alt=balance(changed);
  expect(changed?.balanceExercise?.serial).toBe(original?.balanceExercise?.serial);
  expect(learningFact(alt)).not.toBe(learningFact(q));
  expect(alt).toMatchObject({level:q.level,mode:q.mode});
  expect(changed?.balanceProgress).toBeUndefined();
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await open(page,'balance');
  await expect(gate(page)).toHaveAttribute('data-revision','1');
  await expect(gate(page)).toHaveAttribute('data-misses','1');
  expect(learningFact(balance(await stored(page)))).toBe(learningFact(alt));
  await tap(pick(page,alt.answer));
  await expect(screen(page,'tier2-practice').locator('.cog-result')).toBeVisible();
  const saved=await stored(page);
  expect(saved?.learningEngineV1).toMatchObject({owner:'ao',skills:{balance:{
    lastOutcome:'recoveredTransfer',independent:0,recoveredTransfer:1,
  }}});
  expect(saved?.balanceProgress?.[3]).toMatchObject({completed:1,independent:0,supported:1});
  expect(saved?.cognitiveDaily).toBe(1);
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  expect((await stored(page))?.learningEngineV1).toEqual(saved?.learningEngineV1);
  await choosePilot(page,'riku');
  await open(page,'balance');
  expect(balance(await stored(page,'riku')).level).toBe(1);
  await expect(gate(page)).toHaveAttribute('data-misses','0');
  expect((await stored(page,'riku'))?.learningEngineV1?.skills.balance).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v9.0 盤のいっしょに：正解を渡さず同じ枠の新問へ、進行と記録は一度だけ',async({page})=>{
  test.setTimeout(105000);
  const ao=empty('ao');
  ao.progressSettings={preset:'auto',perTheme:{balance:3,turntable:4,cargo:4,bridge:3,camera:4}};
  // The shuffled deck moves balance to another station on every ride.
  const [turn,slot]=Array.from({length:3},(_,t)=>t).flatMap(t=>BOARD_SLOT_IDS.map(id=>[t,id] as const))
    .find(([t,id])=>!id.startsWith('detour-')&&rotatingKinds(t,false)[id]==='balance')!;
  ao.sugoroku=seek({...makeSugorokuRun(ao,()=>.47),atPlay:turn,learningVersion:1},slot);
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit');
  const field=await launchBoard(page);
  await ready(page);
  const before=await run(page),q=currentSugorokuQuestion(before);
  if(q?.kind!=='balance') throw Error('Expected balance');
  const guide=page.getByRole('button',{name:'いっしょに かんがえる'});
  await expect(guide).toBeInViewport({ratio:.97});
  await guide.tap();
  await hint(page,0);
  expect((await run(page)).board.solved).toBe(before.board.solved);
  await ready(page);
  const changed=await run(page),next=currentSugorokuQuestion(changed);
  if(next?.kind!=='balance') throw Error('Lost balance');
  expect(learningFact(next)).not.toBe(learningFact(q));
  expect(next).toMatchObject({mode:q.mode,level:q.level});
  expect(changed.board).toEqual(before.board);
  await tap(pick(page,next.answer));
  await expect(field).toHaveAttribute('data-phase','idle',{timeout:20000});
  expect((await run(page)).board.solved).toBe(before.board.solved+1);
  const save=await stored(page);
  expect(save?.learningEngineV1?.skills.balance).toMatchObject({independent:0,recoveredTransfer:1});
  expect(save?.balanceProgress?.[3]).toMatchObject({completed:1,independent:0,supported:1});
  expect(errors).toEqual([]);
});

test('v9.0 組立：誤色の完成形も送信可能、編集ではなく送信が一回の試行',async({page})=>{
  test.setTimeout(120000);
  const ao=empty('ao');
  ao.progressSettings={preset:'auto',perTheme:{bridge:4}};
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit');
  await open(page,'bridge');
  const m=spatial(page,'bridge');
  const trial=(await stored(page))!.spatialExercises!.bridge!;
  const q=spatialQuestionFor('bridge',trial);
  if(q.kind!=='bridge'||q.palette.length<2) throw Error('Expected multicolour bridge');
  const check=m.locator('[data-bridge-tool=check]');
  await expect(check).toBeDisabled();
  let house=q.initial;
  async function edit(cell:number,tool:BridgeEdit){
    if(q.kind!=='bridge') throw Error('missing bridge');
    const ctrl=m.locator(tool.type==='remove'?'[data-bridge-tool=remove]':'[data-block-color="'+tool.color+'"]');
    if(await ctrl.getAttribute('aria-pressed')!=='true') await ctrl.tap();
    const square=m.locator('[data-spatial-cell="'+cell+'"]');
    await square.tap();
    house=editBridge(q,house,cell,tool);
    await expect(square).toHaveAttribute('data-height',String(house.stacks[cell].length));
    await expect(m).not.toHaveAttribute('data-matched',/.*/);
    await expect(gate(page)).toHaveAttribute('data-misses','0');
  }
  for(let i=0;i<20&&!bridgeMatches(q,house);i++){
    const step=bridgeHint(q,house)!;
    await edit(step.cell,step.edit);
  }
  expect(house).toEqual(q.target);
  await expect(check).toBeEnabled();
  const cell=q.target.stacks.findIndex((s,i)=>s.length>q.initial.stacks[i].length);
  const other=q.palette.find(color=>color!==q.target.stacks[cell].at(-1))!;
  await edit(cell,{type:'remove'});
  await edit(cell,{type:'place',color:other});
  expect(house.stacks.map(s=>s.length)).toEqual(q.target.stacks.map(s=>s.length));
  expect(bridgeMatches(q,house)).toBe(false);
  await expect(check).toBeEnabled();
  await check.tap();
  await hint(page,1);
  await expect(check).toBeDisabled();
  await ready(page);
  const changed=await stored(page);
  expect(changed?.spatialScores?.bridge).toBeUndefined();
  expect(changed?.spatialExercises?.bridge?.serial).toBe(trial.serial);
  const next=spatialQuestionFor('bridge',changed!.spatialExercises!.bridge!);
  expect(learningFact(next)).not.toBe(learningFact(q));
  await expect(check).toBeDisabled();
  expect(errors).toEqual([]);
});

test('v9.0 貨物：音声ラベルは操作だけ、Autoの足場はあお限定',async({page})=>{
  test.setTimeout(120000);
  const ao=empty('ao');
  // Two prior difficult (different) facts: guided material one rung lower.
  for(const id of ['a','b']) ao.learningEngineV1=recordLearning(ao.learningEngineV1,{
    owner:'ao',skill:'cargo',id,session:id,fact:id,level:4,outcome:'supported',
  });
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit',empty('riku'));
  await open(page,'cargo');
  await expect(gate(page)).toHaveAttribute('data-guide','2');
  const cargo=spatial(page,'cargo');
  const q=spatialQuestionFor('cargo',(await stored(page))!.spatialExercises!.cargo!);
  if(q.kind!=='cargo') throw Error('Expected cargo');
  expect(q.level).toBe(3);
  const picture=cargo.locator('[data-spatial-presentation]');
  await expect(picture).toHaveAttribute('aria-label','かしゃの はこ。ゆびで まわして はこを おそう');
  await expect(cargo.locator('[data-spatial-cubes],[data-spatial-layers],[data-cargo-footprint],[data-cargo-side]')).toHaveCount(0);
  for(const guide of [2,2,1,1]) {
    await ready(page);
    await expect(gate(page)).toHaveAttribute('data-guide',String(guide));
    const task=spatialQuestionFor('cargo',(await stored(page))!.spatialExercises!.cargo!);
    if(task.kind!=='cargo'||task.level!==3) throw Error('Expected supported cargo');
    const right=cargo.locator('[data-spatial-choice="'+task.answer+'"]');
    await genuineTarget(right);
    await right.tap();
    await page.getByText('つぎの もんだい',{exact:true}).tap();
  }
  await ready(page);
  await expect(gate(page)).toHaveAttribute('data-guide','0');
  await expect(cargo).toHaveAttribute('data-spatial-level','4');
  await toHome(page);
  await choosePilot(page,'riku');
  await open(page,'cargo');
  await expect(gate(page)).toHaveAttribute('data-guide','0');
  await expect(cargo).toHaveAttribute('data-spatial-level','1');
  expect((await stored(page,'riku'))?.learningEngineV1?.skills.cargo).toBeUndefined();
  expect((await stored(page))?.learningEngineV1?.skills.cargo.recommended).toBe(4);
  expect(errors).toEqual([]);
});

test('v9.0 パターン・なんばんめ：正解を光らせず、実画面から別問を解いて転移',async({page})=>{
  test.setTimeout(145000);
  const ao=empty('ao');
  ao.plays=1; // scanMix rotates; the first problem is an ordinal, not comparison.
  ao.progressSettings={preset:'auto',perTheme:{pattern:4,scan:3}};
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit');
  for(const [kind,menu] of [['pattern','パターン'],['order','スキャン']] as const) {
    await home(page).locator('.brain-link').tap();
    await screen(page,'brain').locator('.brain-grid .tap',{hasText:menu}).tap();
    const panel=screen(page,kind);
    await expect(panel).toBeVisible();
    await ready(page);
    const choices=panel.locator('.choice');
    const answers=panel.locator('.choice:has([data-correct])');
    const other=panel.locator('.choice:not(:has([data-correct]))');
    for(let i=0;i<2;i++) {
      await expect(answers).toHaveCount(1);
      expect(await choices.count()).toBeGreaterThanOrEqual(2);
      await expect(panel.locator('.glow,.tried,.gold,.kaiser-hand,.count-badge,.kaiser-point,.unit')).toHaveCount(0);
      for(const button of await choices.all()) {
        await expect(button).toBeEnabled();
        await expect(button).toBeInViewport({ratio:.93});
      }
      if(kind==='pattern') {
        await expect(panel.locator('.brain-car.slot')).toHaveCount(1);
        for(const car of await panel.locator('.brain-track .brain-car').all())
          await expect(car).toBeInViewport({ratio:.9});
      }
      if(i===0) {
        await other.first().tap();
        await hint(page,1);
        await expect(panel.locator('.choice.glow,.choice.tried,.kaiser-hand,.count-badge,.kaiser-point,.unit')).toHaveCount(0);
        await ready(page);
        await expect(gate(page)).toHaveAttribute('data-revision','1');
      }
    }
    await answers.tap();
    await expect.poll(async()=>(await stored(page))?.learningEngineV1?.skills[kind])
      .toMatchObject({independent:0,recoveredTransfer:1});
    await toHome(page);
  }
  expect(errors).toEqual([]);
});
