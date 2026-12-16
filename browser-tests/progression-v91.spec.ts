import { test, expect, type Page, type Locator } from '@playwright/test';
import { battleStats, consumeBoost, grantPatrol, progression, redeemVoucher, voucherChoices } from '../src/game/progressionV91';
import { partCatalog } from '../src/game/parts';
import { readWanted } from '../src/game/wanted';
import { commitSugorokuAnswer, currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy,
  storeSugorokuSpatial, type Save, type SugorokuRun } from '../src/game/save';
import { commitStudy } from '../src/game/studyV90';
import { patrolProof, patrolQualityCount } from '../src/game/patrolQualityV91';
import { boardReducer } from '../src/game/sugoroku';
import { openGacha } from './gacha-flow';
import { allSix, choosePilot, empty, enter, home, launchBoard, parent, prepare, screen, seek, stored, toHome } from './tier1';

const tray = (page: Page) => screen(page, 'patrol-rewards');
const picker = (page: Page) => screen(page, 'voucher-picker');
const battle = (page: Page) => screen(page, 'pilot');
const hangar = (page: Page) => screen(page, 'hangar');
const saved = async (page: Page, pilot: 'ao'|'riku' = 'ao') => {
  const value = await stored(page, pilot);
  if (!value) throw Error('Missing pilot ' + pilot);
  return value;
};
const ledger = async (page: Page, pilot: 'ao'|'riku' = 'ao') => progression(await saved(page,pilot));
const plays = (page: Page) => home(page).locator('.patrol');
const currentTarget = (root: Locator, action: string) => root.locator('[data-action-v9="'+action+'"]');

async function capture(page: Page, name: string) {
  if (process.env.MK_SHOTS && test.info().project.name === 'chromium-390x844') {
    await page.screenshot({path: process.env.MK_SHOTS + '/v91-' + name + '.png', animations:'disabled'});
  }
}

// Test the actual app controls against independent, complete earlier patrols.
// The current goal is NEVER paid in the fixture; the child must claim it.
function previousPatrol(s: Save, tier: 0|1|2 = 0): Save {
  return consumeBoost(grantPatrol({...s, plays:s.plays+1, stamps:s.stamps+1,
    todayRuns:s.todayRuns+1, distance:s.distance+1},tier));
}
function atGoal(s: Save): Save {
  const run = seek({...makeSugorokuRun(s,()=>.47),learningVersion:1},'final-charge');
  const board = boardReducer(run.board, {type:'solve', index:run.board.solved, slotId:'final-charge'});
  if (board.phase !== 'complete') throw Error('Illegal route fixture');
  return {...s, sugoroku:{...run,board}};
}
async function touchArea(target: Locator) {
  await expect(target).toBeInViewport({ ratio: .95 });
  const geometry = await target.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { w:r.width, h:r.height, visible:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)) };
  });
  expect(Math.min(geometry.w,geometry.h), JSON.stringify(geometry)).toBeGreaterThanOrEqual(43.8);
  expect(geometry.visible,'visible label must receive the touch').toBe(true);
}
async function twice(target: Locator) {
  await touchArea(target);
  await target.evaluate(el=>{
    const button = el.querySelector('input') ?? el as HTMLElement;
    button.click(); button.click();
  });
}
async function kanaOnly(region: Locator) {
  await expect(region).toBeVisible();
  expect((await region.innerText()).match(/\p{Script=Han}/gu)).toBeNull();
}
async function returnToHome(page: Page) {
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
}
async function openHangar(page: Page) {
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  await expect(hangar(page)).toBeVisible();
}
async function fromTheater(page: Page) {
  // Reload can legitimately skip a movie via pagehide, but cannot give a
  // second bonus, a second fight, or a second voucher.
  const pilot=battle(page);
  await expect(screen(page,'theater').or(pilot)).toBeVisible();
  await page.evaluate(()=>{
    const skip=document.querySelector<HTMLElement>('.movie-skip .tap');
    (skip?.querySelector('input') ?? skip)?.click();
  });
  await expect(pilot).toBeVisible({timeout:25000});
  return pilot;
}
async function finish(page: Page) {
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-phase','complete');
  await twice(field.locator('.sg-goal'));
  return fromTheater(page);
}
async function endBattle(page: Page, tier: number) {
  const end=battle(page).locator('.pilot-top .tap').first();
  await end.tap();
  await expect(tray(page)).toHaveAttribute('data-tier',String(tier));
  const base=tray(page).locator('[data-patrol-base]');
  await expect(base).toBeVisible();
  await expect(base.locator('[data-energy=chest]')).toHaveCount(1);
  await expect(base.locator('[data-energy=weapon]')).toHaveCount(1+tier);
  await expect(tray(page).locator('[data-stamp-lit]')).toHaveCount(3);
  await expect(tray(page)).not.toContainText(/XP|コア|チャージ|[0-9]/);
  await expect(tray(page).locator('[data-hirameki-tier]')).toHaveCount(tier>0?1:0);
  await expect(screen(page,'capsule')).toHaveCount(0);
  await kanaOnly(tray(page));
}
async function reflectThenStrike(pilot: Locator, bonus: boolean) {
  const ap=Number(await pilot.getAttribute('data-ap'));
  const before=Number(await pilot.getAttribute('data-hp'));
  const armor=(await pilot.getAttribute('data-armor'))==='true';
  await expect(pilot).toHaveAttribute('data-v90-phase','reflect',{timeout:16500});
  await currentTarget(pilot,'guard').tap();
  await expect(pilot).toHaveAttribute('data-v90-phase','weak');
  const left=Number(await pilot.getAttribute('data-hp'));
  expect(left).toBe(Math.max(armor?Math.min(12,before):0,before-ap));
  await expect(pilot).toHaveAttribute('data-weak-bonus',String(bonus));
  await expect(pilot).toHaveAttribute('data-ready','true');
  await currentTarget(pilot,'weak').tap();
  await expect(pilot).toHaveAttribute('data-hp',String(Math.max(0,left-(ap+8+Number(bonus)))));
  await expect(pilot).toHaveAttribute('data-weak-bonus','false');
}

test('v9.1 全6・実際の10問から初期チャージ2と最初の弱点だけ+1、保留と再読込', async({page,browserName},info)=>{
  test.skip(!/^(chromium|webkit)-390x844$/.test(info.project.name),'標準縦');
  test.setTimeout(460000);
  const ao=empty('ao');
  ao.progressSettings={preset:'auto',perTheme:{balance:3,turntable:4,cargo:4,bridge:3,camera:4}};
  const scored=await allSix(page,browserName,ao,.47,'balance','rescue',async q=>{
    if (q.kind!=='balance') throw Error('Unexpected rescue lesson');
    await page.locator('[data-balance-choice="'+q.answer+'"]').tap();
  });
  expect(scored?.owned).toEqual(ao.owned);
  expect(scored?.progressionV91).toMatchObject({xp:4,cores:3,patrols:1,stamps:1,vouchers:0});
  await enter(page);
  await plays(page).tap();
  const pilot=await fromTheater(page);
  await expect(pilot).toHaveAttribute('data-ap','5');
  await expect(pilot).toHaveAttribute('data-charge','2');
  await expect(pilot).toHaveAttribute('data-hp','74');
  await pilot.locator('[data-assist=together]').tap();
  await reflectThenStrike(pilot,true);
  await reflectThenStrike(pilot,false);
  await endBattle(page,2);
  await expect(tray(page)).toContainText('ひらめき');
  await capture(page,'hirameki-core-bonus');
  expect(await ledger(page)).toMatchObject({xp:4,cores:3,patrols:1,vouchers:0});
  await returnToHome(page);
  await plays(page).tap();
  await expect(tray(page)).toHaveAttribute('data-tier','2');
  await tray(page).locator('[data-reward-continue]').tap();
  await expect.poll(async()=>(await saved(page)).sugorokuReward).toBeUndefined();
  expect(await ledger(page)).toMatchObject({xp:4,cores:3,patrols:1,vouchers:0});
});

test('v9.1 通常は3巡、保留した初回券を格納庫から選んで3Dで開く。一度だけ装備',async({page,browserName})=>{
  test.setTimeout(140000);
  const ao=atGoal(previousPatrol(previousPatrol(empty('ao'))));
  expect(progression(ao)).toMatchObject({patrols:2,stamps:2,vouchers:0});
  const errors=await prepare(page,ao,browserName==='webkit',empty('riku'));
  await expect(home(page).locator('.version')).toHaveText('3D v9.4.2');
  const pilot=await finish(page);
  await expect(pilot).toHaveAttribute('data-charge','0');
  await endBattle(page,0);
  expect(await ledger(page)).toMatchObject({xp:12,cores:3,patrols:3,vouchers:1,stamps:0,redeemed:0});
  expect((await saved(page)).owned).toEqual(ao.owned);
  await tray(page).locator('[data-reward-voucher]').tap();
  await kanaOnly(picker(page));
  await picker(page).locator('[data-voucher-back]').tap();
  await tray(page).locator('[data-reward-continue]').tap();
  await expect.poll(async()=>(await saved(page)).sugorokuReward).toBeUndefined();
  await returnToHome(page);
  await choosePilot(page,'riku');
  await openHangar(page);
  expect(await ledger(page,'riku')).toMatchObject({xp:0,cores:0,vouchers:0,redeemed:0});
  await toHome(page);
  await choosePilot(page,'ao');
  await openHangar(page);
  await hangar(page).locator('[data-hangar-voucher]').tap();
  const picks=picker(page).locator('[data-voucher-choice]');
  const allWeapons=partCatalog.filter(p=>p.category==='weapon'&&!ao.owned.includes(p.key));
  await expect(picks).toHaveCount(allWeapons.length);
  expect((await picks.evaluateAll(list=>list.map(l=>l.getAttribute('data-voucher-choice')))).sort()).toEqual(allWeapons.map(p=>p.key).sort());
  const chosen=picker(page).locator('[data-voucher-choice="weapon:2"]');
  await chosen.tap();
  expect((await saved(page)).owned).toEqual(ao.owned);
  await twice(picker(page).locator('[data-voucher-confirm]'));
  const capsule=screen(page,'capsule');
  await expect(capsule).toHaveAttribute('data-total','1');
  expect(await ledger(page)).toMatchObject({vouchers:0,redeemed:1});
  expect((await saved(page)).voucherRevealV91?.drop.key).toBe('weapon:2');
  await returnToHome(page);
  await openHangar(page);
  await hangar(page).locator('[data-hangar-voucher]').tap();
  await expect(capsule).toHaveAttribute('data-total','1');
  await openGacha(page,btn=>btn.tap());
  await expect(capsule.locator('.capsule-result h2')).toHaveText('ドリル');
  if(browserName==='chromium') await expect(capsule.locator('canvas.gacha-canvas')).toHaveAttribute('data-renderer','webgl');
  await capsule.locator('.gacha-fit').tap();
  await expect(capsule).toHaveAttribute('data-phase','equipped');
  await capsule.locator('.gacha-next').tap();
  await expect(capsule).toHaveCount(0);
  await returnToHome(page);
  expect(await ledger(page)).toMatchObject({vouchers:0,redeemed:1,patrols:3});
  expect((await saved(page)).owned).toEqual([...ao.owned,'weapon:2']);
  expect((await saved(page)).robot.weapon).toBe(2);
  expect((await saved(page)).voucherRevealV91).toBeUndefined();
  expect((await saved(page,'riku')).owned).not.toContain('weapon:2');
  expect(errors).toEqual([]);
});

test('v9.1 2巡目に初撃破。券は1枚だけ、専用コア+2を二重確定しない',async({page,browserName})=>{
  test.setTimeout(105000);
  let history=previousPatrol(previousPatrol(previousPatrol(empty('ao'))));
  history=redeemVoucher(history,voucherChoices(history)[0]);
  const ao=atGoal({...previousPatrol(history),wanted:readWanted({hp:12,mode:'together'})});
  const errors=await prepare(page,ao,browserName==='webkit');
  const pilot=await finish(page);
  expect(await ledger(page)).toMatchObject({vouchers:0,redeemed:1,patrols:5,stamps:2});
  await reflectThenStrike(pilot,false);
  await expect(pilot).toHaveAttribute('data-v90-phase','won');
  await endBattle(page,0);
  expect(await ledger(page)).toMatchObject({bossDefeated:true,vouchers:1,redeemed:1,stamps:0});
  await tray(page).locator('[data-reward-voucher]').tap();
  await expect(picker(page).locator('[data-choice-kind=part]')).toBeVisible();
  await picker(page).locator('[data-choice-kind=cores]').tap();
  await capture(page,'scarce-gacha-voucher');
  const key='weapon:'+ao.robot.weapon;
  await twice(picker(page).locator('[data-voucher-confirm]'));
  await kanaOnly(screen(page,'core-receipt'));
  await screen(page,'core-receipt').locator('[data-core-continue]').tap();
  await returnToHome(page);
  expect(await ledger(page)).toMatchObject({vouchers:0,redeemed:2,patrols:5,stamps:0,weaponCores:{[key]:2}});
  expect((await saved(page)).owned).toEqual(ao.owned);
  expect(errors).toEqual([]);
});

test('v9.1 保護者が加速オフ。2巡目撃破でも券は増えず、もう一人の設定に影響しない',async({page,browserName})=>{
  test.setTimeout(105000);
  const ao=atGoal({...previousPatrol(empty('ao')),wanted:readWanted({hp:12,mode:'together'})});
  const errors=await prepare(page,ao,browserName==='webkit',empty('riku'));
  const settings=await parent(page);
  const acceleration=settings.locator('[data-parent-acceleration]');
  await expect(acceleration).toBeChecked();
  await acceleration.uncheck();
  await expect.poll(async()=>(await ledger(page)).acceleration).toBe(false);
  expect((await ledger(page,'riku')).acceleration).toBe(true);
  await returnToHome(page);
  const pilot=await finish(page);
  await reflectThenStrike(pilot,false);
  await endBattle(page,0);
  expect(await ledger(page)).toMatchObject({xp:8,cores:2,patrols:2,stamps:2,vouchers:0,bossDefeated:true,acceleration:false});
  expect(errors).toEqual([]);
});

test('v9.1 整備の3本の矢印、実コア消費と発光、AP7で74を倒し、双子の機体は別',async({page,browserName})=>{
  test.setTimeout(160000);
  const ao=previousPatrol(previousPatrol(empty('ao')));
  const errors=await prepare(page,ao,browserName==='webkit',empty('riku'));
  await openHangar(page);
  const open=hangar(page).locator('[data-workshop-open]');
  await touchArea(open);
  await open.tap();
  const dialog=page.locator('[data-workshop]');
  await kanaOnly(dialog);
  expect((await saved(page)).robot).toMatchObject({weapon:0});
  const before=battleStats(ao);
  const compare=dialog.locator('[data-compare] [data-meter]');
  await expect(compare).toHaveCount(3);
  await expect(dialog.locator('[data-meter=ap]')).toHaveAttribute('data-before','6');
  await expect(dialog.locator('[data-meter=ap]')).toHaveAttribute('data-after','7');
  await twice(dialog.locator('[data-tune]'));
  await expect(dialog.locator('[data-workshop-applied]')).toBeVisible();
  const upgraded=await saved(page);
  await dialog.locator('[data-workshop-dummy]').tap();
  const target=page.locator('[data-screen=target-dummy]');
  await expect(target).toHaveAttribute('data-ap','7');
  await target.locator('[data-dummy-action=guard]').tap();
  await expect(target).toHaveAttribute('data-charge',String(battleStats(upgraded).charge));
  await target.locator('[data-dummy-action=weak]').tap();
  await expect(target.getByRole('status')).toContainText('ダメージ 15');
  await target.locator('[data-dummy-close]').tap();
  expect(await saved(page)).toEqual(upgraded);
  await dialog.locator('[data-workshop-close]').tap();
  expect(await ledger(page)).toMatchObject({xp:8,cores:0,weaponLevels:{'weapon:0':2}});
  const after=battleStats(await saved(page));
  expect(after).toMatchObject({ap:7,weaponLv:2,mechLv:3});
  for(const stat of ['ap','shield','charge'] as const){
    const item=hangar(page).locator('[data-hangar-meters] [data-meter='+stat+']');
    await expect(item).toBeInViewport({ratio:.98});
    await expect(item).toContainText(/[→↗↘]/);
    await expect(item).toHaveAttribute('data-before',String(before[stat]));
    await expect(item).toHaveAttribute('data-after',String(after[stat]));
  }
  if(browserName==='chromium') await expect(hangar(page).locator('.hangar-3d canvas')).toHaveAttribute('data-weapon-level','2',{timeout:25000});
  if (browserName === 'chromium' && process.platform === 'win32' && !process.env.CI) {
    const renderer = await hangar(page).locator('.hangar-3d canvas').evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext('webgl2')!;
      const ext = gl.getExtension('WEBGL_debug_renderer_info')!;
      return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
    });
    console.log(renderer);
    expect(renderer).toMatch(/Direct3D11|D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|WARP|Basic Render/i);
  }
  await hangar(page).locator('.category-grid .tap',{hasText:'ぶき'}).tap();
  await expect(hangar(page).locator('.part-grid .tap').first()).toContainText('★★');
  await kanaOnly(hangar(page));
  await capture(page,'hangar-weapon-upgrade');
  await hangar(page).locator('[data-wanted-notice] .tap').tap();
  const pilot=battle(page);
  await expect(pilot).toHaveAttribute('data-ap','7');
  await expect(pilot).toHaveAttribute('data-hp','74');
  await expect(pilot).toHaveAttribute('data-weapon-level','2');
  await expect(pilot).toHaveAttribute('data-charge','0');
  await expect(pilot).toHaveAttribute('data-shield-ms',String(after.shield));
  await expect(pilot).toHaveAttribute('data-charge-step',String(after.charge));
  await pilot.locator('[data-assist=together]').tap();
  for(let n=0;n<4;n++) await reflectThenStrike(pilot,false);
  await expect(pilot).toHaveAttribute('data-v90-phase','won');
  expect((await saved(page)).wanted).toMatchObject({hp:0,defeated:true});
  expect(await ledger(page)).toMatchObject({patrols:2,cores:0,redeemed:0});
  await returnToHome(page);
  await choosePilot(page,'riku');
  await openHangar(page);
  await expect(hangar(page).locator('[data-hangar-meters] [data-meter=ap]')).toHaveAttribute('data-after','4');
  expect(await ledger(page,'riku')).toMatchObject({xp:0,cores:0,vouchers:0,bossDefeated:false,weaponLevels:{'weapon:0':1}});
  expect((await saved(page,'riku')).wanted).toBeUndefined();
  expect((await ledger(page)).weaponLevels['weapon:0']).toBe(2);
  expect(errors).toEqual([]);
});

test('v9.1 古い★とゲージの引き継ぎは一度だけ。残っていた2つめのカプセルを開く',async({page,browserName})=>{
  test.setTimeout(90000);
  const ao=empty('ao');
  delete ao.progressionV91;
  ao.capsuleGauge=7;
  ao.stars['weapon:0']=3;
  const selected=['head:2','wing:2'].map(key=>partCatalog.find(p=>p.key===key)!);
  ao.sugorokuReward={v:1,theme:1,atDistance:0,tripDistance:0,phase:'capsule',capsuleIndex:1,
    fullMovie:false,ownedBefore:[...ao.owned],card:null,drops:selected.map(p=>({...p,
      isNew:true,upgraded:false,kind:'standard',stars:1}))};
  ao.owned.push(...selected.map(p=>p.key));
  const errors=await prepare(page,ao,browserName==='webkit');
  await plays(page).tap();
  const capsule=screen(page,'capsule');
  await expect(capsule).toHaveAttribute('data-index','1');
  await openGacha(page,btn=>btn.tap());
  await expect(capsule.locator('.capsule-result h2')).toHaveText('ファンネル');
  await capsule.locator('.gacha-next').tap();
  await expect(screen(page,'finish')).toBeVisible();
  for(let n=0;n<2;n++){
    await returnToHome(page);
    await openHangar(page);
    await hangar(page).locator('[data-workshop-open]').tap();
    await expect(page.locator('[data-workshop-weapon]')).toContainText('★★★');
    const s=await saved(page);
    expect(s.progressionV91).toMatchObject({xp:0,cores:1,patrols:0,vouchers:0,weaponLevels:{'weapon:0':3}});
    expect(s.sugorokuReward).toBeUndefined();
    expect(s.owned).toEqual(ao.owned);
  }
  expect(errors).toEqual([]);
});

test('v9.1 3メーター・整備・保留券は縦横7サイズでもボタンが重ならない',async({page})=>{
  test.setTimeout(90000);
  const ao=previousPatrol(previousPatrol(previousPatrol(empty('ao'))));
  const errors=await prepare(page,ao,true);
  await openHangar(page);
  await hangar(page).locator('.category-grid .tap',{hasText:'ぶき'}).tap();
  for(const [width,height] of [[375,560],[375,667],[390,844],[844,320],[667,375],[844,390],[1024,768]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const open=hangar(page).locator('[data-workshop-open]');
    const ticket=hangar(page).locator('[data-hangar-voucher]');
    await touchArea(open);
    await touchArea(ticket);
    await touchArea(hangar(page).locator('[data-wanted-notice] .tap'));
    await touchArea(hangar(page).locator('.category-grid .tap').first());
    const weapons=hangar(page).locator('.part-grid .tap');
    await expect(weapons).toHaveCount(8);
    await expect(weapons.last(),width+'x'+height).toBeInViewport({ratio:.99});
    await touchArea(weapons.first());
    await expect(hangar(page).locator('[data-hangar-meters]')).toBeInViewport({ratio:.98});
    await open.tap();
    await touchArea(page.locator('[data-tune]'));
    await touchArea(page.locator('[data-workshop-close]'));
    await page.locator('[data-workshop-close]').tap();
    await ticket.tap();
    const options=picker(page).locator('[data-voucher-choice]');
    await expect(options).toHaveCount(6);
    for(const option of await options.all()) await touchArea(option);
    await options.last().tap();
    await touchArea(picker(page).locator('[data-voucher-confirm]'));
    await touchArea(picker(page).locator('[data-voucher-back]'));
    await picker(page).locator('[data-voucher-back]').tap();
    await expect(hangar(page)).toBeVisible();
  }
  expect(await ledger(page)).toMatchObject({vouchers:1,redeemed:0,xp:12,cores:3});
  expect(errors).toEqual([]);
});

// A second, short fixture follows the real progression and learning reducers
// for three prior confirmations. The *fourth* comes from a different, newly
// offered question after aid, by touch. There is no injected quality score.
function lastQuestion(s: Save): Save {
  let r:SugorokuRun={...makeSugorokuRun(s,()=>.47),learningVersion:1};
  for(const slotId of ['departure','middle-scan','middle-link'] as const) {
    s=prepareBoardStudy({...s,sugoroku:seek(r,slotId)});
    r=s.sugoroku!;
    const q=currentSugorokuQuestion(r)!;
    if(q.kind==='bridge') r=storeSugorokuSpatial(r,{id:q.id,house:q.target});
    const session='board:'+r.seed.toString(36)+':'+r.atPlay;
    const index=r.board.solved;
    const prev={...s,sugoroku:r};
    const marked=commitStudy(prev,'ao',session+':'+index,session,q,true,true,r.study!.level,r.study!.fixed);
    const proof=patrolProof(prev,marked,r,q,true);
    if(!proof) throw Error('Missing earlier confirmation: '+slotId);
    s=commitSugorokuAnswer({...marked,sugoroku:{...r,pending:{index,slotId,first:true,charge:2,proof}}});
    r=s.sugoroku!;
  }
  return prepareBoardStudy({...s,sugoroku:seek(r,'final-charge')});
}
test('v9.1 別問での転移が4枠目。2巡の段階合計3で初めて券を発行、初期チャージ1',async({page,browserName})=>{
  test.setTimeout(120000);
  const ao=lastQuestion(previousPatrol(empty('ao'),2));
  expect(progression(ao)).toMatchObject({xp:4,cores:3,patrols:1,vouchers:0,quality:2});
  const errors=await prepare(page,ao,browserName==='webkit');
  const field=await launchBoard(page);
  const gate=field.locator('[data-answer-scaffold]');
  const q=currentSugorokuQuestion(ao.sugoroku!);
  if(q?.kind!=='complement') throw Error('Expected complement');
  await expect(gate).toHaveAttribute('data-phase','ready');
  await field.getByLabel(String(q.options.find(x=>x!==q.value)),{exact:true}).tap();
  await expect(gate).toHaveAttribute('data-phase','hint');
  await expect(gate).toHaveAttribute('data-phase','ready');
  const revised=currentSugorokuQuestion((await saved(page)).sugoroku!);
  if(revised?.kind!=='complement') throw Error('Expected another complement');
  expect(revised.value).not.toBe(q.value);
  await field.getByLabel(String(revised.value),{exact:true}).tap();
  await expect(field).toHaveAttribute('data-phase','complete',{timeout:25000});
  const completed=await saved(page);
  expect(completed.learningEngineV1?.skills.complement?.lastOutcome).toBe('recoveredTransfer');
  expect(patrolQualityCount(completed.sugoroku!)).toBe(4);
  await twice(field.locator('.sg-goal'));
  const pilot=await fromTheater(page);
  await expect(pilot).toHaveAttribute('data-charge','1');
  await expect(pilot).toHaveAttribute('data-weak-bonus','false');
  await endBattle(page,1);
  await expect(tray(page).locator('[data-stamp-bonus]')).toBeVisible();
  expect(await ledger(page)).toMatchObject({xp:8,cores:5,patrols:2,quality:0,vouchers:1,redeemed:0,stamps:0});
  expect(errors).toEqual([]);
});

test('v9.1 ひらめき2と加速券を同時に受け取る画面を縦横とも収める', async ({page,browserName}) => {
  const ao=previousPatrol(previousPatrol(empty('ao'),1),2);
  ao.sugorokuReward={
    v:1,theme:0,atDistance:1,tripDistance:1,phase:'patrol-rewards',capsuleIndex:0,
    qualityTier:2,stampBonus:true,fullMovie:false,drops:[],ownedBefore:ao.owned,card:null
  };
  const errors=await prepare(page,ao,browserName==='webkit');
  await plays(page).tap();
  const receipt=tray(page);
  await kanaOnly(receipt);
  for(const [width,height] of [[375,667],[667,375],[375,560],[844,320],[390,844],[844,390],[1024,768]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await touchArea(receipt.locator('[data-reward-voucher]'));
    await touchArea(receipt.locator('[data-reward-continue]'));
    for(const selector of ['h1','[data-patrol-base]','[data-hirameki-tier]','[data-stamp-bonus]']) {
      await expect(receipt.locator(selector),width+'x'+height).toBeInViewport({ratio:.99});
    }
    expect(await receipt.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});
