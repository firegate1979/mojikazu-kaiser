import { expect, test, type Locator, type Page } from '@playwright/test';
import { completeSugoroku, currentSugorokuQuestion, startJourney, type Save } from '../src/game/save';
import { acknowledgeGate } from '../src/game/journeyV1';
import { boardReducer } from '../src/game/sugoroku';
import { readWanted } from '../src/game/wanted';
import { worldOrder, worlds, type WorldId } from '../src/game/worlds';
import { boot, claim, completeBoard, gate, gpu, ready, receipt, rollSix, shared, shot } from './journey';
import { empty, home, launchBoard, run, seek, stored } from './tier1';

const draw=()=>.583;
const fallback=(name:string)=>name==='webkit' && process.env.MK_WEBKIT_GL!=='1';
const checkpoints = new Map<WorldId,Save>();
function before(id:WorldId) {
  if(!checkpoints.size){
    let save=empty('ao');
    for(const world of worldOrder){
      checkpoints.set(world,save);
      const ride=startJourney(save,'ao',draw);
      const paid=completeSugoroku(completeBoard(ride),draw);
      const pending=paid.journeyV1!.pendingGate!;
      expect(pending.from).toBe(world);
      save=acknowledgeGate({...paid,sugorokuReward:undefined},'ao',pending);
    }
  }
  return checkpoints.get(id)!;
}
async function rail(field:Locator,id:WorldId,svg:boolean){
  await expect(field).toHaveAttribute('data-world',id);
  const stage=field.locator(svg?'[data-rail-stage=fallback]':'[data-rail-stage="3d"]');
  await expect(stage).toBeVisible({timeout:25000});
  const plates=stage.locator('[data-rail-number] text');
  await expect(plates).toHaveText(Array.from({length:38},(_x,i)=>String(i+1)));
  expect(await stage.locator('[data-rail-mark][data-event-kind]').evaluateAll(nodes=>nodes.map(n=>Number(n.getAttribute('data-rail-mark'))).sort((a,b)=>a-b)))
    .toEqual([3,10,12,16,23,29,34]);
  if(svg && (id==='skyrail'||id==='moon')){
    const art=id==='skyrail'?['airship','waterfall','windmill','rocket','launch-gate']:['observatory','rover','earth','dish','airlock'];
    for(const marker of art) await expect(stage.locator('[data-'+id+'-landmark="'+marker+'"]')).toBeAttached();
    await expect(stage.locator('[data-svg-event]')).toHaveCount(7);
  }
  if(!svg){
    expect((await stage.getAttribute('data-rail-scene'))?.replaceAll(' ','')).toBe(worlds[id].name.replaceAll(' ',''));
    await expect(stage.locator(shared)).toHaveAttribute('data-rail-events','7');
    if (process.platform==='win32' && !process.env.CI && field.page().context().browser()?.browserType().name()==='chromium') {
      const renderer=await stage.locator(shared).evaluate((canvas:HTMLCanvasElement)=>{
        const gl=canvas.getContext('webgl2')!;
        const info=gl.getExtension('WEBGL_debug_renderer_info');
        return String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
      });
      expect(renderer).toMatch(/Direct3D11|D3D11/i);
      expect(renderer).not.toMatch(/SwiftShader|WARP|Basic Render/i);
      console.log('Chromium renderer:',renderer);
    }
  }
  await gpu(field.page(),svg);
  return stage;
}
async function settle(page:Page){
  const field=await launchBoard(page);
  const pilot=await claim(field);
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  await (await receipt(page)).locator('.gacha-next').tap();
  return gate(page);
}

const landmarks={
  skyrail:{reward:'ふうしゃじま',thrill:'くもの たき'},
  moon:{reward:'てんもんだい',thrill:'たんさしゃこ'},
} as const;
for(const id of ['skyrail','moon'] as const){
  test('v9.6 新世界の分岐と固定札 '+id,async({page,browserName})=>{
    const svg=fallback(browserName), side=svg?'thrill':'reward';
    const original=startJourney(before(id),'ao',draw);
    const course=seek(original.sugoroku!,'power');
    const board=boardReducer(course.board,{type:'solve',index:course.board.solved,slotId:'power'});
    const errors=await boot(page,{...original,reducedFx:svg,sugoroku:{...course,board}},svg);
    await expect(home(page).locator('.version')).toHaveText('v12.4 カイザーマン覚醒');
    const field=await launchBoard(page);
    await rail(field,id,svg);
    await rollSix(field,6,'branch');
    for(const lane of ['reward','thrill'] as const) await expect(field.locator('[data-route-choice='+lane+'] .tap')).toHaveAccessibleName(landmarks[id][lane]);
    await shot(page,'fork-'+id,'v96');
    await field.locator('[data-route-choice='+side+'] .tap').tap();
    await ready(field,'switch');
    const runAt=await run(page);
    const question=currentSugorokuQuestion(runAt);
    if(question?.kind!=='read')throw Error('Missing branch exercise');
    await field.locator('.mission-read').getByLabel(question.value,{exact:true}).tap();
    await expect(field).toHaveAttribute('data-phase','idle',{timeout:25000});
    // Slow software rasterization may correctly hand off the completed
    // landing to SVG. Verify the still-visible route on either surface.
    await expect(field.locator('[data-rail-stage="3d"]:visible, svg[data-rail-branch]:visible').first())
      .toHaveAttribute('data-rail-branch',side);
    expect(await page.evaluate(()=>Reflect.get(window,'__contexts94'))).toBe(svg?0:1);
    expect((await run(page)).board).toMatchObject({pos:11,phase:'idle',branch:side,solved:3,events:{high:12,used:4}});
    expect(errors).toEqual([]);
  });

  test('v9.6 現地の戦場と終点 '+id,async({page,browserName})=>{
    const svg=fallback(browserName),save=completeBoard(startJourney(before(id),'ao',draw));
    save.wanted=readWanted({bossId:3,hp:0,defeated:true,completed:[{bossId:1,hp:0,defeated:true},{bossId:2,hp:0,defeated:true}]});
    const errors=await boot(page,{...save,reducedFx:svg},svg);
    const field=await launchBoard(page);
    await rail(field,id,svg);
    const pilot=await claim(field),canvas=pilot.locator('canvas.pilot-3d');
    await expect(canvas).toHaveAttribute('data-arena',id,{timeout:25000});
    await expect(canvas).toHaveAttribute('data-renderer',svg?'cpu':/webgl|bloom/);
    await expect(pilot).toHaveAttribute('data-card',String(worlds[id].enemy));
    await shot(page,'arena-'+id,'v96');
    await pilot.locator('.pilot-top .tap').first().tap();
    await pilot.locator('.pilot-top .tap').first().tap();
    await (await receipt(page)).locator('.gacha-next').tap();
    const panel=gate(page);
    await expect(panel).toHaveAttribute('data-gate-phase','opened',{timeout:20000});
    await expect(panel).toHaveAttribute('data-gate-renderer',svg?'still':'gl');
    if(id==='skyrail'){
      await expect(panel).toHaveAttribute('data-gate-to','space');
      await expect(panel.locator('[data-rocket-preview]')).toBeAttached();
      await expect(panel.locator('h1')).toContainText(worlds.space.name);
    } else {
      await expect(panel).toHaveAttribute('data-lunar-finale','true');
      await expect(panel.locator('[data-return-route] circle')).toHaveCount(11);
      await expect(panel.locator('[data-return-dish]')).toBeVisible();
      await expect(panel.locator('[data-return-beacon]')).toBeVisible();
      await expect(panel.locator('[data-return-ticket]')).toBeVisible();
      expect((await stored(page))?.journeyV1?.nightUnlocked).toBeUndefined();
      await expect(panel.locator('[data-gate-next]')).toHaveText('ほしぞらごうへ');
    }
    await shot(page,'gate-'+id,'v96');
    await gpu(page,svg);
    await panel.locator('[data-gate-home]').tap();
    await expect(home(page)).toBeVisible();
    const after=(await stored(page))!;
    expect(after.sugoroku).toBeUndefined();
    expect(after.journeyV1?.nightUnlocked).toBe(id==='moon'?true:undefined);
    if(id==='moon')expect(after.journeyV1?.nightSeals).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('v9.6 月の夜間フィナーレは最後の三日月を払い出して昼の11印はそのまま',async({page,browserName})=>{
  const svg=fallback(browserName);
  const dayPay=completeSugoroku(completeBoard(startJourney(before('moon'),'ao',draw)),draw);
  let save=acknowledgeGate({...dayPay,sugorokuReward:undefined},'ao',dayPay.journeyV1!.pendingGate!);
  for(const id of worldOrder.slice(0,-1)){
    const ride=startJourney(save,'ao',draw,undefined,'night');
    expect(ride.sugoroku?.journeyRide).toMatchObject({worldId:id,tour:'night'});
    const paid=completeSugoroku(completeBoard(ride),draw);
    save=acknowledgeGate({...paid,sugorokuReward:undefined},'ao',paid.journeyV1!.pendingGate!);
  }
  const moon=completeBoard(startJourney(save,'ao',draw,undefined,'night'));
  const errors=await boot(page,{...moon,reducedFx:svg},svg);
  const panel=await settle(page);
  await expect(panel).toHaveAttribute('data-gate-tour','night');
  await expect(panel).toHaveAttribute('data-lunar-finale','true');
  await expect(panel).toHaveAttribute('data-gate-phase','opened');
  await expect(panel.locator('h1')).toHaveAttribute('aria-label','ほしぞらを たびしたよ！');
  await panel.locator('[data-gate-home]').tap();
  const after=(await stored(page))!;
  expect(after.journeyV1?.nightSeals).toEqual(worldOrder);
  expect(after.journeyV1?.daySeals).toEqual(worldOrder);
  expect(after.sugoroku).toBeUndefined();
  expect(errors).toEqual([]);
});
