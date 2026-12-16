import { expect, test, type Page } from '@playwright/test';
import { consumeBoost, grantPatrol, progression, redeemVoucher, voucherChoices } from '../src/game/progressionV91';
import { readWanted } from '../src/game/wanted';
import type { Save } from '../src/game/save';
import { empty, enter, home, parent, prepare, screen, stored } from './tier1';

// All currency, thresholds and any spent tickets come from the live reducers.
// Resume at the saved Pilot/receipt checkpoint; no animation callbacks mocked.
function paid(s:Save, fight=false) {
  const paid=consumeBoost(grantPatrol(grantPatrol(s,1),2));
  paid.sugorokuReward={
    v:1,theme:0,atDistance:1,tripDistance:1,phase:fight?'pilot':'patrol-rewards',capsuleIndex:0,
    qualityTier:2,stampBonus:true,fullMovie:false,drops:[],ownedBefore:paid.owned,card:null,
    ...(fight?{boost:{charge:2,weakBonus:true},wantedBossId:1}:{}),
  };
  return paid;
}

async function capture(page:Page,name:string) {
  if(process.env.MK_SHOTS)await page.screenshot({path:process.env.MK_SHOTS+'/reward-'+test.info().project.name+'-'+name+'.png'});
}

test('v9.3 つづきの操縦 → v10の自動ガチャ。再入場でも二重付与なし',async({page,browserName})=>{
  test.setTimeout(120000);
  const s=paid(empty('ao'),true);
  s.reducedFx=false;
  s.wanted=readWanted({hp:34,mode:'together'});
  const errors=await prepare(page,s,browserName==='webkit',empty('riku'));
  await home(page).locator('.patrol').tap();
  const battle=screen(page,'pilot');
  await expect(battle.locator('.beam-cells i[data-lit=true]')).toHaveCount(2);
  await expect(battle.locator('[data-hearts="34"] [data-smoke]')).toBeVisible();
  await expect(battle.locator('[data-heart-fill="0"]')).toHaveCount(2);
  await expect(battle.locator('canvas[data-rematch-smoke=true]')).toBeVisible({timeout:25000});
  await capture(page,'pilot');
  await battle.locator('.pilot-top .tap').first().tap();
  const machine=screen(page,'capsule');
  await expect(machine).toHaveAttribute('data-automatic','true');
  await expect(machine).toHaveAttribute('data-tier','rainbow');
  await expect(machine).toHaveAttribute('data-open','true',{timeout:40000});
  await expect(machine).toHaveAttribute('data-mode',browserName==='webkit'?'fallback':'3d');
  await expect(machine.locator('canvas')).toHaveCount(browserName==='webkit'?0:1);
  await expect(page.locator('[data-punch],[data-screen=voucher-picker],[data-screen=patrol-rewards]')).toHaveCount(0);
  await expect(machine).not.toContainText(/XP|Lv|コア|チャージ|ガチャけん/);
  await capture(page,'machine');
  const old=await stored(page);
  expect(old?.autoGachaV100).toMatchObject({owner:'ao',count:1});
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await home(page).locator('.patrol').tap();
  await expect(machine).toHaveAttribute('data-open','true',{timeout:40000});
  expect((await stored(page))?.autoGachaV100).toEqual(old?.autoGachaV100);
  expect((await stored(page))?.owned).toEqual(old?.owned);
  await machine.locator('.gacha-next').tap();
  await expect(screen(page,'finish')).toBeVisible();
  const ao=await stored(page);
  expect(ao?.sugorokuReward).toBeUndefined();
  expect(progression(ao!)).toMatchObject({patrols:2,xp:8,cores:5,vouchers:1});
  expect(progression((await stored(page,'riku'))!)).toMatchObject({xp:0,vouchers:0,cores:0});
  await screen(page,'finish').getByRole('button',{name:'きち',exact:true}).tap();
  await expect(home(page)).toBeVisible();
  const settings=await parent(page);
  const ledger=settings.locator('[data-parent-ledger]');
  await expect(ledger).toContainText('8 XP');
  await expect(ledger).toContainText('自動ガチャ：1回');
  const legacy=settings.locator('[data-parent-legacy-rewards]');
  await legacy.locator('summary').tap();
  await expect(legacy).toContainText('整備コア 5個');
  await expect(legacy).toContainText('ガチャ券 1枚');
  expect(errors).toEqual([]);
});

test('v9.3 交換済みの旧受取画面。別の券を使わず新しいガチャも発行しない',async({page,browserName})=>{
  const first=paid(empty('ao'));
  const after=redeemVoucher(first,voucherChoices(first)[0]);
  const s=paid(paid(after));
  s.sugorokuReward!.receipt='used';
  expect(progression(s)).toMatchObject({vouchers:2,redeemed:1});
  const errors=await prepare(page,s,browserName==='webkit');
  await home(page).locator('.patrol').tap();
  await expect(screen(page,'finish')).toBeVisible();
  await expect(screen(page,'capsule')).toHaveCount(0);
  const ao=await stored(page);
  expect(ao?.sugorokuReward).toBeUndefined();
  expect(ao?.autoGachaV100).toBeUndefined();
  expect(ao?.owned).toEqual(s.owned);
  expect(progression(ao!)).toMatchObject({vouchers:2,redeemed:1});
  expect(errors).toEqual([]);
});

test('v9.3 格納庫から直接倒してもガチャ・券は付かない。完走やコアも増えない',async({page,browserName})=>{
  test.setTimeout(120000);
  const ao=grantPatrol(grantPatrol(empty('ao'),0),0);
  ao.wanted=readWanted({hp:12,mode:'together'});
  expect(progression(ao)).toMatchObject({stamps:2,xp:8,cores:2,vouchers:0});
  const errors=await prepare(page,ao,browserName==='webkit');
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const hangar=screen(page,'hangar');
  await hangar.locator('[data-wanted-notice] .tap').tap();
  const fight=screen(page,'pilot');
  await expect(fight).toHaveAttribute('data-v90-phase','reflect',{timeout:25000});
  await fight.locator('[data-action-v9=guard]').tap();
  await fight.locator('[data-action-v9=weak]').tap();
  await expect(fight).toHaveAttribute('data-v90-phase','won');
  await expect(fight.locator('[data-only] canvas[data-reward-model=machine]')).toHaveCount(0);
  await expect(fight.locator('[data-stamp-lit=true]')).toHaveCount(0);
  await expect(fight.locator('[data-energy]')).toHaveCount(0);
  await expect(fight.locator(".kaiju-card,.wanted-memo")).toHaveCount(0);
  await expect(fight.locator('canvas')).toHaveCount(1);
  await capture(page,'direct');
  await fight.locator('[data-v90-exit]').tap();
  await expect(hangar).toBeVisible();
  await expect(hangar.locator('[data-hangar-voucher]')).toHaveCount(0);
  expect((await stored(page))?.autoGachaV100).toBeUndefined();
  expect(progression((await stored(page))!)).toMatchObject({xp:8,cores:2,patrols:2,stamps:2,vouchers:0});
  expect(errors).toEqual([]);
});
