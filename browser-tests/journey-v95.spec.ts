import { openPatrolCapsule } from '../src/game/autoGachaV100';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { acknowledgeGate, nextWorld } from '../src/game/journeyV1';
import { pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { progression } from '../src/game/progressionV91';
import { completeSugoroku, currentSugorokuQuestion, makeSugorokuRun, startJourney, type Save } from '../src/game/save';
import { boardReducer, newEventBoard } from '../src/game/sugoroku';
import { readWanted } from '../src/game/wanted';
import { worlds, worldOrder, type WorldId } from '../src/game/worlds';
import { boot, claim, completeBoard, gate, gpu, ready, receipt, reload, rollSix, shared, shot } from './journey';
import { choosePilot, empty, genuineTarget, home, launchBoard, parent, run, screen, seek, stored, toHome } from './tier1';

const stops = ['ocean','dino','volcano','abyss','toy','city','desert','snow','skyrail','space','moon'] as const;
const middle = ['abyss','toy','desert'] as const;
type Mid = typeof middle[number];
const useFallback = (browser:string) => browser==='webkit' && process.env.MK_WEBKIT_GL!=='1';
const draw = () => .583;
const snap = (page:Page, name:string) => shot(page,name,'v95');
const tile = (map:Locator, id:WorldId) => map.locator('[data-map-world="'+id+'"]');

// Build genuine prior awards, including patrol progression, stamps and the
// issued serial. Only the browser's starting checkpoint is supplied as data.
function before(id:WorldId, owner:PilotId='ao') {
  expect(worldOrder).toEqual(stops);
  let save=empty(owner);
  for (const world of stops) {
    if (world===id) break;
    const paid=completeSugoroku(completeBoard(startJourney(save,owner,draw)),draw);
    const checkpoint=paid.journeyV1!.pendingGate!;
    expect(checkpoint.from).toBe(world);
    save=acknowledgeGate({...paid,sugorokuReward:undefined},owner,checkpoint);
  }
  expect(nextWorld(save)).toBe(id);
  return save;
}
function atFork(id:Mid) {
  const save=startJourney(before(id),'ao',draw), course=seek(save.sugoroku!,'power');
  const board=boardReducer(course.board,{type:'solve',index:course.board.solved,slotId:'power'});
  expect(board).toMatchObject({pos:6,phase:'idle',solved:2});
  return {...save,sugoroku:{...course,board}};
}
async function rail(field:Locator, id:Mid, svg:boolean) {
  const stage=field.locator(svg?'[data-rail-stage=fallback]':'[data-rail-stage="3d"]');
  await expect(field).toHaveAttribute('data-world',id);
  await expect(stage).toBeVisible({timeout:25000});
  if (svg) {
    await expect(stage.locator('[data-svg-event]')).toHaveCount(7);
    const motifs={abyss:['manta','gallery','jellies','shipwreck','dome'],
      toy:['wheel','race','fork','ribbon'],desert:['oasis','sundial','sun-gate']};
    for (const name of motifs[id]) await expect(stage.locator('[data-'+id+'-landmark="'+name+'"]')).toBeAttached();
  } else {
    const canvas=stage.locator(shared);
    await expect(canvas).toHaveAttribute('data-rail-fps',/\d+/,{timeout:25000});
    await expect(canvas).toHaveAttribute('data-rail-events','7');
    expect((await stage.getAttribute('data-rail-scene'))?.replaceAll(' ','')).toBe(worlds[id].name.replaceAll(' ',''));
  }
  await expect(stage.locator('[data-rail-number] text')).toHaveText(Array.from({length:38},(_,i)=>String(i+1)));
  expect(await stage.locator('[data-rail-mark][data-event-kind]').evaluateAll(nodes=>
    nodes.map(node=>Number(node.getAttribute('data-rail-mark'))).sort((a,b)=>a-b))).toEqual([3,10,12,16,23,29,34]);
  await gpu(field.page(),svg);
  return stage;
}
async function teaser(page:Page, from:WorldId, to:WorldId, svg:boolean) {
  const panel=gate(page);
  await expect(panel).toHaveAttribute('data-gate-from',from);
  await expect(panel).toHaveAttribute('data-gate-to',to);
  await expect(panel).toHaveAttribute('data-gate-phase','opened',{timeout:20000});
  await expect(panel).toHaveAttribute('data-gate-renderer',svg?'still':'gl');
  await expect(panel.locator('h1')).toContainText(worlds[to].name);
  await expect(panel.locator('[data-gate-cameo]').first()).toBeVisible();
  await expect(panel.locator('[data-gate-home]')).toBeInViewport({ratio:.95});
  if (!svg) await gpu(page,false);
  await snap(page,from+'-to-'+to);
  return panel;
}
async function leaveBattle(pilot:Locator) {
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  await (await receipt(pilot.page())).locator('.gacha-next').tap();
}

test.afterEach(async({page})=>expect(await page.pageErrors()).toEqual([]));

for (const id of middle) test('v9.5 実機の描画方式で表示 '+id,async({page,browserName})=>{
  const errors=await boot(page,{...atFork(id),reducedFx:false},false);
  await expect(home(page).locator('.version')).toHaveText('v12.4 カイザーマン覚醒');
  const field=await launchBoard(page);
  await expect(field.locator('[data-rail-stage="3d"],[data-rail-stage=fallback]')).toBeVisible({timeout:25000});
  const svg=browserName==='webkit' && await field.locator('[data-rail-stage=fallback]').isVisible();
  await rail(field,id,svg);
  const renderer=svg?'SVG':await field.locator(shared).evaluate((canvas:HTMLCanvasElement)=>{
    const gl=canvas.getContext('webgl2')!;
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  });
  console.log(browserName,renderer);
  if(browserName==='chromium' && process.platform==='win32' && !process.env.CI) {
    expect(renderer).toMatch(/Direct3D11|D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|WARP|Basic Render/i);
  }
  expect(errors).toEqual([]);
});

for (const id of middle) for (const side of ['reward','thrill'] as const) {
  test('v9.5 分岐 '+id+' '+side+'：実走と固定札、分岐後のバナナで一歩戻る',async({page,browserName})=>{
    const svg=useFallback(browserName);
    const errors=await boot(page,{...atFork(id),reducedFx:svg},svg);
    const field=await launchBoard(page), stage=await rail(field,id,svg);
    if (side==='reward') await snap(page,id+'-approach');
    await rollSix(field,6,'branch');
    await expect(field.locator('[data-route-choice]')).toHaveCount(2);
    await expect.poll(()=>field.evaluate(root=>{
      const mid=(attr:string, value:string, child:string)=>{
        const el=root.querySelector('[data-'+attr+'="'+value+'"] '+child);
        if (!el) return NaN;
        const box=el.getBoundingClientRect();
        return innerWidth>innerHeight?box.top+box.height/2:box.left+box.width/2;
      };
      const delta=(attr:string,child:string)=>mid(attr,'reward',child)-mid(attr,'thrill',child);
      return delta('rail-flag',root.querySelector('[data-rail-stage="3d"]')?'[data-badge-dot]':'circle')*
        delta('route-choice','.tap')>0;
    })).toBe(true);
    const cues={
      abyss:{reward:'クラゲの にわ',thrill:'しずんだ ふね'},
      toy:{reward:'つみきばし',thrill:'おおきな はぐるま'},
      desert:{reward:'オアシス',thrill:'ひどけい'},
    };
    for (const branch of ['reward','thrill'] as const) {
      const choice=field.locator('[data-route-choice='+branch+'] .tap');
      await genuineTarget(choice);
      await expect(choice).toContainText(cues[id][branch]);
    }
    if (side==='reward') await snap(page,id+'-fork');
    await field.locator('[data-route-choice='+side+'] .tap').tap();
    await ready(field,'switch');
    const course=await run(page);
    expect(course.board.branch).toBe(side);
    const q=currentSugorokuQuestion(course);
    if (q?.kind!=='read') throw Error('Unexpected switch lesson');
    await field.locator('.mission-read').getByLabel(q.value,{exact:true}).tap();
    await expect(field).toHaveAttribute('data-phase','idle',{timeout:25000});
    await expect(svg?stage.locator('svg[data-rail-branch]'):stage).toHaveAttribute('data-rail-branch',side);
    expect((await run(page)).board).toMatchObject({pos:11,phase:'idle',branch:side,solved:3,events:{high:12,used:4}});
    await snap(page,id+'-'+side);
    await gpu(page,svg);
    expect(errors).toEqual([]);
  });
}

for (const id of middle) for (const wanted of [false,true]) {
  test('v9.5 操縦 '+id+' '+(wanted?'手配二号優先':'現地の相手')+' → 報酬 → 次のとびら',async({page,browserName})=>{
    const svg=useFallback(browserName), save=completeBoard(startJourney(before(id),'ao',draw));
    const serial=stops.indexOf(id)+1, next=stops[serial];
    save.reducedFx=svg;
    save.stagePick={id:'galaxy',day:save.day};
    const completed=[1,2].map(bossId=>({bossId,defeated:true,hp:0}));
    save.wanted=readWanted(wanted
      ? {completed:completed.slice(0,1),bossId:2,hp:42,breached:true,partBreakBits:1}
      : {completed,bossId:3,hp:0,defeated:true});
    const errors=await boot(page,save,svg);
    const field=await launchBoard(page);
    await rail(field,id,svg);
    if (!wanted) await snap(page,id+'-goal');
    const pilot=await claim(field), canvas=pilot.locator('canvas.pilot-3d');
    await expect(canvas).toHaveAttribute('data-arena',id,{timeout:25000});
    await expect(canvas).toHaveAttribute('data-renderer',svg?'cpu':/webgl|bloom/);
    await expect(pilot).toHaveAttribute('data-wanted',String(wanted));
    await expect(pilot).toHaveAttribute('data-card',String(wanted?20:{abyss:8,toy:15,desert:18}[id]));
    if (wanted) {
      await expect(pilot).toHaveAttribute('data-boss-id','2');
      await expect(pilot).toHaveAttribute('data-hp','42');
      await expect(pilot).toHaveAttribute('data-part-break-bits','1');
    }
    await gpu(page,svg);
    await snap(page,id+(wanted?'-wanted':'-arena'));
    const paid=(await stored(page))!;
    expect(paid).toMatchObject({plays:serial,distance:serial,stamps:serial,
      journeyV1:{daySeals:stops.slice(0,serial),pendingGate:{from:id,to:next,serial,owner:'ao'}},
      sugorokuReward:{phase:'pilot',wantedBossId:wanted?2:0,journeyRide:{worldId:id,serial}}});
    expect(progression(paid).patrols).toBe(serial);
    await leaveBattle(pilot);
    const panel=await teaser(page,id,next,svg);
    await panel.locator('[data-gate-home]').tap();
    await expect(home(page).locator('[data-journey=frontier]')).toHaveAttribute('data-world',next);
    const after=(await stored(page))!;
    expect(after.journeyV1?.pendingGate).toBeUndefined();
    expect(progression(after)).toEqual(progression(openPatrolCapsule(paid,'ao')));
    expect(errors).toEqual([]);
  });
}

async function openMap(page:Page) {
  const link=home(page).locator('[data-adventure-map]');
  await genuineTarget(link);
  await link.tap();
  const map=screen(page,'adventure-map');
  await expect(map).toBeVisible();
  return map;
}

// Audit actual DOM and the accessible tree, including attributes which can
// reveal a title even when a CSS overlay makes the tile look like a cloud.
async function fog(map:Locator, visible:readonly WorldId[]) {
  const clouds=map.locator('[data-map-cloud]');
  await expect(clouds).toHaveCount(stops.length-visible.length);
  expect(await map.locator('[data-map-world]').evaluateAll(buttons=>buttons.map(n=>n.getAttribute('data-map-world')))).toEqual(visible);
  expect(await clouds.evaluateAll(nodes=>nodes.every(el=>
    el.getAttribute('role')==='img' && el.getAttribute('aria-label')==='このさきは おたのしみ' &&
    el.textContent==='?' && !el.closest('button,a,label,[role=button],[tabindex]') &&
    !el.querySelector('button,a,input,[aria-label],title,desc,[tabindex],[data-map-world]')))).toBe(true);
  const html=await map.evaluate(el=>el.outerHTML), names=await map.ariaSnapshot();
  for (const id of stops.filter(world=>!visible.includes(world))) {
    expect(html).not.toMatch(new RegExp('(^|[^a-z])'+id+'([^a-z]|$)','i'));
    for (const leak of [worlds[id].name.replaceAll(' ',''),worlds[id].icon.replaceAll('️','')]) {
      expect((html+names).replaceAll(' ','')).not.toContain(leak);
    }
  }
  const points=await map.locator('[data-map-world],[data-map-cloud]').evaluateAll(nodes=>nodes.map(el=>{
    const r=el.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  }));
  expect(points).toHaveLength(stops.length);
  const cols=await map.evaluate(()=>matchMedia('(orientation:landscape) and (min-width:490px)').matches?4:3);
  for (let i=1;i<points.length;i++) {
    const prev=points[i-1],here=points[i];
    if (i%cols===0) {
      expect(here.y).toBeGreaterThan(prev.y);
      expect(Math.abs(here.x-prev.x)).toBeLessThan(1);
    } else {
      expect((here.x-prev.x)*(Math.floor(i/cols)%2?-1:1)).toBeGreaterThan(0);
    }
  }
}

for (const [from,to] of [['volcano','abyss'],['city','desert']] as const) {
  test('v9.5 とびら直前まで伏せる '+from+' → '+to,async({page,browserName})=>{
    const svg=useFallback(browserName);
    const paid=completeSugoroku(completeBoard(startJourney(before(from),'ao',draw)),draw);
    const errors=await boot(page,{...paid,reducedFx:svg,sugorokuReward:undefined},svg);
    const map=await openMap(page);
    await fog(map,stops.slice(0,stops.indexOf(to)));
    await expect(map.locator('[data-map-depart],[data-map-replay]')).toHaveCount(0);
    await map.locator('[data-map-resume]').tap();
    const panel=await teaser(page,from,to,svg);
    await panel.locator('[data-gate-next]').tap();
    await expect(screen(page,'sugoroku')).toHaveAttribute('data-world',to);
    const after=(await stored(page))!;
    expect(after.sugoroku?.journeyRide).toMatchObject({mode:'frontier',worldId:to,serial:stops.indexOf(to)+1});
    expect(after.journeyV1?.pendingGate).toBeUndefined();
    expect(progression(after)).toEqual(progression(paid));
    expect(errors).toEqual([]);
  });
}

test('v9.5 最初は雲十個。未開通の音声もなし。従来の全四十駅は練習だけ',async({page,browserName})=>{
  const svg=useFallback(browserName);
  const save:Save={...empty('ao'),voice:true,sound:true,progressSettings:{preset:'auto',perTheme:{},route:39}};
  const clips:string[]=[];
  page.on('request',request=>{ if (request.url().includes('/voices/')) clips.push(request.url()); });
  const errors=await boot(page,save,svg);
  const map=await openMap(page);
  await fog(map,['ocean']);
  await snap(page,'clouds');
  await expect(map.locator('[data-journey-stamp],[data-map-replay]')).toHaveCount(0);
  await map.locator('[data-map-cloud]').first().tap();
  await expect(tile(map,'ocean')).toHaveAttribute('aria-pressed','true');
  const {voiceIds}=await import('../src/audio/voice');
  for (const id of stops.slice(1)) {
    const names=voiceIds('つぎは、'+worlds[id].name+'だ！');
    expect(names).toBeDefined();
    for (const clip of names!) expect(clips.some(u=>u.endsWith('/'+clip+'.mp3'))).toBe(false);
  }
  await map.locator('[data-station-practice]').tap();
  const practice=screen(page,'map');
  await expect(practice).toHaveAttribute('data-route-limit','39');
  for (const i of [0,1,2,3]) {
    await practice.locator('.route-tabs .tap').nth(i).tap();
    await expect(practice.locator('[data-station-index="'+i*10+'"]')).toBeVisible();
    expect(await practice.locator('[data-station-index]').evaluateAll(nodes=>nodes.map(node=>Number(node.getAttribute('data-station-index')))))
      .toEqual(Array.from({length:10},(_,j)=>i*10+j));
  }
  await toHome(page);
  await page.locator('.map-link').tap();
  await expect(practice).toBeVisible();
  await practice.locator('[data-station-index="39"]').tap();
  await expect(page.locator('.battle-barriers i')).toHaveCount(5);
  const after=(await stored(page))!;
  expect(after.sugoroku).toBeUndefined();
  expect(after.journeyV1).toEqual(save.journeyV1);
  expect(errors).toEqual([]);
});

test('v9.5 開いたとびらは見直しのみ。深海の再乗車は通常報酬一回、スタンプも前線も不変',async({page,browserName})=>{
  const svg=useFallback(browserName), prior=before('toy');
  const errors=await boot(page,{...prior,reducedFx:svg},svg);
  const map=await openMap(page);
  await fog(map,stops.slice(0,5));
  await expect(map.locator('[data-journey-stamp]')).toHaveCount(4);
  await expect(tile(map,'toy')).toHaveAttribute('data-map-status','frontier');
  const abyss=tile(map,'abyss');
  await genuineTarget(abyss);
  await abyss.tap();
  await expect(abyss).toHaveAttribute('data-map-status','cleared');
  await snap(page,'replay');
  const baseline=await stored(page);
  await map.locator('[data-map-replay]').tap();
  const panel=await teaser(page,'abyss','toy',svg);
  await expect(panel).toHaveAttribute('data-gate-replay','true');
  await panel.locator('[data-gate-next]').tap();
  await expect(map).toBeVisible();
  expect(await stored(page)).toEqual(baseline);
  await abyss.tap();
  await map.locator('[data-map-depart]').tap();
  const field=screen(page,'sugoroku');
  await expect(field).toHaveAttribute('data-world','abyss');
  await toHome(page);
  await openMap(page);
  await tile(map,'toy').tap();
  await expect(map.locator('[data-map-depart],[data-map-replay]')).toHaveCount(0);
  await map.locator('[data-map-resume]').tap();
  await expect(field).toHaveAttribute('data-world','abyss');
  const started=(await stored(page))!;
  expect(started.sugoroku?.journeyRide).toMatchObject({worldId:'abyss',mode:'revisit',serial:5,owner:'ao'});
  // Advance the exact ticket selected above using the real reducer, then
  // reload at the goal. Neither the reward callback nor the gate is stubbed.
  await page.evaluate(({key,finished})=>localStorage.setItem(key,JSON.stringify(finished)),
    {key:pilotSaveKey('ao'),finished:completeBoard(started)});
  await reload(page);
  const pilot=await claim(await launchBoard(page));
  await gpu(page,svg);
  await leaveBattle(pilot);
  await expect(gate(page)).toHaveCount(0);
  await screen(page,'finish').getByRole('button',{name:'きち',exact:true}).tap();
  await expect(home(page).locator('[data-journey=frontier]')).toHaveAttribute('data-world','toy');
  const result=(await stored(page))!;
  expect(result).toMatchObject({plays:5,stamps:5,distance:5,journeyV1:{daySeals:prior.journeyV1!.daySeals,lastSettledSerial:5}});
  expect(progression(result).patrols).toBe(progression(prior).patrols+1);
  expect(result.journeyV1?.pendingGate).toBeUndefined();
  expect(result.sugorokuReward).toBeUndefined();
  expect(errors).toEqual([]);
});

// A v9.4.2 ticket was pinned to City after Volcano. It legitimately lacks
// journeyV1.ticket. The new route must not reinterpret the ordinal as Deep Sea.
function oldCity():Save {
  const initial=before('abyss');
  return {...initial,
    journeyV1:{v:1,owner:'ao',routeVersion:1,serial:4,lastSettledSerial:3,daySeals:['ocean','dino','volcano']},
    sugoroku:{...makeSugorokuRun(initial,draw),theme:0,board:newEventBoard(),learningVersion:1,
      journeyRide:{v:1,owner:'ao',routeVersion:1,serial:4,worldId:'city',mode:'frontier',eventVersion:1}}};
}
test('v9.5 旧市街乗車 → 精算後に再読込 → 旧雪ゲートの再開 → 既得印を残し深海へ',async({page,browserName})=>{
  const svg=useFallback(browserName), old=completeBoard(oldCity());
  const errors=await boot(page,{...old,reducedFx:svg},svg);
  const field=await launchBoard(page);
  await expect(field).toHaveAttribute('data-world','city');
  const pilot=await claim(field);
  await expect(pilot.locator('canvas.pilot-3d')).toHaveAttribute('data-arena','city');
  await gpu(page,svg);
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  await receipt(page);
  const paid=(await stored(page))!;
  expect(paid).toMatchObject({plays:4,distance:4,stamps:4,
    sugorokuReward:{phase:'capsule',journeyRide:{routeVersion:1,worldId:'city',serial:4}},
    journeyV1:{routeVersion:1,pendingGate:{from:'city',to:'snow',serial:4}}});
  await reload(page);
  const map=await openMap(page);
  await fog(map,['ocean','dino','volcano','city']);
  await map.locator('[data-map-resume]').tap();
  await (await receipt(page)).locator('.gacha-next').tap();
  await expect(gate(page)).toHaveAttribute('data-gate-to','snow');
  await reload(page);
  await home(page).locator('.patrol').tap();
  const panel=await teaser(page,'city','snow',svg);
  await panel.locator('[data-gate-home]').tap();
  await expect(home(page).locator('[data-journey=frontier]')).toHaveAttribute('data-world','abyss');
  const migrated=(await stored(page))!;
  expect(migrated.journeyV1).toMatchObject({routeVersion:3,lastSettledSerial:4,historicalSeals:['city'],daySeals:['ocean','dino','volcano']});
  expect(migrated.journeyV1?.pendingGate).toBeUndefined();
  expect(migrated.sugorokuReward).toBeUndefined();
  expect(progression(migrated)).toEqual(progression(paid));
  await openMap(page);
  await fog(map,['ocean','dino','volcano','abyss','city']);
  await tile(map,'city').tap();
  await expect(tile(map,'city').locator('[data-journey-stamp]')).toBeVisible();
  await expect(map.locator('[data-map-replay]')).toHaveCount(0);
  await tile(map,'abyss').tap();
  await map.locator('[data-map-depart]').tap();
  await expect(field).toHaveAttribute('data-world','abyss');
  expect((await run(page)).journeyRide).toMatchObject({routeVersion:3,owner:'ao',serial:5,mode:'frontier'});
  expect(errors).toEqual([]);
});

test('v9.5 保護者：未開通の砂漠を無記録で見学。双子の一回・固定・自動、保存失敗も独立',async({page,browserName})=>{
  const svg=useFallback(browserName);
  const errors=await boot(page,{...before('toy'),reducedFx:svg},svg,before('dino','riku'));
  const settings=await parent(page), panel=settings.locator('[data-parent-journey]');
  const world=panel.locator('[data-journey-world]'), mode=panel.locator('[data-journey-mode]');
  await expect(panel).toBeVisible();
  await expect(mode).toHaveValue('auto');
  expect(await world.locator('option').evaluateAll(options=>options.map(o=>o.getAttribute('value')))).toEqual(stops.slice(0,5));
  const writes=await page.evaluateHandle(()=>{
    const set=Storage.prototype.setItem, remove=Storage.prototype.removeItem, clear=Storage.prototype.clear;
    const raw=JSON.stringify(localStorage);
    let count=0;
    Storage.prototype.setItem=function(k,v){ if(this===localStorage)count++; return set.call(this,k,v); };
    Storage.prototype.removeItem=function(k){ if(this===localStorage)count++; return remove.call(this,k); };
    Storage.prototype.clear=function(){ if(this===localStorage)count++; return clear.call(this); };
    return ()=>{
      Object.assign(Storage.prototype,{setItem:set,removeItem:remove,clear});
      return {count,unchanged:JSON.stringify(localStorage)===raw};
    };
  });
  await panel.locator('[data-preview-world]').selectOption('desert');
  await panel.locator('[data-journey-preview]').tap();
  const viewer=panel.locator('[data-world-preview=desert]');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('[data-rail-stage='+(svg?'fallback':'"3d"')+']')).toBeVisible({timeout:25000});
  await expect(viewer.locator('.sg-die,.sg-goal,[data-screen=pilot],[data-screen=sugoroku]')).toHaveCount(0);
  await gpu(page,svg);
  const views=viewer.locator('[role=group] button');
  await expect(views).toHaveCount(5);
  for (const i of [1,2,3,4]) {
    await views.nth(i).tap();
    await expect(views.nth(i)).toHaveAttribute('aria-pressed','true');
    if (i===2) await snap(page,'preview');
  }
  await expect(viewer.locator('[data-rail-at]')).toHaveAttribute('data-rail-at','38.000');
  await viewer.locator('[data-close-preview]').tap();
  await expect(viewer).toHaveCount(0);
  expect(await writes.evaluate(stop=>stop())).toEqual({count:0,unchanged:true});

  await world.selectOption('abyss');
  await mode.selectOption('once');
  const ao={kind:'once',worldId:'abyss'};
  expect((await stored(page))?.journeyV1?.override).toEqual(ao);
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot','riku');
  await expect(mode).toHaveValue('auto');
  await expect(world.locator('option')).toHaveCount(2);
  await world.selectOption('ocean');
  await mode.selectOption('fixed');
  const rk={kind:'fixed',worldId:'ocean'};
  expect((await stored(page,'riku'))?.journeyV1?.override).toEqual(rk);
  expect((await stored(page))?.journeyV1?.override).toEqual(ao);
  await toHome(page);
  const map=await openMap(page);
  await tile(map,'toy').tap();
  await expect(map.locator('button[data-map-depart],[data-map-depart] input')).toBeDisabled();
  await toHome(page);
  const undo=await page.evaluateHandle(key=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===key) throw new DOMException('quota','QuotaExceededError');
      set.call(this,k,v);
    };
    return ()=>{ Storage.prototype.setItem=set; };
  },pilotSaveKey('ao'));
  await home(page).locator('.patrol').tap();
  await expect(page.locator('.pilot-save-notice')).toBeVisible();
  expect((await stored(page))?.journeyV1?.override).toEqual(ao);
  expect((await stored(page))?.sugoroku).toBeUndefined();
  await undo.evaluate(restore=>restore());
  await launchBoard(page);
  const aboard=(await stored(page))!;
  expect(aboard.sugoroku?.journeyRide).toMatchObject({worldId:'abyss',mode:'revisit',source:'once',owner:'ao'});
  expect(aboard.journeyV1?.override).toBeUndefined();
  await toHome(page);
  await choosePilot(page,'riku');
  const otherMap=await openMap(page);
  await fog(otherMap,['ocean','dino']);
  await toHome(page);
  await launchBoard(page);
  const fixed=(await stored(page,'riku'))!;
  expect(fixed.sugoroku?.journeyRide).toMatchObject({worldId:'ocean',mode:'revisit',source:'fixed',owner:'riku'});
  expect(fixed.journeyV1?.override).toEqual(rk);
  await toHome(page);
  await parent(page);
  await panel.locator('[data-journey-auto]').tap();
  await expect(mode).toHaveValue('auto');
  const reset=(await stored(page,'riku'))!;
  expect(reset.journeyV1?.override).toBeUndefined();
  expect(reset.sugoroku?.journeyRide).toEqual(fixed.sugoroku?.journeyRide);
  expect((await stored(page))?.sugoroku?.journeyRide).toEqual(aboard.sugoroku?.journeyRide);
  expect(errors).toEqual([]);
});
