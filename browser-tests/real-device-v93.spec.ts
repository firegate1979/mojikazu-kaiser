import { expect, test, type Locator, type Page } from '@playwright/test';
import { loadoutKey } from '../src/game/parts';
import { consumeBoost, grantPatrol, progression } from '../src/game/progressionV91';
import { currentSugorokuQuestion, type Save } from '../src/game/save';
import { spatialKinds, spatialQuestionFor } from '../src/game/spatialPractice';
import { boardGoal } from '../src/game/sugoroku';
import { readWanted } from '../src/game/wanted';
import { brainMenu, brainMenuIds } from '../src/learning/brain';
import { isComposeAnswer } from '../src/learning/compose';
import { bridgeHint, bridgeMatches, editBridge } from '../src/learning/spatial';
import { lineUpTrain } from './turn-helpers';
import { empty, home, launchBoard, prepare, run, screen, stored, toHome } from './tier1';

// Count distinct contexts across navigation, including canvases already detached.
// This observes native calls; no context, renderer or frame is supplied by the test.
async function boot(page: Page, save: Save, cpu = false) {
  await page.addInitScript(() => {
    const seen = new Set<WebGL2RenderingContext>();
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      const ctx = Reflect.apply(get, this, [type, ...args]);
      if (type === 'webgl2' && ctx) seen.add(ctx);
      return ctx;
    } as typeof get;
    Object.defineProperty(window, '__distinct93', {get: () => seen.size});
  });
  return prepare(page, save, cpu, empty('riku'));
}
const contexts = (page: Page) => page.evaluate(() => Reflect.get(window, '__distinct93') as number);
const custom = ():Save => {
  const save = empty('ao');
  save.robot = {...save.robot, head:1, wing:1, weapon:1, shield:1, color:1};
  save.progressionV91 = {...progression(save), weaponLevels:{'weapon:0':1, 'weapon:1':2}};
  return save;
};
const ready = async (page: Page) => expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase', 'ready');
async function shot(page: Page, name: string) {
  if (process.env.MK_SHOTS) await page.screenshot({
    path: process.env.MK_SHOTS + '/' + test.info().project.name + '-' + name + '.png', scale: 'css',
  });
}

// Sample immediately after the product's draw, before the browser discards
// WebGL's back buffer. Check both ends of the duel and the working puzzle separately.
async function painted(canvas: Locator, split: boolean) {
  const sample = await canvas.evaluate((el: HTMLCanvasElement, split) => {
    const gl = el.getContext('webgl2');
    if (!gl || gl.isContextLost()) throw Error('No live WebGL2 context');
    const frame = el.getBoundingClientRect();
    const part = (selector: string) => {
      const node = document.querySelector<HTMLElement>(selector);
      if (!node) throw Error('Missing viewport: ' + selector);
      return node.getBoundingClientRect();
    };
    const duel = split ? part('[data-practice-duel], .battle-hud') : frame;
    const puzzle = split && part('[data-spatial-presentation]');
    const colors = (box:DOMRect, start:number, end:number) => {
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      const x = (t:number) => Math.max(0, Math.min(width, Math.round(width * (box.left + box.width*t - frame.left) / frame.width)));
      const y = (t:number) => Math.max(0, Math.min(height, Math.round(height * (frame.bottom - t) / frame.height)));
      const w = x(end)-x(start), h = y(box.top)-y(box.bottom);
      if (w < 8 || h < 8) return 0;
      const pixels = new Uint8Array(w*h*4), shades = new Set<number>();
      gl.readPixels(x(start), y(box.bottom), w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      for (let i=0;i<pixels.length;i+=4) if (pixels[i+3] > 80) {
        shades.add((pixels[i]>>3)*1024 + (pixels[i+1]>>3)*32 + (pixels[i+2]>>3));
      }
      return shades.size;
    };
    return new Promise<number[]>(resolve => {
      let tries=0;
      const check = () => {
        const bins = [colors(duel,0,.47),colors(duel,.53,1)];
        if (puzzle) bins.push(colors(puzzle,0,1));
        if (++tries===18 || bins.every(k => k>12)) resolve(bins);
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  }, split);
  expect(Math.min(...sample), 'Both actors and the work area must be painted: '+sample.join('/')).toBeGreaterThan(12);
}
async function confirmPair(page: Page, save: Save, mode:'rail'|'split'|'battle', pixels = true) {
  const active = page.locator('canvas[data-shared-webgl]');
  await expect(active).toHaveCount(1);
  await expect(active).toHaveAttribute('data-mission-pair',mode,{timeout:25000});
  await expect(active).toHaveAttribute('data-renderer',/^(webgl|bloom)$/);
  await expect(active).toHaveAttribute('data-loadout',loadoutKey(save.robot));
  await expect(active).toHaveAttribute('data-weapon-level','2');
  await expect(active).toHaveAttribute('data-enemy',/^\d+$/);
  await expect(active).toBeInViewport({ratio:.93});
  await expect(page.locator('svg.robot,svg.robot-svg,[data-joint],.socket-robo,.battle-hud .enemy-svg')).toHaveCount(0);
  expect(await contexts(page)).toBe(1);
  if (pixels) await painted(active,mode==='split');
}
const brain = (page: Page) => screen(page,'brain');
async function lab(page: Page) {
  await home(page).locator('.brain-link').tap();
  await expect(brain(page)).toBeVisible();
}
async function workshop(page: Page, kind:string) {
  const menu=brain(page);
  const control=kind==='compose'||kind==='mora'
    ? menu.locator('.cog-menu-links .tap',{hasText:kind==='compose'?'れんけつ':'しりとり'})
    : menu.locator(spatialKinds.some(k=>k===kind)?'[data-spatial-launch='+kind+']':'[data-'+kind+'-launch]');
  await control.tap();
  await expect(page.locator('[data-answer-scaffold]')).toHaveCount(1);
}

test('v9.3 WebGL2: 11の練習を往復し、立体の教材と対戦の両方が描画される',async({page},info)=>{
  test.skip(!portrait.test(info.project.name),'縦画面で共通GPUを調べる');
  test.setTimeout(245000);
  const save=custom();
  const errors=await boot(page,save);
  await lab(page);
  for (const kind of ['compose','mora','share','gridmap','story','balance','fold',...spatialKinds]) {
    await test.step(kind,async()=>{
      await workshop(page,kind);
      const split=spatialKinds.some(k=>k===kind);
      if(split) await expect(page.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-renderer','3d');
      await confirmPair(page,save,split?'split':'battle');
      await shot(page,kind);
      await page.locator('.topbar .back').press('Enter');
      await expect(brain(page)).toBeVisible();
    });
  }
  expect(errors).toEqual([]);
});

test('v9.3 WebGL2: 9種のひらめき、よむ・ことば・なぞる、数の3種の対戦',async({page},info)=>{
  test.skip(!portrait.test(info.project.name),'縦画面で全メニュー');
  test.setTimeout(245000);
  const save=custom(), errors=await boot(page,save);
  const check=async(kind:string)=>{
    await expect(screen(page,kind)).toBeVisible({timeout:22000});
    await confirmPair(page,save,'battle');
    await shot(page,kind);
  };
  for(const tile of brainMenuIds) {
    await lab(page);
    await brain(page).locator('.brain-grid .tap',{hasText:brainMenu[tile].label}).tap();
    for (const kind of brainMenu[tile].kinds) {
      await test.step(kind,async()=>{
        await check(kind);
        if (kind==='compare'||kind==='order') {
          await ready(page);
          await screen(page,kind).locator('.choice:has([data-correct])').tap();
        }
      });
    }
    await toHome(page);
  }
  for(const [kind,caption] of [['read','よむ'],['word','ことば'],['trace','なぞる']]) {
    await home(page).locator('.menu-grid .tap',{hasText:'もじ'}).tap();
    await screen(page,'letters').locator('.tap',{hasText:caption}).tap();
    await check(kind);
    await toHome(page);
  }
  await home(page).locator('.menu-grid .tap',{hasText:'かず'}).tap();
  await screen(page,'numbers').locator('.tap',{hasText:'おまかせ'}).tap();
  await check('count');
  await ready(page);
  const count=screen(page,'count');
  const n=await count.locator('.belt .filled, .star-pair i').count();
  await count.getByLabel(String(n),{exact:true}).tap();
  await check('pods');
  await ready(page);
  const pods=screen(page,'pods');
  const number=Number(await pods.locator('.number-display').innerText());
  const position=await pods.locator('.choice').evaluateAll((buttons,n)=>buttons.findIndex(button=>button.querySelectorAll('.filled').length===n),number);
  expect(position).toBeGreaterThanOrEqual(0);
  await pods.locator('.choice').nth(position).tap();
  await check('load');
  expect(errors).toEqual([]);
});

test('v9.3 WebGL2: 10の補数から10とバラへも同じ装備と敵',async({page},info)=>{
  test.skip(!portrait.test(info.project.name),'かずの上級設定を個別に検査');
  const save=custom();
  save.progressSettings={preset:'auto',perTheme:{numbers:4}};
  const errors=await boot(page,save);
  await home(page).locator('.menu-grid .tap',{hasText:'かず'}).tap();
  await screen(page,'numbers').locator('.tap',{hasText:'おまかせ'}).tap();
  const before=screen(page,'complement');
  await expect(before).toBeVisible();
  await confirmPair(page,save,'battle');
  await ready(page);
  await shot(page,'complement');
  const n=await before.locator('.ten-panel .filled').count();
  await before.getByLabel(String(10-n),{exact:true}).tap();
  await expect(screen(page,'teens')).toBeVisible({timeout:18000});
  await shot(page,'teens');
  await confirmPair(page,save,'battle');
  expect(errors).toEqual([]);
});

type Point = {x:number;y:number};
async function centre(control: Locator):Promise<Point> {
  await expect(control).toBeInViewport({ratio:.95});
  const at=await control.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const x=r.left+r.width/2,y=r.top+r.height/2;
    return {x,y,receives:el.contains(document.elementFromPoint(x,y))};
  });
  expect(at.receives,'another control is covering the gesture').toBe(true);
  return {x:at.x,y:at.y};
}
async function drag(page:Page, start:Point, end:Point) {
  const native = page.context().browser()?.browserType().name()==='chromium'
    ? await page.context().newCDPSession(page) : null;
  const top=await page.locator('main').evaluate(m=>m.scrollTop);
  if(native) await native.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
  else {await page.mouse.move(start.x,start.y);await page.mouse.down();}
  for(let n=1;n<=6;n++) {
    const p={x:start.x+(end.x-start.x)*n/6,y:start.y+(end.y-start.y)*n/6};
    if(native) await native.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p]});
    else await page.mouse.move(p.x,p.y);
  }
  if(native) {await native.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await native.detach();}
  else await page.mouse.up();
  expect(await page.locator('main').evaluate(m=>m.scrollTop)).toBe(top);
}
async function swipeDial(dial:Locator,angle:Locator,attribute:string,step:number) {
  const p=await centre(dial);
  await drag(dial.page(),p,{x:p.x+54,y:p.y});
  await expect(angle).toHaveAttribute(attribute,String(step));
  await dial.tap();
  await expect(angle).toHaveAttribute(attribute,String(step*2));
}
const portrait=/^(chromium|webkit)-375x667$/;
const gestures=/^(chromium-375x667|webkit-375x667|chromium-844x390|webkit-844x320)$/;
test('v9.3 操作: ブロックの実ドラッグ・外して再設置→列車と平面を指で回す',async({page},info)=>{
  test.skip(!gestures.test(info.project.name),'タッチ縦横とWebKitの代替経路');
  test.setTimeout(230000);
  const save=custom(), cpu=info.project.name==='webkit-844x320';
  save.reducedFx=cpu;
  save.progressSettings={preset:'auto',perTheme:{bridge:1,turntable:2,shape:4}};
  const errors=await boot(page,save,cpu);
  await lab(page);
  await workshop(page,'bridge');
  await ready(page);
  const bridge=screen(page,'bridge');
  const reference=bridge.locator('[data-bridge-reference]');
  const work=bridge.locator('.spatial-working');
  await expect(reference).toBeInViewport({ratio:.94});
  await expect(work).toBeInViewport({ratio:.94});
  const a=(await reference.boundingBox())!, b=(await work.boundingBox())!;
  const sideBySide=await page.evaluate(()=>matchMedia('(orientation:landscape)').matches);
  if(sideBySide) {
    expect(a.x+a.width).toBeLessThanOrEqual(b.x);
    expect(Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)).toBeGreaterThan(Math.min(a.height,b.height)*.7);
  } else {
    expect(a.y+a.height).toBeLessThanOrEqual(b.y);
    expect(Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)).toBeGreaterThan(Math.min(a.width,b.width)*.7);
  }
  expect(a.width*a.height).toBeLessThan(b.width*b.height);
  const trial=(await stored(page))!.spatialExercises!.bridge!;
  const q=spatialQuestionFor('bridge',trial);
  if(q.kind!=='bridge') throw Error('missing bridge');
  const place=bridgeHint(q,q.initial);
  if(!place || place.edit.type!=='place') throw Error('invalid first placement');
  const block=bridge.locator('[data-block-color='+place.edit.color+']');
  const slot=bridge.locator('[data-spatial-cell="'+place.cell+'"]');
  const floor=q.initial.stacks[place.cell].length;
  if(!cpu) await confirmPair(page,save,'split');
  await shot(page,'drag-start');
  await drag(page,await centre(block),await centre(slot));
  await expect(slot).toHaveAttribute('data-height',String(floor+1));
  await expect(slot).toHaveAttribute('data-top-color',place.edit.color);
  await shot(page,'drag-done');
  await slot.tap();
  await expect(slot).toHaveAttribute('data-height',String(floor));
  await block.tap();
  await slot.tap();
  await expect(slot).toHaveAttribute('data-height',String(floor+1));
  let house=editBridge(q,q.initial,place.cell,place.edit);
  for(let n=0;n<5 && !bridgeMatches(q,house);n++) {
    const next=bridgeHint(q,house);
    if(!next || next.edit.type!=='place') throw Error('invalid missing span');
    const block=bridge.locator('[data-block-color='+next.edit.color+']');
    const slot=bridge.locator('[data-spatial-cell="'+next.cell+'"]');
    await drag(page,await centre(block),await centre(slot));
    house=editBridge(q,house,next.cell,next.edit);
    await expect(slot).toHaveAttribute('data-height',String(house.stacks[next.cell].length));
  }
  expect(house).toEqual(q.target);
  await bridge.locator('[data-bridge-tool=check]').tap();
  await expect.poll(async()=>(await stored(page))?.spatialScores?.bridge?.first,{timeout:20000}).toBe(1);
  await page.locator('.topbar .back').press('Enter');

  await workshop(page,'turntable');
  await ready(page);
  const rotor=screen(page,'turntable');
  await expect(rotor.locator('[data-spatial-choice]')).toHaveCount(0);
  if(!cpu) await confirmPair(page,save,'split');
  const dial=rotor.locator('[data-rotor-dial]');
  await swipeDial(dial,dial,'data-rotor-angle',90);
  await shot(page,'rotated-train');
  await rotor.locator('[data-rotor-fit]').tap();
  await expect.poll(async()=>(await stored(page))?.spatialScores?.turntable?.first,{timeout:20000}).toBe(1);
  await page.locator('.topbar .back').press('Enter');

  await brain(page).locator('.brain-grid .tap',{hasText:'かたち'}).tap();
  await ready(page);
  const planar=page.locator('[data-turntable]');
  await expect(planar).toHaveAttribute('data-turntable-step','45');
  if(!cpu) await confirmPair(page,save,'battle');
  await swipeDial(planar.locator('[data-turntable-dial]'),planar,'data-turntable-angle',45);
  await shot(page,'rotated-flat');
  expect(await contexts(page)).toBe(cpu?0:1);
  expect(errors).toEqual([]);
});

test('v9.3 線路: 出発問題→実際の6歩、全プレートが同じ要素のまま読める',async({page},info)=>{
  test.skip(!gestures.test(info.project.name),'縦横で走行');
  test.setTimeout(190000);
  const save=custom(),cpu=info.project.name==='webkit-844x320';
  save.reducedFx=cpu;
  save.progressSettings={preset:'auto',perTheme:{compose:1,turntable:2,camera:1}};
  const errors=await boot(page,save,cpu);
  const field=await launchBoard(page,.015);
  const fresh=await run(page);
  const q=currentSugorokuQuestion(fresh);
  if(q?.kind!=='compose') throw Error('expected the standard departure lesson');
  if(!cpu) await confirmPair(page,save,'rail');
  await ready(page);
  const choice=q.choices.find(value=>isComposeAnswer(q,value));
  if(choice===undefined) throw Error('invalid departure');
  const label=typeof choice==='number'?String(choice):choice.join('+');
  await field.locator('[data-compose-value="'+label+'"] .tap').tap();
  await expect(field).toHaveAttribute('data-phase','idle',{timeout:24000});
  const plates=field.locator('.sg-map [data-rail-number]');
  const expected=Array.from({length:boardGoal(fresh.board)},(_,i)=>String(i+1));
  await expect(plates).toHaveCount(expected.length);
  expect(await plates.evaluateAll(nodes=>nodes.map(n=>n.querySelector('text')?.textContent))).toEqual(expected);
  await shot(page,'numbers-before');
  const monitor=await field.evaluateHandle(root=>{
    const nodes=Array.from(root.querySelectorAll('.sg-map [data-rail-number]'));
    const seen=new Set<string>();
    const problems=new Set<string>();
    let raf=0;
    function watch(){
      if(root.getAttribute('data-phase')==='moving'){
        seen.add(root.getAttribute('data-pos')!);
        nodes.forEach((node,i)=>{
          const style=getComputedStyle(node), text=node.querySelector('text');
          if(!node.isConnected||text?.textContent!==String(i+1)) problems.add('lost '+(i+1));
          if(style.visibility==='hidden'||style.display==='none'||Number(style.opacity)<.5) problems.add('blink '+(i+1));
        });
      }
      raf=requestAnimationFrame(watch);
    }
    watch();
    return ()=>{cancelAnimationFrame(raf);return {seen:[...seen],problems:[...problems]};};
  });
  // Only the random face is controlled. Movement, number layout and timing are the game's own.
  await field.locator('.sg-die').evaluate(node=>{
    const random=Math.random;
    try { Math.random=()=>.99; (node.querySelector('input') ?? node as HTMLElement).click(); }
    finally { Math.random=random; }
  });
  await expect(field).toHaveAttribute('data-pos',/^[1-5]$/,{timeout:23000});
  await shot(page,'numbers-moving');
  await expect(field).toHaveAttribute('data-pos','6',{timeout:45000});
  const report=await monitor.evaluate(end=>end());
  await monitor.dispose();
  expect(report.problems).toEqual([]);
  expect(report.seen.length).toBeGreaterThan(1);
  // The next learning station takes ownership of the *same* context.
  // Its machines are in the battle header, not a second canvas above it.
  await expect(field).toHaveAttribute('data-spatial-active','true',{timeout:25000});
  await ready(page);
  const turn=currentSugorokuQuestion(await run(page));
  if(turn?.kind!=='turntable') throw Error('expected the first hands-on stop');
  await expect(field.locator('.sg-map canvas[data-shared-webgl]')).toHaveCount(0);
  if(!cpu) await confirmPair(page,save,'split');
  await shot(page,'board-turntable');
  await (await lineUpTrain(field,turn)).tap();
  await expect(field).toHaveAttribute('data-phase','idle',{timeout:30000});
  await expect(plates).toHaveCount(expected.length);
  if(!cpu) await expect(field.locator('.sg-map canvas[data-shared-webgl]')).toHaveCount(1);
  expect(await contexts(page)).toBe(cpu?0:1);
  expect(errors).toEqual([]);
});

test('v9.3 ごほうび: 途中の再戦から点灯済み必殺玉、3つ星と金のガチャへ',async({page},info)=>{
  test.skip(!gestures.test(info.project.name),'縦横で報酬のつながりを検査');
  test.setTimeout(110000);
  const cpu=info.project.name==='webkit-844x320';
  // A pending sortie after two real grants: 1 + 2 quality accelerates by one stamp.
  const save=consumeBoost(grantPatrol(consumeBoost(grantPatrol(empty('ao'),1)),2));
  save.reducedFx=cpu;
  save.wanted=readWanted({hp:35,breached:true,partBreakBits:1,mode:'together'});
  save.sugorokuReward={v:1,qualityTier:2,phase:'pilot',theme:1,atDistance:1,tripDistance:1,
    capsuleIndex:0,fullMovie:false,ownedBefore:[...save.owned],drops:[],card:null,stampBonus:true,
    wantedBossId:1,boost:{charge:2,weakBonus:true}};
  const errors=await boot(page,save,cpu);
  await home(page).locator('.patrol').tap();
  const pilot=screen(page,'pilot');
  await expect(pilot).toHaveAttribute('data-charge','2');
  await expect(pilot).toHaveAttribute('data-hp','35');
  await expect(pilot.locator('[data-lit=true]')).toHaveCount(2);
  await expect(pilot.locator('.enemy-bars[role=meter]')).toBeInViewport();
  if(process.env.MK_SHOTS) await page.waitForTimeout(750);
  await shot(page,'pilot-lit');
  const flight=await page.evaluateHandle(()=>{
    const changes:string[]=[];
    const observe=()=>{
      const canvas=document.querySelector<HTMLCanvasElement>('canvas[data-reward-model]');
      if (!canvas) return;
      const phase=canvas.dataset.rewardModel+':'+canvas.dataset.absorption;
      if(changes.at(-1)!==phase) changes.push(phase);
    };
    const watcher=new MutationObserver(observe);
    watcher.observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-reward-model','data-absorption']});
    return ()=>{watcher.disconnect();return changes;};
  });
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  const reward=screen(page,'patrol-rewards');
  await expect(reward).toHaveAttribute('data-tier','2');
  if(process.env.MK_SHOTS && !cpu) {
    await reward.locator('[data-absorption=chest]').waitFor();
    await shot(page,'absorb');
  }
  await expect(reward.locator('[data-punch]')).toHaveAttribute('data-punch','done',{timeout:30000});
  await expect(reward.locator('[data-stamp-lit=true]')).toHaveCount(3);
  await expect(reward.locator('[data-energy=chest]')).toHaveCount(1);
  await expect(reward.locator('[data-energy=weapon]')).toHaveCount(3);
  const animation=await flight.evaluate(end=>end());
  await flight.dispose();
  if (!cpu) expect(animation).toEqual(['kaiser:fly','kaiser:chest','kaiser:weapon','machine:weapon']);
  await expect(reward.locator('[data-reward-voucher]')).toBeInViewport({ratio:.97});
  await expect(reward.locator('[data-reward-continue]')).toBeInViewport({ratio:.97});
  if(!cpu) {
    const machine=reward.locator('canvas[data-reward-model=machine]');
    await expect(machine).toBeInViewport({ratio:.93});
    await expect(machine).toHaveAttribute('data-renderer','webgl');
    await painted(machine,false);
  }
  await shot(page,'gold-machine');
  expect(await reward.innerText()).not.toMatch(/XP|Lv|[0-9０-９]|\p{Script=Han}/iu);
  expect(await contexts(page)).toBe(cpu?0:1);
  await reward.locator('[data-reward-continue]').tap();
  await expect.poll(async()=>(await stored(page))?.sugorokuReward).toBeUndefined();
  expect(progression((await stored(page))!)).toEqual(progression(save));
  expect(progression((await stored(page,'riku'))!).vouchers).toBe(0);
  expect(errors).toEqual([]);
});
