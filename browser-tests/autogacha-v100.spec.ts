import { leaveWin, stage, winFight } from './direct-fight';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { newShareExercise, shareQuestionFor } from '../src/game/sharePractice';
import { shareClassification } from '../src/learning/share';
import { categories, loadoutKey, partKey, parts, robotLook, visualKey } from '../src/game/parts';
import { startJourney, type Save } from '../src/game/save';
import { readWanted } from '../src/game/wanted';
import { parentAnalyticsDayNumber, readParentAnalytics } from '../src/game/parentAnalyticsV1';
import { boot, claim, completeBoard, gate, gpu, receipt, reload, shared, shot } from './journey';
import { choosePilot, empty, enter, home, launchBoard, screen, seek, solveBoard, stored, tap } from './tier1';

// A live rotation, not a fresh mount: pairing, capsule ID and the shared GL
// renderer must all survive. WebKit deliberately exercises the CPU fallback.
const sizes = [[375,667],[667,375],[1024,768],[390,844],[844,390]] as const;
test.beforeEach(({}, info) => {
  test.skip(!['chromium-390x844','webkit-844x390'].includes(info.project.name),
    'Each engine covers all five sizes in the same session');
  test.setTimeout(180000);
});
async function matrix(root: Locator, name: string, selector: string, cpu: boolean, floor=48) {
  const page = root.page();
  const original = await root.elementHandle();
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h]) => innerWidth===w && innerHeight===h, [width,height]);
    const report = await root.evaluate(async (node, selector) => {
      await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      const items = [...node.querySelectorAll<HTMLElement>(selector)];
      const problems: string[] = [];
      let smallest = Infinity;
      for (const item of items) {
        const r = item.getBoundingClientRect();
        const good = r.left >= -1 && r.top >= -1 && r.right <= innerWidth+1 && r.bottom <= innerHeight+1;
        const hit = item.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        if (!good || !hit) problems.push([item.outerHTML.slice(0,110),r.x,r.y,r.width,r.height,hit].join(' '));
        smallest = Math.min(smallest,r.width,r.height);
      }
      if (document.documentElement.scrollWidth>innerWidth+1) problems.push('horizontal overflow');
      return {size:innerWidth+'x'+innerHeight,targets:items.length,smallest,problems};
    },selector);
    console.log('geometry100', JSON.stringify({engine:cpu?'webkit':'chromium',name,...report}));
    await shot(page,name+'-'+report.size,'v100');
    expect(report.targets).toBeGreaterThan(0);
    expect(report.problems).toEqual([]);
    expect(report.smallest).toBeGreaterThanOrEqual(floor-.2);
    expect(await root.evaluate((node,previous) => node===previous,original)).toBe(true);
    await expect(page.locator('.render-retry')).toHaveCount(0);
    await gpu(page,cpu);
  }
  await original?.dispose();
}

for (const level of [2,3] as const) test('v10.0 いすの絵カード Lv'+level+'：ペア・判定・別問・交代なし',async ({page,browserName}) => {
  const cpu = browserName==='webkit';
  const save = empty('ao');
  save.progressSettings = { preset:'auto', perTheme:{share:level} };
  save.shareExercise = newShareExercise(undefined,level,level,()=>.41);
  const errors = await boot(page,save,cpu);
  const other = await stored(page,'riku');
  await home(page).locator('.brain-link').tap();
  await tap(screen(page,'brain').locator('[data-share-launch]'));
  const round = page.locator('[data-share-mission]');
  const scaffold = page.locator('[data-answer-scaffold]');
  const cards = round.locator('[data-share-relationship]');
  const check = round.locator('[data-share-confirm]');
  const answer = (relation:string) => round.locator('[data-share-relationship="'+relation+'"]');
  const pair = async () => {
    await expect(scaffold).toHaveAttribute('data-phase','ready');
    const q = shareQuestionFor((await stored(page))!.shareExercise!);
    expect(q.level).toBe(level);
    const n = Math.min(q.passengers,q.seats);
    for (let i=0;i<n;i++) {
      await tap(round.locator('[data-share-passenger="'+i+'"]'));
      await tap(round.locator('[data-share-seat="'+i+'"]'));
    }
    await expect(round.locator('[data-share-link]')).toHaveCount(n);
    return q;
  };
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toBeDisabled();
  const first = await pair();
  await expect(check).toBeDisabled();
  const names = new Set<string>();
  for (const key of ['shortage','surplus','exact']) {
    const button = answer(key);
    await expect(button).toHaveAccessibleName(/\S/);
    names.add((await button.getAttribute('aria-label'))!);
    await expect(button.locator('[data-share-scene="'+key+'"]')).toBeVisible();
    expect(await button.innerText()).not.toMatch(/ぴったり|すくない|おおい|たりない|あまる|おなじ/);
  }
  expect(names.size).toBe(3);
  await matrix(round,'seats'+level,'[data-share-passenger],[data-share-seat],[data-share-relationship],[data-share-confirm]',cpu);
  let q = first;
  if (level===3) {
    await tap(answer(shareClassification(q)==='exact'?'shortage':'exact'));
    await tap(check);
    await expect.poll(async () => (await stored(page))?.shareExercise?.progress?.wrong).toBe(1);
    await expect(scaffold).toHaveAttribute('data-revision','1');
    q = await pair();
    expect(q.id).not.toBe(first.id);
  }
  await tap(answer(shareClassification(q)));
  await tap(check);
  await expect.poll(async () => (await stored(page))?.shareProgress?.[level]).toMatchObject({
    completed:1,independent:Number(level===2),supported:Number(level===3),
  });
  expect((await stored(page))?.sugorokuReward).toBeUndefined();
  expect(await stored(page,'riku')).toEqual(other);
  expect(errors).toEqual([]);
});

function dressed() {
  const ao = empty('ao');
  for (const slot of categories) {
    const n = parts[slot].length-1;
    const key = partKey(slot,n);
    ao.robot[slot] = n;
    ao.owned.push(key);
    ao.stars[key] = slot==='nose'?2:4;
  }
  return ao;
}

async function look(page: Page, save: Save, cpu: boolean, scene: string) {
  if (cpu && (scene==='home'||scene==='restored')) {
    await expect(home(page).locator('canvas.home-3d')).toHaveAttribute('data-renderer','cpu',{timeout:30000});
  }
  await expect(page.locator('.render-retry')).toHaveCount(0);
  await gpu(page,cpu);
  if (!cpu) {
    const surface = page.locator(shared);
    await expect(surface).toHaveAttribute('data-loadout',loadoutKey(save.robot));
    await expect(surface).toHaveAttribute('data-visual-key',visualKey(robotLook(save)));
    await expect(surface).toBeInViewport({ratio:.95});
  }
  await shot(page,scene,'v100');
}

function prize(save: Save) {
  const r = save.sugorokuReward;
  expect(r).toMatchObject({phase:'capsule',capsuleIndex:0});
  expect(r?.drops).toHaveLength(1);
  const item = r!.drops[0];
  expect(save.autoGachaV100).toMatchObject({owner:'ao',count:1,lastId:r!.autoId,lastKey:item.key});
  expect(save.owned.filter(key => key===item.key)).toHaveLength(1);
  expect(save.stars[item.key]).toBe(item.stars);
  expect(save.plays).toBe(1);
  return item;
}

test('v10.0 最後の問題→合体→ダイレクト格闘→自動ガチャ→装備→再起動→開門',async ({page,browserName}) => {
  test.setTimeout(320000);
  const cpu = browserName==='webkit';
  const start = startJourney({...dressed(),wanted:readWanted({hp:12})},'ao',()=>.583);
  const errors = await boot(page,{...start,sugoroku:seek(start.sugoroku!,'final-charge')},cpu);
  const sibling = await stored(page,'riku');
  await look(page,start,cpu,'home');
  const field = await launchBoard(page);
  await expect(field.locator('.energy-panel[data-energy-phase=ready], [data-answer-scaffold][data-phase=ready]')).toBeVisible();
  await look(page,start,cpu,'study');
  await solveBoard(field,browserName,async () => {throw Error('unexpected final question');});
  await expect(field).toHaveAttribute('data-phase','complete');
  await look(page,start,cpu,'rail');
  const pilot = await claim(field); // two goal events; theater skipped through its real control
  await pilot.locator('[data-assist=together]').tap();
  await expect(pilot).toHaveAttribute('data-limit','60');
  await expect(stage(pilot)).toBeVisible();
  await look(page,start,cpu,'battle');
  await matrix(pilot,'fight','[data-assist], .pilot-top .tap',cpu,44);
  await winFight(pilot);
  await leaveWin(pilot);
  // The 🌟 offer waits for a choice; then no press to turn the machine, or open the capsule.
  const tray = await receipt(page);
  const save = (await stored(page))!;
  const item = prize(save);
  const analytics = readParentAnalytics(save.parentAnalyticsV1,'ao')!;
  const day = analytics.days[parentAnalyticsDayNumber(save.day)!];
  expect(day.board).toBe(1);
  expect(day.mission).toBe(0);
  // The foundation gate stores practice in its own ledger.
  expect(Object.values(day.counts).reduce((total,count)=>total+count,0)).toBe(0);
  expect(save.foundationV1).toBeDefined();
  expect(analytics.milestones.filter(m=>m.kind==='world' && m.worldId==='ocean')).toHaveLength(1);
  expect(save.wanted).toMatchObject({defeated:true,hp:0});
  await expect(tray).toHaveAttribute('data-item',item.key);
  await expect(tray).toHaveAttribute('data-tier',item.rarity);
  await expect(tray).toHaveAttribute('data-mode',cpu?'fallback':'3d');
  if (!cpu) await expect(tray.locator(shared)).toHaveAttribute('data-gacha-item',item.key);
  await matrix(tray,'prize','.gacha-fit,.gacha-next',cpu);
  await reload(page);
  await choosePilot(page,'riku');
  expect((await stored(page,'riku'))?.autoGachaV100).toBeUndefined();
  await expect(home(page).locator('[data-journey=reward]')).toHaveCount(0);
  await choosePilot(page,'ao');
  await home(page).locator('.patrol').tap();
  await receipt(page);
  expect(prize((await stored(page))!)).toEqual(item);
  await tray.locator('.gacha-fit').tap();
  await expect(tray).toHaveAttribute('data-phase','equipped');
  const fitted = (await stored(page))!;
  expect(fitted.robot[item.category]).toBe(item.index);
  await look(page,fitted,cpu,'equipped');
  await reload(page);
  await look(page,fitted,cpu,'restored');
  await home(page).locator('.patrol').tap();
  await receipt(page);
  expect(prize((await stored(page))!)).toEqual(item);
  await tray.locator('.gacha-next').evaluate(el=>{
    const go = el.querySelector('input')??el as HTMLElement;
    go.click(); go.click();
  });
  await gate(page).locator('[data-gate-home]').tap();
  await expect(home(page)).toBeVisible();
  const after = (await stored(page))!;
  expect(after.robot).toEqual(fitted.robot);
  expect(after.autoGachaV100).toEqual(save.autoGachaV100);
  expect(after.journeyV1?.pendingGate).toBeUndefined();
  expect(after.sugorokuReward).toBeUndefined();
  expect(after.journeyV1?.daySeals).toEqual(['ocean']);
  const afterAnalytics = readParentAnalytics(after.parentAnalyticsV1,'ao')!;
  expect(afterAnalytics.days).toEqual(analytics.days);
  expect(afterAnalytics.lifetime).toEqual(analytics.lifetime);
  expect(afterAnalytics.milestones.filter(m=>m.kind==='gate' && m.worldId==='ocean')).toHaveLength(1);
  expect((await stored(page,'riku'))?.parentAnalyticsV1).toEqual(sibling?.parentAnalyticsV1);
  expect((await stored(page,'riku'))?.owned).toEqual(sibling?.owned);
  expect(errors).toEqual([]);
});

test('v10.0 今日の上限・戦闘スキップ・回転中の再読込・戻る・古いタブで再精算しない',async ({page,browserName}) => {
  test.setTimeout(300000);
  const cpu = browserName==='webkit';
  const initial = completeBoard(startJourney({...empty('ao'),limit:3,stamps:2,todayRuns:2,reducedFx:false},'ao',()=>.583));
  const errors = await boot(page,initial,cpu);
  const pilot = await claim(await launchBoard(page));
  await expect(pilot).toBeVisible();
  // Interrupt the real, short-lived turning phase. No clock or save mutation.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const tray = document.querySelector<HTMLElement>('[data-screen=capsule][data-phase=turning]');
      if (!tray?.dataset.item) return;
      observer.disconnect();
      sessionStorage.setItem('test-interrupted',tray.dataset.item);
      location.reload();
    });
    observer.observe(document.body,{childList:true,attributes:true,subtree:true,attributeFilter:['data-phase']});
  });
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  await enter(page);
  const interrupted = (await stored(page))!;
  expect(interrupted.stamps).toBe(3);
  const item = prize(interrupted);
  expect(await page.evaluate(()=>sessionStorage.getItem('test-interrupted'))).toBe(item.key);
  await home(page).locator('.patrol').tap();
  const tray = await receipt(page);
  await page.locator('.topbar .back').tap();
  await expect(home(page)).toBeVisible();
  expect(prize((await stored(page))!)).toEqual(item);
  await home(page).locator('.patrol').tap();
  await receipt(page);
  expect(prize((await stored(page))!)).toEqual(item);

  // The old tab still offers Next. Another tab acknowledges this very receipt.
  // A late touch must not undo the acknowledgement, equipment or a later gate.
  const other = await page.context().newPage();
  const secondErrors = await boot(other,empty('ao'),cpu);
  await home(other).locator('.patrol').tap();
  const live = await receipt(other);
  await live.locator('.gacha-fit').tap();
  await expect(live).toHaveAttribute('data-phase','equipped');
  await live.locator('.gacha-next').tap();
  await gate(other).locator('[data-gate-home]').tap();
  await expect(home(other)).toBeVisible();
  const closed = (await stored(other))!;
  expect(closed.sugorokuReward).toBeUndefined();
  expect(closed.journeyV1?.pendingGate).toBeUndefined();
  expect(closed.autoGachaV100).toEqual(interrupted.autoGachaV100);
  expect(closed.robot[item.category]).toEqual(item.index);
  await page.bringToFront();
  if (await tray.isVisible()) await tray.locator('.gacha-next').tap();
  expect(await stored(page)).toEqual(closed);
  await reload(page);
  expect((await stored(page))?.sugorokuReward).toBeUndefined();
  await expect(home(page).locator('[data-journey=reward]')).toHaveCount(0);
  expect([...errors,...secondErrors]).toEqual([]);
  await other.close();
});

test('v10.0 車両の先頭と塗装・光沢を実際の走行待ちで引き継ぐ',async ({page,browserName}) => {
  const cpu = browserName==='webkit';
  const start = startJourney(dressed(),'ao',()=>.583);
  const errors = await boot(page,start,cpu);
  const field = await launchBoard(page);
  await solveBoard(field,browserName,async () => {throw Error('unexpected departure question');});
  await expect(field).toHaveAttribute('data-phase','idle');
  if (!cpu) await expect(field.locator(shared)).toHaveAttribute('data-rail-vehicle','train');
  await look(page,start,cpu,'train');
  await matrix(field,'train','.sg-die',cpu);
  expect(errors).toEqual([]);
});

test('v10.0 格納庫：全カテゴリに届き、列車パーツを直接交換できる',async ({page,browserName}) => {
  const cpu = browserName==='webkit';
  const save = dressed();
  const errors = await boot(page,save,cpu);
  await matrix(home(page),'controls','.patrol,.menu-grid .tap',cpu,44);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const hangar = screen(page,'hangar');
  await expect(hangar.locator('[data-category-tab]')).toHaveCount(categories.length+1);
  await expect(hangar.locator('[data-voucher],[data-tune],[data-workshop]')).toHaveCount(0);
  await expect(hangar).not.toContainText(/こうぼう|ガチャけん/);
  await hangar.locator('[data-category-tab=nose]').tap();
  await matrix(hangar,'hangar','[data-category-tab], [data-category=nose] .tap:first-child',cpu,44);
  const options = hangar.locator('[data-category=nose] .tap');
  await options.first().tap();
  await expect.poll(async () => (await stored(page))?.robot.nose).toBe(0);
  await look(page,(await stored(page))!,cpu,'nose-normal');
  await options.last().tap();
  await expect.poll(async () => (await stored(page))?.robot.nose).toBe(save.robot.nose);
  await look(page,save,cpu,'nose-rocket');
  expect(errors).toEqual([]);
});
