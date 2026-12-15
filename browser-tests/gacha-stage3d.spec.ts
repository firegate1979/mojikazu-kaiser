import { test, expect, type Page } from '@playwright/test';
import { newSave, type Save } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { partCatalog, loadoutKey } from '../src/game/parts';
import { openGacha } from './gacha-flow';

const panel = (page:Page)=>page.locator('[data-screen="capsule"]');
const canvas = 'canvas[data-shared-webgl]';

function rewardSave(reducedFx:boolean):Save {
  const s={...newSave(),stamps:1,plays:1,todayRuns:1,sound:false,reducedFx};
  const head=partCatalog.find(p=>p.key==='head:2')!, shield=partCatalog.find(p=>p.key==='shield:2')!;
  return {...s, owned:[...s.owned, head.key, shield.key], stars:{...s.stars,[head.key]:1,[shield.key]:4},
    sugorokuReward:{v:1,theme:1,atDistance:0,tripDistance:0,phase:'capsule',capsuleIndex:0,
      fullMovie:false,ownedBefore:s.owned,card:null,
      drops:[{...head,kind:'standard',stars:1,isNew:true,upgraded:false}, {...shield,kind:'legend',rarity:'rainbow',stars:4,isNew:true,upgraded:false}]}};
}

async function enter(page:Page, options:{deny?:boolean;reduced?:boolean}={}) {
  const initial=rewardSave(options.reduced??true);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({key,initial,deny})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(initial));
    const fn=HTMLCanvasElement.prototype.getContext;
    const seen = new Set<unknown>();
    const tracked=window as unknown as { gachaGetContexts:()=>number };
    tracked.gachaGetContexts=()=>seen.size;
    HTMLCanvasElement.prototype.getContext=function(type:string,...args:unknown[]){
      if(deny && type==='webgl2') return null;
      const ret=Reflect.apply(fn,this,[type,...args]);
      if(type==='webgl2' && ret) seen.add(ret);
      return ret;
    } as typeof fn;
  },{key:saveKey, initial,deny:options.deny});
  async function fromTitle() {
    await page.getByRole('button',{name:/はっしん！/}).press('Enter');
    const home=page.locator('.home-screen canvas.home-3d');
    await expect(home).toHaveAttribute('data-renderer',/^(webgl|bloom|cpu)$/,{timeout:22000});
    const actual=(await home.getAttribute('data-renderer'))!=='cpu';
    const object=actual ? await home.elementHandle() : null;
    await page.getByRole('button',{name:/しゅつどう！/}).press('Enter');
    await expect(panel(page)).toBeVisible();
    return {actual,object};
  }
  await page.goto('/');
  const {actual,object}=await fromTitle();
  return {initial,actual,object,fromTitle,errors};
}

async function read(page:Page) {
  return page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as Save,saveKey);
}

test('2個とも既に獲得済み。一度回したあと同じ描画面で開封・実パーツ装着',async({page})=>{
  const {initial, actual, object, errors}=await enter(page);
  const screen=panel(page);
  await expect(screen).toHaveAttribute('data-index','0');
  await expect(screen).toHaveAttribute('data-total','2');
  await expect(screen).toHaveAttribute('data-phase','ready');
  await expect(screen.locator('.capsule-knock')).toBeInViewport({ratio:.96});
  const checkIdentity=async()=>{
    if(!actual) return;
    await expect(screen.locator('canvas.gacha-canvas')).toHaveAttribute('data-renderer','webgl');
    await expect(page.locator(canvas)).toHaveCount(1);
    expect(await page.evaluate(el=>el===document.querySelector('canvas[data-shared-webgl]'),object)).toBe(true);
    expect(await page.evaluate(()=> (window as unknown as {gachaGetContexts:()=>number}).gachaGetContexts())).toBe(1);
  };
  await checkIdentity();
  await openGacha(page);
  const next=screen.locator('.capsule-actions .gold:not(.capsule-knock)');
  await expect(next).toBeInViewport({ratio:.96});
  await expect(screen.getByText('そうび！')).toBeInViewport({ratio:.96});
  expect(await read(page)).toMatchObject({stamps:initial.stamps,plays:initial.plays,owned:initial.owned,stars:initial.stars,robot:initial.robot});
  await screen.getByText('そうび！').click();
  await expect.poll(async()=>(await read(page)).robot.head).toBe(2);
  await expect(screen).toHaveAttribute('data-phase','equipped');
  if(actual) await expect(screen.locator('canvas.gacha-canvas')).toHaveAttribute('data-loadout',loadoutKey({...initial.robot,head:2}));
  // A double event must advance by one, not consume the remaining drop.
  await next.evaluate(el=>{const node=el.querySelector('input')??el as HTMLElement;node.click();node.click();});
  await expect(screen).toHaveAttribute('data-index','1');
  await expect(screen).toHaveAttribute('data-phase',/^(dispense|unopened|opening|reveal)$/);
  expect((await read(page)).sugorokuReward?.capsuleIndex).toBe(1);
  await checkIdentity();
  await openGacha(page);
  await expect(screen).toContainText('にじ');
  await next.click();
  await expect(page.locator('[data-screen="finish"]')).toBeVisible();
  const saved=await read(page);
  expect(saved).toMatchObject({stamps:initial.stamps,plays:initial.plays,owned:initial.owned,stars:initial.stars,robot:{...initial.robot,head:2}});
  expect(saved.sugorokuReward).toBeUndefined();
  expect(errors).toEqual([]);
});

test('描画拒否でも2Dで同じ手順、2個目で読み直しても再抽選しない',async({page},info)=>{
  test.skip(!/^(chromium|webkit)-(390x844|844x320)$/.test(info.project.name),'代表的な縦横サイズ');
  const {initial,fromTitle,errors}=await enter(page,{deny:true});
  const screen=panel(page);
  await expect(screen).toHaveAttribute('data-mode','fallback');
  await expect(screen.locator(canvas)).toHaveCount(0);
  await expect(screen).toHaveAttribute('data-phase','ready');
  await screen.locator('.capsule-knock').click();
  await expect(screen).toHaveAttribute('data-phase','unopened');
  // Interrupt after the crank but before opening. Reloading must not redraw.
  await page.reload();
  await fromTitle();
  await expect(screen).toHaveAttribute('data-index','0');
  await openGacha(page);
  expect((await read(page)).sugorokuReward?.drops.map(d=>d.key)).toEqual(initial.sugorokuReward!.drops.map(d=>d.key));
  expect(await read(page)).toMatchObject({owned:initial.owned,stars:initial.stars,stamps:1,plays:1});
  await screen.locator('.capsule-actions .gold:not(.capsule-knock)').click();
  await expect(screen).toHaveAttribute('data-index','1');
  await page.reload();
  await fromTitle();
  await expect(screen).toHaveAttribute('data-index','1');
  await expect(screen).toHaveAttribute('data-phase',/^(dispense|unopened|opening|reveal)$/);
  await openGacha(page);
  await expect(screen).toContainText('にじ');
  expect(await read(page)).toMatchObject({owned:initial.owned,stars:initial.stars,stamps:1,plays:1,robot:initial.robot});
  await screen.locator('.capsule-actions .gold:not(.capsule-knock)').click();
  await expect(page.locator('[data-screen="finish"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('実ハンドルを離しても途中角度を保持し、逆向きや角度境界で減らない',async({page},info)=>{
  test.skip(!/^(chromium|webkit)-(390x844|844x320)$/.test(info.project.name),'代表的な縦横サイズ');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {actual,errors}=await enter(page,{reduced:false});
  test.skip(!actual,'この構成でWebGL2が起動しなかった');
  const screen=panel(page);
  await expect(screen).toHaveAttribute('data-phase','ready');
  const knob=screen.locator('.gacha-handle');
  await expect(knob).toBeVisible();
  const box=(await knob.boundingBox())!;
  const x=box.x+box.width/2,y=box.y+box.height/2,r=Math.min(box.width,box.height)*.39;
  const put=(deg:number)=>page.mouse.move(x+Math.cos(deg*Math.PI/180)*r,y+Math.sin(deg*Math.PI/180)*r);
  const angle=async()=>Number(await screen.getAttribute('data-rotation'));
  await put(150); await page.mouse.down();
  for(const deg of [170,190,220,250,280]) await put(deg);
  await page.mouse.up();
  const first=await angle();
  expect(first).toBeGreaterThan(1);
  expect(first).toBeLessThan(4.5);
  await expect(screen).toHaveAttribute('data-phase','ready');
  await put(150); await page.mouse.down(); await put(120); await page.mouse.up();
  expect(await angle()).toBeGreaterThanOrEqual(first-.03);
  await put(-80); await page.mouse.down();
  for(let d=-55;d<=180;d+=25) await put(d);
  await page.mouse.up();
  await expect(screen).toHaveAttribute('data-phase',/^(dispense|unopened|opening|reveal)$/,{timeout:12000});
  await openGacha(page);
  await expect(screen.getByText('そうび！')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('コンテキスト消失時も開封した部品と順番を保持する',async({page},info)=>{
  test.skip(!/^chromium-390x844$/.test(info.project.name),'WebGL消失の代表構成');
  const {actual,initial,errors}=await enter(page);
  test.skip(!actual,'この構成でWebGL2が起動しなかった');
  const screen=panel(page);
  await openGacha(page);
  const title=await screen.locator('.capsule-result h2').textContent();
  await screen.locator('canvas.gacha-canvas').dispatchEvent('webglcontextlost');
  await expect(screen).toHaveAttribute('data-mode','fallback');
  await expect(screen.locator(canvas)).toHaveCount(0);
  await expect(screen.locator('.capsule-result h2')).toHaveText(title!);
  expect(await read(page)).toMatchObject({owned:initial.owned,stars:initial.stars,stamps:initial.stamps});
  await screen.locator('.capsule-actions .gold:not(.capsule-knock)').click();
  await expect(screen).toHaveAttribute('data-index','1');
  await openGacha(page);
  await expect(screen).toContainText('にじ');
  expect(errors).toEqual([]);
});

test('確定済み5個は一周だけで同じ順番に出る',async({page},info)=>{
  test.skip(!/^chromium-390x844$/.test(info.project.name),'最大数の代表構成');
  const initial=rewardSave(true);
  const source=initial.sugorokuReward!;
  const first=source.drops[0], second=source.drops[1];
  const drops=[first,second,{...first,kind:'boss' as const},{...first,kind:'express' as const},{...second}];
  await page.addInitScript(({key,initial,source,drops})=>{
    localStorage.setItem(key, JSON.stringify({...initial,sugorokuReward:{...source,drops}}));
  },{key:saveKey,initial,source,drops});
  await page.goto('/');
  await page.getByRole('button',{name:/はっしん！/}).press('Enter');
  await page.getByRole('button',{name:/しゅつどう！/}).press('Enter');
  const screen=panel(page);
  await expect(screen).toHaveAttribute('data-total','5');
  for(let i=0;i<5;i++) {
    await expect(screen).toHaveAttribute('data-index',String(i));
    await expect(screen).toHaveAttribute('data-kind',drops[i].kind);
    if(i>0) await expect(screen).toHaveAttribute('data-phase',/^(dispense|unopened|opening|reveal)$/);
    await openGacha(page);
    await screen.locator('.capsule-actions .gold:not(.capsule-knock)').click();
  }
  await expect(page.locator('[data-screen="finish"]')).toBeVisible();
  expect(await read(page)).toMatchObject({owned:initial.owned,stars:initial.stars,stamps:1,plays:1,robot:initial.robot});
});
