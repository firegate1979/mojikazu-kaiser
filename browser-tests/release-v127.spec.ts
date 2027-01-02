import { showHangarActions } from './controls';
import {join} from 'node:path';
import {expect,test,type Page,type TestInfo} from '@playwright/test';
import {grantGiantTicket} from '../src/game/giantTicket';
import {questionForCognitive,startCognitive,startJourney} from '../src/game/save';
import {boardFoundationId} from '../src/game/foundationSlots';
import {newFoundation,type FoundationPlan} from '../src/learning/foundation';
import {choosePilot,empty,home,prepare,screen,seek,stored} from './tier1';

const sizes = [[1180,820],[1024,768],[820,1180],[768,1024],[390,844]] as const;
const base = {...grantGiantTicket(empty('ao')),foundationV1:newFoundation('ao'),
  progressSettings:{preset:'auto' as const,perTheme:{compose:4 as const}}};
const totalTen = Array.from({length:32},(_,i)=>startCognitive({...empty('riku'),progressSettings:base.progressSettings},'compose',()=>i/32)).find(save=>{
  const question=questionForCognitive(save.cognitiveRun);
  return question?.kind==='compose' && question.total===10;
})!;
const menu = (page:Page, key:string)=>home(page).locator('.menu-grid .tap').filter({hasText:key}).first();
const back = (page:Page)=>page.locator('.topbar .back').tap();

async function fit(page:Page, targets:string) {
  const problems = await page.evaluate(targets=>{
    const issues:string[]=[];
    if (document.documentElement.scrollWidth>innerWidth) issues.push('horizontal document overflow');
    const elements=[...document.querySelectorAll<HTMLElement>(targets)].filter(el=>el.getClientRects().length);
    const boxes=elements.map(el=>({el,box:el.getBoundingClientRect()}));
    for (const {el,box} of boxes) {
      if (box.left < -1 || box.right > innerWidth+1 || box.top < -1 || box.bottom > innerHeight+1 ||
          el.scrollWidth > el.clientWidth+1) issues.push('clipped '+(el.className||el.tagName));
    }
    for (let i=0;i<boxes.length;i++) for (let j=i+1;j<boxes.length;j++) {
      const {el:a,box:x}=boxes[i], {el:b,box:y}=boxes[j];
      if (a.contains(b)||b.contains(a)) continue;
      if (Math.min(x.right,y.right)-Math.max(x.left,y.left)>1 && Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)
        issues.push('overlap '+a.className+' / '+b.className);
    }
    return issues;
  },targets);
  expect(problems,targets).toEqual([]);
}

async function capture(page:Page,info:TestInfo,file:string) {
  const dir=process.env.MOJIKAZU_V127_SCREENSHOTS;
  await page.screenshot({path:dir?join(dir,file):info.outputPath(file),scale:'css',animations:'disabled'});
}

for (const [width,height] of sizes) {
  test('v12.7 touch layout '+width+'x'+height,async({page},info)=>{
    test.skip(info.project.name!=='chromium-1024x768','Single Chromium project supplies D3D11 and touch input');
    test.setTimeout(90000);
    await page.setViewportSize({width,height});
    const errors=await prepare(page,base,false,totalTen);
    const captureThis=width===1180;
    await expect(home(page).locator('.version')).toHaveText('v14.0.1');
    await expect(page.locator('.topbar strong')).toContainText('🚩');
    await expect(page.locator('.giant-trigger')).toContainText('×');
    await expect(home(page).locator('.home-3d[data-renderer=webgl]')).toBeVisible();
    await fit(page,'.topbar button,.topbar strong,.home-hero .robot-stage,.home-hero .journey-ticket,.home-actions .tap,.home-actions button,.version');
    if (captureThis) {
      if(process.platform==='win32') {
        const renderer=await page.evaluate(()=>{
          const gl=document.createElement('canvas').getContext('webgl2')!;
          const extension=gl.getExtension('WEBGL_debug_renderer_info')!;
          return gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
        });
        expect(renderer).toMatch(/D3D11|Direct3D11/i);
      }
      await capture(page,info,'mojikazu-v127-home-saber.png');
    }
    await home(page).locator('[data-adventure-map]').tap();
    await expect(screen(page,'adventure-map')).toBeVisible();
    await back(page);

    await menu(page,'もじ').tap();
    await screen(page,'letters').getByText(/ことばよみ/).tap();
    const reading=page.locator('[data-kotoba-stage=R1]');
    const next=reading.locator('[data-next]');
    await expect(next).toHaveAttribute('data-letter-index','0');
    await next.tap();
    await expect(next).toHaveAttribute('data-letter-index','1');
    const mora=await next.boundingBox();
    expect(mora?.width).toBeGreaterThanOrEqual(48);
    expect(mora?.height).toBeGreaterThanOrEqual(48);
    await expect(screen(page,'kotoba-practice').getByRole('img',{name:'1 / 5'})).toBeVisible();
    await fit(page,'.kotoba-panel,.lesson-sound,.kotoba-mora,.kotoba-choice,.practice-pips');
    await reading.getByRole('button',{name:'おとを だす'}).tap();
    await expect(reading.locator('.lesson-sound')).toHaveCount(0);
    await expect(reading.getByRole('button',{name:'おだいを みる'})).toBeVisible();
    await expect.poll(async()=>(await stored(page))?.sound).toBe(true);
    await back(page);
    await screen(page,'letters').getByText(/カイザーつうしん/).tap();
    await expect(page.locator('.comms-listen')).toBeInViewport({ratio:1});
    await fit(page,'.kotoba-panel,.comms-listen,.kotoba-choice,.practice-pips');
    if (captureThis) await capture(page,info,'mojikazu-v127-kotoba-ipad.png');
    await back(page);
    await back(page);

    await menu(page,'かず').tap();
    const numbers=screen(page,'numbers');
    await numbers.getByText(/すうじ コール/).tap();
    const numeral=page.locator('.numeral-tile');
    const digit=await numeral.boundingBox();
    expect(digit?.width).toBeGreaterThanOrEqual(width>=768?150:48);
    if (width>=768) expect(digit!.y+digit!.height/2).toBeGreaterThan(height*.4);
    await fit(page,'.numeral-panel,.numeral-tile,.practice-pips');
    await back(page);
    await back(page);
    await choosePilot(page,'riku');
    await menu(page,'かず').tap();
    await numbers.getByText(/れんけつ・しゃこ/).tap();
    await expect(page.locator('.compose-scene')).toHaveAttribute('data-compose-total','10');
    const pips=page.locator('[data-compose-option] .compose-pips i');
    if (width>=768) expect((await pips.first().boundingBox())?.width).toBeGreaterThanOrEqual(9);
    await fit(page,'.compose-scene,[data-compose-option]');
    if (captureThis) await capture(page,info,'mojikazu-v127-compose-dots.png');
    await back(page);
    await back(page);

    await choosePilot(page,'ao');
    await menu(page,'ロボ').tap();
    const hangar=screen(page,'hangar');
    await expect(hangar.locator('[data-part-locked]')).toHaveCount(0);
    await fit(page,'.hangar-preview,.hangar-controls,.hangar .category-grid .tap,.part-grid .tap');
    if (captureThis) await capture(page,info,'mojikazu-v127-hangar-clean.png');
    const original=(await stored(page))?.robot;
    await hangar.locator('.part-more').tap();
    await hangar.locator('[data-part-locked]').first().tap();
    expect((await stored(page))?.robot).toEqual(original);
    const more=hangar.locator('.part-more');
    await expect(more).toHaveAttribute('aria-expanded','true');
    expect(await hangar.locator('[data-part-locked]').count()).toBeGreaterThan(1);
    await more.tap();
    await expect(hangar.locator('[data-part-locked]')).toHaveCount(0);
    await showHangarActions(page);
    await hangar.locator('.test-trigger').tap();
    const skip=page.locator('.pilot-skip');
    await skip.tap();
    await expect(skip).toHaveAttribute('data-confirm-skip','true');
    await expect(page.locator('.pilot-call [data-hearts]')).toHaveCount(0);
    await expect(page.locator('.enemy-bars[role=meter]')).toBeVisible();
    await fit(page,'.pilot-top button,.enemy-bars,.pilot-evade');
    await skip.tap();
    await expect(hangar).toBeVisible();
    await back(page);

    await page.locator('.topbar .gear').tap();
    await expect(page.locator('.gear-hint')).toBeVisible();
    await page.locator('.topbar .gear').press('Enter');
    const gate=screen(page,'gate');
    const [a,b]=(await gate.locator('label').innerText()).match(/\d+/g)!.map(Number);
    await expect(gate.locator('input')).toHaveAttribute('inputmode','none');
    await fit(page,'.gate .tap,.gate input');
    for(const digit of String(a*b)) await gate.locator('.gate-keys').getByRole('button',{name:digit,exact:true}).tap();
    await gate.getByRole('button',{name:'ひらく'}).tap();
    const dashboard=screen(page,'settings');
    await expect(dashboard).toHaveAttribute('data-parent-pilot','both');
    await dashboard.getByRole('button',{name:'共通設定'}).tap();
    await expect(dashboard.getByLabel('バトル操作')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('v12.7 WebKit touch uses the same mora target and cue',async({page},info)=>{
  test.skip(info.project.name!=='webkit-1024x768','Touch WebKit project');
  const errors=await prepare(page,base,true);
  await menu(page,'もじ').tap();
  // Exercise the touch-only branch even on Windows' WebKit port.
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'platform',{value:'MacIntel'});
    Object.defineProperty(navigator,'maxTouchPoints',{value:5});
    Object.defineProperty(navigator,'vibrate',{value:undefined});
  });
  await screen(page,'letters').getByText(/ことばよみ/).tap();
  const next=page.getByRole('button').and(page.locator('.kotoba-mora[data-next]'));
  await expect(next).toHaveAttribute('data-letter-index','0');
  const tile=await next.boundingBox();
  expect(tile?.width).toBeGreaterThanOrEqual(48);
  expect(tile?.height).toBeGreaterThanOrEqual(48);
  await next.tap();
  await expect(next).toHaveAttribute('data-letter-index','1');
  expect(errors).toEqual([]);
});

const boardLessons = [
  ['.numeral-panel',{kind:'numeral',digit:6,level:1,choices:[6,4,1]}],
  ['[data-kotoba-stage=R1]',{kind:'kotoba',domain:'reading',stage:0,item:0,order:[0,1,2]}],
  ['[data-kotoba-stage=L1]',{kind:'kotoba',domain:'listen',stage:0,item:0,order:[0,1]}],
] satisfies [string,FoundationPlan][];

for(const [selector,plan] of boardLessons) {
  test('v12.7 board lesson fits '+selector,async({page},info)=>{
    test.skip(info.project.name!=='chromium-1024x768','Single Chromium project supplies D3D11 and touch input');
    await page.setViewportSize({width:1180,height:820});
    const ride=startJourney(base,'ao',()=>.2);
    const sugoroku=seek(ride.sugoroku!,'departure');
    const save={...ride,sugoroku,foundationV1:{...base.foundationV1,lessons:{
      board:{id:boardFoundationId(sugoroku),source:'departure',plan},
    }}};
    const errors=await prepare(page,save,false);
    await home(page).locator('.patrol').tap();
    const board=screen(page,'sugoroku');
    const panel=board.locator(selector);
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('button',{name:'おとを だす'})).toBeInViewport({ratio:1});
    for(const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      await fit(page,'.sg-map,.battle-mission > '+selector+',.lesson-sound,.numeral-tile,.kotoba-choice,.kotoba-mora');
      if(width>=768) {
        const box=(await panel.boundingBox())!;
        expect(box.y+box.height/2).toBeGreaterThan(height*.36);
      }
    }
    expect(errors).toEqual([]);
  });
}
