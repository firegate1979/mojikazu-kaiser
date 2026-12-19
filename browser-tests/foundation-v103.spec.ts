import { expect,test,type Locator,type Page } from '@playwright/test';
import { join } from 'node:path';
import { newFoundation } from '../src/learning/foundation';
import { startCognitive, makeSugorokuRun } from '../src/game/save';
import { empty,home,parent,prepare,screen,seek,stored,tap,launchBoard } from './tier1';

const slots=(panel:Locator,state:string)=>panel.locator('[data-energy-slot="'+state+'"]');
const open=async(page:Page)=>{
  await tap(home(page).locator('.menu-grid .tap').filter({hasText:'かず'}));
  await tap(screen(page,'numbers').getByText('れんけつ・しゃこ'));
  return page.locator('[data-energy-step]');
};
async function fits(page:Page,panel:Locator){
  await expect(panel).toBeInViewport({ratio:.99});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  for(const core of await panel.locator('[data-energy-slot="blue"] .energy-core, [data-energy-slot="gold"] .energy-core').all()){
    const box=await core.boundingBox();
    expect(box?.width).toBeGreaterThan(25);
    expect(box?.height).toBeGreaterThan(25);
  }
  for(const hit of await panel.locator('[data-energy-slot], .energy-card, .energy-feed, .energy-listen').all()){
    const box=await hit.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(47.8);
    expect(box!.height).toBeGreaterThanOrEqual(47.8);
    const viewport=page.viewportSize()!;
    expect(box!.x>=0 && box!.x+box!.width<=viewport.width+1 &&
      box!.y>=0 && box!.y+box!.height<=viewport.height+1).toBe(true);
  }
}
const shot=async(page:Page,name:string)=>{
  if(process.env.MK_SHOTS&&test.info().project.name==='chromium-390x844')
    await page.screenshot({path:join(process.env.MK_SHOTS,'mojikazu-v103-'+name+'.png')});
};

test('実際のかずメニューから3→4→5枠を装填し、金のコアを数字にする',async({page})=>{
  const errors=await prepare(page,empty('ao'),false);
  if(process.platform==='win32'&&page.context().browser()?.browserType().name()==='chromium'){
    const renderer=await page.evaluate(()=>{
      const gl=document.createElement('canvas').getContext('webgl2');
      const info=gl?.getExtension('WEBGL_debug_renderer_info');
      return info&&gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) as string;
    });
    expect(renderer).toMatch(/D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|Basic Render Driver|WARP/i);
    test.info().annotations.push({type:'GPU',description:renderer});
  }
  const panel=await open(page);
  for(const total of [3,4,5]){
    await expect(panel).toHaveAttribute('data-energy-step','A');
    await expect(panel.locator('[data-energy-slot]')).toHaveCount(total);
    expect(await panel.getByText(/コアは.*こ あるよ/).count()).toBe(0);
    await fits(page,panel);
    const count=await slots(panel,'empty').count();
    for(let i=0;i<count;i++)await tap(slots(panel,'empty').first());
    await expect(panel.locator('[data-energy-number="'+count+'"]')).toBeVisible();
    if(total===3)await shot(page,'energy-slot-stepA');
    await expect(screen(page,'cognitive').locator('.cog-result')).toBeVisible();
    await tap(screen(page,'cognitive').getByText('つぎの もんだい',{exact:true}));
  }
  await expect(panel).toHaveAttribute('data-energy-step','B');
  expect((await stored(page))?.foundationV1?.stage).toBe('B');
  expect(errors).toEqual([]);
});

for(const choice of [1,2,3]){
  test('6枠4個で '+choice+' を選び、同じ盤で完成する',async({page})=>{
    const state={...newFoundation('ao'),total:6,stage:'B-number' as const};
    const save=startCognitive({...empty('ao'),foundationV1:state},'compose',()=>0);
    state.lessons={practice:{id:save.cognitiveRun!.id,source:'compose',
      plan:{kind:'fill',stage:'B-number',total:6,held:4,choices:[1,2,3],dots:2}}};
    const errors=await prepare(page,save,false);
    const panel=await open(page);
    await expect(slots(panel,'blue')).toHaveCount(4);
    await expect(slots(panel,'empty')).toHaveCount(2);
    await fits(page,panel);
    await tap(panel.locator('[data-energy-choice="'+choice+'"]'));
    if(choice===1){
      await expect(panel).toHaveAttribute('data-energy-phase','short');
      await expect(slots(panel,'empty')).toHaveCount(1);
      await fits(page,panel);
      await tap(slots(panel,'empty').first());
    }else if(choice===3){
      await expect(panel).toHaveAttribute('data-energy-phase','spill');
      await expect(panel.locator('.energy-spill')).toHaveCount(1);
      await expect(slots(panel,'gold')).toHaveCount(2);
      await fits(page,panel);
      await shot(page,'energy-slot-stepB');
      await tap(panel.locator('.energy-spill'));
    }
    await expect(panel.locator('[data-energy-number="2"]')).toBeVisible();
    await expect(screen(page,'cognitive').locator('.cog-result')).toBeVisible();
    expect((await stored(page))?.foundationV1?.last?.result).toBe(choice===1?'short':choice===2?'independent':'spill');
    expect(errors).toEqual([]);
  });
}

test('あおの終点で抽象補数に入らず、装填後に駅を一度だけ進める',async({page})=>{
  const save=empty('ao');
  const run=seek({...makeSugorokuRun(save,()=>0),seed:4073},'final-charge');
  await prepare(page,{...save,sugoroku:run},false);
  await launchBoard(page);
  const panel=page.locator('[data-energy-step="A"]');
  await expect(panel).toBeVisible();
  await fits(page,panel);
  const missing=await slots(panel,'empty').count();
  for(let i=0;i<missing;i++)await tap(slots(panel,'empty').first());
  await expect.poll(async()=>(await stored(page))?.sugoroku?.board.solved).toBe(run.board.solved+1);
  expect((await stored(page))?.foundationV1?.window).toHaveLength(1);
  expect((await stored(page))?.numbers).toEqual(save.numbers);
});

test('保護者画面から運転者別にきそモードを保存する',async({page})=>{
  await prepare(page,empty('ao'),false,empty('riku'));
  const settings=await parent(page);
  const form=settings.locator('[data-foundation-settings]');
  await expect(form).toHaveAttribute('data-foundation-settings','ao');
  const numbers=form.getByLabel('かずのきそモード',{exact:true});
  const kana=form.getByLabel('ひらがなのきそモード',{exact:true});
  await expect(numbers).toHaveValue('auto');
  await expect(kana).toHaveValue('auto');
  await expect(form.locator('[data-foundation-stage="numbers"]')).toContainText('3枠 空席装填');
  await form.scrollIntoViewIfNeeded();
  await shot(page,'parent-foundation');
  await numbers.selectOption('on');
  await kana.selectOption('off');
  expect((await stored(page,'ao'))?.foundationV1?.policy).toEqual({numbers:'on',kana:'off'});
  await settings.locator('[data-pilot-choice="riku"]').press('Enter');
  await expect(form).toHaveAttribute('data-foundation-settings','riku');
  await expect(numbers).toHaveValue('off');
  await expect(kana).toHaveValue('off');
  await kana.selectOption('on');
  expect((await stored(page,'riku'))?.foundationV1?.policy).toEqual({numbers:'off',kana:'on'});
  expect((await stored(page,'ao'))?.foundationV1?.policy).toEqual({numbers:'on',kana:'off'});
});
