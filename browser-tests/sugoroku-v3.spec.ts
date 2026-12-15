import { expect, test, type Locator, type Page } from '@playwright/test';
import { currentSugorokuQuestion, makeSugorokuRun, type Save, type SugorokuRun } from '../src/game/save';
import { activePilotKey, newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { boardReducer, currentBoardChallenge, type BoardAction, type BoardSlotId } from '../src/game/sugoroku';
import { isBrain } from '../src/learning/curriculum';
import { isComposeAnswer } from '../src/learning/compose';
import { bridgeHint, bridgeMatches, editBridge } from '../src/learning/spatial';
import { strokes } from '../src/learning/strokes';
import { dotPoints, mazePoint, mazeRoute, solveBrain } from './layout';
import { tracePaths } from './trace';

const board=(page:Page)=>page.locator('[data-screen=sugoroku]');
const question=(field:Locator)=>field.locator('.battle-mission[data-question-slot]');
const home=(page:Page)=>page.locator('[data-screen=home]');
const screen=(page:Page,name:string)=>page.locator('[data-screen="'+name+'"]');
const read=(page:Page,id:PilotId='ao'):Promise<Save|null>=>
  page.evaluate(key=>{const raw=localStorage.getItem(key); return raw ? JSON.parse(raw) : null;},pilotSaveKey(id));
const area=(mission:Locator)=>mission.evaluate(el=> {
  const box=el.getBoundingClientRect();
  return box.left>=-1 && box.right<=innerWidth+1 && box.top>=-1 && box.bottom<=innerHeight+1;
});
const gates=[
  ['departure',0],['power',6],['switch',12],['maze',18],
  ['middle-scan',24],['middle-link',24],['rescue',30],['outfit',36],
  ['final-scan',42],['final-charge',42],
] as const satisfies readonly (readonly [BoardSlotId,number])[];

function fixture(target: BoardSlotId): Save {
  const save={...newPilotSave('ao'),sound:false,voice:false,bgmOn:false,seOn:false,reducedFx:true};
  const run=makeSugorokuRun(save,()=>.583,undefined,3,false);
  let state=run.board;
  for(let i=0;i<100;i++){
    if(state.v!==3) throw Error('expected v3 board');
    const current=currentBoardChallenge(state);
    if(current?.slotId===target) return {...save,sugoroku:{...run,board:state}};
    let action:BoardAction;
    if(state.phase==='idle') action={type:'roll',value:6};
    else if(state.phase==='moving') action={type:'step',turn:state.turn,pos:state.pos};
    else if(state.phase==='branch') action={type:'choose',branch:'reward'};
    else if(current) action={type:'solve',index:state.solved,slotId:current.slotId};
    else throw Error('unreachable test fixture '+target);
    const next=boardReducer(state,action);
    if(next===state) throw Error('rejected fixture action');
    state=next;
  }
  throw Error('fixture search exceeded bound');
}

async function open(page:Page, save?:Save, cpu = false) {
  // The v7.8 flight suite remains a migration test: an already-started V3
  // must finish the old tangram/turntable route, not silently opt into v7.9.
  const empty={...newPilotSave('ao'),sound:false,bgmOn:false,seOn:false,reducedFx:true};
  const original=save??{...empty,sugoroku:makeSugorokuRun(empty,()=>.583,undefined,3,false)};
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(({key,save,cpu})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));
    if (!cpu) return;
    // Actual SVG/CPU fallback, not a mocked board or drawing scheduler.
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...options:unknown[]){
      return kind==='webgl2' ? null : Reflect.apply(original,this,[kind,...options]);
    } as typeof original;
  },{key:pilotSaveKey('ao'),save:original,cpu});
  await page.goto('/');
  await enter(page);
  return errors;
}

async function enter(page:Page) {
  const launch=screen(page,'title').locator('.launch');
  await expect(launch).toBeVisible();
  await launch.tap();
  await expect(home(page)).toBeVisible();
}
async function back(page:Page) {
  await page.locator('.topbar .back').tap();
  await expect(home(page)).toBeVisible();
}
async function choosePilot(page:Page,id:PilotId){
  const button=home(page).locator('[data-pilot-choice="'+id+'"]');
  await button.tap();
  await expect(button).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(key=>localStorage.getItem(key),activePilotKey)).toBe(id);
}

async function getRun(page:Page,id?:PilotId):Promise<SugorokuRun> {
  const run=(await read(page,id))?.sugoroku;
  if(!run) throw Error('expected actual saved run');
  return run;
}
async function expectGate(field:Locator,id:BoardSlotId,pos:number,index:number){
  await expect(field).toHaveAttribute('data-version','3');
  await expect(field).toHaveAttribute('data-pos',String(pos));
  await expect(field).toHaveAttribute('data-phase','question');
  await expect(question(field)).toHaveAttribute('data-question-slot',id);
  await expect(question(field)).toHaveAttribute('data-question-ordinal',String(index));
  const state=(await getRun(field.page())).board;
  expect(currentBoardChallenge(state)?.slotId).toBe(id);
  expect(state.solved).toBe(index);
  expect(state.remaining).toBe(0);
}

async function walkMaze(mission:Locator, max=Infinity) {
  const path=await mazeRoute(mission);
  const grid=mission.locator('svg.maze-board');
  const cols=Number(await grid.getAttribute('data-cols'));
  let expectedFirst:boolean|undefined;
  for(let i=1;i<path.length && i<=max;i++){
    if(i===path.length-1){
      // The eight-second inactivity hint is real assistance, even when
      // a busy test host caused the pause. Check the stored grading basis.
      const before=(await getRun(mission.page())).mazeProgress;
      expectedFirst=!before?.assisted&&(before?.state.bumps??0)===0;
    }
    const delta=path[i]-path[i-1];
    const key=delta===1?'ArrowRight':delta===-1?'ArrowLeft':delta===cols?'ArrowDown':delta===-cols?'ArrowUp':null;
    if(!key) throw Error('nonadjacent maze route step '+path[i-1]+'→'+path[i]);
    await grid.press(key);
    if(i<path.length-1) await expect(mission).toHaveAttribute('data-cell',String(path[i]));
  }
  return expectedFirst;
}

async function touchDots(panel:Locator) {
  const svg=panel.locator('svg.dots-board');
  const count=(await dotPoints(panel)).length;
  for(let i=0;i<count;i++){
    await expect(panel).toHaveAttribute('data-idx',String(i));
    const p=(await dotPoints(panel))[i];
    expect(await svg.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),p),
      'dot '+(i+1)+' may be tapped in the current layout').toBe(true);
    await panel.page().touchscreen.tap(p.x,p.y);
    if(i+1<count){
      await expect(panel).toHaveAttribute('data-idx',String(i+1));
      // This WPE layout can reflow between pointerdown and pointerup.
      // Let the frame settle before measuring the next real touch point.
      await panel.page().waitForTimeout(280);
    }
  }
}

async function solveQuestion(field:Locator,browserName:string,index:number,keyMaze=false,allowSpatial=false) {
  const page=field.page();
  const run=await getRun(page);
  const q=currentSugorokuQuestion(run);
  if(!q) throw Error('missing question '+index);
  if(q.kind==='turntable'||q.kind==='cargo'||q.kind==='share') throw Error('A saved v7.8/v7.9 deck silently opted into later topics');
  if(!allowSpatial&&(q.kind==='bridge'||q.kind==='camera')) throw Error('Existing v7.8 flight was silently changed to a v7.9 spatial question');
  const turntable=currentBoardChallenge(run.board)?.slotId==='final-scan'&&q.kind==='shape';
  const panel=field.locator(turntable?'[data-turntable]':q.kind==='compose'?'[data-compose]':q.kind==='mora'?'[data-screen=mora]':q.kind==='bridge'||q.kind==='camera'?'[data-spatial-kind="'+q.kind+'"]':'.mission-'+q.kind);
  await expect(panel).toBeVisible();
  let expectedMazeFirst:boolean|undefined;
  if(turntable){
    if(q.kind!=='shape' || q.task!=='rotate') throw Error('final slot requires physical rotation');
    const desired=Number(q.target.split('@').at(-1));
    const clockwise=panel.locator('[data-turntable-right]');
    const fit=panel.locator('[data-turntable-fit]');
    await expect(clockwise).toBeInViewport({ratio:.95});
    await expect(fit).toBeInViewport({ratio:.95});
    let angle=run.turntableAngle??0;
    for(let i=0;i<4&&angle!==desired;i++){
      await clockwise.tap();
      angle=((angle+90)%360) as typeof angle;
      await expect.poll(async()=>(await getRun(page)).turntableAngle??0).toBe(angle);
    }
    expect(angle).toBe(desired);
    await fit.tap();
  } else if(q.kind==='bridge'){
    let house=q.initial;
    for(let moves=0;moves<18&&!bridgeMatches(q,house);moves++){
      const next=bridgeHint(q,house);
      if(!next) throw Error('bridge completion requires a legal move');
      await panel.locator(next.edit.type==='place'?'[data-block-color="'+next.edit.color+'"]':'[data-bridge-tool=remove]').tap();
      await panel.locator('[data-spatial-cell="'+next.cell+'"]').tap();
      house=editBridge(q,house,next.cell,next.edit);
    }
    expect(house).toEqual(q.target);
    await expect(panel).not.toHaveAttribute('data-matched', /.+/);
    await expect(panel.locator('[data-bridge-tool=check]')).toBeEnabled();
    await panel.locator('[data-bridge-tool=check]').tap();
  } else if(q.kind==='camera'){
    await expect(panel.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-view','iso');
    await panel.locator('[data-spatial-choice="'+q.answer+'"]').tap();
  } else if(q.kind==='compose'){
    const value=q.choices.find(x=>isComposeAnswer(q,x));
    expect(value).toBeDefined();
    const label=typeof value==='number'?String(value):(value as readonly number[]).join('+');
    const pick=panel.locator('[data-compose-value="'+label+'"] .tap');
    await expect(pick).toBeInViewport({ratio:.95});
    await pick.tap();
    if(q.level===3) await panel.locator('[data-compose-continue] .tap').tap();
  } else if(q.kind==='mora'){
    await expect(panel.locator('.mora-confirm,.mora-lamps')).toHaveCount(0);
    const answers=q.task==='chain'?q.route.slice(1):[q.answer];
    for(const answer of answers) await panel.locator('.mora-pick[data-option="'+answer+'"]').tap();
  } else if(q.kind==='trace'){
    const canvas=page.locator('.trace-pad canvas');
    const glyph=(await canvas.getAttribute('data-glyph'))!;
    await tracePaths(page,browserName,strokes[glyph].map(path=>[path]));
  } else if(q.kind==='dots'&&browserName==='webkit'){
    await touchDots(panel);
  } else if(isBrain(q)){
    if(q.kind==='maze') {
      const planned=await mazeRoute(panel);
      expect(planned.length).toBeGreaterThan(3);
      await expect(panel.locator('svg.maze-board')).toBeInViewport({ratio:.98});
    }
    if(q.kind==='maze' && keyMaze) expectedMazeFirst=await walkMaze(panel);
    else await solveBrain(panel);
  } else if(q.kind==='load'){
    for(let i=1;i<=q.value;i++) await panel.getByLabel('コア '+i,{exact:true}).tap();
    await panel.locator('.charge-launch').tap();
  } else if(q.kind==='pods'){
    await panel.getByLabel('ポッド '+(q.options.indexOf(q.value)+1),{exact:true}).tap();
  } else {
    for(const value of q.kind==='word'?[...q.value]:[String(q.value)])
      await panel.getByLabel(value,{exact:true}).tap();
  }
  await expect.poll(async()=>(await getRun(page)).board.solved,{timeout:23000}).toBe(index+1);
  const saved=await getRun(page);
  expect(saved.pending).toBeUndefined();
  if(saved.board.v!==3) throw Error('run accidentally migrated');
  if(run.board.v!==3) throw Error('expected v3');
  expect(saved.board.completedSlots).toEqual([...run.board.completedSlots,currentBoardChallenge(run.board)?.slotId]);
  return expectedMazeFirst;
}

async function rollSix(field:Locator,position:number){
  const button=field.getByLabel('さいころを ふる');
  await expect(button).toBeInViewport({ratio:.95});
  await expect(field).toHaveAttribute('data-dice-limit','6');
  const before=(await getRun(field.page())).board;
  if(before.v!==3) throw Error('expected v3');
  const watch=await field.evaluateHandle(el=>{
    const snapshots:string[]=[];
    const take=()=> {
      const next=(el.getAttribute('data-phase')??'')+':'+(el.getAttribute('data-pos')??'');
      if(next!==snapshots.at(-1)) snapshots.push(next);
    };
    const observer=new MutationObserver(take);
    observer.observe(el,{attributes:true,attributeFilter:['data-phase','data-pos']});
    take();
    return ()=>{take(); observer.disconnect(); return snapshots;};
  });
  // Fix only the draw from the synchronous real button action, not any timer,
  // step, layout, CUA callback, or equation.
  await button.evaluate(node=>{
    const draw=Math.random;
    try {
      Math.random=()=>.999;
      const el=node.querySelector('input') ?? node as HTMLElement;
      el.click(); el.click();
    } finally {Math.random=draw;}
  });
  const committed=(await getRun(field.page())).board;
  expect(committed).toMatchObject({roll:6,remaining:6,turn:before.turn+1});
  await expect(field).toHaveAttribute('data-phase',/^(branch|question)$/, {timeout:32000});
  await expect(field).toHaveAttribute('data-pos',String(position));
  const history=await watch.evaluate(finish=>finish());
  await watch.dispose();
  const stopped=history.filter(x=>x.startsWith('branch:')||x.startsWith('question:'));
  expect(stopped).toEqual([await field.getAttribute('data-phase')+':'+position]);
  expect(history[0]).toBe('idle:'+(position-6));
  expect(history).toEqual(expect.arrayContaining(Array.from({length:6},(_,i)=>'moving:'+(position-6+i))));
  const landed=(await getRun(field.page())).board;
  expect(landed).toMatchObject({roll:6,remaining:0,turn:before.turn+1});
}

test('v7.8 全6：途中で止まらず10固定スロット・合法迷路・報酬まで',async ({page,browserName},info)=>{
  test.skip(!/^(chromium-390x844|webkit-844x320)$/.test(info.project.name),'全行程は代表縦横各1回');
  test.setTimeout(465000);
  const legacy={...newPilotSave('ao'),sound:true,voice:true,bgmOn:false,seOn:false,reducedFx:true};
  const errors=await open(page,{...legacy,sugoroku:makeSugorokuRun(legacy,()=>.583,true,3,false)});
  await home(page).locator('.patrol').tap();
  const field=board(page);
  let at=0;
  for(const [index,[id,pos]] of gates.entries()){
    if(at!==pos) {
      if(at===0) {
        await expect(field).toHaveAttribute('data-phase','idle');
        const canvas=field.locator('canvas[data-shared-webgl]');
        if(browserName==='chromium' && process.platform==='win32' && !process.env.CI) {
          await expect(canvas).toBeVisible();
          const gpu=await canvas.evaluate(el=>{
            const gl=(el as HTMLCanvasElement).getContext('webgl2')!;
            const ext=gl.getExtension('WEBGL_debug_renderer_info')!;
            return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
          });
          console.log('WebGL2',gpu);
          expect(gpu).toMatch(/Direct3D11/);
          expect(gpu).not.toMatch(/SwiftShader|WARP|Basic Render/i);
        }
        await page.screenshot({path:info.outputPath('v78-board-v3-map.png')});
      }
      await rollSix(field,pos);
      at=pos;
    }
    if(id==='switch') {
      await expect(field).toHaveAttribute('data-phase','branch');
      await field.getByLabel('ごほうびせん').tap();
    }
    await expectGate(field,id,pos,index);
    if(id==='switch') {
      const panel=field.locator('[data-screen=mora]');
      const audio=await page.evaluate(()=>'AudioContext' in window || 'webkitAudioContext' in window);
      await expect(panel).toHaveAttribute(audio?'data-audible':'data-practice','true',{timeout:20000});
      await page.screenshot({path:info.outputPath('v78-shiritori-1tap.png')});
    }
    if(id==='maze') {
      await expect(field.locator('svg.maze-board')).toBeVisible();
      await page.screenshot({path:info.outputPath('v78-mandatory-maze.png')});
    }
    await solveQuestion(field,browserName,index);
  }
  await expect(field).toHaveAttribute('data-phase','complete');
  const final=(await getRun(page)).board;
  expect(final).toMatchObject({v:3,solved:10,rolls:[6,6,6,6,6,6,6],remaining:0});
  expect(final).toMatchObject({completedSlots:gates.map(([id])=>id)});
  await field.locator('.sg-goal').tap();
  await expect(screen(page,'theater')).toBeVisible();
  expect(await read(page)).toMatchObject({plays:1,distance:1,stamps:1,sugorokuReward:{phase:'theater',capsuleIndex:0}});
  expect((await read(page))?.sugoroku).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v7.8 寄り道で文字の連結・コアの充填を完了できる',async ({page,browserName},info)=>{
  test.skip(!/^(chromium-390x844|webkit-844x320)$/.test(info.project.name),'代表縦横で確認');
  test.setTimeout(100000);
  const save=fixture('departure');
  const run=save.sugoroku!;
  let state=run.board;
  const stops:Save[]=[];
  for(let i=0;i<120 && stops.length<2;i++){
    if(state.v!==3) throw Error('expected v3');
    const c=currentBoardChallenge(state);
    if(c?.slotId==='detour-first'||c?.slotId==='detour-third') stops.push({...save,sugoroku:{...run,board:state}});
    state=boardReducer(state,state.phase==='idle'?{type:'roll',value:1}:
      state.phase==='moving'?{type:'step',turn:state.turn,pos:state.pos}:
      state.phase==='branch'?{type:'choose',branch:'reward'}:
      {type:'solve',index:state.solved,slotId:c!.slotId});
  }
  expect(stops).toHaveLength(2);
  const errors=await open(page,stops[0],true);
  for(const [i,stop] of stops.entries()){
    if(i){
      await page.evaluate(({key,stop})=>localStorage.setItem(key,JSON.stringify(stop)),{key:pilotSaveKey('ao'),stop});
      await page.reload();
      await enter(page);
    }
    await home(page).locator('.patrol').tap();
    const field=board(page);
    const state=stop.sugoroku!.board;
    await expectGate(field,i?'detour-third':'detour-first',state.pos,state.solved);
    await solveQuestion(field,browserName,state.solved);
    await expect(field).toHaveAttribute('data-phase','idle');
  }
  expect(errors).toEqual([]);
});

test('v7.8 7画面：必須迷路の途中復帰・一度だけ集計・ふたりの別ルート',async ({page,browserName},info)=>{
  test.setTimeout(190000);
  const errors=await open(page,fixture('maze'));
  await home(page).locator('.patrol').tap();
  const field=board(page);
  await expectGate(field,'maze',18,3);
  const maze=field.locator('[data-screen=maze]');
  const [start,next]=await mazeRoute(maze);
  expect(start).not.toBe(next);
  await expect(maze.locator('svg.maze-board')).toBeInViewport({ratio:.98});
  expect(await area(maze.locator('svg.maze-board'))).toBe(true);
  await expect(maze).toHaveAttribute('data-resumable','true');
  // A visible SVG can still be covered by the neighboring header. Require
  // true hit-testing of the legal adjacent cell before the real touch tap.
  const svg=maze.locator('svg.maze-board');
  await expect.poll(async()=>{
    const point=await mazePoint(maze,next);
    return svg.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),point);
  }).toBe(true);
  const point=await mazePoint(maze,next);
  await page.touchscreen.tap(point.x,point.y);
  await expect(maze).toHaveAttribute('data-cell',String(next));
  await expect(maze).not.toHaveAttribute('data-busy',/.*/);
  await expect.poll(async()=>(await getRun(page)).mazeProgress?.state.trail.at(-1)).toBe(next);
  const partial=await getRun(page);
  await page.reload();
  await enter(page);
  await home(page).locator('.patrol').tap();
  await expectGate(field,'maze',18,3);
  await expect(maze).toHaveAttribute('data-cell',String(next));
  await back(page);
  await choosePilot(page,'riku');
  expect((await read(page,'riku'))?.sugoroku).toBeUndefined();
  await home(page).locator('.patrol').tap();
  await expect(field).toHaveAttribute('data-version','3');
  await expect(question(field)).toHaveAttribute('data-question-slot','departure');
  expect((await getRun(page,'riku')).board).toMatchObject({pos:0,turn:0,solved:0});
  const untouched=await read(page,'riku');
  await back(page);
  await choosePilot(page,'ao');
  await home(page).locator('.patrol').tap();
  await expectGate(field,'maze',18,3);
  await expect(maze).toHaveAttribute('data-cell',String(next));
  expect((await getRun(page)).mazeProgress).toEqual(partial.mazeProgress);
  await page.screenshot({path:info.outputPath('ao-resumed-maze.png'),scale:'css'});
  const expectedFirst=await solveQuestion(field,browserName,3,true);
  expect(expectedFirst).toBeDefined();
  const finished=await read(page);
  expect(finished?.brainStats.maze).toEqual({seen:1,first:Number(expectedFirst)});
  expect(finished?.sugoroku?.mazeProgress).toBeUndefined();
  await page.reload();
  await enter(page);
  await home(page).locator('.patrol').tap();
  await expect(field).toHaveAttribute('data-phase','idle');
  expect((await read(page))?.brainStats.maze).toEqual(finished?.brainStats.maze);
  expect(await read(page,'riku')).toEqual(untouched);
  expect(errors).toEqual([]);
});

test('v7.8 てんしゃだい：ためした向きと得点区分が再開しても残る',async ({page,browserName},info)=>{
  test.skip(!/^(chromium-844x320|webkit-375x560)$/.test(info.project.name),'縦横代表で物理回転を検証');
  test.setTimeout(150000);
  const errors=await open(page,fixture('final-scan'));
  await home(page).locator('.patrol').tap();
  const field=board(page);
  await expectGate(field,'final-scan',42,8);
  const panel=field.locator('[data-turntable]');
  await expect(panel).toBeVisible();
  const q=currentSugorokuQuestion(await getRun(page));
  if(q?.kind!=='shape'||q.task!=='rotate') throw Error('expected turntable puzzle');
  const [part,raw]=q.target.split('@');
  const target=Number(raw);
  const symmetry=part==='zig'?180:360;
  let bad=0;
  if((bad-target)%symmetry===0){
    await panel.locator('[data-turntable-right]').tap();
    bad=90;
  } else {
    // Also exercise the other physical direction before testing the mismatch.
    await panel.locator('[data-turntable-left]').tap();
    await expect(panel).toHaveAttribute('data-turntable-angle','270');
    await panel.locator('[data-turntable-right]').tap();
  }
  await expect(panel).toHaveAttribute('data-turntable-angle',String(bad));
  await panel.locator('[data-turntable-fit]').tap();
  await expect(panel).toHaveAttribute('data-turntable-fit-state','retry');
  expect(await getRun(page)).toMatchObject({cognitiveAssisted:true,turntableAngle:bad});
  await expectGate(field,'final-scan',42,8);
  await page.reload();
  await enter(page);
  await home(page).locator('.patrol').tap();
  await expectGate(field,'final-scan',42,8);
  await expect(panel).toHaveAttribute('data-turntable-angle',String(bad));
  expect((await getRun(page)).cognitiveAssisted).toBe(true);
  await solveQuestion(field,browserName,8);
  await expectGate(field,'final-charge',42,9);
  expect((await read(page))?.brainStats.shape).toEqual({seen:1,first:0});
  expect((await getRun(page)).turntableAngle).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v7.9 新規全6：立体のはし／カメラを含む固定10問と一度だけ報酬',async({page,browserName},info)=>{
  test.skip(info.project.name!=='chromium-390x844','新規全行程の縦型代表');
  test.setTimeout(390000);
  const save:Save={...newPilotSave('ao'),sound:false,voice:false,bgmOn:false,seOn:false,reducedFx:true,
    progressSettings:{preset:'auto',perTheme:{bridge:3,camera:4}}};
  // A saved v7.9 departure must preserve its authored deck under v8.0.
  const errors=await open(page,{...save,sugoroku:makeSugorokuRun(save,()=>.583,undefined,3,1)},true);
  await home(page).locator('.patrol').tap();
  const field=board(page);
  expect((await getRun(page)).spatialVersion).toBe(1);
  let at=0;
  for(const [index,[id,pos]] of gates.entries()){
    if(at!==pos){
      await rollSix(field,pos);
      at=pos;
    }
    if(id==='switch') await field.getByLabel('ごほうびせん').tap();
    await expectGate(field,id,pos,index);
    if(id==='middle-link'||id==='final-scan'){
      const kind=id==='middle-link'?'bridge':'camera';
      const actual=field.locator('.spatial-mission[data-spatial-kind="'+kind+'"]');
      await expect(actual).toHaveAttribute('data-spatial-level',kind==='bridge'?'3':'4');
      await expect(actual.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-renderer','fallback');
      await expect(field).toHaveAttribute('data-spatial-active','true');
      await page.screenshot({path:info.outputPath('v79-v3-'+kind+'.png'),scale:'css'});
    }
    await solveQuestion(field,browserName,index,false,true);
  }
  await expect(field).toHaveAttribute('data-phase','complete');
  expect((await getRun(page)).board).toMatchObject({v:3,solved:10,rolls:[6,6,6,6,6,6,6],completedSlots:gates.map(([id])=>id)});
  await field.locator('.sg-goal').tap();
  await expect(screen(page,'theater')).toBeVisible();
  const after=await read(page);
  expect(after).toMatchObject({plays:1,distance:1,stamps:1,spatialScores:{bridge:{seen:1,first:1},camera:{seen:1,first:1}},
    sugorokuReward:{phase:'theater',capsuleIndex:0}});
  expect(after?.sugoroku).toBeUndefined();
  expect(errors).toEqual([]);
});
