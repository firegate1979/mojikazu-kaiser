import { expect, test, type Locator, type Page } from '@playwright/test';
import { currentSugorokuQuestion, makeSugorokuRun, type Save, type SugorokuRun } from '../src/game/save';
import { activePilotKey, newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { boardReducer, currentBoardChallenge, type BoardAction, type BoardSlotId } from '../src/game/sugoroku';
import { spatialQuestionFor, type SpatialKind, type SpatialExercises, type SpatialScores } from '../src/game/spatialPractice';
import type { ProgressLevel, ProgressSettings } from '../src/game/progressSettings';
import {
  bridgeHint, bridgeMatches, editBridge, sameProjection, projectHouse, spatialStations,
  type BridgeEdit, type BridgeQuestion, type CameraQuestion, type BlockHouse,
} from '../src/learning/spatial';

type PilotSave=Save&{progressSettings?:ProgressSettings;spatialExercises?:SpatialExercises;spatialScores?:SpatialScores};
const screen=(page:Page,name:string)=>page.locator('[data-screen="'+name+'"]');
const base=(page:Page)=>screen(page,'home');
const panel=(page:Page,kind:SpatialKind)=>page.locator('.spatial-mission[data-spatial-kind="'+kind+'"]');
const rail=(page:Page)=>screen(page,'sugoroku');
const read=(page:Page,id:PilotId='ao'):Promise<PilotSave|null>=>
  page.evaluate(key=>{const value=localStorage.getItem(key);return value?JSON.parse(value):null;},pilotSaveKey(id));
const ready=(page:Page)=>base(page).locator('.patrol');
const small=/^(chromium-375x560|webkit-844x320)$/;
const clean=(id:PilotId):PilotSave=>({...newPilotSave(id),sound:false,voice:false,bgmOn:false,seOn:false,reducedFx:true});

async function launch(page:Page) {
  await screen(page,'title').locator('.launch').tap();
  await expect(base(page)).toBeVisible();
}
async function setup(page:Page,ao:PilotSave,cpu:boolean,animated=false,riku?:PilotSave) {
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.emulateMedia({reducedMotion:animated?'no-preference':'reduce'});
  await page.addInitScript(({ako,are,ao,riku,cpu})=>{
    if(localStorage.getItem(ako)===null)localStorage.setItem(ako,JSON.stringify(ao));
    if(riku && localStorage.getItem(are)===null)localStorage.setItem(are,JSON.stringify(riku));
    if(!cpu) return;
    // Use the actual browser SVG fallback, not a replacement puzzle.
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,name:string,...args:unknown[]){
      return name==='webgl2'?null:Reflect.apply(get,this,[name,...args]);
    } as typeof get;
  },{ako:pilotSaveKey('ao'),are:pilotSaveKey('riku'),ao,riku,cpu});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await launch(page);
  return errors;
}
async function goHome(page:Page){
  const back=page.locator('.topbar .back');
  await back.press('Enter');
  const brain=screen(page,'brain');
  await expect(base(page).or(brain)).toBeVisible();
  if(await brain.isVisible()) await back.press('Enter');
  await expect(base(page)).toBeVisible();
}
async function practice(page:Page,kind:SpatialKind,solved=false) {
  await base(page).locator('.brain-link').tap();
  const link=screen(page,'brain').locator('[data-spatial-launch="'+kind+'"]');
  await expect(link).toContainText(spatialStations[kind]);
  await link.tap();
  await expect(screen(page,'spatial-practice')).toHaveAttribute('data-spatial-mode',solved?'answered':'practice');
  const q=panel(page,kind);
  if(!solved) await expect(q).toBeVisible();
  return q;
}
async function trial(page:Page,kind:SpatialKind,id:PilotId='ao'){
  const exercise=(await read(page,id))?.spatialExercises?.[kind];
  if(!exercise) throw Error('missing '+kind+' saved exercise');
  return exercise;
}
async function assertRenderer(mission:Locator,cpu:boolean){
  const page=mission.page();
  const display=mission.locator('[data-spatial-presentation]');
  await expect(display).toBeInViewport({ratio:.93});
  await expect(display).toHaveAttribute('data-spatial-renderer',cpu?'fallback':'3d',{timeout:22000});
  if(cpu){
    await expect(display.locator('[data-spatial-svg]')).toBeVisible();
    // Rail battles may reuse their own surface outside this panel.
    await expect(display.locator('canvas[data-spatial-scene]')).toHaveCount(0);
  }else{
    await expect(display.locator('canvas[data-shared-webgl][data-spatial-scene]')).toBeVisible();
    await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(1);
  }
  const childText=await mission.evaluate(el=>[
    (el as HTMLElement).innerText,
    ...Array.from(el.querySelectorAll('[aria-label]'),x=>x.getAttribute('aria-label')),
  ].join(' '));
  expect(childText).not.toMatch(/\p{Script=Han}/u);
  return display;
}
async function tapsReady(controls:Locator){
  const boxes=await controls.evaluateAll(els=>els.map(item=>{
    const r=item.getBoundingClientRect();
    const width=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0));
    const height=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
    return {width:r.width,height:r.height,inView:width*height/(r.width*r.height),
      role:item.nodeName,label:item.getAttribute('aria-label')};
  }));
  expect(boxes.length).toBeGreaterThan(0);
  for(const box of boxes){
    expect(box).toMatchObject({role:'BUTTON',label:expect.stringMatching(/\S/)});
    expect(box.width).toBeGreaterThanOrEqual(43.8);
    expect(box.height).toBeGreaterThanOrEqual(43.8);
    expect(box.inView).toBeGreaterThanOrEqual(.93);
  }
}
async function touch(control:Locator){
  await expect(control).toBeEnabled();
  const point=await control.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {x,y,hit:el.contains(document.elementFromPoint(x,y))};
  });
  expect(point.hit,'the actual button receives this native masked hit').toBe(true);
  await control.page().touchscreen.tap(point.x,point.y);
}
async function parseKind(page:Page,kind:'bridge',pilot?:PilotId):Promise<BridgeQuestion>;
async function parseKind(page:Page,kind:'camera',pilot?:PilotId):Promise<CameraQuestion>;
async function parseKind(page:Page,kind:SpatialKind,pilot?:PilotId){
  const q=spatialQuestionFor(kind,await trial(page,kind,pilot));
  if(q.kind!==kind) throw Error('saved question kind changed');
  return q;
}
async function toolsChange(mission:Locator,q:BridgeQuestion,old:BlockHouse,cell:number,edit:BridgeEdit){
  const ctrl=mission.locator(edit.type==='remove'?'[data-bridge-tool=remove]':'[data-block-color="'+edit.color+'"]');
  if(await ctrl.getAttribute('aria-pressed')!=='true') await touch(ctrl);
  await expect(ctrl).toHaveAttribute('aria-pressed','true');
  const square=mission.locator('[data-spatial-cell="'+cell+'"]');
  await touch(square);
  const next=editBridge(q,old,cell,edit);
  await expect(square).toHaveAttribute('data-height',String(next.stacks[cell].length));
  const cap=next.stacks[cell].at(-1);
  if(cap) await expect(square).toHaveAttribute('data-top-color',cap);
  else await expect(square).not.toHaveAttribute('data-top-color',/.*/);
  return next;
}
async function fillBridge(mission:Locator,q:BridgeQuestion,initial:BlockHouse){
  let working=initial;
  for(let step=0;!bridgeMatches(q,working)&&step<18;step++){
    const next=bridgeHint(q,working);
    if(!next) throw Error('a valid different bridge must admit a legal edit');
    working=await toolsChange(mission,q,working,next.cell,next.edit);
  }
  expect(working).toEqual(q.target);
  await expect(mission).not.toHaveAttribute('data-matched', /.+/);
  await expect(mission.locator('[data-bridge-tool=check]')).toBeEnabled();
  return working;
}
async function revealHistory(mission:Locator){
  return mission.evaluateHandle(root=>{
    const records:Array<{phase:string|null;view:string|null;inspect:string|null;camera:string|null;train:string|null;one:number}>=[];
    function collect(){
      const art=root.querySelector('[data-spatial-presentation]');
      const sample={
        phase:root.getAttribute('data-spatial-phase'),
        view:art?.getAttribute('data-spatial-view')??null,
        inspect:art?.getAttribute('data-spatial-inspect')??null,
        camera:art?.querySelector('[data-spatial-camera]')?.getAttribute('data-spatial-camera')??null,
        train:art?.querySelector('[data-spatial-train]')?.getAttribute('data-spatial-train')??null,
        one:document.querySelectorAll('canvas[data-shared-webgl]').length,
      };
      if(JSON.stringify(records.at(-1))!==JSON.stringify(sample))records.push(sample);
    }
    const watcher=new MutationObserver(collect);
    watcher.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:
      ['data-spatial-phase','data-spatial-view','data-spatial-camera','data-spatial-train','data-spatial-inspect','data-spatial-renderer']});
    collect();
    return ()=>{watcher.disconnect();return records;};
  });
}
async function pressAndObserve(mission:Locator,control:Locator,kind:SpatialKind,plane?:string,animated=false){
  const logger=await revealHistory(mission);
  await touch(control);
  // The render lives briefly before saving the completion panel. The
  // observer sees the genuine DOM state even on reduced-motion devices.
  await expect.poll(async()=>Boolean((await trial(mission.page(),kind)).answered),{timeout:20000}).toBe(true);
  const records=await logger.evaluate(close=>close());
  await logger.dispose();
  expect(records.some(frame=>frame.phase==='reveal'&&frame.view===(plane??'iso')&&frame.one<=1)).toBe(true);
  if(kind==='bridge') {
    expect(records.some(frame=>frame.phase==='reveal'&&
      (frame.train==='crossing'||frame.train==='arrived'))).toBe(true);
    if(animated) expect(records.some(frame=>frame.phase==='reveal'&&frame.train==='crossing')).toBe(true);
  } else {
    expect(records.some(frame=>frame.phase==='play'&&frame.view!=='iso')).toBe(false);
    expect(records.some(frame=>frame.phase==='reveal'&&frame.camera===plane)).toBe(true);
  }
}

for(const level of [1,2,3,4] as const) test('v7.9 立体 Lv'+level+'：はしを直す・実カメラの違い・保存',async({page,browserName},info)=>{
  test.skip(!small.test(info.project.name),'最短縦Chromeの共有3D・最短横WebKitのSVGを代表');
  test.setTimeout(300000);
  const cpu=browserName==='webkit', animated=level===4;
  const initial=clean('ao');
  initial.reducedFx=!animated;
  initial.progressSettings={preset:'auto',perTheme:{bridge:level,camera:level}};
  const errors=await setup(page,initial,cpu,animated);
  let bridge=await practice(page,'bridge');
  const q=await parseKind(page,'bridge');
  expect(q.level).toBe(level);
  await expect(bridge).toHaveAttribute('data-spatial-level',String(level));
  const art=await assertRenderer(bridge,cpu);
  if(!cpu && !process.env.CI && process.platform==='win32'){
    const renderer=await art.locator('canvas[data-shared-webgl]').evaluate(canvas=>{
      const gl=(canvas as HTMLCanvasElement).getContext('webgl2')!;
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL);
    });
    console.log(renderer);
    expect(renderer).toMatch(/Direct3D11/);
    expect(renderer).not.toMatch(/SwiftShader|Basic Render Driver|WARP/i);
  }
  await expect(bridge.locator('[data-bridge-reference] svg')).toBeVisible();
  await tapsReady(bridge.locator('[data-spatial-cell],[data-block-color],[data-bridge-tool]'));
  const check=bridge.locator('[data-bridge-tool=check]');
  await expect(check).toBeDisabled();
  if(level===1){
    const fixed=q.initial.stacks.findIndex(stack=>stack.length>0);
    expect(fixed).toBeGreaterThanOrEqual(0);
    expect(await toolsChange(bridge,q,q.initial,fixed,{type:'remove'})).toBe(q.initial);
  }
  const first=bridgeHint(q,q.initial);
  if(!first||first.edit.type!=='place') throw Error('missing legal initial block');
  let current=await toolsChange(bridge,q,q.initial,first.cell,first.edit);
  const added=current;
  await expect.poll(async()=>(await trial(page,'bridge')).progress?.house).toEqual(added);
  if(level<=2){
    const square=bridge.locator('[data-spatial-cell="'+first.cell+'"]');
    await touch(square);
    await expect(square).toHaveAttribute('data-height','0');
    current=(await trial(page,'bridge')).progress!.house!;
  }else current=await toolsChange(bridge,q,current,first.cell,{type:'remove'});
  expect(current).toEqual(q.initial);
  await touch(bridge.locator('[data-bridge-tool=undo]'));
  await expect(bridge.locator('[data-spatial-cell="'+first.cell+'"]')).toHaveAttribute('data-height',String(added.stacks[first.cell].length));
  current=added;
  const attempt=(await trial(page,'bridge')).serial;
  if(level===4) {
    await page.reload({waitUntil:'domcontentloaded'});
    await launch(page);
    bridge=await practice(page,'bridge');
    expect((await trial(page,'bridge')).serial).toBe(attempt);
    expect((await trial(page,'bridge')).progress?.house).toEqual(added);
    await expect(bridge.locator('[data-spatial-cell="'+first.cell+'"]')).toHaveAttribute('data-height',String(added.stacks[first.cell].length));
  }
  current=await fillBridge(bridge,q,current);
  if(q.palette.length>1) {
    // Same heights are insufficient: the upper block's color still matters.
    const intended=q.target.stacks[first.cell].at(-1)!;
    const incorrect=q.palette.find(color=>color!==intended)!;
    current=await toolsChange(bridge,q,current,first.cell,{type:'remove'});
    current=await toolsChange(bridge,q,current,first.cell,{type:'place',color:incorrect});
    expect(current.stacks.map(s=>s.length)).toEqual(q.target.stacks.map(s=>s.length));
    await expect(bridge.locator('[data-bridge-tool=check]')).toBeEnabled();
    current=await fillBridge(bridge,q,current);
  }
  await pressAndObserve(bridge,bridge.locator('[data-bridge-tool=check]'),'bridge',undefined,animated);
  expect((await read(page))?.spatialScores?.bridge).toMatchObject({seen:1,first:1});
  await goHome(page);
  let camera=await practice(page,'camera');
  let photo=await parseKind(page,'camera');
  expect(photo.level).toBe(level);
  expect(sameProjection(projectHouse(photo.house,photo.plane),photo.choices[photo.answer])).toBe(true);
  await expect(camera).toHaveAttribute('data-spatial-level',String(level));
  const display=await assertRenderer(camera,cpu);
  await expect(display).toHaveAttribute('data-spatial-view','iso');
  await expect(display.locator('[data-camera-observer]')).toHaveAttribute('data-camera-observer',photo.plane);
  await expect(display.locator('[data-camera-base]')).toHaveAttribute('data-camera-base',photo.plane==='top'?'drone':'mat');
  const choices=camera.locator('[data-spatial-choice]');
  await expect(choices).toHaveCount(photo.choices.length);
  const kana={red:'あか',blue:'あお',green:'みどり',yellow:'きいろ'} as const;
  const correct=photo.choices[photo.answer];
  const described=Array.from({length:correct.height},(_,i)=>correct.cells
    .slice(i*correct.width,(i+1)*correct.width).map(c=>c?kana[c]:'すきま').join('、')).join('。');
  await expect(choices.nth(photo.answer)).toHaveAccessibleName((photo.answer+1)+' ばん、'+described);
  await expect(camera.locator('[data-choice-state]')).toHaveCount(0);
  await tapsReady(choices);
  if(level===4){
    const other=photo.planes.find(p=>p!==photo.plane)!;
    const control=camera.locator('[data-spatial-plane="'+other+'"]');
    await touch(control);
    await expect(control).toHaveAttribute('aria-pressed','true');
    await expect(display).toHaveAttribute('data-spatial-view','iso');
    await expect.poll(async()=>(await trial(page,'camera')).progress?.plane).toBe(other);
    await page.reload({waitUntil:'domcontentloaded'});
    await launch(page);
    camera=await practice(page,'camera');
    await expect(camera.locator('[data-spatial-plane="'+other+'"]')).toHaveAttribute('aria-pressed','true');
    expect((await parseKind(page,'camera')).id).toBe(photo.id);
  }
  if(level===2){
    const wrong=choices.nth((photo.answer+1)%photo.choices.length);
    await touch(wrong);
    const gate=page.locator('[data-answer-scaffold]');
    await expect(gate).toHaveAttribute('data-phase','hint');
    await expect(camera.locator('[data-choice-state]')).toHaveCount(0);
    await expect.poll(async()=>(await trial(page,'camera')).progress?.wrong).toBe(1);
    await expect(gate).toHaveAttribute('data-revision','1');
    const original=photo;
    photo=await parseKind(page,'camera');
    expect(photo.id).not.toBe(original.id);
    expect(photo.plane).toBe(original.plane);
    await expect(gate).toHaveAttribute('data-misses','1');
    await assertRenderer(camera,cpu);
    await expect(camera.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-view','iso');
  }
  await pressAndObserve(camera,camera.locator('[data-spatial-choice="'+photo.answer+'"]'),'camera',photo.plane);
  const after=await read(page);
  expect(after?.spatialScores?.camera).toMatchObject({seen:1,first:level===2?0:1});
  expect(after?.spatialScores?.bridge).toMatchObject({seen:1,first:1});
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(screen(page,'title')).toBeVisible();
  expect((await trial(page,'camera')).answered).toBe(true);
  expect((await read(page))?.spatialScores).toEqual(after?.spatialScores);
  if(cpu&&level===1){
    // Representative UI reopening of the already-completed saved problem.
    await launch(page);
    await practice(page,'camera',true);
    expect((await read(page))?.spatialScores).toEqual(after?.spatialScores);
  }
  expect(errors).toEqual([]);
});

async function viewParent(page:Page) {
  await base(page).page().locator('.topbar .gear').press('Enter');
  const gate=screen(page,'gate');
  await expect(gate).toBeVisible();
  const [x,y]=(await gate.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await gate.locator('#gate-answer').fill(String(x*y));
  await gate.locator('.gate button').press('Enter');
  const settings=screen(page,'settings');
  await expect(settings.locator('[data-parent-progress]')).toBeVisible();
  return settings;
}
async function chooseTheme(settings:Locator,kind:SpatialKind,x:ProgressLevel|'auto'){
  const drawer=settings.locator('details[data-progress-themes]');
  if(await drawer.getAttribute('open')===null) await drawer.locator('summary').tap();
  const menu=drawer.locator('[data-progress-theme="'+kind+'"]');
  await menu.selectOption(String(x));
  await expect(menu).toHaveValue(String(x));
}
async function pilot(page:Page,id:PilotId){
  const control=base(page).locator('[data-pilot-choice="'+id+'"]');
  await control.tap();
  await expect(control).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(key=>localStorage.getItem(key),activePilotKey)).toBe(id);
}
function seek(run:SugorokuRun,target:BoardSlotId):SugorokuRun{
  let board=run.board;
  for(let i=0;i<110;i++){
    if(board.v!==3) throw Error('fixture requires a legal v3 state');
    const here=currentBoardChallenge(board);
    if(here?.slotId===target) return {...run,board};
    let action:BoardAction;
    if(board.phase==='idle') action={type:'roll',value:6};
    else if(board.phase==='moving') action={type:'step',pos:board.pos,turn:board.turn};
    else if(board.phase==='branch') action={type:'choose',branch:'reward'};
    else if(here) action={type:'solve',index:board.solved,slotId:here.slotId};
    else throw Error('unreachable fixture '+target);
    const next=boardReducer(board,action);
    if(next===board) throw Error('reducer refused fixture action');
    board=next;
  }
  throw Error('fixture traversal exceeded bound');
}
async function resumeFixture(page:Page,slot:BoardSlotId){
  const state=await read(page);
  if(!state?.sugoroku) throw Error('a genuine stored run must already exist');
  const next={...state,sugoroku:seek(state.sugoroku,slot)};
  // The fixtures just advance through legal movements/solves, without
  // replacing the seed, profile, route, saved difficulty or App controls.
  await page.evaluate(({key,raw})=>localStorage.setItem(key,JSON.stringify(raw)),{key:pilotSaveKey('ao'),raw:next});
  await page.reload({waitUntil:'domcontentloaded'});
  await launch(page);
  await ready(page).tap();
  await expect(rail(page).locator('.battle-mission')).toHaveAttribute('data-question-slot',slot);
  return rail(page);
}
function nativeInput(control:Locator){
  return control.locator('input').or(control.and(control.page().locator('button')));
}

test('v7.9 親の個別指定：あお・りくの練習／盤・次の出発駅を独立',async({page},info)=>{
  test.skip(!small.test(info.project.name),'親と盤の統合は代表縦横');
  test.setTimeout(280000);
  const errors=await setup(page,{...clean('ao'),distance:4},true,false,{...clean('riku'),distance:1});
  let settings=await viewParent(page);
  await expect(settings).toHaveAttribute('data-parent-pilot','ao');
  await chooseTheme(settings,'bridge',4);
  await chooseTheme(settings,'camera',2);
  await settings.locator('[data-progress-route-line]').selectOption('1');
  expect((await read(page))?.progressSettings?.route).toBeUndefined();
  await settings.locator('[data-progress-route-stop]').selectOption('15');
  await expect(settings.locator('[data-progress-earned]')).toHaveAttribute('data-progress-earned','4');
  await expect(settings.locator('[data-progress-route]')).toHaveAttribute('data-progress-route','15');
  expect((await read(page))?.progressSettings).toMatchObject({perTheme:{bridge:4,camera:2},route:15});
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot','riku');
  await expect(page.locator('main')).toHaveAttribute('data-pilot','ao');
  await expect(settings.locator('[data-progress-earned]')).toHaveAttribute('data-progress-earned','1');
  await expect(settings.locator('[data-progress-route]')).toHaveAttribute('data-progress-route','auto');
  await chooseTheme(settings,'camera',3);
  expect((await read(page,'riku'))?.progressSettings?.perTheme).toEqual({camera:3});
  expect((await read(page))?.progressSettings?.perTheme).toEqual({bridge:4,camera:2});
  await goHome(page);
  await base(page).locator('.map-link').tap();
  const map=screen(page,'map');
  await expect(map).toHaveAttribute('data-route-limit','15');
  await expect(nativeInput(map.locator('[data-station-index="15"]'))).toBeEnabled();
  await expect(nativeInput(map.locator('[data-station-index="16"]'))).toBeDisabled();
  await goHome(page);
  await practice(page,'bridge');
  expect((await parseKind(page,'bridge')).level).toBe(4);
  await goHome(page);
  await pilot(page,'riku');
  await practice(page,'bridge');
  expect((await parseKind(page,'bridge','riku')).level).toBe(1);
  await goHome(page);
  await practice(page,'camera');
  expect((await parseKind(page,'camera','riku')).level).toBe(3);
  await goHome(page);
  await ready(page).tap();
  await expect(rail(page).locator('.battle-mission')).toHaveAttribute('data-question-slot','departure');
  const riku=await read(page,'riku');
  expect(riku?.sugoroku).toMatchObject({atDistance:1,spatialVersion:3});
  await goHome(page);
  await pilot(page,'ao');
  await ready(page).tap();
  await expect(rail(page).locator('.battle-mission')).toHaveAttribute('data-question-slot','departure');
  expect((await read(page))?.sugoroku).toMatchObject({atDistance:15,spatialVersion:3});
  expect((await read(page))?.distance).toBe(4);

  const field=await resumeFixture(page,'middle-link');
  const bridge=panel(page,'bridge');
  await expect(bridge).toHaveAttribute('data-spatial-level','4');
  const live=currentSugorokuQuestion((await read(page))?.sugoroku!);
  if(live?.kind!=='bridge') throw Error('expected new-board bridge');
  const move=bridgeHint(live,live.initial);
  if(!move)throw Error('expected bridge to need construction');
  const partial=await toolsChange(bridge,live,live.initial,move.cell,move.edit);
  await goHome(page);
  settings=await viewParent(page);
  await chooseTheme(settings,'bridge',2);
  await chooseTheme(settings,'camera',4);
  await settings.locator('[data-progress-route-action=auto]').tap();
  await expect(settings.locator('[data-progress-route]')).toHaveAttribute('data-progress-route','auto');
  expect((await read(page))?.sugoroku?.atDistance).toBe(15);
  await goHome(page);
  await ready(page).tap();
  await expect(field.locator('.battle-mission')).toHaveAttribute('data-question-slot','middle-link');
  await expect(bridge).toHaveAttribute('data-spatial-level','4');
  await expect(bridge.locator('[data-spatial-cell="'+move.cell+'"]')).toHaveAttribute('data-height',String(partial.stacks[move.cell].length));
  expect(currentSugorokuQuestion((await read(page))?.sugoroku!)).toEqual(live);
  await fillBridge(bridge,live,partial);
  await bridge.locator('[data-bridge-tool=check]').tap();
  await expect.poll(async()=>(await read(page))?.sugoroku?.board.solved).toBe(6);
  expect((await read(page))?.spatialScores?.bridge).toMatchObject({seen:1,first:1});
  await resumeFixture(page,'final-scan');
  const camera=panel(page,'camera');
  await expect(camera).toHaveAttribute('data-spatial-level','4');
  const optics=currentSugorokuQuestion((await read(page))?.sugoroku!);
  if(optics?.kind!=='camera')throw Error('expected new-board camera');
  await camera.locator('[data-spatial-choice="'+optics.answer+'"]').tap();
  await expect.poll(async()=>(await read(page))?.sugoroku?.board.solved).toBe(9);
  await expect(field.locator('.battle-mission')).toHaveAttribute('data-question-slot','final-charge');
  expect((await read(page))?.spatialScores?.camera).toMatchObject({seen:1,first:1});
  expect((await read(page))?.distance).toBe(4);
  expect(await read(page,'riku')).toEqual(riku);
  expect(errors).toEqual([]);
});

test('v7.9 旧v3：既存盤の向き合わせを新カメラに置き換えない',async({page},info)=>{
  test.skip(!small.test(info.project.name),'版の移行は代表縦横');
  test.setTimeout(85000);
  const save=clean('ao');
  save.progressSettings={preset:'challenge',perTheme:{bridge:4,camera:4},route:16};
  save.sugoroku=seek(makeSugorokuRun(save,()=>.583,undefined,3,false),'final-scan');
  const previous=currentSugorokuQuestion(save.sugoroku);
  const errors=await setup(page,save,true);
  await ready(page).tap();
  const field=rail(page);
  await expect(field).toHaveAttribute('data-version','3');
  await expect(field.locator('.battle-mission')).toHaveAttribute('data-question-slot','final-scan');
  const dial=field.locator('[data-turntable]');
  await expect(dial).toBeVisible();
  await expect(panel(page,'camera')).toHaveCount(0);
  await dial.locator('[data-turntable-right]').tap();
  expect((await read(page))?.sugoroku).toMatchObject({atDistance:0,turntableAngle:90});
  expect((await read(page))?.sugoroku?.spatialVersion).toBeUndefined();
  expect(currentSugorokuQuestion((await read(page))?.sugoroku!)).toEqual(previous);
  expect(errors).toEqual([]);
});

test('v7.9 盤の立体は共有3D一枚、解いたら実レールへ戻る',async({page},info)=>{
  test.skip(info.project.name!=='chromium-844x320','短横のWebGL代表1端末');
  test.setTimeout(115000);
  const save=clean('ao');
  save.progressSettings={preset:'auto',perTheme:{bridge:4}};
  save.sugoroku=seek(makeSugorokuRun(save,()=>.583,undefined,3,1),'middle-link');
  const q=currentSugorokuQuestion(save.sugoroku);
  if(q?.kind!=='bridge')throw Error('expected new-board bridge');
  const errors=await setup(page,save,false);
  await ready(page).tap();
  const field=rail(page), mission=panel(page,'bridge');
  await expect(field).toHaveAttribute('data-spatial-active','true');
  await expect(field.locator('.sg-map [data-rail-stage]')).toHaveCount(0);
  await expect(field.locator('canvas[data-mission-pair]')).toHaveAttribute('data-mission-pair','split');
  const art=await assertRenderer(mission,false);
  await expect(art.locator('canvas[data-shared-webgl]')).toHaveCount(1);
  await fillBridge(mission,q,q.initial);
  await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(1);
  await mission.locator('[data-bridge-tool=check]').tap();
  await expect.poll(async()=>(await read(page))?.sugoroku?.board.solved).toBe(6);
  await expect(field).not.toHaveAttribute('data-spatial-active',/.*/);
  await expect(field.locator('.sg-map [data-rail-stage="3d"] canvas[data-shared-webgl]')).toBeVisible({timeout:22000});
  await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(1);
  expect((await read(page))?.spatialScores?.bridge).toMatchObject({seen:1,first:1});
  expect(errors).toEqual([]);
});
