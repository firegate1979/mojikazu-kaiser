import { openPatrolCapsule } from '../src/game/autoGachaV100';
import { expect, test, type Page } from '@playwright/test';
import { acknowledgeGate } from '../src/game/journeyV1';
import type { PilotId } from '../src/game/pilotProfiles';
import { progression } from '../src/game/progressionV91';
import { completeSugoroku, startJourney, type Save } from '../src/game/save';
import { worldOrder, worlds } from '../src/game/worlds';
import { nightPalette } from '../src/three/railScenes/NightPalette';
import { boot, claim, completeBoard, gate, gpu, receipt, reload, rollSix, shot } from './journey';
import { choosePilot, empty, genuineTarget, home, launchBoard, parent, screen, solveBoard, stored, toHome } from './tier1';

const draw=()=>.583;
const fallback=(name:string)=>name==='webkit' && process.env.MK_WEBKIT_GL!=='1';
const atlas=(page:Page)=>screen(page,'adventure-map');
const snapshots=new Map<PilotId,Save[]>();

// Earn the regular daytime ticket. Every fixture below is a real checkpoint;
// the browser is not given synthetic progress, a shortcut or a completion flag.
function atLunarGate(owner:PilotId='ao'):Save {
  if(!snapshots.has(owner)) {
    let prior=empty(owner);
    for(const world of worldOrder) {
      const paid=completeSugoroku(completeBoard(startJourney(prior,owner,draw)),draw);
      const pending=paid.journeyV1!.pendingGate!;
      expect(pending.from).toBe(world);
      const after={...paid,sugorokuReward:undefined};
      prior=acknowledgeGate(after,owner,pending);
      if(world==='moon') snapshots.set(owner,[after,prior]);
    }
  }
  return snapshots.get(owner)![0];
}
function nightAt(cleared:number,owner:PilotId='ao'):Save {
  atLunarGate(owner);
  const list=snapshots.get(owner)!;
  while(list.length<=cleared+1) {
    const ride=startJourney(list[list.length-1],owner,draw,undefined,'night');
    const paid=completeSugoroku(completeBoard(ride),draw);
    const pending=paid.journeyV1!.pendingGate!;
    expect(pending).toMatchObject({from:worldOrder[list.length-2],tour:'night'});
    list.push(acknowledgeGate({...paid,sugorokuReward:undefined},owner,pending));
  }
  return list[cleared+1];
}
async function open(page:Page) {
  await home(page).locator('[data-adventure-map]').tap();
  await expect(atlas(page)).toBeVisible();
  return atlas(page);
}
async function enterNight(page:Page) {
  const map=await open(page);
  await expect(map).toHaveAttribute('data-map-tour','day');
  await expect(map.locator('[data-journey-stamp]')).toHaveCount(11);
  const ticket=map.locator('[data-tour-switch=night]');
  await genuineTarget(ticket);
  await ticket.tap();
  await expect(map).toHaveAttribute('data-map-tour','night');
  return map;
}

test('v9.6 月の切符は再起動しても選択待ち。乗車を選んだときだけ夜の海辺へ',async({page,browserName})=>{
  const svg=fallback(browserName);
  const errors=await boot(page,{...atLunarGate(),reducedFx:svg},svg);
  const map=await open(page);
  await expect(map.locator('[data-tour-switch],[data-map-replay]')).toHaveCount(0);
  await map.locator('[data-map-resume]').tap();
  await expect(gate(page)).toHaveAttribute('data-lunar-finale','true');
  await reload(page);
  await home(page).locator('.patrol').tap();
  const panel=gate(page);
  await expect(panel).toHaveAttribute('data-gate-phase','opened',{timeout:20000});
  const before=(await stored(page))!;
  expect(before.journeyV1?.nightUnlocked).toBeUndefined();
  expect(before.sugoroku).toBeUndefined();
  await expect(panel.locator('[data-gate-home]')).toBeInViewport({ratio:.95});
  await expect(panel.locator('[data-gate-next]')).toBeInViewport({ratio:.95});
  await panel.locator('[data-gate-next]').tap();
  const field=screen(page,'sugoroku');
  await expect(field).toHaveAttribute('data-tour','night');
  await expect(field).toHaveAttribute('data-world','ocean');
  const started=(await stored(page))!;
  expect(started.sugoroku?.journeyRide).toMatchObject({owner:'ao',serial:12,mode:'frontier',tour:'night',worldId:'ocean'});
  expect(progression(started)).toEqual(progression(before));
  expect(started.journeyV1?.pendingGate).toBeUndefined();
  expect(started.journeyV1?.nightSeals).toEqual([]);
  await reload(page);
  await expect(home(page).locator('[data-ticket-night]')).toHaveAttribute('data-journey','resume');
  await open(page);
  await expect(map).toHaveAttribute('data-map-tour','night');
  await expect(map.locator('[data-tour-switch],[data-map-depart]')).toHaveCount(0);
  await map.locator('[data-map-resume]').tap();
  await expect(field).toHaveAttribute('data-tour','night');
  expect((await stored(page))?.sugoroku?.journeyRide).toEqual(started.sugoroku?.journeyRide);
  await solveBoard(field,browserName,async()=>{throw Error('Expected a regular departure exercise');});
  await expect(field).toHaveAttribute('data-phase','idle');
  await expect(field.locator('[data-rail-night=ocean]')).toBeAttached({timeout:25000});
  await gpu(page,svg);
  await shot(page,'night-departure','v96');
  await rollSix(field,0,'question');
  expect(errors).toEqual([]);
});

test('v9.6 昼の再訪と三日月の地図は独立。夜の霧・扉の再上映に抜け道がない',async({page})=>{
  const errors=await boot(page,nightAt(3),true);
  const baseline=(await stored(page))!;
  const map=await enterNight(page);
  const marks=map.locator('[data-crescent-stamp]');
  await expect(marks).toHaveCount(3);
  await expect(map.locator('[data-map-cloud]')).toHaveCount(7);
  await expect(map.locator('[data-map-status=frontier]')).toHaveAttribute('data-map-world','abyss');
  const html=await map.evaluate(el=>el.outerHTML);
  const aria=await map.ariaSnapshot();
  for (const id of worldOrder.slice(4)) {
    expect(html).not.toMatch(new RegExp('(^|[^a-z])'+id+'([^a-z]|$)','i'));
    expect((html+aria).replaceAll(' ','')).not.toContain(worlds[id].name.replaceAll(' ',''));
  }
  await shot(page,'atlas-night','v96');
  await map.locator('[data-map-world=dino]').tap();
  await map.locator('[data-map-replay]').tap();
  await expect(gate(page)).toHaveAttribute('data-gate-tour','night');
  await expect(gate(page)).toHaveAttribute('data-gate-replay','true');
  await gate(page).locator('[data-gate-next]').tap();
  await expect(map).toHaveAttribute('data-map-tour','night');
  await genuineTarget(map.locator('[data-tour-switch=day]'));
  await map.locator('[data-tour-switch=day]').tap();
  await expect(marks).toHaveCount(0);
  await expect(map.locator('[data-map-world]')).toHaveCount(11);
  for(const item of await map.locator('[data-map-world]').all()) await genuineTarget(item);
  await map.locator('[data-map-world=skyrail]').tap();
  await shot(page,'atlas-day','v96');
  expect(await stored(page)).toEqual(baseline);
  await map.locator('[data-map-depart]').tap();
  const ticket=(await stored(page))!;
  expect(ticket.sugoroku?.journeyRide).toMatchObject({worldId:'skyrail',mode:'revisit'});
  expect(ticket.sugoroku?.journeyRide?.tour).toBeUndefined();
  expect(ticket.journeyV1?.nightSeals).toEqual(baseline.journeyV1?.nightSeals);
  expect(errors).toEqual([]);
});

test('v9.6 夜の戦場・受取・予告で再起動。三日月も報酬も一回、夜の２駅目に接続',async({page,browserName})=>{
  const svg=fallback(browserName);
  const first=nightAt(0);
  const initial=completeBoard(startJourney(first,'ao',draw,undefined,'night'));
  const errors=await boot(page,{...initial,reducedFx:svg},svg);
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-tour','night');
  const pilot=await claim(field);
  await expect(pilot).toHaveAttribute('data-pilot-night','true');
  const canvas=pilot.locator('canvas.pilot-3d');
  await expect(canvas).toHaveAttribute('data-arena','ocean');
  if(!svg) await expect(canvas).toHaveAttribute('data-arena-tour','night');
  await gpu(page,svg);
  const paid=(await stored(page))!;
  expect(paid.journeyV1?.nightSeals).toEqual(['ocean']);
  expect(progression(paid).patrols).toBe(progression(first).patrols+1);
  await reload(page);
  await home(page).locator('.patrol').tap();
  await expect(pilot).toHaveAttribute('data-pilot-night','true');
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  await receipt(page);
  await reload(page);
  const map=await open(page);
  await expect(map).toHaveAttribute('data-map-tour','night');
  await expect(map.locator('[data-map-cloud]')).toHaveCount(10);
  await expect(map.locator('[data-map-world=dino],[data-tour-switch]')).toHaveCount(0);
  await map.locator('[data-map-resume]').tap();
  await (await receipt(page)).locator('.gacha-next').tap();
  await expect(gate(page)).toHaveAttribute('data-gate-tour','night');
  await reload(page);
  await home(page).locator('.patrol').tap();
  await expect(gate(page)).toHaveAttribute('data-gate-to','dino');
  await gate(page).locator('[data-gate-next]').tap();
  await expect(field).toHaveAttribute('data-world','dino');
  await expect(field).toHaveAttribute('data-tour','night');
  const next=(await stored(page))!;
  expect(progression(next)).toEqual(progression(openPatrolCapsule(paid,'ao')));
  expect(next.journeyV1?.nightSeals).toEqual(['ocean']);
  expect(next.sugoroku?.journeyRide).toMatchObject({owner:'ao',tour:'night',worldId:'dino',serial:13});
  expect(errors).toEqual([]);
});

test('v9.6 保護者の未開通プレビューは夜の全十一景も記録なし、共有画面だけを使用',async({page,browserName})=>{
  test.setTimeout(180000);
  const svg=fallback(browserName);
  const errors=await boot(page,{...empty('ao'),reducedFx:svg},svg);
  const panel=(await parent(page)).locator('[data-parent-journey]');
  const tracked=await page.evaluateHandle(()=>{
    const set=Storage.prototype.setItem;
    const before=JSON.stringify(localStorage);
    let writes=0;
    Storage.prototype.setItem=function(k,v){ if(this===localStorage) writes++; return set.call(this,k,v); };
    return ()=>{Storage.prototype.setItem=set; return {writes,unchanged:JSON.stringify(localStorage)===before};};
  });
  await panel.locator('[data-parent-tour=night]').tap();
  await expect(panel.locator('[data-journey-mode]')).toBeDisabled();
  const effects=new Set<string>();
  for(const world of worldOrder) {
    await panel.locator('[data-preview-world]').selectOption(world);
    await panel.locator('[data-journey-preview]').tap();
    const viewer=panel.locator('[data-preview-tour=night]');
    await expect(viewer).toHaveAttribute('data-world-preview',world);
    const render=viewer.locator(svg?'[data-rail-stage=fallback]':'[data-rail-stage="3d"]');
    await expect(render).toBeVisible({timeout:20000});
    const scene=viewer.locator('[data-rail-night="'+world+'"]');
    await expect(scene).toHaveCount(1);
    const effect=await scene.getAttribute('data-night-effect');
    expect(effect).toBe(nightPalette[world].effect);
    effects.add(effect!);
    await expect(render.locator('[data-rail-number] text')).toHaveText(Array.from({length:38},(_,i)=>String(i+1)));
    expect(await render.locator('[data-rail-mark][data-event-kind]').evaluateAll(nodes=>
      nodes.map(node=>Number(node.getAttribute('data-rail-mark'))).sort((a,b)=>a-b))).toEqual([3,10,12,16,23,29,34]);
    await expect(viewer.locator('.sg-die,.sg-goal')).toHaveCount(0);
    await gpu(page,svg);
    await shot(page,'night-preview-'+world,'v96');
    await viewer.locator('[data-close-preview]').tap();
    await expect(viewer).toHaveCount(0);
  }
  expect(effects.size).toBe(11);
  expect(await tracked.evaluate(read=>read())).toEqual({writes:0,unchanged:true});
  await toHome(page);
  await open(page);
  await expect(atlas(page).locator('[data-tour-switch]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('v9.6 兄弟の夜と昼で四つの指定を保ち、本人の選択した路線の一回だけ消費',async({page})=>{
  const errors=await boot(page,nightAt(1),true,nightAt(2,'riku'));
  const settings=await parent(page);
  const panel=settings.locator('[data-parent-journey]');
  const select=async(day:string,night:string)=>{
    await panel.locator('[data-parent-tour=day]').tap();
    await panel.locator('[data-journey-world]').selectOption(day);
    await panel.locator('[data-journey-mode]').selectOption('fixed');
    await panel.locator('[data-parent-tour=night]').tap();
    await panel.locator('[data-journey-world]').selectOption(night);
    await panel.locator('[data-journey-mode]').selectOption('once');
  };
  await select('skyrail','ocean');
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot','riku');
  await select('moon','dino');
  const ao=(await stored(page))!,rk=(await stored(page,'riku'))!;
  expect(ao.journeyV1).toMatchObject({override:{worldId:'skyrail',kind:'fixed'},nightOverride:{worldId:'ocean',kind:'once'}});
  expect(rk.journeyV1).toMatchObject({override:{worldId:'moon',kind:'fixed'},nightOverride:{worldId:'dino',kind:'once'}});
  await toHome(page);
  await choosePilot(page,'riku');
  const map=await enterNight(page);
  await expect(map.locator('[data-map-world=dino]')).toHaveAttribute('aria-pressed','true');
  await map.locator('[data-map-depart]').tap();
  await expect(screen(page,'sugoroku')).toHaveAttribute('data-tour','night');
  const riding=(await stored(page,'riku'))!;
  expect(riding.journeyV1?.nightOverride).toBeUndefined();
  expect(riding.journeyV1?.override).toEqual(rk.journeyV1?.override);
  expect(riding.sugoroku?.journeyRide).toMatchObject({owner:'riku',mode:'revisit',source:'once',tour:'night',worldId:'dino'});
  expect((await stored(page))?.journeyV1).toEqual(ao.journeyV1);
  expect(errors).toEqual([]);
});
