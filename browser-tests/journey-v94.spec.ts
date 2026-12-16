import { expect, test, type Locator, type Page } from '@playwright/test';
import { acknowledgeGate } from '../src/game/journeyV1';
import { pilotSaveKey } from '../src/game/pilotProfiles';
import { progression } from '../src/game/progressionV91';
import { completeSugoroku, currentSugorokuQuestion, makeSugorokuRun, startJourney, type Save } from '../src/game/save';
import { boardReducer } from '../src/game/sugoroku';
import { readWanted } from '../src/game/wanted';
import { choosePilot, empty, enter, home, launchBoard, prepare, questionSlot, run, screen, seek, stored, toHome } from './tier1';

const gate = (page:Page) => screen(page,'journey-gate');
const shared = 'canvas[data-shared-webgl]';
const oceanGate = {owner:'ao',serial:1,from:'ocean',to:'dino',kind:'next'};
const die = (field:Locator) => field.getByLabel('さいころを ふる');
const draw = () => .583;

// Every checkpoint is obtained from the real board reducer. No query string,
// developer switch, forged pos/roll fields or challenge callbacks.
function completeBoard(save:Save):Save {
  const last=seek(save.sugoroku!,'final-charge');
  const board=boardReducer(last.board,{type:'solve',slotId:'final-charge',index:last.board.solved});
  expect(board.phase).toBe('complete');
  return {...save,sugoroku:{...last,board}};
}

function gateSave():Save {
  const paid=completeSugoroku(completeBoard(startJourney(empty('ao'),'ao',draw)),draw);
  expect(paid.journeyV1?.pendingGate).toEqual(oceanGate);
  // Resume at the saved checkpoint immediately after acknowledging the receipt.
  return {...paid,sugorokuReward:undefined};
}

function dinoSave():Save {
  const save=gateSave();
  const next=acknowledgeGate(save,'ao',save.journeyV1!.pendingGate!);
  const result=startJourney(next,'ao',draw);
  expect(result.sugoroku?.journeyRide).toMatchObject({worldId:'dino',serial:2,owner:'ao',mode:'frontier'});
  return result;
}

function beforeFork():Save {
  const save=dinoSave(), course=save.sugoroku!;
  const {board}=seek(course,'power');
  const idle=boardReducer(board,{type:'solve',index:board.solved,slotId:'power'});
  expect(idle).toMatchObject({pos:6,phase:'idle',solved:2});
  return {...save,sugoroku:{...course,board:idle}};
}

async function boot(page:Page, save:Save, cpu:boolean) {
  // Count successful context allocations, including detached canvases.
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    const seen=new Set<WebGL2RenderingContext>();
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]) {
      const value=Reflect.apply(get,this,[kind,...args]);
      if(value&&kind==='webgl2')seen.add(value);
      return value;
    } as typeof get;
    Object.defineProperty(window,'__contexts94',{get:()=>seen.size});
  });
  const errors=await prepare(page,save,cpu,empty('riku'));
  await expect(home(page).locator('.stage-picker,.sg-tabs')).toHaveCount(0);
  return errors;
}
async function gpu(page:Page,cpu:boolean) {
  expect(await page.evaluate(()=>Reflect.get(window,'__contexts94'))).toBe(cpu?0:1);
  if(!cpu) {
    const surface=page.locator(shared);
    await expect(surface).toHaveCount(1);
    await expect(surface).toHaveAttribute('data-renderer',/^(webgl|bloom)$/);
    expect(await surface.evaluate((canvas:HTMLCanvasElement)=>{
      const gl=canvas.getContext('webgl2');
      return !!gl && !gl.isContextLost() && gl.drawingBufferWidth>0 && gl.drawingBufferHeight>0;
    })).toBe(true);
  }
}
async function shot(page:Page,label:string) {
  if(process.env.MK_SHOTS) await page.screenshot({
    path:process.env.MK_SHOTS+'/'+test.info().project.name+'-v94-'+label+'.png',scale:'css',
  });
}
async function reload(page:Page) {
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
}
async function ready(field:Locator,slot:string) {
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot',slot,{timeout:35000});
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready',{timeout:20000});
}
async function claim(field:Locator) {
  const page=field.page();
  await expect(field).toHaveAttribute('data-phase','complete',{timeout:35000});
  await expect(field.locator('.sg-goal')).toBeInViewport({ratio:.95});
  // A second activation in the same turn must not pay twice.
  const skipped=await field.locator('.sg-goal').evaluateHandle(node=>{
    let seen=false;
    const observer=new MutationObserver(()=>{
      const control=document.querySelector<HTMLElement>('[data-screen=theater] [aria-label="スキップ"]');
      if(control){
        seen=true; observer.disconnect();
        (control.querySelector('input')??control).click();
      }
    });
    observer.observe(document.body,{subtree:true,childList:true});
    const button=node.querySelector('input')??node as HTMLElement;
    button.click(); button.click();
    return ()=>{observer.disconnect();return seen;};
  });
  const pilot=screen(page,'pilot');
  await expect(pilot).toBeVisible({timeout:30000});
  expect(await skipped.evaluate(read=>read())).toBe(true);
  return pilot;
}
async function receipt(page:Page) {
  const tray=screen(page,'patrol-rewards');
  await expect(tray.locator('[data-punch=done]')).toBeAttached({timeout:30000});
  await expect(gate(page)).toHaveCount(0);
  return tray;
}
async function opened(page:Page) {
  const panel=gate(page);
  await expect(panel).toHaveAttribute('data-gate-from','ocean');
  await expect(panel).toHaveAttribute('data-gate-to','dino');
  await expect(panel).toHaveAttribute('data-gate-phase','opened');
  await expect(panel.locator('[data-gate-home]')).toBeInViewport({ratio:.95});
  await expect(panel.locator('[data-gate-next]')).toBeInViewport({ratio:.95});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  return panel;
}
test.afterEach(async({page})=>expect(await page.pageErrors()).toEqual([]));

test('v9.4 海の最終二問 → 一度だけ精算 → 手配戦の逃走 → 報酬 → 再読込・交代 → 開門 → 森',async({page,browserName})=>{
  test.setTimeout(240000);
  const cpu=browserName==='webkit';
  // WebKit advances only the 30s wait. Real GL keeps its native RAF clock
  // throughout the final camera animation, battle, and reveal.
  if(cpu) await page.clock.install();
  const initial=startJourney({...empty('ao'),reducedFx:cpu,wanted:readWanted({hp:34})},'ao',draw);
  const errors=await boot(page,{...initial,sugoroku:seek(initial.sugoroku!,'final-scan')},cpu);
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-world','ocean');
  await expect(field).toHaveAttribute('data-pos','39');
  for(const [slot,kind] of [['final-scan','camera'],['final-charge','complement']] as const) {
    await ready(field,slot);
    const save=(await stored(page))!;
    expect(save.journeyV1).toMatchObject({daySeals:[],lastSettledSerial:0});
    expect(save.journeyV1?.pendingGate).toBeUndefined();
    expect(save.sugorokuReward).toBeUndefined();
    expect(progression(save).patrols).toBe(0);
    const q=currentSugorokuQuestion(save.sugoroku!);
    if(q?.kind!==kind) throw Error('unexpected final lesson: '+q?.kind);
    if(q.kind==='camera') {
      const witness=field.locator('[data-camera-observer]');
      await expect(witness).toHaveAttribute('data-camera-observer',q.plane);
      await expect(witness).toHaveAttribute('data-camera-beam','on');
      await gpu(page,cpu);
      await field.locator('[data-spatial-choice="'+q.answer+'"]').tap();
    } else await field.locator('.mission-complement').getByLabel(String(q.value),{exact:true}).tap();
  }
  await expect(field).toHaveAttribute('data-phase','complete',{timeout:35000});
  expect((await stored(page))?.journeyV1?.daySeals).toEqual([]);
  const pilot=await claim(field);
  await expect(pilot).toHaveAttribute('data-boss-id','1');
  await expect(pilot).toHaveAttribute('data-hp','34');
  const result=(await stored(page))!;
  expect(result.sugoroku).toBeUndefined();
  expect(result).toMatchObject({plays:1,distance:1,stamps:1,
    sugorokuReward:{phase:'pilot',wantedBossId:1,journeyRide:{owner:'ao',serial:1,worldId:'ocean'}},
    journeyV1:{serial:1,lastSettledSerial:1,daySeals:['ocean'],pendingGate:oceanGate}});
  const account=progression(result);
  expect(account).toMatchObject({xp:4,cores:1,patrols:1,vouchers:0});
  await expect(gate(page)).toHaveCount(0);
  if(cpu) await page.clock.fastForward(31000);
  await expect(pilot).toHaveAttribute('data-v90-phase','escaped',{timeout:50000});
  await expect(pilot).toHaveAttribute('data-hp','34');
  await pilot.locator('[data-v90-exit]').tap();
  const tray=await receipt(page);
  await expect(tray.locator('canvas[data-reward-model=kaiser]')).toBeVisible();
  await reload(page);
  await expect(home(page).locator('[data-journey=reward]')).toBeVisible();
  await home(page).locator('.patrol').tap();
  await receipt(page);
  await expect(tray.locator('[data-punch=done][data-still]')).toBeAttached();
  await tray.locator('[data-reward-continue]').tap();
  await expect(gate(page)).toBeVisible();
  const before=(await stored(page))!;
  expect(before.wanted).toMatchObject({defeated:false,hp:34});
  expect(before.sugorokuReward).toBeUndefined();
  expect(before.journeyV1?.pendingGate).toEqual(oceanGate);
  await reload(page);
  await expect(home(page).locator('[data-journey=gate]')).toBeVisible();
  await choosePilot(page,'riku');
  await expect(home(page).locator('[data-journey=frontier][data-world=ocean]')).toBeVisible();
  await expect(home(page)).not.toContainText('きょうりゅう');
  const sibling=await launchBoard(page);
  await expect(sibling).toHaveAttribute('data-world','ocean');
  const other=(await stored(page,'riku'))!;
  expect(other.sugoroku?.journeyRide).toMatchObject({worldId:'ocean',owner:'riku',serial:1});
  expect(other.journeyV1?.daySeals).toEqual([]);
  await toHome(page);
  await choosePilot(page,'ao');
  // Trigger the actual, temporary control on insertion. On a software GPU
  // two Playwright round-trips can exceed the duration of the short reveal.
  const skip=await page.evaluateHandle(()=>{
    let skipped=false;
    const observer=new MutationObserver(()=>{
      const button=document.querySelector<HTMLButtonElement>('[data-gate-skip]');
      if(button && !button.disabled) {
        observer.disconnect(); skipped=true; button.click();
      }
    });
    observer.observe(document.body,{childList:true,subtree:true});
    return ()=>{observer.disconnect();return skipped;};
  });
  await home(page).locator('.patrol').tap();
  await opened(page);
  expect(await skip.evaluate(read=>read())).toBe(!cpu);
  await gate(page).locator('[data-gate-next]').tap();
  await expect(field).toHaveAttribute('data-world','dino');
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot','departure');
  const after=(await stored(page))!;
  expect(after.journeyV1?.pendingGate).toBeUndefined();
  expect(after.journeyV1?.daySeals).toEqual(['ocean']);
  expect(after.sugoroku?.journeyRide).toMatchObject({worldId:'dino',owner:'ao',serial:2});
  expect(progression(after)).toEqual(account);
  expect((await stored(page,'riku'))?.sugoroku).toEqual(other.sugoroku);
  await shot(page,'dino-departure');
  await gpu(page,cpu);
  expect(errors).toEqual([]);
});

// Observe the on-screen sequence in real time. A successful skip or a timed
// reveal is not consent to spend the next ticket.
test('v9.4 海の予告は短く自動出発なし。保存失敗からきちに戻り、再起動しても森だけが続き',async({page,browserName})=>{
  const cpu=browserName==='webkit';
  const save={...gateSave(),reducedFx:cpu};
  const errors=await boot(page,save,cpu);
  await expect(home(page).locator('[data-journey=gate][data-world=ocean]')).toBeVisible();
  await expect(home(page)).not.toContainText(/きょうりゅう|🦕/);
  const phases=await page.evaluateHandle(()=>{
    const states=new Map<string,number>();
    const observer=new MutationObserver(()=>{
      const phase=document.querySelector('[data-screen=journey-gate]')?.getAttribute('data-gate-phase');
      if(phase&&!states.has(phase))states.set(phase,performance.now());
    });
    observer.observe(document.body,{attributes:true,childList:true,subtree:true,attributeFilter:['data-gate-phase']});
    return ()=>{observer.disconnect(); return [...states.entries()];};
  });
  await home(page).locator('.patrol').tap();
  const panel=await opened(page);
  await expect(panel).toHaveAttribute('data-gate-renderer',cpu?'still':'gl');
  await gpu(page,cpu);
  const states=await phases.evaluate(read=>read());
  console.log('gate frames:',states.map(([p,t])=>[p,Math.round(t-states[0][1])]));
  if(cpu) expect(states.map(([p])=>p)).toEqual(['opened']);
  else {
    expect(states.map(([p])=>p)).toEqual(['closed','opening','reveal','opened']);
    const duration=states.at(-1)![1]-states[0][1];
    expect(duration).toBeGreaterThanOrEqual(2400);
    expect(duration).toBeLessThan(5000);
  }
  await shot(page,'opened');
  await expect(panel.locator('[data-gate-print]')).toBeVisible();
  expect((await stored(page))?.journeyV1?.pendingGate).toEqual(oceanGate);
  // A quota error on the commit itself must leave the durable checkpoint intact.
  const retry=await page.evaluateHandle(key=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v) {
      if(k===key) throw new DOMException('fixture: full','QuotaExceededError');
      return original.call(this,k,v);
    };
    return ()=>{Storage.prototype.setItem=original;};
  },pilotSaveKey('ao'));
  await panel.locator('[data-gate-next]').tap();
  await expect(panel.locator('[data-gate-error]')).toBeVisible();
  const unspent=(await stored(page))!;
  expect(unspent.journeyV1?.pendingGate).toEqual(oceanGate);
  expect(unspent.sugoroku).toBeUndefined();
  await retry.evaluate(restore=>restore());
  await panel.locator('[data-gate-home]').tap();
  await expect(home(page).locator('[data-journey=frontier][data-world=dino]')).toBeVisible();
  await reload(page);
  await expect(home(page).locator('[data-journey=frontier][data-world=dino]')).toBeVisible();
  const acknowledged=(await stored(page))!;
  expect(acknowledged.journeyV1?.pendingGate).toBeUndefined();
  expect(acknowledged.sugoroku).toBeUndefined();
  expect(progression(acknowledged)).toEqual(progression(save));
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-world','dino');
  expect(errors).toEqual([]);
});

test('v9.4 上限に達しても開門はでき、つぎへで休憩。未出発の森は消費しない',async({page})=>{
  const save:Save={...gateSave(),limit:3,stamps:3};
  const errors=await boot(page,save,true);
  await home(page).locator('.patrol').tap();
  const panel=await opened(page);
  await panel.locator('[data-gate-next]').tap();
  await expect(screen(page,'dock')).toBeVisible();
  const paused=(await stored(page))!;
  expect(paused.journeyV1?.pendingGate).toBeUndefined();
  expect(paused.sugoroku).toBeUndefined();
  expect(paused.journeyV1).toMatchObject({daySeals:['ocean'],serial:1,lastSettledSerial:1});
  expect(progression(paused)).toEqual(progression(save));
  expect(errors).toEqual([]);
});

test('v9.4 旧v9.3の宇宙の完走・未受取を維持。過去の駅数は海の合格にならない',async({page})=>{
  const old:Save={...empty('ao'),journeyV1:undefined,distance:39,plays:45,seenStages:['ocean','glacier','galaxy']};
  const oldBoard=completeBoard({...old,sugoroku:{...makeSugorokuRun(old,draw),theme:4,learningVersion:1}});
  const errors=await boot(page,oldBoard,true);
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-world','space');
  await expect(field).toHaveAttribute('data-theme','4');
  await expect(field.locator('.sg-tabs')).toHaveCount(0);
  expect((await run(page)).journeyRide).toBeUndefined();
  const pilot=await claim(field);
  await pilot.locator('.pilot-top .tap').first().tap();
  await receipt(page);
  await reload(page);
  await home(page).locator('.patrol').tap();
  const tray=await receipt(page);
  await tray.locator('[data-reward-continue]').tap();
  await screen(page,'finish').getByRole('button',{name:'きち',exact:true}).tap();
  await expect(home(page).locator('[data-journey=frontier][data-world=ocean]')).toBeVisible();
  const restored=(await stored(page))!;
  expect(restored.plays).toBe(46);
  expect(progression(restored).patrols).toBe(1);
  expect(restored.journeyV1?.daySeals??[]).toEqual([]);
  expect(restored.journeyV1?.pendingGate).toBeUndefined();
  await launchBoard(page);
  expect((await run(page)).journeyRide).toMatchObject({worldId:'ocean',serial:1});
  expect(errors).toEqual([]);
});

async function rollSix(field:Locator,start:number,until:'branch'|'question') {
  const plate=field.locator('[data-rail-plates]');
  await expect(plate.locator('[data-rail-number] text')).toHaveText(Array.from({length:38},(_,i)=>String(i+1)));
  const movement=await field.evaluateHandle((root,start)=>{
    const layer=root.querySelector('[data-rail-plates]')!;
    const signs=[...layer.querySelectorAll('[data-rail-number] text')];
    const reached=new Set<number>();
    let changes=0;
    const observer=new MutationObserver(()=>{
      if(root.getAttribute('data-phase')!=='moving')return;
      if(!layer.isConnected || !signs.every((node,i)=>node.isConnected && node.textContent===String(i+1)))changes++;
      const step=Number(root.querySelector('[data-step-reached]')?.getAttribute('data-step-pos'));
      const train=Number(root.querySelector('canvas[data-rail-at],[data-train]')?.getAttribute('data-rail-at'));
      if(step>start && train===step) reached.add(step);
    });
    observer.observe(root,{attributes:true,subtree:true,childList:true,characterData:true});
    return ()=>{observer.disconnect();return {changes,reached:[...reached]};};
  },start);
  await expect(die(field)).toBeInViewport({ratio:.95});
  await die(field).evaluate(node=>{
    const old=Math.random;
    try {Math.random=()=>.99; (node.querySelector('input')??node as HTMLElement).click();}
    finally {Math.random=old;}
  });
  await expect(field).toHaveAttribute('data-phase',until,{timeout:35000});
  expect(await movement.evaluate(read=>read())).toEqual({changes:0,reached:Array.from({length:6},(_,i)=>start+i+1)});
  await expect(field).toHaveAttribute('data-pos',String(start+6));
}

for(const [branch,caption] of [['reward','たまごの す'],['thrill','たきの うら']] as const) {
  test('v9.4 森・'+caption+'：実走で番号を保ち、分岐選択、再起動、必須迷路',async({page,browserName})=>{
    test.setTimeout(125000);
    const cpu=browserName==='webkit';
    const errors=await boot(page,{...beforeFork(),reducedFx:cpu},cpu);
    const field=await launchBoard(page);
    await expect(field).toHaveAttribute('data-world','dino');
    await expect(field.locator('.sg-tabs,.stage-picker')).toHaveCount(0);
    const stage=field.locator(cpu?'[data-rail-stage=fallback]':'[data-rail-stage="3d"]');
    await expect(stage).toBeVisible({timeout:25000});
    if(cpu) {
      for(const landmark of ['family','nest','falls','ruins']) await expect(stage.locator('[data-dino-landmark='+landmark+']')).toBeAttached();
    } else {
      await expect(stage).toHaveAttribute('data-rail-scene','きょうりゅうの もり');
      await expect(stage.locator(shared)).toHaveAttribute('data-rail-fps',/\d+/,{timeout:25000});
    }
    await gpu(page,cpu);
    await shot(page,branch+'-valley');
    await rollSix(field,6,'branch');
    for(const label of ['たまごの す','たきの うら']) await expect(field.getByLabel(label)).toBeInViewport({ratio:.95});
    // The physical flag, not just the translation, must agree with the
    // position of its button in both orientations.
    await expect.poll(()=>field.evaluate(root=>{
      const axis=(attr:string,branch:string,child:string)=>{
        const r=root.querySelector('[data-'+attr+'="'+branch+'"] '+child)!.getBoundingClientRect();
        return innerWidth>innerHeight?r.top+r.height/2:r.left+r.width/2;
      };
      const delta=(attr:string,child:string)=>axis(attr,'reward',child)-axis(attr,'thrill',child);
      return delta('rail-flag',root.querySelector('[data-rail-stage="3d"]')?'[data-badge-dot]':'circle')*
        delta('route-choice','.tap')>0;
    })).toBe(true);
    await shot(page,branch+'-fork');
    await field.getByLabel(caption).tap();
    await ready(field,'switch');
    const course=await run(page);
    expect(course.board.branch).toBe(branch);
    const q=currentSugorokuQuestion(course);
    if(q?.kind!=='read')throw Error('Expected silent switch lesson');
    await field.locator('.mission-read').getByLabel(q.value,{exact:true}).tap();
    await expect(field).toHaveAttribute('data-phase','idle',{timeout:30000});
    await reload(page);
    await launchBoard(page);
    await expect(stage).toBeVisible({timeout:25000});
    await expect(cpu?stage.locator('svg[data-rail-branch]'):stage).toHaveAttribute('data-rail-branch',branch);
    expect((await run(page)).board).toMatchObject({pos:11,phase:'idle',branch,solved:3,events:{high:12,used:4}});
    await shot(page,branch+'-resume');
    await rollSix(field,11,'question');
    await expect(questionSlot(field)).toHaveAttribute('data-question-slot','maze');
    await gpu(page,cpu);
    expect(errors).toEqual([]);
  });
}

for(const wanted of [false,true]) test('v9.4 森の完走 → '+(wanted?'手配二号の再戦':'メバエル')+' → 火山の予告。駅・券・劇場は混線しない',async({page,browserName})=>{
  test.setTimeout(120000);
  const cpu=browserName==='webkit';
  const save=completeBoard(dinoSave());
  save.reducedFx=cpu;
  save.stagePick={id:'galaxy',day:save.day}; // practice setting cannot override a journey
  const victories=[1,2].map(bossId=>({bossId,defeated:true,hp:0}));
  save.wanted=readWanted(wanted
    ? {completed:victories.slice(0,1),bossId:2,hp:42,breached:true,partBreakBits:1}
    : {completed:victories,bossId:3,hp:0,defeated:true});
  const errors=await boot(page,save,cpu);
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-world','dino');
  const station=field.locator(cpu?'[data-rail-stage=fallback]':'[data-rail-stage="3d"]');
  await expect(station).toBeVisible({timeout:22000});
  await shot(page,'ruins');
  const pilot=await claim(field);
  const terrain=pilot.locator('canvas.pilot-3d');
  await expect(terrain).toHaveAttribute('data-arena','dino',{timeout:22000});
  await expect(terrain).toHaveAttribute('data-renderer',cpu?'cpu':/webgl|bloom/);
  await expect(pilot).toHaveAttribute('data-wanted',String(wanted));
  await expect(pilot).toHaveAttribute('data-card',wanted?'20':'9');
  if(wanted) {
    await expect(pilot).toHaveAttribute('data-boss-id','2');
    await expect(pilot).toHaveAttribute('data-hp','42');
    await expect(pilot).toHaveAttribute('data-part-break-bits','1');
  }
  await gpu(page,cpu);
  await shot(page,wanted?'wanted':'mebaeru');
  const paid=(await stored(page))!;
  expect(paid).toMatchObject({plays:2,distance:2,stamps:2,
    journeyV1:{daySeals:['ocean','dino'],pendingGate:{from:'dino',to:'volcano',serial:2,owner:'ao'}},
    sugorokuReward:{phase:'pilot',wantedBossId:wanted?2:0,journeyRide:{worldId:'dino',serial:2}}});
  await reload(page);
  await home(page).locator('.patrol').tap();
  await expect(terrain).toHaveAttribute('data-arena','dino',{timeout:22000});
  await expect(pilot).toHaveAttribute('data-card',wanted?'20':'9');
  await pilot.locator('.pilot-top .tap').first().tap();
  await (await receipt(page)).locator('[data-reward-continue]').tap();
  await expect(gate(page)).toHaveAttribute('data-gate-to','volcano');
  await expect(gate(page)).toHaveAttribute('data-gate-phase','opened');
  await shot(page,'volcano');
  await gate(page).locator('[data-gate-home]').tap();
  await expect(home(page).locator('[data-world=volcano]')).toBeVisible();
  expect(progression((await stored(page))!)).toEqual(progression(paid));
  expect(errors).toEqual([]);
});

test('v9.4 すべて開通したら予告はおしまい。もういちどは海で、未実装の行き先も重複精算もない',async({page})=>{
  let save=gateSave();
  for(let i=1;i<6;i++) {
    const ready=acknowledgeGate(save,'ao',save.journeyV1!.pendingGate!);
    const settled=completeSugoroku(completeBoard(startJourney(ready,'ao',draw)),draw);
    save={...settled,sugorokuReward:undefined};
  }
  const errors=await boot(page,save,true);
  await home(page).locator('.patrol').tap();
  const panel=gate(page);
  await expect(panel).toHaveAttribute('data-gate-kind','finale');
  await expect(panel).toHaveAttribute('data-gate-from','space');
  expect(await panel.getAttribute('data-gate-to')).toBeNull();
  await expect(panel.locator('[data-gate-next]')).toHaveText('もういちど');
  await shot(page,'finale');
  await panel.locator('[data-gate-next]').tap();
  await expect(screen(page,'sugoroku')).toHaveAttribute('data-world','ocean');
  const again=(await stored(page))!;
  expect(again.sugoroku?.journeyRide).toMatchObject({worldId:'ocean',mode:'revisit',serial:7});
  expect(again.journeyV1?.daySeals).toEqual(['ocean','dino','volcano','city','snow','space']);
  expect(again.journeyV1?.pendingGate).toBeUndefined();
  expect(progression(again)).toEqual(progression(save));
  expect(errors).toEqual([]);
});
