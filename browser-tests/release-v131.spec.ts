import { showHangarActions } from './controls';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {expect,test,type Page} from '@playwright/test';
import {grantGiantTicket} from '../src/game/giantTicket';
import {progression} from '../src/game/progressionV91';
import {questionForCognitive,startCognitive,startSpatialPractice} from '../src/game/save';
import {spatialQuestionFor} from '../src/game/spatialPractice';
import {pilotSaveKey} from '../src/game/pilotProfiles';
import {newFoundation} from '../src/learning/foundation';
import {choosePilot,empty,enter,home,prepare,screen,stored} from './tier1';
import {winFight} from './direct-fight';

const landscape={width:1180,height:820};
const tablet={width:820,height:1180};
const phone={width:390,height:844};
const plain={...grantGiantTicket(empty('ao')),foundationV1:newFoundation('ao'),sound:true,voice:true};
const base=Array.from({length:128},(_,i)=>startSpatialPractice(plain,'bridge',()=>i/128)).find(save=>{
  const q=spatialQuestionFor('bridge',save.spatialExercises!.bridge!);
  return q.kind==='bridge'&&q.target.cols===4&&q.target.stacks[0][0]==='red';
})!;
const settings={preset:'auto' as const,perTheme:{compose:4 as const}};
const compose=Array.from({length:32},(_,i)=>startCognitive({...empty('riku'),progressSettings:settings},'compose',()=>i/32)).find(save=>{
  const q=questionForCognitive(save.cognitiveRun);
  return q?.kind==='compose'&&q.total===10;
})!;
const menu=(page:Page,name:string)=>home(page).locator('.menu-grid .tap').filter({hasText:name}).first();
const back=(page:Page)=>page.locator('.topbar .back').tap();

async function measure(page:Page) {
  return page.evaluate(()=>{
    const all=[...document.querySelectorAll<HTMLElement>('button,label.haptic,summary,.gate input')];
    // Full-stage combat gestures intentionally sit underneath dedicated HUD buttons.
    const gestures=all.filter(el=>el.matches('.flight-zone,.giant-zone')&&el.getClientRects().length);
    const visible=all.filter(el=>!gestures.includes(el)&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
    const boxes=visible.map(el=>{
      const r=el.getBoundingClientRect();
      const clip=el.closest('.part-grid,.v92-gear');
      const c=clip?.getBoundingClientRect();
      const label=el.getAttribute('aria-label')||el.innerText.trim()||el.className;
      return {label,gear:el.matches('.topbar .gear'),x:r.x,y:r.y,width:r.width,height:r.height,
        left:c?Math.max(r.left,c.left):r.left,right:c?Math.min(r.right,c.right):r.right,
        top:c?Math.max(r.top,c.top):r.top,bottom:c?Math.min(r.bottom,c.bottom):r.bottom};
    }).filter(r=>r.right>r.left&&r.bottom>r.top);
    const overlaps:{labels:string[];x:number;y:number}[]=[];
    const closePairs:{labels:string[];gap:number}[]=[];
    let minButtonGap:number|null=null;
    boxes.forEach((a,i)=>boxes.slice(i+1).forEach(b=>{
      const x=Math.max(a.left,b.left)-Math.min(a.right,b.right);
      const y=Math.max(a.top,b.top)-Math.min(a.bottom,b.bottom);
      const labels=[a.label,b.label];
      if(x<0&&y<0) overlaps.push({labels,x:-x,y:-y});
      const gap=Math.hypot(Math.max(0,x),Math.max(0,y));
      minButtonGap=Math.min(minButtonGap??Infinity,gap);
      if(gap<4) closePairs.push({labels,gap});
    }));
    const outOfBounds=boxes.filter(b=>b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight).map(b=>b.label);
    const undersized=boxes.filter(b=>!b.gear&&Math.min(b.width,b.height)<47.98).map(b=>b.label);
    const root=document.documentElement;
    return {innerWidth,innerHeight,scrollWidth:root.scrollWidth,scrollHeight:root.scrollHeight,
      visibleButtonCount:boxes.length+gestures.length,fullStageGestureCount:gestures.length,buttons:boxes,
      overlapCount:overlaps.length,outOfBoundsCount:outOfBounds.length,overlaps,outOfBounds,undersized,minButtonGap,closePairs};
  });
}

test('v13.1 D3D11 screen audit and learning recovery',async({page,context},info)=>{
  test.skip(info.project.name!=='chromium-1024x768','Windows Chromium with D3D11');
  test.setTimeout(210000);
  const directory=process.env.MOJIKAZU_V131_SCREENSHOTS;
  const consoleErrors:string[]=[],pageErrors:string[]=[];
  const observe=(p:Page)=>{
    p.on('console',msg=>{if(msg.type()==='error') consoleErrors.push(msg.text());});
    p.on('pageerror',err=>pageErrors.push(err.message));
  };
  observe(page);
  let gpu='';
  const metrics:Array<Awaited<ReturnType<typeof measure>>&{screen:string;screenshot?:string}>=[];
  const output=(name:string)=>directory?join(directory,name):info.outputPath(name);
  async function shot(p:Page,name:string,size=landscape,audit=true) {
    const image='v131-eval-'+name+'.png';
    console.log('Capture '+image);
    await p.setViewportSize(size);
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await p.screenshot({path:output(image),scale:'css',animations:'disabled'});
    metrics.push({...await measure(p),screen:name,screenshot:image});
    if(audit) for(const view of [landscape,tablet,phone]) {
      if(view===size) continue;
      await p.setViewportSize(view);
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      metrics.push({...await measure(p),screen:name});
    }
    await p.setViewportSize(size);
  }
  try {
    await page.setViewportSize(landscape);
    await page.addInitScript(({ao,riku})=>{
      if(!localStorage.getItem(ao.key))localStorage.setItem(ao.key,JSON.stringify(ao.save));
      if(!localStorage.getItem(riku.key))localStorage.setItem(riku.key,JSON.stringify(riku.save));
    },{ao:{key:pilotSaveKey('ao'),save:base},riku:{key:pilotSaveKey('riku'),save:compose}});
    await page.goto('/');
    await expect(page.locator('.home-3d[data-renderer=webgl]')).toBeVisible();
    gpu=await page.evaluate(()=>{
      const gl=document.createElement('canvas').getContext('webgl2')!;
      const extension=gl.getExtension('WEBGL_debug_renderer_info')!;
      const renderer=gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return renderer;
    });
    expect(gpu).toMatch(/D3D11|Direct3D11/i);
    await shot(page,'01-title-land');
    await enter(page);
    await expect(home(page).locator('.version')).toHaveText('v14.0.1');
    await shot(page,'02-home-land',landscape,false);
    await shot(page,'03-home-ipad-port',tablet,false);
    await shot(page,'04-home-phone-port',phone,false);
    await page.setViewportSize(landscape);

    await home(page).locator('[data-adventure-map]').tap();
    await expect(screen(page,'adventure-map')).toBeVisible();
    await page.locator('[data-map-cloud]').first().tap();
    await expect(page.getByRole('status')).toContainText('ひらくよ');
    await page.locator('[data-map-world]').first().tap();
    await shot(page,'05-map-land');
    await back(page);

    await menu(page,'かず').tap();
    await screen(page,'numbers').getByText(/すうじ コール/).tap();
    await expect(page.locator('.numeral-tile')).toBeVisible();
    await shot(page,'06-numeral-land');
    await expect(page.locator('.numeral-frame[data-explore]')).toBeVisible();
    await page.locator('.numeral-tile').tap();
    await expect(page.locator('.practice-duel')).toHaveAttribute('data-phase','attack');
    await back(page);
    await back(page);

    await menu(page,'もじ').tap();
    await screen(page,'letters').getByText(/カイザーつうしん/).tap();
    await expect(page.locator('.comms-listen')).toHaveText('もういちど きく');
    await expect(page.locator('.comms-listen')).toHaveAccessibleName('もういちど きく');
    await shot(page,'07-kotoba-comms-land');
    const bears=await page.locator('.comms-art:has(svg)').evaluateAll(items=>items.map(el=>el.getBoundingClientRect().width));
    expect(bears).toHaveLength(2);
    expect(bears[0]).toBeCloseTo(bears[1]);
    await back(page);
    await screen(page,'letters').getByText(/ことばよみ/).tap();
    const reading=page.locator('[data-kotoba-stage=R1]');
    await expect(reading.locator('[data-next]')).toHaveAttribute('data-letter-index','0');
    await shot(page,'08-kotoba-read-ipad-port',tablet);
    await expect(reading.locator('.kotoba-choice svg[data-word-picture]')).toHaveCount(3);
    expect((await reading.locator('.kotoba-choice svg[data-word-picture]').first().boundingBox())?.height).toBeGreaterThan(100);
    for(const word of ['いぬ','かに','つき']) await expect(reading.getByRole('button',{name:word+'の え'})).toBeVisible();
    await reading.locator('.kotoba-choice').first().tap();
    await expect(reading.getByRole('status')).toContainText('うえの もじ');
    await expect(reading.locator('[data-next]')).toHaveAttribute('data-letter-index','0');
    await reading.locator('[data-next]').tap();
    await expect(reading.locator('[data-next]')).toHaveAttribute('data-letter-index','1');
    await reading.locator('[data-next]').tap();
    await expect(reading.locator('[data-pictures-ready=true]')).toBeVisible();
    await expect(reading.locator('.kotoba-prompt')).toContainText('いぬ');
    await page.locator('.topbar .audio').tap();
    await reading.getByRole('button',{name:'おとを だす'}).tap();
    await expect.poll(async()=>(await stored(page))?.sound).toBe(true);
    await page.setViewportSize(landscape);
    await back(page);
    await back(page);

    await menu(page,'ひらめき').tap();
    await page.locator('[data-spatial-launch=bridge]').tap();
    const bridge=screen(page,'bridge');
    await expect(bridge.locator('[data-spatial-renderer="3d"]')).toBeVisible();
    await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready');
    await expect(page.locator('[data-answer-help]')).toHaveCount(0);
    await bridge.locator('[data-spatial-hint]').tap();
    const slot=bridge.locator('[data-spatial-highlight=true]').first();
    await slot.tap();
    const before=await bridge.locator('[data-spatial-cell]').evaluateAll(items=>items.map(el=>el.getAttribute('data-height')));
    await bridge.locator('[data-spatial-hint]').tap();
    expect(await bridge.locator('[data-spatial-cell]').evaluateAll(items=>items.map(el=>el.getAttribute('data-height')))).toEqual(before);
    await expect(bridge.locator('[data-sample] .bridge-focus-marker')).toHaveCount(1);
    await expect(bridge.locator('.spatial-check')).not.toHaveAttribute('data-bridge-filled');
    await shot(page,'09-spatial3d-bridge-land');
    await back(page);
    await back(page);

    await choosePilot(page,'riku');
    await menu(page,'かず').tap();
    await screen(page,'numbers').getByText(/れんけつ・しゃこ/).tap();
    await expect(page.locator('.compose-scene')).toHaveAttribute('data-compose-total','10');
    await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready');
    await expect(page.locator('.compose-resay')).toContainText('おとを だす');
    await shot(page,'10-compose-dots-land');
    await page.getByRole('button',{name:'ヒント',exact:true}).tap();
    await expect(page.locator('.compose-scene .compose-ten i')).toHaveCount(10);
    await expect(page.locator('[data-compose-value="8+1"] .compose-ten i:not([data-fill])')).toHaveCount(1);
    await back(page);
    await back(page);
    await choosePilot(page,'ao');

    await menu(page,'ロボ').tap();
    const hangar=screen(page,'hangar');
    await expect(hangar.locator('.part-more')).toBeVisible();
    const robot=hangar.locator('canvas.hangar-3d, .hangar-3d canvas');
    await expect(robot).toBeVisible();
    expect((await robot.boundingBox())?.height).toBeGreaterThan(300);
    await shot(page,'11-hangar-land');
    for(const m of metrics.filter(entry=>entry.screen==='11-hangar-land')) expect(m.visibleButtonCount).toBeLessThanOrEqual(15);
    await hangar.locator('.part-more').tap();
    await hangar.locator('[data-part-locked]').first().tap();
    await hangar.locator('.part-more').tap();
    await expect(hangar.getByRole('status')).toContainText('みつけよう');
    await showHangarActions(page);
    const drawer=hangar.getByRole('dialog',{name:'ロボの おためし'});
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText('ボスに あいにいく')).toBeVisible();
    await drawer.locator('[data-scenery-open]').press('Enter');
    await expect(hangar.getByRole('dialog',{name:'れんしゅうの はいけい'})).toBeVisible();
    await hangar.locator('[data-scenery-close]').press('Enter');
    await drawer.locator('.test-trigger').tap();
    const fight=page.locator('.pilot-v90');
    await expect(fight).toBeVisible();
    await expect(fight).not.toHaveAttribute('data-enemy','spawn');
    await shot(page,'12-battle-robo-land');
    const skip=page.locator('.pilot-skip');
    const battleSound=fight.getByRole('button',{name:'おと',exact:true});
    await battleSound.tap();
    await expect(battleSound).toHaveAttribute('aria-pressed','false');
    await battleSound.tap();
    await expect(battleSound).toHaveAttribute('aria-pressed','true');
    await expect(skip).toHaveAccessibleName('もどる');
    await skip.tap();
    await expect(skip).toHaveAccessibleName('おわる？');
    await skip.tap();
    await expect(hangar).toBeVisible();
    await back(page);

    // A separate browser context gives the giant battle its own existing late-game save.
    const browser=context.browser()!;
    const giantContext=await browser.newContext({viewport:landscape,hasTouch:true});
    try {
      const giant=await giantContext.newPage();
      observe(giant);
      const seed=empty('ao');
      await prepare(giant,{...seed,giantEnergy:{charge:4,bonus:0,used:0},
        wanted:{...seed.wanted,hp:9,partBreakBits:7,breached:true,reflected:true},
        progressionV91:{...progression(seed),xp:4,patrols:1},
        sugorokuReward:{v:1,phase:'pilot',qualityTier:2,drops:[],theme:1,atDistance:0,tripDistance:0,
          fullMovie:false,ownedBefore:seed.owned,card:null,capsuleIndex:0,wantedBossId:1}},false);
      await home(giant).locator('.patrol').tap();
      await winFight(screen(giant,'pilot'));
      await giant.locator('.giant-awaken').tap();
      await expect(giant.locator('canvas.giant-3d')).toHaveAttribute('data-phase','fight',{timeout:20000});
      await expect(giant.locator('.giant-hint')).toContainText('タップ！');
      await shot(giant,'13-battle-giant-land');
      const giantSound=giant.getByRole('button',{name:'おと',exact:true});
      await expect(giantSound).toHaveAttribute('aria-pressed','false');
      await giantSound.tap();
      await expect(giantSound).toHaveAttribute('aria-pressed','true');
      await giant.getByRole('button',{name:'もどる',exact:true}).tap();
      await expect(screen(giant,'giant')).toBeVisible();
      await giant.getByRole('button',{name:'おわる？',exact:true}).tap();
      await expect(screen(giant,'giant')).toHaveCount(0);
    } finally {await giantContext.close();}

    await page.locator('.topbar .gear').press('Enter');
    const gate=screen(page,'gate');
    await expect(gate).toBeVisible();
    await shot(page,'14a-gate-land');
    expect(await gate.locator('h1').evaluate(h=>getComputedStyle(h).outlineStyle)).toBe('none');
    await expect(gate.getByRole('textbox',{name:'九九の答え'})).not.toBeEditable();
    await gate.getByRole('button',{name:'5',exact:true}).tap();
    await gate.getByRole('button',{name:'C ぜんぶ消す'}).tap();
    await expect(gate.locator('input')).toHaveValue('');
    await gate.getByRole('button',{name:'1',exact:true}).tap();
    await gate.getByRole('button',{name:'ひらく'}).tap();
    await expect(gate.locator('input')).toHaveValue('');
    const [a,b]=(await gate.locator('label').innerText()).match(/\d+/g)!.map(Number);
    for(const digit of String(a*b)) await gate.getByRole('button',{name:digit,exact:true}).tap();
    await gate.getByRole('button',{name:'ひらく'}).tap();
    const dashboard=screen(page,'settings');
    await expect(dashboard).toHaveAttribute('data-parent-pilot','both');
    await shot(page,'14-parent-land');
    await dashboard.getByRole('button',{name:'学び',exact:true}).tap();
    await expect(dashboard.getByRole('status')).toContainText('「りく」を選ぶ');
    await dashboard.getByRole('button',{name:'りく',exact:true}).tap();
    await expect(dashboard).toHaveAttribute('data-parent-view','learn');
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(metrics).toHaveLength(39);
    expect(metrics.filter(m=>m.closePairs.length||m.outOfBoundsCount||m.undersized.length||
      m.scrollWidth!==m.innerWidth||m.scrollHeight!==m.innerHeight)
      .map(({screen,innerWidth,closePairs,overlaps,outOfBounds,undersized,scrollWidth,scrollHeight})=>
        ({screen,innerWidth,closePairs,overlaps,outOfBounds,undersized,scrollWidth,scrollHeight}))).toEqual([]);
  } finally {
    await writeFile(output('ui-eval-v131-metrics.json'),JSON.stringify({gpu,consoleErrors,pageErrors,metrics},null,2));
  }
});

test('switches pilots only from the completed practice after the fifteen minute cue',async({page},info)=>{
  test.skip(info.project.name!=='chromium-1024x768','Single touch project');
  await prepare(page,{...plain,sound:false,voice:false},false);
  await page.evaluate(()=>{
    const now=new Date();
    const day=[now.getFullYear(),now.getMonth()+1,now.getDate()].join('-');
    localStorage.setItem('kaiser:play-time:ao',JSON.stringify({day,ms:900000}));
  });
  await menu(page,'かず').tap();
  await screen(page,'numbers').getByText(/すうじ コール/).tap();
  for(let i=0;i<5;i++) {
    await expect(page.locator('.practice-pips [data-step="done"]')).toHaveCount(i);
    await expect(page.locator('.turn-handover')).toHaveCount(0);
    await page.locator('.numeral-tile').tap();
  }
  const cue=page.locator('.turn-handover');
  await expect(cue).toContainText('15ふん あそんだよ！');
  await cue.getByRole('button',{name:'りくと こうたい'}).tap();
  await expect(home(page)).toBeVisible();
  await expect(page.locator('.app')).toHaveAttribute('data-active-pilot','riku');
});
