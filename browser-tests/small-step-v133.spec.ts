import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { offeredBoardQuestion, prepareBoardStudy, startJourney } from '../src/game/save';
import { newTier2Exercise, tier2QuestionFor } from '../src/game/tier2Practice';
import { newSpatialExercise } from '../src/game/spatialPractice';
import { empty, home, launchBoard, prepare, screen, seek, stored } from './tier1';

const base=()=>({...empty('ao'),reducedFx:false});
const gate=(page:Page)=>page.locator('[data-answer-scaffold]');
const ready=(page:Page)=>expect(gate(page)).toHaveAttribute('data-phase','ready');
const screenshot=(page:Page,info:TestInfo,name:string)=>page.screenshot({
  path:process.env.SMALL_STEP_SHOTS ? process.env.SMALL_STEP_SHOTS+'/mojikazu-v133-'+name+'.png' : info.outputPath(name+'.png'),
  scale:'css',
});

test('Lv3 place-value cards slide onto the zero and both rows of ones are blue',async({page},info)=>{
  const save={...base(),progressSettings:{preset:'auto',perTheme:{numbers:3}}} as const;
  const started=startJourney(save,'ao',()=>.3),ride=started.sugoroku!;
  const run=seek({...ride,scheduledKinds:{...ride.scheduledKinds!,departure:'teens'}},'departure');
  const seeded=Array.from({length:80},(_,i)=>prepareBoardStudy({...started,sugoroku:{...run,seed:0x133000+i}}))
    .find(s=>{const q=offeredBoardQuestion(s,s.sugoroku!);return q?.kind==='teens'&&q.value===17;})!;
  expect(seeded).toBeDefined();
  await prepare(page,seeded,false);
  await launchBoard(page);
  await ready(page);
  const mission=screen(page,'teens');
  await expect(mission).toHaveAttribute('data-teens-level','3');
  const colors=await mission.locator('.ten-addend .filled').evaluateAll(nodes=>
    nodes.map(node=>getComputedStyle(node).getPropertyValue('--core').trim()));
  expect(colors).toEqual(Array(7).fill('#30bbfa'));
  await expect(mission.locator('.place-ten')).toHaveText('10');
  await expect(mission.locator('.place-one')).toHaveText('7');
  await screenshot(page,info,'teens-placevalue');
  await mission.getByRole('button',{name:'17',exact:true}).tap();
  await expect(mission.locator('[data-place-cards]')).toHaveAttribute('data-place-cards','together');
});

async function foldRound(page:Page,mirror:boolean){
  const level=mirror?2:1;
  const trial=Array.from({length:96},(_,i)=>newTier2Exercise('fold',undefined,level,level,()=>i/96))
    .find(e=>{
      const q=tier2QuestionFor('fold',e);
      return q.kind==='fold'&&(mirror?q.mode==='mirror'&&q.first.length===2:q.mode==='overlap'&&q.choices.length===3);
    })!;
  const q=tier2QuestionFor('fold',trial);
  if(q.kind!=='fold')throw Error('Expected fold');
  await prepare(page,{...base(),progressSettings:{preset:'auto',perTheme:{fold:level}},foldExercise:trial},false);
  await home(page).locator('.brain-link').tap();
  const lab=screen(page,'brain');
  await lab.locator('details summary').tap();
  await lab.locator('[data-fold-launch]').tap();
  await ready(page);
  const mission=screen(page,'fold');
  await expect(mission).toHaveAttribute('data-fold-mode',mirror?'mirror':'overlap');
  return {mission,q};
}

test('two mirror anchors travel with the marks during help',async({page},info)=>{
  const {mission}=await foldRound(page,true);
  await expect(mission.locator('.fold-stage [data-fold-anchor=near]')).toHaveCount(1);
  await expect(mission.locator('.fold-stage [data-fold-anchor=far]')).toHaveCount(1);
  await screenshot(page,info,'mirror-anchor');
  await mission.locator('[data-fold-hint]').tap();
  await expect(mission.locator('[data-fold-t="0.6"]')).toBeVisible();
  await expect(mission.locator('.fold-stage [data-fold-anchor=near]')).toHaveCount(2);
  await expect(mission.locator('.fold-stage [data-fold-anchor=far]')).toHaveCount(1);
});

test('overlap hints and wrong-tap demonstrations preserve the unanswered round',async({page},info)=>{
  const {mission,q}=await foldRound(page,false);
  const hint=mission.locator('[data-fold-hint]');
  await hint.tap();
  await expect(mission.locator('[data-fold-t="0.6"]')).toBeVisible();
  await expect(gate(page)).toHaveAttribute('data-assisted','true');
  await screenshot(page,info,'overlap-slide');
  await hint.tap();
  await expect(mission.locator('[data-fold-frame=after]')).toBeVisible();
  await expect(mission).not.toHaveAttribute('data-fold-verified');
  await expect(mission.locator('[data-fold-frame=before]')).toBeVisible();
  await mission.locator('[data-fold-choice="'+((q.answer+1)%3)+'"]').tap();
  await expect(mission).toHaveAttribute('data-fold-demo','miss');
  await expect(page.locator('[data-answer-hint]')).toHaveCount(0);
  await expect(mission.locator('[data-fold-frame=after]')).toBeVisible();
  await expect(mission).not.toHaveAttribute('data-fold-verified');
  expect((await stored(page))?.foldProgress).toBeUndefined();
  await expect(gate(page)).toHaveAttribute('data-revision','1');
});

test('Lv3 mirror launch highlights the two trains and can be corrected in place',async({page},info)=>{
  const exercise=newSpatialExercise('turntable',undefined,3,3,()=>1.5/2**32);
  await prepare(page,{...base(),progressSettings:{preset:'auto',perTheme:{turntable:3}},spatialExercises:{turntable:exercise}},false);
  await home(page).locator('.brain-link').tap();
  await screen(page,'brain').locator('[data-spatial-launch=turntable]').tap();
  await ready(page);
  await expect(page.locator('[data-spatial-renderer="3d"]')).toBeVisible();
  const right=page.locator('[data-rotor-right]'),fit=page.locator('[data-rotor-fit]'),swap=page.locator('[data-rotor-swap]');
  await right.tap();
  await right.tap();
  await fit.tap();
  await expect(swap).toHaveAttribute('data-swap-guide','true');
  await expect(swap.locator('svg')).toHaveCount(2);
  await expect(gate(page)).toHaveAttribute('data-misses','1');
  expect((await stored(page))?.spatialExercises?.turntable?.seed).toBe(exercise.seed);
  await screenshot(page,info,'turntable-lv3');
  await swap.tap();
  await expect(swap).not.toHaveAttribute('data-swap-guide');
  await fit.tap();
  await expect.poll(async()=>(await stored(page))?.spatialScores?.turntable?.first).toBe(0);
});
