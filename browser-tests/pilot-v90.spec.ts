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
const action = (battle:Locator, input:'attack'|'guard'|'weak') => battle.locator('[data-action-v9="'+input+'"]');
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
  await expect(battle).toHaveAttribute('data-armor','true');
  await expect(battle).toHaveAttribute('data-hp',String(hp));
  await expect(battle).toHaveAttribute('data-limit','30');
  await available(leave(battle));
  return battle;
}
async function breakthrough(battle:Locator, initial:number) {
  await choice(battle,'together').tap();
  await expect(battle).toHaveAttribute('data-mode','together');
  await expect(battle).toHaveAttribute('data-v90-phase','reflect',{timeout:16000});
  await available(action(battle,'guard'));
  if(process.env.MK_SHOTS && test.info().project.name==='chromium-375x667' && initial===74)
    await battle.page().screenshot({path:process.env.MK_SHOTS+'/v90-wanted-boss-reflect.png'});
  await action(battle,'guard').tap();
  await expect(battle).toHaveAttribute('data-v90-phase','weak');
  await expect(battle).toHaveAttribute('data-armor','true');
  const afterReflect = Number(await battle.getAttribute('data-hp'));
  expect(afterReflect).toBeGreaterThanOrEqual(12);
  if (initial > 12) expect(afterReflect).toBeLessThan(initial);
  // A separate deliberate tap after the reflection animation, not a double tap.
  await battle.page().waitForTimeout(880);
  await available(action(battle,'weak'));
  await action(battle,'weak').tap();
  await expect(battle).toHaveAttribute('data-armor','false');
  const hp=Number(await battle.getAttribute('data-hp'));
  expect(hp).toBeLessThan(afterReflect);
  return hp;
}
async function exitToCapsule(page:Page, battle:Locator) {
  await leave(battle).tap();
  await expect(screen(page,'capsule')).toBeVisible();
  const save = await stored(page);
  expect(save?.sugorokuReward?.phase).toBe('capsule');
  return save!;
}
test('v9.0 しめいてはい：反射→星→手動帰還・残りHPでの再戦、別パイロットへ移さない',async({page})=>{
  test.setTimeout(140000);
  const riku=nextPatrol(empty('riku'));
  const ao=nextPatrol(empty('ao'));
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit',riku);
  const battle=await start(page,74);
  await choice(battle,'slow').tap();
  await expect(battle).toHaveAttribute('data-mode','slow');
  await expect(battle).toHaveAttribute('data-v90-phase','warning',{timeout:10000});
  await expect(battle).toHaveAttribute('data-hp','74');
  const hp=await breakthrough(battle,74);
  expect(hp).toBeGreaterThan(0);
  const persisted=await exitToCapsule(page,battle);
  expect(persisted.wanted).toMatchObject({hp,mode:'together',reflected:true,breached:true,defeated:false});
  expect(persisted.plays).toBe(ao.plays);
  expect(persisted.sugorokuReward?.drops).toEqual(ao.sugorokuReward?.drops);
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
  await expect(again).toHaveAttribute('data-armor','true');
  await expect(again).toHaveAttribute('data-mode','together');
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

test('v9.0 時間切れ：装甲の下限を連打で越えず、逃走後も残りHP・報酬を保持',async({page})=>{
  test.setTimeout(130000);
  const ao=nextPatrol({...empty('ao'),wanted:readWanted({hp:13})});
  const errors=await prepare(page,ao,page.context().browser()?.browserType().name()==='webkit');
  const battle=await start(page,13);
  await available(action(battle,'attack'));
  await action(battle,'attack').tap();
  await expect(battle).toHaveAttribute('data-hp','12');
  await page.waitForTimeout(1030);
  await action(battle,'attack').tap();
  await expect(battle).toHaveAttribute('data-hp','12');
  // Wall-clock play, no fake RAF/timers or direct mutation of the battle.
  await expect(battle).toHaveAttribute('data-v90-phase','escaped',{timeout:72000});
  await expect(battle).toHaveAttribute('data-hp','12');
  await expect(battle.locator('.kaiju-card')).toHaveCount(0);
  const end=await exitToCapsule(page,battle);
  expect(end.wanted).toMatchObject({hp:12,breached:false,defeated:false});
  expect(end.collected).toEqual(ao.collected);
  expect(end.sugorokuReward?.drops).toEqual(ao.sugorokuReward?.drops);
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const notice=page.locator('[data-wanted-notice]');
  await expect(notice.locator('[data-hearts]')).toHaveAttribute('data-hearts','12');
  if(process.env.MK_SHOTS && test.info().project.name==='chromium-375x667')
    await page.screenshot({path:process.env.MK_SHOTS+'/v90-boss-rematch-hp.png'});
  await notice.getByLabel('こうてつアームに いく').tap();
  await expect(battle).toHaveAttribute('data-hp','12');
  expect(await breakthrough(battle,12)).toBe(0);
  await expect(battle).toHaveAttribute('data-v90-phase','won');
  await expect.poll(async()=>(await stored(page))?.wanted).toMatchObject({hp:0,defeated:true});
  expect((await stored(page))?.sugorokuReward).toEqual(end.sugorokuReward);
  expect(errors).toEqual([]);
});

test('v9.0 最後の装甲：反射だけでは倒さず、弱点をねらって自分で決着',async({page,browserName})=>{
  test.setTimeout(110000);
  const ao=nextPatrol({...empty('ao'),wanted:readWanted({hp:12})});
  const errors=await prepare(page,ao,browserName==='webkit');
  const battle=await start(page,12);
  expect(await breakthrough(battle,12)).toBe(0);
  await expect(battle).toHaveAttribute('data-v90-phase','won');
  await expect.poll(async()=>(await stored(page))?.wanted).toMatchObject({hp:0,breached:true,defeated:true});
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
  await expect(hangar).toBeVisible();
  expect((await stored(page))?.sugorokuReward).toBeUndefined();
  expect(errors).toEqual([]);
});
