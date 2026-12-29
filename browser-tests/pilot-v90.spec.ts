import { breakPlate, stage, tapStage, winFight } from './direct-fight';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { completeSugoroku, makeSugorokuRun, type Save } from '../src/game/save';
import { boardReducer } from '../src/game/sugoroku';
import { readWanted } from '../src/game/wanted';
import { choosePilot, empty, enter, home, prepare, screen, seek, stored } from './tier1';

// Advance a real board to its durable "after theater / before battle" checkpoint.
// No boss HP, timer, transition, encounter, or reward callback is stubbed.
function nextPatrol(save: Save): Save {
  const run = seek(makeSugorokuRun(save, () => .47), 'final-charge');
  const board = boardReducer(run.board, { type:'solve', index:run.board.solved, slotId:'final-charge' });
  const scored = completeSugoroku({ ...save, sugorokuReward:undefined, sugoroku:{ ...run, board } }, () => .42);
  if (!scored.sugorokuReward) throw Error('Invalid board fixture');
  return { ...scored, sugorokuReward:{ ...scored.sugorokuReward, phase:'pilot' } };
}

const choice = (battle:Locator, mode:'slow'|'together'|'normal') => battle.locator('[data-assist="'+mode+'"]');
const leave = (battle:Locator) => battle.locator('.pilot-top .tap').first();

async function available(target:Locator) {
  await expect(target).toBeInViewport({ratio:.95});
  const result=await target.evaluate(el=>{
    const r = el.getBoundingClientRect();
    return {
      width:r.width, height:r.height,
      hit:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
    };
  });
  expect(result.hit, 'uncovered touch target').toBe(true);
  expect(Math.min(result.height,result.width)).toBeGreaterThanOrEqual(43.8);
}
async function start(page:Page, hp:number) {
  await home(page).locator('.patrol').tap();
  const battle = screen(page, 'pilot');
  await expect(battle).toHaveAttribute('data-wanted','true');
  await expect(battle.locator('.pilot-pad,.pilot-ring')).toHaveCount(0);
  await expect(battle).toHaveAttribute('data-hp',String(hp));
  await expect(battle).toHaveAttribute('data-limit','60');
  await available(leave(battle));
  return battle;
}
async function breakthrough(battle:Locator, initial:number) {
  await choice(battle,'together').tap();
  await expect(battle).toHaveAttribute('data-mode','together');
  await breakPlate(battle);
  const hp=Number(await battle.getAttribute('data-hp'));
  expect(hp).toBeLessThan(initial);
  return hp;
}
async function exitToCapsule(page:Page, battle:Locator) {
  await leave(battle).tap();
  await leave(battle).tap();
  await expect(screen(page,'capsule')).toBeVisible();
  const save = await stored(page);
  expect(save?.sugorokuReward?.phase).toBe('capsule');
  return save!;
}
test('v9.0 しめいてはい：タップで装甲破壊→手動帰還・残りHPでの再戦、別パイロットへ移さない',async({page})=>{
  test.setTimeout(140000);
  const riku=nextPatrol(empty('riku'));
  const ao=nextPatrol(empty('ao'));
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit',riku);
  const battle=await start(page,74);
  await choice(battle,'slow').tap();
  await expect(battle).toHaveAttribute('data-mode','slow');
  await expect(battle).toHaveAttribute('data-foe','tele',{timeout:10000});
  await expect(battle).toHaveAttribute('data-hp','74');
  const beforeLeaving=await breakthrough(battle,74);
  expect(beforeLeaving).toBeGreaterThan(0);
  const persisted=await exitToCapsule(page,battle);
  const hp=persisted.wanted!.hp;
  expect(hp).toBeGreaterThan(0);
  expect(hp).toBeLessThanOrEqual(beforeLeaving);
  expect(persisted.wanted).toMatchObject({hp,mode:'together',reflected:true,breached:true,defeated:false});
  expect(persisted.plays).toBe(ao.plays);
  expect(persisted.sugorokuReward?.drops).toHaveLength(1);
  expect(persisted.autoGachaV100).toMatchObject({owner:'ao',count:1});
  // A direct rematch in the hangar reuses real damage, not an injected
  // checkpoint. It must not claim or duplicate the pending patrol's capsule.
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const notice=page.locator('[data-wanted-notice]');
  await expect(notice.locator('[data-hearts]')).toHaveAttribute('data-hearts',String(hp));
  await notice.getByLabel('こうてつアームに いく').tap();
  const again=screen(page,'pilot');
  await expect(again).toHaveAttribute('data-wanted','true');
  await expect(again).toHaveAttribute('data-hp',String(hp));
  await expect(again).toHaveAttribute('data-part-break-bits',String(persisted.wanted?.partBreakBits));
  await expect(again).toHaveAttribute('data-mode','together');
  await leave(again).tap();
  await leave(again).tap();
  await expect(screen(page,'hangar')).toBeVisible();
  expect((await stored(page))?.sugorokuReward).toEqual(persisted.sugorokuReward);
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await choosePilot(page,'riku');
  const twin=await start(page,74);
  await expect(twin).toHaveAttribute('data-mode','normal');
  expect(readWanted((await stored(page,'riku'))?.wanted)).toMatchObject({hp:74,breached:false,reflected:false});
  expect((await stored(page))?.wanted?.hp).toBe(hp);
  expect(errors).toEqual([]);
});

test('v9.0 時間切れ：一撃のあと時間切れでも残りHP・報酬を保持',async({page})=>{
  test.setTimeout(130000);
  const ao=nextPatrol({...empty('ao'),wanted:readWanted({hp:13})});
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit');
  const battle=await start(page,13);
  await available(stage(battle));
  await tapStage(battle,'high');
  await expect(battle).toHaveAttribute('data-hp','12');
  await expect(battle).toHaveAttribute('data-v90-phase','escaped',{timeout:72000});
  await expect(battle).toHaveAttribute('data-hp','12');
  await expect(battle.locator('.kaiju-card')).toHaveCount(0);
  const end=await exitToCapsule(page,battle);
  expect(end.wanted).toMatchObject({hp:12,breached:false,defeated:false});
  expect(end.collected).toEqual(ao.collected);
  expect(end.sugorokuReward?.drops).toHaveLength(1);
  expect(end.autoGachaV100).toMatchObject({owner:'ao',count:1});
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const notice=page.locator('[data-wanted-notice]');
  await expect(notice.locator('[data-hearts]')).toHaveAttribute('data-hearts','12');
  if(process.env.MK_SHOTS && test.info().project.name==='chromium-375x667')
    await page.screenshot({path:process.env.MK_SHOTS+'/v90-boss-rematch-hp.png'});
  await notice.getByLabel('こうてつアームに いく').tap();
  await expect(battle).toHaveAttribute('data-hp','12');
  await winFight(battle);
  await expect(battle).toHaveAttribute('data-v90-phase','won');
  await expect.poll(async()=>(await stored(page))?.wanted).toMatchObject({hp:0,defeated:true});
  expect((await stored(page))?.sugorokuReward).toEqual(end.sugorokuReward);
  expect(errors).toEqual([]);
});

test('v9.0 HP12 から中段タップで撃破',async({page,browserName})=>{
  test.setTimeout(110000);
  const ao=nextPatrol({...empty('ao'),wanted:readWanted({hp:12})});
  const errors=await prepare(page,ao,browserName==='webkit');
  const battle=await start(page,12);
  await winFight(battle);
  await expect(battle).toHaveAttribute('data-v90-phase','won');
  await expect.poll(async()=>(await stored(page))?.wanted).toMatchObject({hp:0,defeated:true});
  await exitToCapsule(page,battle);
  expect(errors).toEqual([]);
});

test('v9.0 格納庫：縦・短横・タブレットの部品と再戦ボタンは重ならない',async({page})=>{
  test.setTimeout(120000);
  const errors=await prepare(page,empty('ao'),true);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const hangar=screen(page,'hangar');
  const notice=hangar.locator('[data-wanted-notice]');
  const retry=notice.locator('.tap');
  await expect(notice).toBeVisible();
  for(const [width,height] of [[375,560],[390,844],[844,320],[667,375],[1024,768]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const layout=await hangar.evaluate(root=>{
      const box=(s:string)=>root.querySelector(s)!.getBoundingClientRect();
      const banner=box('[data-wanted-notice]'), category=box('.category-grid'), preview=box('.hangar-preview');
      const collides=(a:DOMRect,b:DOMRect)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
      return {category:collides(banner,category),preview:collides(banner,preview)};
    });
    expect(layout,width+'×'+height).toEqual({category:false,preview:false});
    await available(retry);
    await available(hangar.locator('.category-grid .tap').first());
  }
  await retry.tap();
  await expect(screen(page,'pilot')).toHaveAttribute('data-hp','74');
  await leave(screen(page,'pilot')).tap();
  await leave(screen(page,'pilot')).tap();
  await expect(hangar).toBeVisible();
  expect((await stored(page))?.sugorokuReward).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v11 D3D11 連撃・全段武器・装甲飛散・縦横の表示',async({page,browserName},info)=>{
  test.skip(!info.project.name.endsWith('390x844') && !info.project.name.endsWith('844x390'));
  test.setTimeout(90000);
  const cpu=browserName==='webkit';
  const ao=nextPatrol({...empty('ao'),reducedFx:cpu});
  const errors=await prepare(page,ao,cpu);
  const fight=await start(page,74);
  const canvas=fight.locator('canvas.pilot-3d');
  await expect(canvas).toHaveAttribute('data-renderer',cpu?'cpu':/webgl|bloom/);
  if (!cpu && process.platform==='win32' && !process.env.CI) {
    const renderer=await canvas.evaluate((node:HTMLCanvasElement)=>{
      const gl=node.getContext('webgl2')!;
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL);
    });
    console.log(renderer);
    expect(renderer).toMatch(/Radeon.*780M.*(?:Direct3D11|D3D11)/i);
  }
  await expect(stage(fight)).toBeInViewport({ratio:.99});
  expect(await stage(fight).evaluate(el=>document.documentElement.scrollWidth<=innerWidth &&
    el.getBoundingClientRect().bottom<=innerHeight+1)).toBe(true);
  const capture=process.env.MK_SHOTS && info.project.name==='chromium-390x844';
  for(const [i,height] of (['mid','high','low','mid'] as const).entries()) {
    await tapStage(fight,height);
    await expect(fight).toHaveAttribute('data-zone',height);
    await expect(fight).toHaveAttribute('data-chain',String(i+1));
    await expect(canvas).toHaveAttribute('data-weapon-visible','true');
    await expect(fight).toHaveAttribute('data-impact',String([1,2,3,5][i]));
    if(i===3 && capture) await page.screenshot({path:process.env.MK_SHOTS+'/mojikazu-v110-direct-fight-combo.png'});
    await expect(fight).toHaveAttribute('data-action','idle');
  }
  await breakPlate(fight);
  if(!cpu) {
    await expect(canvas).toHaveAttribute('data-armor-flight','1');
    if(capture) await page.screenshot({path:process.env.MK_SHOTS+'/mojikazu-v110-armor-break.png'});
  }
  await fight.locator('[data-assist=together]').tap();
  await winFight(fight);
  const end=await exitToCapsule(page,fight);
  expect(end.wanted).toMatchObject({hp:0,partBreakBits:7,defeated:true});
  expect(end.sugorokuReward?.drops).toHaveLength(1);
  expect(errors).toEqual([]);
});
