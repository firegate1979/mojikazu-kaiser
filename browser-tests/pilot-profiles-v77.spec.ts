import { enterGateDigits } from './controls';
import { openParentSettings } from './tier1';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeSugorokuRun, newSave, saveKey as oldSaveKey, type Save } from '../src/game/save';
import { activePilotKey, newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { verifyLayout } from './layout';

const pilots = ['ao','riku'] as const;
const alias = {ao:'あお',riku:'りく'};
const initial = {ao:'あ',riku:'り'};
type Placement = 'title'|'home'|'parent';
const screen = (page: Page, name: string) => page.locator('[data-screen="'+name+'"]');
const group = (page: Page, place: Placement) => page.locator('[data-pilot-switch="'+place+'"]');
const choice = (page: Page, place: Placement, id: PilotId) => group(page,place).locator('[data-pilot-choice="'+id+'"]');
const raw = (page: Page, key: string) => page.evaluate(key => localStorage.getItem(key),key);
async function slot(page: Page, id: PilotId): Promise<Save | null> {
  const content=await raw(page,pilotSaveKey(id));
  return content ? JSON.parse(content) as Save : null;
}
const legacy = JSON.stringify({...newSave(),name:'きゅうきろく',distance:12,stamps:6,energy:29,
  robot:{...newSave().robot,color:1,emblem:'★'}, sound:false});

async function cold(page: Page, legacyBoard = false) {
  if(legacyBoard) {
    const init=newPilotSave('ao');
    await page.addInitScript(({key,save})=>{
      if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));
    },{key:pilotSaveKey('ao'),save:{...init,sugoroku:makeSugorokuRun(init,()=>.137,false,2)}});
  }
  const errors:string[]=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.emulateMedia({reducedMotion:'reduce'});
  // Only the ignored v7.6 slot exists. The fixture never rewrites it on reload.
  await page.addInitScript(({oldSaveKey,legacy})=>{
    const once = 'pilot-qa-legacy-initialized';
    if (sessionStorage.getItem(once)) return;
    sessionStorage.setItem(once,'1');
    localStorage.setItem(oldSaveKey,legacy);
  },{oldSaveKey,legacy});
  await page.goto('/');
  return errors;
}

async function selected(page: Page, place: Placement, id: PilotId) {
  for (const key of pilots) {
    const button=choice(page,place,key);
    await expect(button).toHaveAttribute('aria-pressed',String(key===id));
    await expect(button).toHaveAccessibleName(alias[key]);
    if(place!=='parent') {
      await expect(button.locator('.pilot-choice-emblem')).toHaveText(initial[key]);
      await expect(button.locator('.pilot-choice-indicator svg')).toHaveCount(Number(key===id));
    }
  }
}

async function choose(page: Page, place: Placement, id: PilotId) {
  await choice(page,place,id).tap();
  await selected(page,place,id);
  if(place!=='parent') await expect.poll(()=>raw(page,activePilotKey)).toBe(id);
}

async function scene(page: Page, name: 'title'|'home', id: PilotId) {
  const view=screen(page,name);
  await expect(view).toBeVisible();
  const canvas=view.locator('canvas.robot');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('data-renderer',/^(webgl|bloom|cpu)$/);
  await expect(canvas).toHaveAttribute('data-emblem',initial[id]);
  await expect(canvas).toHaveAttribute('data-color',String(newPilotSave(id).robot.color));
}

async function pilotLayout(page: Page, name: 'title'|'home') {
  await verifyLayout(page,name);
  const report=await group(page,name).evaluate(el=>{
    const [a,b]=Array.from(el.querySelectorAll('button'));
    const p=a.getBoundingClientRect(), q=b.getBoundingClientRect();
    const outer=el.closest('main')!.getBoundingClientRect();
    const overlap=(x:DOMRect,y:DOMRect)=>Math.min(x.right,y.right)-Math.max(x.left,y.left)>2 &&
      Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>2;
    const controls=Array.from(el.closest('[data-screen]')!.querySelectorAll('.tap, h1'));
    return {
      a:p.width>=47 && p.height>=47,b:q.width>=47 && q.height>=47,
      fit:[p,q].every(r=>r.left>=outer.left-1 && r.right<=outer.right+1 && r.top>=outer.top-1 && r.bottom<=outer.bottom+1),
      separated:p.right<=q.left && controls.every(control=>{
        const other=control.getBoundingClientRect();
        return !overlap(p,other) && !overlap(q,other);
      }),
      contrasting:getComputedStyle(a).backgroundImage!==getComputedStyle(b).backgroundImage
        && getComputedStyle(a.querySelector('.pilot-choice-emblem')!).borderRadius!==getComputedStyle(b.querySelector('.pilot-choice-emblem')!).borderRadius,
      clipped:[a,b].some(button=>button.scrollWidth>button.clientWidth+1 || button.scrollHeight>button.clientHeight+1),
    };
  });
  expect(report).toEqual({a:true,b:true,fit:true,separated:true,contrasting:true,clipped:false});
}

async function base(page: Page,id: PilotId) {
  await screen(page,'title').locator('.launch').tap();
  await selected(page,'home',id);
  await scene(page,'home',id);
  await expect(screen(page,'home').locator('.version')).toHaveText('v14.0.1');
}

async function back(page:Page) {
  await page.locator('.topbar .back').tap();
  await expect(screen(page,'home')).toBeVisible();
}

async function parent(page: Page,id: PilotId) {
  // Pointer press and hold, not a bypass of the production gate.
  const gear=page.getByRole('button',{name:'おうちのひと'});
  const box=(await gear.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await expect(screen(page,'gate')).toBeVisible();
  await page.mouse.up();
  const [a,b]=(await page.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await enterGateDigits(page.locator('.gate'),String(a*b));
  await page.locator('.gate button[type=submit]').tap();
  const settings=await openParentSettings(page);
  await expect(settings).toHaveAttribute('data-parent-pilot',id);
  return settings;
}

async function proficiency(settings: Locator, count: string, recent: string) {
  const cards=settings.locator('[data-proficiency] [data-proficiency-kind]');
  await expect(cards).toHaveCount(2);
  await expect(cards.locator('dd')).toHaveText([count,recent,'なし','判定なし']);
  await expect(settings.locator('[data-balance] svg.balance-radar .radar-shape'))
    .toHaveAttribute('points',/^(\S+ ){4}\S+$/);
}

test('v7.7 ふたり：空の2枠・タイトル/基地の3D切替と再起動',async ({page},info)=>{
  test.setTimeout(120000);
  const errors=await cold(page);
  await selected(page,'title','ao');
  await scene(page,'title','ao');
  await pilotLayout(page,'title');
  await choose(page,'title','riku');
  await scene(page,'title','riku');
  await pilotLayout(page,'title');
  await page.screenshot({path:info.outputPath('riku-title.png'),scale:'css'});
  expect(await raw(page,oldSaveKey)).toBe(legacy);
  await page.reload();
  await selected(page,'title','riku');
  await scene(page,'title','riku');
  await base(page,'riku');
  await pilotLayout(page,'home');
  await choose(page,'home','ao');
  await scene(page,'home','ao');
  await pilotLayout(page,'home');
  await page.screenshot({path:info.outputPath('ao-base.png'),scale:'css'});
  await expect(page.locator('.topbar .audio')).toHaveAttribute('aria-pressed','true');
  for(const id of pilots) {
    // Lazy slots need not materialize until first play. If persisted, they must be clean.
    const save=(await slot(page,id)) ?? newPilotSave(id);
    expect(save).toMatchObject({distance:0,stamps:0,plays:0,energy:0,brainStats:{},cognitiveProgress:{}});
    expect(save.sugoroku).toBeUndefined();
    expect(save.name).not.toBe('きゅうきろく');
  }
  expect(await raw(page,oldSaveKey)).toBe(legacy);
  expect(errors).toEqual([]);
});

test('v7.7 ふたり：あおの学習・すごろくを保存、音と親の集計・リセットは別々',async ({page},info)=>{
  test.setTimeout(150000);
  const errors=await cold(page,true);
  await base(page,'ao');
  const audio=page.locator('.topbar .audio');
  const home=screen(page,'home');
  await audio.tap();
  await expect(audio).toHaveAttribute('aria-pressed','false');
  await home.locator('.menu-grid .tap',{hasText:'かず'}).tap();
  await screen(page,'numbers').locator('.tap',{hasText:'れんけつ・しゃこ'}).tap();
  const question=screen(page,'cognitive');
  await expect(question).toHaveAttribute('data-theme','compose');
  const counts=await question.locator('.compose-scene [data-compose-count]').evaluateAll(groups=>
    groups.map(x=>Number(x.getAttribute('data-compose-count'))));
  expect(counts).toHaveLength(2);
  const option=question.locator('[data-compose-value="'+counts.reduce((a,b)=>a+b,0)+'"] .tap');
  await option.tap();
  await expect(question).toHaveAttribute('data-mode','answered');
  await expect.poll(async()=>(await slot(page,'ao'))?.cognitiveProgress?.compose?.seen).toBe(1);
  await page.locator('.topbar .back').tap();
  await back(page);
  await home.locator('.patrol').tap();
  const board=screen(page,'sugoroku');
  await expect(board).toHaveAttribute('data-pos','0');
  // Fix just the user's synchronous draw, keeping actual board/animation reducers.
  await board.getByLabel('さいころを ふる').evaluate(button=>{
    const before=Math.random;
    try {
      Math.random=()=>.02; // face 1
      (button.querySelector('input') ?? button as HTMLElement).click();
    } finally { Math.random=before; }
  });
  await expect(board).toHaveAttribute('data-pos','1');
  await expect(board).toHaveAttribute('data-phase','question');
  const aoRun=(await slot(page,'ao'))?.sugoroku;
  expect(aoRun?.board).toMatchObject({pos:1,roll:1,turn:1,phase:'question'});
  const boardPrompt=board.locator('.sg-question h1, .sg-question .choice');
  await expect(boardPrompt.first()).toBeVisible();
  const aoPrompt=await boardPrompt.allTextContents();
  await back(page);
  await choose(page,'home','riku');
  await expect(audio).toHaveAttribute('aria-pressed','true');
  expect((await slot(page,'riku'))?.sugoroku).toBeUndefined();
  expect((await slot(page,'riku'))?.cognitiveProgress?.compose).toBeUndefined();
  // Persist RIKU independently too, so a wrongly global reset cannot pass
  // merely because the untouched slot has never been written.
  await home.locator('.patrol').tap();
  await expect(board).toHaveAttribute('data-pos','0');
  const rikuRun=(await slot(page,'riku'))?.sugoroku;
  expect(rikuRun?.board).toMatchObject({pos:0,turn:0});
  await back(page);
  await choose(page,'home','ao');
  await expect(audio).toHaveAttribute('aria-pressed','false');
  await page.reload();
  await base(page,'ao');
  await expect(audio).toHaveAttribute('aria-pressed','false');
  await home.locator('.patrol').tap();
  await expect(board).toHaveAttribute('data-pos','1');
  await expect(board).toHaveAttribute('data-phase','question');
  await expect(boardPrompt).toHaveText(aoPrompt);
  expect((await slot(page,'ao'))?.sugoroku).toEqual(aoRun);
  await back(page);
  const settings=await parent(page,'ao');
  await proficiency(settings,'1回','1 / 1問');
  const label=settings.locator('[data-parent-pilot-label]');
  const bgm=settings.getByRole('checkbox',{name:/^BGM/});
  const voice=settings.getByRole('checkbox',{name:/^こえ/});
  await expect(label).toHaveValue('');
  await label.fill('架空の確認用A');
  await label.press('Enter');
  await bgm.uncheck();
  await voice.uncheck();
  await expect.poll(async()=>await slot(page,'ao')).toMatchObject({sound:false,bgmOn:false,voice:false,
    name:alias.ao,parentPilotLabel:'架空の確認用A'});
  await choose(page,'parent','riku');
  await expect(settings).toHaveAttribute('data-parent-pilot','riku');
  await expect(page.locator('.app')).toHaveAttribute('data-active-pilot','ao');
  expect(await raw(page,activePilotKey)).toBe('ao');
  await proficiency(settings,'なし','判定なし');
  await expect(label).toHaveValue('');
  await expect(bgm).toBeChecked();
  await expect(voice).toBeChecked();
  expect((await slot(page,'riku'))?.sound).toBe(true);
  await choose(page,'parent','ao');
  await expect(label).toHaveValue('架空の確認用A');
  await expect(bgm).not.toBeChecked();
  await expect(voice).not.toBeChecked();
  const reset=settings.locator('[data-parent-reset-open]');
  await reset.tap();
  const confirm=settings.locator('[data-parent-reset-for=ao]');
  await expect(confirm).toBeVisible();
  await expect(confirm.locator('[data-parent-reset-confirm]')).toBeDisabled();
  await confirm.locator('[data-parent-reset-cancel]').tap();
  await expect(confirm).toBeHidden();
  expect((await slot(page,'ao'))?.sugoroku).toEqual(aoRun);
  // An armed destructive control may not transfer to the other slot.
  await reset.tap();
  await confirm.locator('input[type=checkbox]').check();
  await choose(page,'parent','riku');
  await expect(settings.locator('[data-parent-reset-for]')).toHaveCount(0);
  await choose(page,'parent','ao');
  await expect(settings.locator('[data-parent-reset-for]')).toHaveCount(0);
  const rikuBytes=await raw(page,pilotSaveKey('riku'));
  expect(rikuBytes).not.toBeNull();
  await reset.tap();
  await confirm.locator('input[type=checkbox]').check();
  await confirm.locator('[data-parent-reset-confirm]').tap();
  await expect(confirm).toBeHidden();
  await proficiency(settings,'なし','判定なし');
  await expect(label).toHaveValue('');
  await expect(bgm).toBeChecked();
  await expect(voice).toBeChecked();
  await expect.poll(async()=>!!(await slot(page,'ao'))?.sugoroku).toBe(false);
  expect((await slot(page,'ao'))?.cognitiveProgress?.compose).toBeUndefined();
  expect(await raw(page,pilotSaveKey('riku'))).toBe(rikuBytes);
  expect(await raw(page,oldSaveKey)).toBe(legacy);
  await page.screenshot({path:info.outputPath('ao-reset.png'),scale:'css'});
  await back(page);
  await expect(audio).toHaveAttribute('aria-pressed','true');
  await choose(page,'home','riku');
  await home.locator('.patrol').tap();
  await expect(board).toHaveAttribute('data-pos','0');
  expect((await slot(page,'riku'))?.sugoroku).toEqual(rikuRun);
  expect(errors).toEqual([]);
});
