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

test('v9.3 つづきの操縦 → 胸と武器 → スタンプ → 金のガチャ。再入場は静止画で二重付与なし',async({page,browserName})=>{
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
  const events=await page.evaluateHandle(()=>{
    const seen=new Set<string>();
    const observer=new MutationObserver(()=>{
      const show=document.querySelector('[data-punch]');
      if(!show)return;
      const canvas=show.querySelector('canvas');
      seen.add('lit:'+show.querySelectorAll('[data-stamp-lit=true]').length);
      if(canvas){
        seen.add('energy:'+canvas.dataset.absorption);
        seen.add('model:'+canvas.dataset.rewardModel);
      }
    });
    observer.observe(document.body,{attributes:true,childList:true,subtree:true,
      attributeFilter:['data-stamp-lit','data-absorption','data-reward-model']});
    return ()=>{observer.disconnect();return [...seen];};
  });
  await battle.locator('.pilot-top .tap').first().tap();
  const tray=screen(page,'patrol-rewards');
  await expect(tray.locator('[data-punch=done]')).toBeAttached({timeout:40000});
  await expect(tray.locator('canvas[data-reward-model=machine]')).toHaveAttribute('data-reward-orbs','4');
  const seen=await events.evaluate(done=>done());
  await events.dispose();
  expect(seen).toEqual(expect.arrayContaining(['energy:fly','energy:chest','energy:weapon','model:kaiser','model:machine','lit:1','lit:2','lit:3']));
  await expect(tray.locator('canvas')).toHaveCount(1);
  await expect(tray.locator('[data-level-up] [data-energy=weapon]')).toHaveCount(3);
  await expect(tray).not.toContainText(/XP|Lv|コア|チャージ|[0-9]|\p{Script=Han}/u);
  await capture(page,'machine');
  await tray.locator('[data-reward-voucher]').tap();
  await screen(page,'voucher-picker').locator('[data-voucher-back]').tap();
  await expect(tray.locator('[data-punch=done][data-still]')).toBeAttached();
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  await home(page).locator('.patrol').tap();
  await expect(tray.locator('[data-punch=done][data-still]')).toBeAttached();
  expect((await stored(page))?.sugorokuReward?.receipt).toBe('seen');
  await tray.locator('[data-reward-continue]').tap();
  await expect(screen(page,'finish')).toBeVisible();
  const ao=await stored(page);
  expect(ao?.sugorokuReward).toBeUndefined();
  expect(progression(ao!)).toEqual(progression(s));
  expect(progression((await stored(page,'riku'))!)).toMatchObject({xp:0,vouchers:0,cores:0});
  await screen(page,'finish').getByRole('button',{name:'きち',exact:true}).tap();
  await expect(home(page)).toBeVisible();
  const ledger=(await parent(page)).locator('[data-parent-ledger]');
  await expect(ledger).toContainText('8 XP');
  await expect(ledger).toContainText('整備コア 5個');
  await expect(ledger).toContainText('ガチャ券 1枚');
  expect(errors).toEqual([]);
});

test('v9.3 低モーションでは即時表示。交換後、残っている別の券でガチャ演出を再発火させない',async({page,browserName})=>{
  const first=paid(empty('ao'));
  const after=redeemVoucher(first,voucherChoices(first)[0]);
  const s=paid(paid(after));
  expect(progression(s)).toMatchObject({vouchers:2,redeemed:1});
  const errors=await prepare(page,s,browserName==='webkit');
  await home(page).locator('.patrol').tap();
  const tray=screen(page,'patrol-rewards');
  await expect(tray.locator('[data-punch=done][data-show-gold=true][data-still]')).toBeAttached();
  await tray.locator('[data-reward-voucher]').tap();
  const picker=screen(page,'voucher-picker');
  await picker.locator('[data-choice-kind=cores]').tap();
  await picker.locator('[data-voucher-confirm]').tap();
  await screen(page,'core-receipt').locator('[data-core-continue]').tap();
  await expect(tray.locator('[data-punch=done][data-show-gold=false]')).toBeAttached();
  await expect(tray.locator('canvas[data-reward-model=kaiser]')).toBeVisible();
  await expect(tray.locator('[data-stamp-lit=true]')).toHaveCount(0);
  await expect(tray.locator('[data-reward-voucher]')).toBeVisible();
  await capture(page,'hero');
  const ao=await stored(page);
  expect(ao?.sugorokuReward?.receipt).toBe('used');
  expect(progression(ao!)).toMatchObject({vouchers:1,redeemed:2});
  expect(errors).toEqual([]);
});

test('v9.3 格納庫から初めて倒して加速した券にも星と金のガチャだけ。完走やコアは増えない',async({page,browserName})=>{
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
  await expect(fight.locator('[data-only] canvas[data-reward-model=machine]')).toBeVisible();
  await expect(fight.locator('[data-stamp-lit=true]')).toHaveCount(3);
  await expect(fight.locator('[data-energy]')).toHaveCount(0);
  await expect(fight.locator(".kaiju-card,.wanted-memo")).toHaveCount(0);
  await expect(fight.locator('canvas')).toHaveCount(1);
  await capture(page,'direct');
  await fight.locator('[data-v90-exit]').tap();
  await expect(hangar.locator('[data-hangar-voucher]')).toBeVisible();
  expect(progression((await stored(page))!)).toMatchObject({xp:8,cores:2,patrols:2,stamps:0,vouchers:1});
  expect(errors).toEqual([]);
});
