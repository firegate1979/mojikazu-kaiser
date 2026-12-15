import { test, expect, type Locator, type Page } from '@playwright/test';
import { newPilotSave, pilotSaveKey } from '../src/game/pilotProfiles';
import { spatialQuestionFor, type SpatialExercise } from '../src/game/spatialPractice';
import { bridgeMatches, bridgeHint, editBridge } from '../src/learning/spatial';
import type { Save } from '../src/game/save';

async function centre(control:Locator) {
  return control.evaluate(el=>{
    const b=el.getBoundingClientRect();
    const x=b.x+b.width/2, y=b.y+b.height/2;
    if(b.width<43.8||b.height<43.8||!el.contains(document.elementFromPoint(x,y)))
      throw Error('Not a usable touch target: '+el.outerHTML);
    return {x,y};
  });
}

async function gesture(page:Page,from:Locator,to:Locator,touch:boolean,hover:boolean,cancel=false) {
  const start=await centre(from), end=await centre(to);
  const cdp=touch ? await page.context().newCDPSession(page) : undefined;
  if(cdp) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
    for(let i=1;i<=4;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
      {x:start.x+(end.x-start.x)*i/4,y:start.y+(end.y-start.y)*i/4},
    ]});
  } else {
    await page.mouse.move(start.x,start.y);
    await page.mouse.down();
    await page.mouse.move(end.x,end.y,{steps:4});
  }
  await expect(page.locator('[data-bridge-ghost]')).toHaveCount(1);
  if(hover) await expect(to).toHaveAttribute('data-bridge-hover','true');
  else await expect(to).not.toHaveAttribute('data-bridge-hover','true');
  if(cdp) {
    await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else await page.mouse.up();
  await expect(page.locator('[data-bridge-ghost]')).toHaveCount(0);
}

test('v9.3 bridge: direct drop, move, lift, undo, restore and solve without scoring edits',async({page,browserName},info)=>{
  test.skip(!['chromium-375x667','webkit-844x320'].includes(info.project.name),'phone touch and short landscape fallback');
  test.setTimeout(150000);
  const touch=browserName==='chromium';
  const key=pilotSaveKey('ao');
  const exercise:SpatialExercise={seed:1150,serial:1,level:4,forced:4,avoid:[],policy:9};
  const q=spatialQuestionFor('bridge',exercise);
  if(q.kind!=='bridge') throw Error('bad question');
  const save:Save={...newPilotSave('ao'),sound:false,voice:false,bgmOn:false,seOn:false,reducedFx:true,
    spatialExercises:{bridge:exercise},progressSettings:{preset:'auto',perTheme:{bridge:4}}};
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({key,save,touch})=>{
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));
    if(!touch) {
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,name:string,...rest:unknown[]){
        return name==='webgl2'?null:Reflect.apply(get,this,[name,...rest]);
      } as typeof get;
    }
  },{key,save,touch});
  const read=():Promise<Save>=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);
  const panel=page.locator('.spatial-mission[data-spatial-kind=bridge]');
  const cell=(index:number)=>panel.locator('[data-spatial-cell="'+index+'"]');
  const undo=panel.locator('[data-bridge-tool=undo]');
  const check=panel.locator('[data-bridge-tool=check]');
  const start=async()=>{
    await page.goto('/',{waitUntil:'domcontentloaded'});
    await page.locator('[data-screen=title] .launch').tap();
    await page.locator('[data-screen=home] .brain-link').tap();
    await page.locator('[data-spatial-launch=bridge]').tap();
    await expect(panel.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-renderer',touch?'3d':'fallback',{timeout:30000});
    await expect(panel.locator('[data-bridge-reference] svg')).toBeVisible();
    await expect(panel.locator('.spatial-working [data-spatial-cell]')).toHaveCount(6);
    await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(touch?1:0);
  };
  await start();
  await expect(check).toBeDisabled();
  const first=bridgeHint(q,q.initial)!;
  if(first.edit.type!=='place')throw Error('fixture');
  const source=panel.locator('[data-block-color="'+first.edit.color+'"]');
  const extra=q.target.stacks.findIndex(s=>s.length===0);
  const full=q.initial.stacks.findIndex(s=>s.length===q.maxHeight);
  expect(extra).toBeGreaterThanOrEqual(0);
  expect(full).toBeGreaterThanOrEqual(0);
  if(touch) {
    await gesture(page,source,cell(extra),touch,true,true);
    await expect(cell(extra)).toHaveAttribute('data-height','0');
    await expect(undo).toBeDisabled();
  }
  // Deliberately use an empty-but-valid decoy. Snap and button states
  // depend on geometry only, never on the hidden verdict.
  await gesture(page,source,cell(extra),touch,true);
  await expect(cell(extra)).toHaveAttribute('data-height','1');
  await expect(check).toBeEnabled();
  await gesture(page,cell(extra),cell(full),touch,false);
  await expect(cell(extra)).toHaveAttribute('data-height','1');
  await gesture(page,cell(extra),cell(first.cell),touch,true);
  const added=editBridge(q,q.initial,first.cell,first.edit);
  const savedHouse=async()=> (await read()).spatialExercises?.bridge?.progress?.house;
  await expect.poll(savedHouse).toEqual(added);
  await cell(first.cell).tap();
  await expect.poll(savedHouse).toEqual(q.initial);
  await undo.tap();
  await expect.poll(savedHouse).toEqual(added);
  await undo.tap();
  await expect.poll(savedHouse).toEqual(editBridge(q,q.initial,extra,first.edit));
  await gesture(page,cell(extra),cell(first.cell),touch,true);
  await expect.poll(savedHouse).toEqual(added);
  expect((await read()).spatialScores?.bridge).toBeUndefined();
  await start();
  await expect(cell(first.cell)).toHaveAttribute('data-height',String(added.stacks[first.cell].length));
  let house=added;
  for(let i=0;i<8&&!bridgeMatches(q,house);i++) {
    const next=bridgeHint(q,house)!;
    if(next.edit.type!=='place')throw Error('unexpected undo');
    await panel.locator('[data-block-color="'+next.edit.color+'"]').tap();
    await cell(next.cell).tap();
    house=editBridge(q,house,next.cell,next.edit);
    await expect.poll(savedHouse).toEqual(house);
  }
  expect(house).toEqual(q.target);
  await expect(check).toBeEnabled();
  await check.tap();
  await expect.poll(async()=>(await read()).spatialScores?.bridge?.seen).toBe(1);
  expect((await read()).spatialScores?.bridge?.first).toBe(1);
  expect(errors).toEqual([]);
});
