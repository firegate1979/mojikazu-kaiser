import { expect, test, type Locator, type Page } from '@playwright/test';
import { readWanted, wantedEntries } from '../src/game/wanted';
import { recordLearning } from '../src/learning/learningEngine';
import { choosePilot, empty, enter, home, parent, prepare, screen, stored, toHome } from './tier1';

const hangar = (p: Page) => screen(p, 'hangar');
const pilot = (p: Page) => screen(p, 'pilot');
const dummy = (p: Page) => screen(p, 'target-dummy');
const notice = (p: Page) => hangar(p).locator('[data-wanted-notice]');
const control = (p: Page, action: string) => pilot(p).locator('[data-action-v9="'+action+'"]');
const practice = (p: Page, action: string) => dummy(p).locator('[data-dummy-action="'+action+'"]');
const both = async (p: Page) => [await stored(p), await stored(p,'riku')];

async function hitbox(loc: Locator) {
  await expect(loc).toBeInViewport({ratio:.95});
  const box=await loc.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return {w:r.width,h:r.height,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
  });
  expect(box.hit, String(loc)).toBe(true);
  expect(Math.min(box.w,box.h), String(loc)).toBeGreaterThanOrEqual(43.8);
}
async function open(page: Page) {
  await expect(home(page).locator('.version')).toHaveText('3D v9.4.1');
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  await expect(notice(page)).toBeVisible();
  expect(await hangar(page).innerText()).not.toMatch(/\p{Script=Han}/u);
}
async function challenge(page: Page, id: number, hp: number) {
  const go=notice(page).locator('.tap');
  await hitbox(go);
  await go.tap();
  const field=pilot(page);
  await expect(field).toHaveAttribute('data-boss-id',String(id));
  await expect(field).toHaveAttribute('data-max-hp',String([74,88,104][id-1]));
  await expect(field).toHaveAttribute('data-hp',String(hp));
  await expect(field).toHaveAttribute('data-armor','true');
  return field;
}
async function reflect(page: Page) {
  await expect(pilot(page)).toHaveAttribute('data-v90-phase','reflect',{timeout:20000});
  await hitbox(control(page,'guard'));
  await control(page,'guard').tap();
  await expect(pilot(page)).toHaveAttribute('data-v90-phase','weak');
  await expect(pilot(page)).toHaveAttribute('data-ready','true');
  await hitbox(control(page,'weak'));
}
async function medals(page: Page, count: number) {
  await hangar(page).locator('[data-dummy-open]').tap();
  const keys=['reflect','break','defeat'];
  for(const [i,key] of keys.entries()) {
    const badge=dummy(page).locator('[data-medal='+key+']');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveAttribute('data-earned',String(i<count));
  }
  await dummy(page).locator('[data-dummy-close]').tap();
}
async function armor(page: Page, broken: number, cpu: boolean) {
  const field=pilot(page);
  await expect(field).toHaveAttribute('data-part-break-bits',String(broken));
  // The renderer reports actual attached plates, not just the stored mask.
  const frame=field.locator('canvas[data-boss-id="1"]');
  await expect(frame).toHaveAttribute('data-visible-armor',String(7^broken),{timeout:25000});
  await expect(frame).toBeInViewport();
  if(cpu) {
    const inset=field.locator('.enemy[data-boss-id="1"]');
    await expect(inset).toBeVisible();
    for(const bit of [1,2,4]) {
      await expect(inset.locator('[data-armor-plate="'+bit+'"]')).toHaveCount(broken&bit?0:1);
      if(broken&bit) await expect(inset.locator('[data-armor-socket="'+bit+'"]')).toBeVisible();
    }
  }
}
async function capture(page: Page, name: string) {
  if (process.env.MK_SHOTS) await page.screenshot({path:process.env.MK_SHOTS+'/v92-'+test.info().project.name+'-'+name+'.png'});
}

// No clock override: exercise a real guard and star, leave, then remount
// from local storage before inspecting the opponent a second time.
test('v9.2 反射と星で装甲が外れ、再読込しても同じ部品がない。観察と記念章は本人だけ',async({page,browserName})=>{
  test.setTimeout(165000);
  const cpu=browserName==='webkit';
  const ao=empty('ao');
  ao.reducedFx=cpu;
  // Keep the detached plate visible against a dark sky in the release capture.
  if (test.info().project.name==='chromium-390x844') ao.stagePick={id:'galaxy',day:ao.day};
  ao.wanted=readWanted({hp:50,mode:'together'});
  for(const [id,outcome] of (['supported','supported','recoveredTransfer'] as const).entries()) {
    ao.learningEngineV1=recordLearning(ao.learningEngineV1,{
      owner:'ao',skill:'cargo',id:'box'+id,session:'patrol',level:3,fact:'stack'+id,outcome,
    });
  }
  const errors=await prepare(page,ao,cpu,empty('riku'));
  await open(page);
  await capture(page,'hangar');
  const field=await challenge(page,1,50);
  await armor(page,0,cpu);
  if (!cpu && process.platform==='win32' && !process.env.CI) {
    const gpu=await field.locator('canvas[data-boss-id]').evaluate((el:HTMLCanvasElement)=>{
      const gl=el.getContext('webgl2')!;
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL);
    });
    console.log(gpu);
    expect(gpu).toMatch(/Direct3D11|D3D11/i);
    expect(gpu).not.toMatch(/SwiftShader|Basic Render|WARP/i);
  }
  await reflect(page);
  await expect(field).toHaveAttribute('data-hp','46');
  await armor(page,0,cpu);
  await capture(page,'before');
  await control(page,'weak').tap();
  await expect(field).toHaveAttribute('data-hp','34');
  await armor(page,1,cpu);
  if(!cpu) {
    await expect(field.locator('canvas[data-boss-id]')).toHaveAttribute('data-armor-flight','1');
    if (process.env.MK_SHOTS) {
      await page.waitForTimeout(180);
      await capture(page,'partbreak');
    }
  }
  expect(await field.innerText()).not.toMatch(/\p{Script=Han}/u);
  await expect(field.locator('canvas[data-boss-id]')).toHaveAttribute('data-armor-flight','0');
  await field.locator('.pilot-top .tap').first().tap();
  await expect(notice(page).locator('[data-hearts]')).toHaveAttribute('data-hearts','34');
  await expect(notice(page).locator('[data-smoke]')).toBeVisible();
  expect((await stored(page))?.wanted).toMatchObject({hp:34,partBreakBits:1,defeated:false});
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await open(page);
  await challenge(page,1,34);
  await armor(page,1,cpu);
  await expect(field.locator('canvas[data-boss-id]')).toHaveAttribute('data-armor-flight','0');
  await capture(page,'rematch');
  await field.locator('.pilot-top .tap').first().tap();
  await medals(page,2);
  await toHome(page);
  const notes=(await parent(page)).locator('[data-parent-notes=ao]');
  await expect(notes.locator('[data-zpd-transfer]')).toContainText('1回');
  await expect(notes.locator('[data-zpd-support]')).toContainText('1項目');
  await notes.locator('[data-adaptive-observations] summary').tap();
  await expect(notes.locator('[data-adaptive-skill=cargo]')).toContainText('一緒に考える');
  await expect(notes.locator('[data-battle-mode=together] td')).toHaveText(['1回','1回']);
  for(const mode of ['normal','slow']) await expect(notes.locator('[data-battle-mode='+mode+'] td')).toHaveText(['—','—']);
  await notes.locator('[data-parent-battle]').scrollIntoViewIfNeeded();
  if(process.env.MK_SHOTS && test.info().project.name==='chromium-390x844') {
    await notes.evaluate(el=>el.scrollIntoView({block:'center'}));
    await notes.screenshot({path:process.env.MK_SHOTS+'/v92-parent-zpd-pilot.png'});
  }
  await capture(page,'notes');
  await toHome(page);
  await choosePilot(page,'riku');
  await open(page);
  await medals(page,0);
  await toHome(page);
  const other=(await parent(page)).locator('[data-parent-notes=riku]');
  await expect(other.locator('[data-parent-zpd]')).toContainText('まだ記録がありません');
  await expect(other.locator('[data-battle-mode=together] td')).toHaveText(['—','—']);
  expect((await stored(page,'riku'))?.wanted).toBeUndefined();
  expect(errors).toEqual([]);
});

async function roster(page: Page, active: number) {
  for(const id of [1,2,3]) {
    const row=notice(page).locator('[data-wanted-boss="'+id+'"]');
    await expect(row).toHaveAttribute('data-boss-status',id<active?'cleared':id===active?'active':'locked');
    if(id>active) await expect(row).toContainText('🔒');
  }
  await expect(notice(page).locator('.tap')).toHaveCount(active===4?0:1);
}

test('v9.2 実戦で4武器の弱点アクションを確認し第2号へ進む',async({page,browserName})=>{
  test.setTimeout(155000);
  const cpu=browserName==='webkit';
  const ao=empty('ao');
  ao.reducedFx=cpu;
  ao.owned.push('weapon:1','weapon:2','weapon:3');
  ao.wanted=readWanted({hp:66,mode:'together'});
  const errors=await prepare(page,ao,cpu,empty('riku'));
  await open(page);
  for(const [i,kind] of ['sword','lance','drill','cannon'].entries()) {
    await hangar(page).locator('.category-grid .tap',{hasText:'ぶき'}).tap();
    await hangar(page).locator('.part-grid .tap').nth(i).tap();
    const field=await challenge(page,1,66-i*16);
    await expect(field).toHaveAttribute('data-weapon-class',kind);
    await reflect(page);
    await control(page,'weak').tap();
    await expect(field).toHaveAttribute('data-weak-action',kind);
    if (!cpu) await expect(field.locator('canvas[data-boss-id]')).toHaveAttribute('data-weak-action',kind);
    await expect(field).toHaveAttribute('data-hp',String([50,34,18,0][i]));
    await armor(page,[1,3,7,7][i],cpu);
    if(i===3) await field.locator('[data-v90-exit]').tap();
    else await field.locator('.pilot-top .tap').first().tap();
  }
  await roster(page,2);
  const next=await challenge(page,2,88);
  await expect(next.locator('canvas[data-boss-id="2"]')).toHaveAttribute('data-visible-armor','7');
  expect(errors).toEqual([]);
});

test('v9.2 初期装備で順に解放。二号・三号は満タンから実戦で決着し、再戦でもガチャは増えない',async({page})=>{
  test.setTimeout(175000);
  // Advance only dead time between turns. No replacement reducer, timer
  // callbacks, encounter setup or writes to storage after launching the app.
  await page.clock.install();
  const ao=empty('ao');
  ao.wanted=readWanted({hp:12,mode:'together'});
  const errors=await prepare(page,ao,true,empty('riku'));
  await open(page);
  for(const id of [1,2,3]) {
    await roster(page,id);
    const field=await challenge(page,id,[12,88,104][id-1]);
    await expect(field).toHaveAttribute('data-ap','4');
    await expect(field).toHaveAttribute('data-part-break-bits','0');
    let sorties=1, pairs=0;
    for(let i=0;i<10;i++) {
      await page.clock.fastForward(5400);
      await expect(field).toHaveAttribute('data-v90-phase',/reflect|escaped/);
      const hp=Number(await field.getAttribute('data-hp'));
      if(await field.getAttribute('data-v90-phase')==='escaped') {
        expect(hp).toBeGreaterThan(0);
        expect(++sorties).toBeLessThanOrEqual(2);
        await field.locator('[data-v90-exit]').tap();
        await challenge(page,id,hp);
        continue;
      }
      await reflect(page);
      await control(page,'weak').tap();
      const after=Math.max(0,Math.max(hp-4,pairs===0?12:0)-12);
      await expect(field).toHaveAttribute('data-hp',String(after));
      const bits=[1,3,7][Math.min(2,pairs++)];
      await expect(field).toHaveAttribute('data-part-break-bits',String(bits));
      if(!after) break;
    }
    await expect(field).toHaveAttribute('data-v90-phase','won');
    await field.locator('[data-v90-exit]').tap();
    const rows=wantedEntries((await stored(page))?.wanted);
    expect(rows.slice(0,id).map(row=>row.hp)).toEqual(Array(id).fill(0));
    expect(rows[id-1].partBreakBits).toBe(id===1?1:7);
  }
  await roster(page,4);
  await medals(page,3);
  const final=await stored(page);
  expect(final?.owned).toEqual(ao.owned);
  expect(final?.plays).toBe(0);
  expect(final?.progressionV91).toMatchObject({xp:0,patrols:0,vouchers:0,cores:0});
  expect((await stored(page,'riku'))?.wanted).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v9.2 装備を切り替えて4種類を描き分ける。試し斬りに回数・報酬・記念章の副作用なし',async({page})=>{
  test.setTimeout(115000);
  const ao=empty('ao');
  ao.owned.push('weapon:1','weapon:2','weapon:3');
  ao.limit=3;
  ao.tests=2;
  const errors=await prepare(page,ao,true,empty('riku'));
  await open(page);
  await hangar(page).locator('.category-grid .tap',{hasText:'ぶき'}).tap();
  const paths=new Set<string|null>();
  for(const [i,kind] of ['sword','lance','drill','cannon'].entries()) {
    await hangar(page).locator('.part-grid .tap').nth(i).tap();
    await expect.poll(async()=>(await stored(page))?.robot.weapon).toBe(i);
    const before=await both(page);
    await hangar(page).locator('[data-dummy-open]').tap();
    const arena=dummy(page), ap=i===3?5:4;
    await expect(arena).toHaveAttribute('data-weapon-class',kind);
    await expect(arena).toHaveAttribute('data-ap',String(ap));
    await practice(page,'attack').tap();
    await expect(arena.getByRole('status')).toContainText('ダメージ '+(ap-2));
    await practice(page,'guard').tap();
    await expect(arena.getByRole('status')).toContainText('ダメージ '+ap);
    await expect(arena.getByRole('status')).toContainText('ほしを タッチ');
    await practice(page,'weak').tap();
    await expect(arena).toHaveAttribute('data-armor','false');
    expect(await arena.innerText()).not.toMatch(/\p{Script=Han}/u);
    await expect(arena.getByRole('status')).toContainText('ダメージ '+(ap+8));
    const fx=arena.locator('svg[data-action-fx='+kind+']');
    await expect(fx).toBeInViewport();
    const path=fx.locator('path').first();
    expect(await path.evaluate((el: SVGPathElement)=>el.getTotalLength())).toBeGreaterThan(40);
    paths.add(await path.getAttribute('d'));
    if(kind==='drill') await expect(fx.locator('ellipse')).toHaveCount(4);
    await capture(page,kind);
    for(let remaining=3;remaining>0;remaining--) await practice(page,'guard').tap();
    await expect(practice(page,'beam')).toContainText('フルビーム');
    await practice(page,'beam').tap();
    await expect(arena).toHaveAttribute('data-charge','0');
    await expect(arena.getByRole('status')).toContainText('ダメージ '+(ap*2));
    await expect(arena.locator('[data-medal][data-earned=true]')).toHaveCount(0);
    await arena.locator('[data-dummy-close]').tap();
    await expect(arena).toHaveCount(0);
    expect(await both(page)).toEqual(before);
  }
  expect(paths.size).toBe(4);
  expect(errors).toEqual([]);
});

test('v9.2 格納庫・工房から試し斬り、短い縦横を含め全操作44px以上',async({page})=>{
  test.setTimeout(145000);
  const errors=await prepare(page,empty('ao'),true,empty('riku'));
  await open(page);
  const initial=await both(page);
  for(const [width,height] of [[375,560],[375,667],[390,844],[844,320],[667,375],[1024,768]]) {
    await page.setViewportSize({width,height});
    await hitbox(notice(page).locator('.tap'));
    await hitbox(hangar(page).locator('[data-dummy-open]'));
    await hitbox(hangar(page).locator('[data-workshop-open]'));
    await hangar(page).locator('[data-workshop-open]').tap();
    const tryIt=page.locator('[data-workshop-dummy]');
    await hitbox(tryIt);
    await tryIt.tap();
    await expect(dummy(page)).toBeVisible();
    await practice(page,'guard').tap();
    await expect(dummy(page).getByRole('status')).toContainText('ほしを タッチ');
    for(const key of ['attack','guard','weak','beam']) await hitbox(practice(page,key));
    const close=dummy(page).locator('[data-dummy-close]');
    await hitbox(close);
    await close.tap();
    if(await page.locator('[data-workshop-close]').isVisible()) await page.locator('[data-workshop-close]').tap();
    await expect(hangar(page)).toBeVisible();
  }
  expect(await both(page)).toEqual(initial);
  expect(errors).toEqual([]);
});
