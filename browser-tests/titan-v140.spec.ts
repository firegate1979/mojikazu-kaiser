import { showHangarActions } from './controls';
import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { empty, home, prepare, screen, stored } from './tier1';
import { tapStage } from './direct-fight';
import { progression } from '../src/game/progressionV91';
import { giantTicketState } from '../src/game/giantTicket';

const evidence = process.env.MK_V140_SCREENSHOTS;
async function capture(page:Page,name:string) {
  if (!evidence) return;
  await mkdir(evidence,{recursive:true});
  await page.screenshot({path:join(evidence,'mojikazu-v140-'+name+'.png')});
}
async function titan(page:Page,id:number) {
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  await showHangarActions(page);
  await page.locator('.titan-roster summary').tap();
  await page.locator('[data-titan-enter="'+id+'"]').tap();
  const pilot = screen(page,'pilot');
  await expect(pilot).toHaveAttribute('data-titan',String(id));
  const canvas=pilot.locator('canvas.pilot-3d');
  await expect(canvas).toBeVisible();
  const renderer=await canvas.evaluate((el:HTMLCanvasElement)=>{
    const gl=el.getContext('webgl2');
    const info=gl?.getExtension('WEBGL_debug_renderer_info');
    return info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL);
  });
  if (page.context().browser()?.browserType().name()==='chromium' && process.platform==='win32') {
    expect(renderer).toMatch(/Direct3D11/i);
  }
  return pilot;
}

test('robot shield and combo, three barrier layers, retreat and same titan in the giant fight',async ({page})=>{
  const seed = empty('ao');
  const errors = await prepare(page,{...seed,reducedFx:false,progressionV91:{...progression(seed),xp:12}},false);
  await page.clock.install();
  const pilot = await titan(page,1);
  await expect(pilot).toHaveAttribute('data-titan-barriers','3');
  const shield = pilot.getByRole('button',{name:'シールド'});
  await expect(shield).toBeInViewport();
  await expect(pilot.getByRole('meter',{name:'ロボの たいりょく'})).toHaveAttribute('aria-valuenow','100');
  await page.clock.runFor(1000);
  await capture(page,'titan-barrier');
  await shield.tap();
  await expect(pilot).toHaveAttribute('data-shield-raised','true');
  for (let i=0;i<4;i++) {
    await tapStage(pilot,'mid');
    if (i < 3) await page.clock.runFor(475);
  }
  await expect(pilot).toHaveAttribute('data-chain','4');
  await page.clock.runFor(310);
  await capture(page,'shield-combo');

  const before=await stored(page);
  await page.clock.fastForward(89000);
  await expect(pilot).toHaveAttribute('data-v90-phase','lost');
  await page.clock.fastForward(2950);
  const awaken=pilot.locator('.giant-awaken');
  await expect(awaken).toBeInViewport();
  await expect(awaken).toContainText('リベンジ');
  const lost=await stored(page);
  expect(lost?.titanV1?.lost[1]).toBe(1);
  expect(lost?.titanV1?.from[1]).toBe(0);
  expect(lost?.owned).toEqual(before?.owned);
  expect(lost?.distance).toBe(before?.distance);
  expect(giantTicketState(lost!).tickets).toBe(giantTicketState(before!).tickets);
  await capture(page,'retreat-awaken');

  await awaken.tap();
  const giant = screen(page,'giant');
  const canvas=giant.locator('canvas.giant-3d');
  await expect(giant).toBeVisible();
  await expect(canvas).toHaveAttribute('data-phase','fight',{timeout:15000});
  expect(Number(await canvas.getAttribute('data-foe-hp'))).toBeLessThan(600);
  await expect(giant.locator('.giant-titan-title')).toContainText('ヨルカベドン');
  const view=page.viewportSize()!;
  for (let i=0;i<4;i++) {
    await page.touchscreen.tap(view.width*.52,view.height*.49);
    await page.clock.runFor(i===3 ? 265 : 400);
  }
  await expect(giant.getByRole('status')).toHaveText('そらびらき！');
  await capture(page,'kaiserman-counter');
  expect(errors).toEqual([]);
});

for (const [id,style,form] of [[2,'hammer','わっかハンマー'],[3,'thunder','かぜぐるま盾']] as const) {
  test('titan '+id+' has independent barriers and a counter form',async ({page})=>{
    const seed=empty('ao');
    const errors=await prepare(page,{...seed,progressionV91:{...progression(seed),xp:100},
      giantEnergy:{charge:10,bonus:0,used:0},
      titanV1:{v:1,met:{1:1,2:1,3:1},lost:{[id]:1},won:id===2 ? {1:1} : {1:1,2:1},from:{[id]:0}}},
    false);
    const pilot=await titan(page,id);
    await expect(pilot).toHaveAttribute('data-titan-barriers','2');
    await expect(pilot).toHaveAttribute('data-counter-form',form);
    await expect(pilot).toHaveAttribute('data-fight-style',style);
    expect(errors).toEqual([]);
  });
}
