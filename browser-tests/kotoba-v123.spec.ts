import {join} from 'node:path';
import {expect,test,type Locator,type Page,type TestInfo} from '@playwright/test';
import {empty,home,prepare,screen,stored} from './tier1';
import {giantEnergyOf} from '../src/game/giantTicket';

const progress = (stage:number) => ({stage,count:0,window:[]});
const snapshot=async (panel:Locator,name:string,info:TestInfo)=>{
  const file='mojikazu-v123-'+name+'.png';
  const root=process.env.MOJIKAZU_KOTOBA_SCREENSHOTS;
  await panel.screenshot({path:root?join(root,file):info.outputPath(file),animations:'disabled'});
};
async function letters(page:Page) {
  await home(page).locator('.menu-grid .tap').filter({hasText:/もじ$/u}).tap();
  return screen(page,'letters');
}

test('L3 動作主を取り違えたときは対比し、正解で1充電',async({page},info)=>{
  const initial={...empty('ao'),kotobaV1:{v:1 as const,domains:{listen:progress(2)}}};
  const errors=await prepare(page,initial,false);
  await (await letters(page)).getByText(/カイザーつうしん/).tap();
  const panel=page.locator('[data-kotoba-stage="L3"]');
  await panel.locator('[data-choice="1"]').tap();
  await expect(panel.getByRole('status')).toContainText('くまが うさぎを おしてる。');
  await expect(panel.getByRole('status')).toContainText('うさぎが くまを おしてる。');
  await snapshot(panel,'l3',info);
  await panel.locator('[data-choice="0"]').tap();
  await expect(page.locator('[data-kotoba-stage="D1"]')).toBeVisible();
  expect(giantEnergyOf(await stored(page)??{}).charge).toBe(1);
  expect(errors).toEqual([]);
});

test('D2 二度タップ、手本の再生、輪、いつでも次へ',async({page},info)=>{
  const initial={...empty('ao'),sound:true,voice:true,reducedFx:false,
    kotobaV1:{v:1 as const,domains:{dialogue:progress(1)}}};
  const errors=await prepare(page,initial,false);
  await (await letters(page)).getByText(/カイザーつうしん/).tap();
  await page.locator('[data-kotoba-stage="L1"] [data-choice="0"]').tap();
  const panel=page.locator('[data-kotoba-stage="D2"]');
  const answer=panel.locator('[data-choice="0"]');
  await answer.tap();
  await expect(panel.locator('[aria-pressed="true"],[data-selected="true"]')).toHaveCount(1);
  await answer.tap();
  await expect(panel.getByText('つぎへ',{exact:true})).toBeVisible();
  await expect(panel.getByText('いっしょに いってみよう！')).toBeVisible({timeout:10000});
  await snapshot(panel,'d2',info);
  await panel.getByText('つぎへ',{exact:true}).tap();
  await expect(page.locator('[data-kotoba-stage="L1"]')).toBeVisible();
  expect(giantEnergyOf(await stored(page)??{}).charge).toBe(2);
  expect(errors).toEqual([]);
});

test('R1 拍タイルから絵3択、5問で5充電',async({page},info)=>{
  const errors=await prepare(page,empty('ao'),false);
  await (await letters(page)).getByText(/ことばよみ/).tap();
  const panel=page.locator('[data-kotoba-stage="R1"]');
  for(let i=0;i<5;i++) {
    const tiles=panel.locator('[data-letter-index]');
    const pictures=panel.locator('[data-picture]');
    await expect(pictures).toHaveCount(3);
    await expect(panel.locator('[data-picture="'+i+'"]')).toBeDisabled();
    for(const tile of await tiles.all())await tile.tap();
    if(i===0)await snapshot(panel,'r1',info);
    await panel.locator('[data-picture="'+i+'"]').tap();
  }
  await expect(page.getByText('おしまい',{exact:true})).toBeVisible();
  expect(giantEnergyOf(await stored(page)??{}).charge).toBe(5);
  expect(errors).toEqual([]);
});

test('W0 旗までなぞると1充電',async({page},info)=>{
  const errors=await prepare(page,empty('ao'),false);
  await (await letters(page)).getByText(/なぞる/).tap();
  const panel=page.locator('[data-kotoba-stage="W0"]');
  const pad=panel.locator('canvas');
  await expect(pad).toHaveAttribute('data-glyph','よこ');
  await snapshot(panel,'w0',info);
  const {x,y,width,height}=(await pad.boundingBox())!;
  await page.mouse.move(x+.16*width,y+.5*height);
  await page.mouse.down();
  await page.mouse.move(x+.84*width,y+.5*height,{steps:20});
  await page.mouse.up();
  await expect.poll(async()=>giantEnergyOf(await stored(page)??{}).charge).toBe(1);
  expect(errors).toEqual([]);
});
