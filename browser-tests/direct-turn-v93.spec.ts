import { expect, test, type Locator, type Page } from '@playwright/test';
import { newPilotSave, pilotSaveKey } from '../src/game/pilotProfiles';
import { newSpatialExercise, spatialQuestionFor } from '../src/game/spatialPractice';
import type { Save } from '../src/game/save';

async function open(page:Page,software:boolean) {
  const ao:Save={...newPilotSave('ao'),sound:false,bgmOn:false,seOn:false,voice:false,
    reducedFx:software,progressSettings:{preset:'auto',perTheme:{turntable:4,shape:4}},
    spatialExercises:{turntable:newSpatialExercise('turntable',undefined,4,4,()=>1.5/2**32)}};
  const key=pilotSaveKey('ao');
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:software?'reduce':'no-preference'});
  await page.addInitScript(({ao,key,software})=>{
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(ao));
    if(!software) return;
    const old=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,name:string,...args:unknown[]) {
      return name==='webgl2'?null:Reflect.apply(old,this,[name,...args]);
    } as typeof old;
  },{ao,key,software});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  return {errors,read:()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Save,key)};
}
async function enter(page:Page,train:boolean) {
  await page.locator('[data-screen=title] .launch').tap();
  await page.locator('[data-screen=home] .brain-link').tap();
  const menu=page.locator('[data-screen=brain]');
  if(train) await menu.locator('[data-spatial-launch=turntable]').tap();
  else await menu.locator('.tap',{hasText:'かたち'}).tap();
}
async function swipe(dial:Locator) {
  const page=dial.page();
  const at=await dial.boundingBox();
  if(!at) throw Error('Missing rotary surface');
  const x=at.x+at.width/2,y=at.y+at.height/2;
  expect(Math.min(at.width,at.height)).toBeGreaterThan(44);
  expect(await dial.evaluate((e,{x,y})=>e.contains(document.elementFromPoint(x,y)),{x,y})).toBe(true);
  const end=x+Math.min(at.width,at.height)*.36;
  if(page.context().browser()?.browserType().name()==='chromium') {
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let n=1;n<=4;n++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(end-x)*n/4,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else {
    await page.mouse.move(x,y); await page.mouse.down();
    await page.mouse.move(end,y,{steps:4}); await page.mouse.up();
  }
}
test('v9.3 立体：実車の回転・のせかえ・途中再開・鏡像の誤答と新問',async({page,browserName},info)=>{
  test.setTimeout(160000);
  const software=browserName==='webkit';
  const {read,errors}=await open(page,software);
  await enter(page,true);
  const scene=page.locator('[data-spatial-presentation]');
  const live=scene.locator('[data-rotor-yaw]');
  const dial=page.locator('[data-rotor-dial]');
  const fit=page.locator('[data-rotor-fit]'),swap=page.locator('[data-rotor-swap]');
  await expect(scene).toHaveAttribute('data-spatial-renderer',software?'fallback':'3d',{timeout:24000});
  await expect(page.locator('[data-shared-webgl]')).toHaveCount(software?0:1);
  await expect(page.locator('[data-spatial-choice],[data-turn-degrees]')).toHaveCount(0);
  await expect(fit).toBeDisabled();
  await expect(dial).toBeInViewport({ratio:.97});
  await expect(fit).toBeInViewport({ratio:.97});
  await expect(page.locator('[data-rotor-reference]')).toBeInViewport({ratio:.97});
  await page.screenshot({path:info.outputPath('train.png'),scale:'css'});
  await swipe(dial);
  await expect(dial).toHaveAttribute('data-rotor-angle','90');
  await expect(live).toHaveAttribute('data-rotor-yaw','-1.5708');
  await dial.tap();
  await expect(dial).toHaveAttribute('data-rotor-angle','180');
  await swap.tap();
  await expect.poll(async()=>(await read()).spatialExercises?.turntable?.progress?.rotor)
    .toEqual({angle:180,bay:1,moved:true});
  expect((await read()).spatialScores?.turntable).toBeUndefined();
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page,true);
  await expect(dial).toHaveAttribute('data-rotor-angle','180');
  await expect(dial).toHaveAttribute('data-rotor-bay','1');
  await expect(live).toHaveAttribute('data-rotor-yaw','-3.1416');
  const original=spatialQuestionFor('turntable',(await read()).spatialExercises!.turntable!);
  if(original.kind!=='turntable') throw Error('turntable required');
  // Seed one loads the mirror in bay zero. Align its angle perfectly;
  // changing orientation alone must never solve a chiral mirror.
  expect(original.id.split(':').at(-1)).toBe('1');
  await swap.tap();
  if(original.quarters!==2) await page.locator(original.quarters===1?'[data-rotor-left]':'[data-rotor-right]').tap();
  await expect(dial).toHaveAttribute('data-rotor-angle',String(original.quarters*90));
  await fit.tap();
  const gate=page.locator('[data-answer-scaffold]');
  await expect(gate).toHaveAttribute('data-phase','hint');
  await expect(gate).toHaveAttribute('data-misses','1');
  await expect(gate).toHaveAttribute('data-revision','1');
  await expect(dial).toHaveAttribute('data-rotor-angle','0');
  const q=spatialQuestionFor('turntable',(await read()).spatialExercises!.turntable!);
  if(q.kind!=='turntable') throw Error('equivalent turntable required');
  expect(q.id).not.toBe(original.id);
  if(Number.parseInt(q.id.split(':').at(-1)!,36)&1) await swap.tap();
  for(let n=0;n<q.quarters;n++) await dial.tap();
  await expect(fit).toBeEnabled();
  await fit.tap();
  await expect.poll(async()=>(await read()).spatialScores?.turntable?.seen,{timeout:24000}).toBe(1);
  expect((await read()).spatialScores?.turntable?.first).toBe(0);
  expect(errors).toEqual([]);
});

test('v9.3 かたち：実ピースをドラッグとタップで回し、鏡を区別してはめる',async({page,browserName},info)=>{
  const {errors}=await open(page,browserName==='webkit');
  await enter(page,false);
  const mission=page.locator('[data-turntable]'),dial=mission.locator('[data-turntable-dial]');
  const fit=mission.locator('[data-turntable-fit]');
  await expect(mission).toHaveAttribute('data-turntable-step','45');
  await expect(mission.locator('.choice,[data-correct]')).toHaveCount(0);
  await expect(fit).toBeDisabled();
  await expect(dial).toBeInViewport({ratio:.97});
  await expect(fit).toBeInViewport({ratio:.97});
  await page.screenshot({path:info.outputPath('piece.png'),scale:'css'});
  await swipe(dial);
  await expect(mission).toHaveAttribute('data-turntable-angle','45');
  await dial.tap();
  await expect(mission).toHaveAttribute('data-turntable-angle','90');
  const goal=mission.locator('[data-turntable-socket] svg g');
  const goalTransform=await goal.getAttribute('transform');
  const targetAngle=Number(goalTransform?.match(/rotate\((\d+) /)?.[1]??0);
  expect(targetAngle%45).toBe(0);
  const art=dial.locator('svg g');
  const flipped=()=>art.evaluate(n=>!!n.getAttribute('transform')?.includes('scale(-1 1)'));
  const before=await flipped();
  await mission.locator('[data-turntable-swap]').tap();
  expect(await flipped()).toBe(!before);
  if(!before) await mission.locator('[data-turntable-swap]').tap();
  for(let angle=90;angle!==targetAngle;angle=(angle+45)%360)
    await mission.locator('[data-turntable-right]').tap();
  await expect(mission).toHaveAttribute('data-turntable-angle',String(targetAngle));
  await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-misses','0');
  await expect(fit).toBeEnabled();
  await fit.tap();
  await expect(page.getByLabel('バリア のこり 3まい')).toBeVisible();
  expect(errors).toEqual([]);
});
