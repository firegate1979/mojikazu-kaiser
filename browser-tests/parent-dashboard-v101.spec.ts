import { enterGateDigits } from './controls';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  analyticsCellKey, readParentAnalytics, recordParentAnalyticsCompletion, recordParentAnalyticsObservation,
} from '../src/game/parentAnalyticsV1';
import { activePilotKey, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import type { Save } from '../src/game/save';
import { worldOrder } from '../src/game/worlds';
import { newFoundation } from '../src/learning/foundation';
import { reload, shot } from './journey';
import { choosePilot, empty, home, prepare, screen, stored, toHome } from './tier1';

// One live rotation per engine, not five fresh mounts that could lose a
// selected child, an open dialog, or the 14-day view between orientations.
const sizes = [[375,667],[390,844],[667,375],[844,390],[1024,768]] as const;
test.use({ timezoneId:'Asia/Tokyo' });
test.beforeEach(({}, info) => {
  test.skip(!['chromium-390x844','webkit-844x390'].includes(info.project.name),
    'Both engines rotate the live dashboard through all five sizes');
  test.setTimeout(180000);
});

const pilotBytes = (page:Page) => page.evaluate(([ao,riku,active]) => [
  localStorage.getItem(ao), localStorage.getItem(riku), localStorage.getItem(active),
], [pilotSaveKey('ao'),pilotSaveKey('riku'),activePilotKey]);
const dashboard = (page:Page) => screen(page,'settings');
const cell = (panel:Locator, level:number) => panel.locator('[data-parent-cell=compose][data-level="'+level+'"]');
const date = (d:number) => '2026-12-'+d;

async function dashboardShot(target:Locator,name:string) {
  if (!process.env.MK_SHOTS || test.info().project.name!=='chromium-390x844') return;
  const page=target.page(), viewport=page.viewportSize()!;
  const height=await target.evaluate(node=>Math.ceil(node.getBoundingClientRect().height));
  await page.setViewportSize({...viewport,height:Math.max(viewport.height,height+180)});
  try {
    await target.screenshot({path:`${process.env.MK_SHOTS}/v101-parent-${name}.png`,scale:'css'});
  } finally {
    await page.setViewportSize(viewport);
  }
}

// Two non-neighbouring observed domains, a missing date and a last day
// with too little evidence to draw a rate. The second pilot has no history.
function sample():Save {
  let save:Save = {...empty('ao'), day:date(16), parentPilotLabel:'テスト用Ａ',
    parentFocusV101:{v:1,owner:'ao',kind:'compose',level:3,lane:'focus'},
    journeyV1:{v:1,owner:'ao',routeVersion:3,serial:13,lastSettledSerial:13,
      daySeals:[...worldOrder],nightUnlocked:true,nightSeals:worldOrder.slice(0,2)}};
  for (const d of [11,12,14,15,16]) {
    save=recordParentAnalyticsCompletion(save,'ao',date(d),'mission');
    for (let n=0; n<(d===16?1:5); n++) {
      const pattern=n===0;
      save=recordParentAnalyticsObservation(save,'ao',{
        day:date(d), source:'practice', kind:pattern?'pattern':'compose',
        level:pattern?1:2, mode:pattern?'AB':'compose', lane:'auto', guide:0,
        recommendedChange:d===11 && n===1 ? [1,2] : undefined, guideChange:d===14 && n===3 ? [1,0] : undefined,
        outcome:n===2?'recoveredTransfer':'independent', fact:'example:'+d+'/'+n, session:'visit:'+d,
      });
    }
  }
  return save;
}

async function unlock(page:Page, probe=false) {
  const gear=page.locator('.topbar .gear'), gate=screen(page,'gate');
  if (probe) {
    await gear.tap();
    await expect(home(page)).toBeVisible();
    const box=(await gear.boundingBox())!;
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await expect(gate).toBeVisible();
    await page.mouse.up();
  } else await gear.press('Enter');
  await expect(gate).toBeVisible();
  await expect(page.locator('.topbar .audio,[data-parent-sound],[data-pilot-choice],[data-parent-tab]')).toHaveCount(0);
  const open=gate.locator('.gate button[type=submit]');
  if (probe) {
    await enterGateDigits(gate,'0');
    await open.tap();
    await expect(gate.getByRole('status')).toBeVisible();
    await expect(dashboard(page)).toHaveCount(0);
    await expect(gate).not.toContainText('テスト用Ａ');
  }
  const [a,b]=(await gate.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await enterGateDigits(gate,String(a*b));
  await open.tap();
  const panel=dashboard(page);
  await expect(panel).toHaveAttribute('data-parent-pilot','both');
  await expect(page.locator('.topbar .audio')).toHaveCount(0);
  const group=panel.locator('[data-parent-together]');
  await expect(group.locator('[data-parent-summary]')).toHaveCount(2);
  await expect(group.locator('[data-parent-summary=ao] h2')).toContainText('あお');
  await expect(group.locator('[data-parent-summary=riku] h2')).toContainText('りく');
  await expect(group.locator('[data-parent-summary=riku]')).not.toContainText('テスト用Ａ');
  await expect(group.locator('svg[role=img],table,meter')).toHaveCount(0);
  await expect(panel.locator('[data-parent-sound], [data-parent-reset-open], [data-parent-cell], [data-parent-reserve]')).toHaveCount(0);
  await expect(panel).not.toContainText(/順位|ランキング|点差|偏差値|上位|下位|苦手|[1-9]位/);
  return panel;
}

async function inspect(panel:Locator, id:PilotId) {
  await panel.locator('[data-pilot-choice='+id+']').tap();
  await expect(panel).toHaveAttribute('data-parent-pilot',id);
  await panel.locator('[data-parent-tab=learn]').tap();
  await expect(panel.locator('[data-parent-radar]')).toBeVisible();
}

async function matrix(root:Locator, name:string, anchor:string) {
  const page=root.page();
  const mounted=await root.elementHandle();
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    // In mobile WebKit, viewport units catch up after innerHeight changes.
    // Wait for the real game shell, not just the emulated window dimensions.
    await page.waitForFunction(([w,h])=>innerWidth===w && innerHeight===h &&
      document.querySelector('.app')?.getBoundingClientRect().height===h,[width,height]);
    const layout=await root.evaluate(async (node,anchor)=>{
      const frame=()=>new Promise<void>(r=>requestAnimationFrame(()=>r()));
      await frame();
      const sample=node.querySelector<HTMLElement>(anchor)!;
      sample.scrollIntoView({block:'center',inline:'nearest'});
      await frame();
      const bad:string[]=[];
      const main=node.closest('main')!;
      for (const host of [document.documentElement,main,node]) {
        if (host.scrollWidth>host.clientWidth+1) bad.push('overflow: '+host.tagName);
      }
      if (node.matches('dialog')) {
        const d=node.getBoundingClientRect();
        if (d.top<0 || d.bottom>innerHeight || d.left<0 || d.right>innerWidth) bad.push('cropped dialog');
      }
      const controls=[...node.querySelectorAll<HTMLElement>('button,summary')].filter(el=>el.getClientRects().length);
      for (const el of controls) {
        const b=el.getBoundingClientRect();
        if (b.left< -1 || b.right>innerWidth+1 || el.scrollWidth>el.clientWidth+2 || el.scrollHeight>el.clientHeight+2)
          bad.push('clipped: '+el.outerHTML.slice(0,90));
      }
      const cells=controls.filter(el=>el.hasAttribute('data-parent-cell')).map(el=>el.getBoundingClientRect());
      if (cells.some(b=>b.width<43.8 || b.height<43.8)) bad.push('small matrix target');
      if (cells.some((a,i)=>cells.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
          Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1))) bad.push('overlapping matrix targets');
      const r=sample.getBoundingClientRect();
      if (!sample.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))) bad.push('covered: '+anchor);
      for (const svg of node.querySelectorAll('svg[role=img]')) {
        const box=svg.getBoundingClientRect();
        for (const label of svg.querySelectorAll('text')) {
          const l=label.getBoundingClientRect();
          if (l.left<box.left-2 || l.right>box.right+2 || l.top<box.top-2 || l.bottom>box.bottom+2)
            bad.push('chart label: '+label.textContent);
        }
      }
      return {size:innerWidth+'x'+innerHeight,cells:cells.length,controls:controls.length,bad};
    },anchor);
    console.log('geometry101',JSON.stringify({name,...layout}));
    await shot(page,name+'-'+layout.size,'v101');
    expect(layout.bad,name+' '+layout.size).toEqual([]);
    if (name==='map') expect(layout.cells).toBe(112);
    expect(await root.evaluate((node,initial)=>node===initial,mounted)).toBe(true);
  }
  await mounted?.dispose();
}

test('v10.1 長押しと掛け算、ふたり・8軸・112セル・7/14日・昼夜の旅は閲覧だけ',async({page,browserName})=>{
  await page.clock.setFixedTime(new Date(date(16)+'T12:00:00+09:00'));
  const errors=await prepare(page,sample(),browserName==='webkit',empty('riku'));
  await expect(home(page).locator('.version')).toBeVisible();
  await expect(home(page)).not.toContainText('テスト用Ａ');
  const before=await pilotBytes(page);
  const writes=await page.evaluateHandle(()=>{
    const {setItem,removeItem,clear}=Storage.prototype;
    let count=0;
    Storage.prototype.setItem=function(k,v){ if (this===localStorage) count++; setItem.call(this,k,v); };
    Storage.prototype.removeItem=function(k){ if (this===localStorage) count++; removeItem.call(this,k); };
    Storage.prototype.clear=function(){ if (this===localStorage) count++; clear.call(this); };
    return ()=>{ Object.assign(Storage.prototype,{setItem,removeItem,clear}); return count; };
  });
  const panel=await unlock(page,true);
  await expect(panel.locator('[data-parent-summary=ao]')).toContainText('テスト用Ａ');
  await expect(panel.locator('[data-parent-tab=settings]')).toBeEnabled();
  await matrix(panel,'overview','[data-pilot-choice=both]');
  await dashboardShot(panel,'both-overview');
  await inspect(panel,'ao');
  await expect(panel.locator('[data-parent-reserved=compose]')).toBeVisible();
  const radar=panel.locator('[data-parent-radar]');
  await expect(radar.locator('.pd-axis[data-observed=true]')).toHaveCount(2);
  await expect(radar.locator('.pd-axis[data-observed=false]')).toHaveCount(6);
  await expect(radar.locator('[data-observation-point]')).toHaveCount(2);
  await expect(radar.locator('[data-observation-link]')).toHaveCount(0);
  await expect(radar).toHaveAttribute('aria-label',/数と数量 1種.*きまりと推理 1種/);
  await matrix(panel,'radar','[data-parent-radar]');
  await dashboardShot(panel,'radar-strengths');
  await panel.locator('[data-parent-expand]').tap();
  const cells=panel.locator('[data-parent-cell]');
  await expect(cells).toHaveCount(112);
  const keys=await cells.evaluateAll(buttons=>buttons.map(b=>b.getAttribute('data-parent-cell')+':'+b.getAttribute('data-level')));
  expect(new Set(keys).size).toBe(112);
  for (const level of [1,2,3,4]) expect(keys.filter(k=>k.endsWith(':'+level))).toHaveLength(28);
  await expect(panel.locator('[data-parent-domain][open]')).toHaveCount(8);
  await expect(cell(panel,1)).toHaveAttribute('data-status','unseen');
  await expect(cell(panel,2)).toHaveAttribute('data-status','stable');
  await expect(cell(panel,2)).toHaveAccessibleName(/自力初回 12問、別題 4問/);
  await matrix(panel,'map','[data-parent-cell=compose][data-level="2"]');
  await dashboardShot(panel.locator('[data-parent-heatmap]'),'heatmap-28x4');
  await cell(panel,2).tap();
  const detail=panel.locator('[data-parent-detail=compose]');
  await expect(detail).toHaveAttribute('data-level','2');
  await expect(detail).toContainText('積み木');
  await expect(detail.locator('.pd-results dd')).toHaveText(['12問','4問','0問']);
  await expect(detail).toContainText('Lv1 → Lv2');
  await expect(detail).toContainText('ガイド 1 → 0');
  await matrix(detail,'detail','[data-parent-reserve=compose]');
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await expect(panel).toHaveAttribute('data-parent-pilot','ao');
  for (const lane of ['fixed','focus','auto']) {
    await panel.locator('[data-parent-lane='+lane+']').tap();
    await expect(radar.locator('[data-observation-point]')).toHaveCount(lane==='auto'?2:0);
  }
  await panel.locator('[data-parent-tab=records]').tap();
  const growth=panel.locator('[data-parent-growth]');
  for (const days of [7,14]) {
    await panel.locator('[data-parent-period="'+days+'"]').tap();
    await expect(growth.locator('[data-day]')).toHaveCount(days);
    await expect(growth.locator('[data-day="2026-12-13"]')).toHaveAttribute('data-coverage','unknown');
    await expect(growth.locator('[data-trend-point]')).toHaveCount(4);
    await expect(growth.locator('[data-trend-link]')).toHaveCount(2);
  }
  await expect(growth.locator('.pd-results dd')).toHaveText(['17問','4問','0問']);
  await expect(panel.locator('[data-parent-milestones]')).toContainText('自力が安定');
  await matrix(panel,'growth','[data-parent-growth]');
  for (const tour of ['day','night']) await expect(panel.locator('[data-parent-world='+tour+'] [data-stop]')).toHaveCount(11);
  await expect(panel.locator('[data-parent-world=day] [data-stop=cleared]')).toHaveCount(11);
  await expect(panel.locator('[data-parent-world=night] [data-stop=cleared]')).toHaveCount(2);
  await expect(panel.locator('[data-parent-world=night] [data-stop=cloud]')).toHaveCount(8);
  await matrix(panel,'worlds','[data-parent-world=night]');
  await dashboardShot(panel,'growth-timeline');
  await inspect(panel,'riku');
  await expect(radar.locator('.pd-axis[data-observed=false]')).toHaveCount(8);
  await expect(radar.locator('[data-observation-point],[data-observation-link]')).toHaveCount(0);
  await panel.locator('[data-parent-tab=records]').tap();
  await expect(panel.locator('[data-parent-world=night][data-locked] [data-stop=cloud]')).toHaveCount(11);
  await expect(panel.locator('[data-parent-world=night] [data-stop=cleared]')).toHaveCount(0);
  await expect(growth.locator('[data-trend-point],[data-trend-link]')).toHaveCount(0);
  await panel.locator('[data-parent-tab=settings]').tap();
  await expect(panel.locator('[data-progress-theme]')).toHaveCount(20);
  await matrix(panel,'settings','[data-parent-sound]');
  await expect(page.locator('.app')).toHaveAttribute('data-active-pilot','ao');
  expect(await writes.evaluate(end=>end())).toBe(0);
  expect(await pilotBytes(page)).toEqual(before);
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await page.clock.setFixedTime(new Date(date(16)+'T12:02:01+09:00'));
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await expect(screen(page,'gate')).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(home(page)).toBeVisible();
  expect(await pilotBytes(page)).toEqual(before);
  expect(errors).toEqual([]);
});

async function reviewFocus(page:Page,id:PilotId, level:number) {
  const panel=await unlock(page);
  await inspect(panel,id);
  await panel.locator('[data-parent-expand]').tap();
  await cell(panel,level).tap();
  const detail=panel.locator('[data-parent-detail=compose]');
  await expect(detail).toHaveAttribute('data-level',String(level));
  await detail.locator('[data-parent-reserve=compose]').tap();
  const confirm=panel.locator('[data-parent-reserve-confirm]');
  await expect(confirm).toBeVisible();
  return confirm;
}

async function compose(page:Page,level:number) {
  await home(page).locator('.menu-grid .tap',{hasText:'かず'}).tap();
  await screen(page,'numbers').locator('.tap',{hasText:'れんけつ・しゃこ'}).tap();
  const task=screen(page,'cognitive');
  await expect(task).toHaveAttribute('data-theme','compose');
  await expect(task).toHaveAttribute('data-level',String(level));
  await expect(task.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready');
  return task;
}

test('v10.1 りくだけの重点練習。再起動で同じ一問を再開し、完了後は自動に戻る',async({page})=>{
  const ao={...empty('ao'),foundationV1:{...newFoundation('ao'),policy:{numbers:'off' as const,kana:'off' as const}}};
  const errors=await prepare(page,ao,true,empty('riku'));
  const before=await pilotBytes(page);
  const confirm=await reviewFocus(page,'riku',2);
  expect(await pilotBytes(page)).toEqual(before);
  await confirm.tap();
  const saved=async()=> (await stored(page,'riku'))!;
  const request={v:1,owner:'riku',kind:'compose',level:2,lane:'focus'};
  await expect.poll(async()=>(await saved()).parentFocusV101).toEqual(request);
  await expect(page.locator('.app')).toHaveAttribute('data-active-pilot','ao');
  expect((await pilotBytes(page))[0]).toBe(before[0]);
  await expect(dashboard(page).locator('[data-parent-detail]')).toHaveCount(0);
  await toHome(page);
  await compose(page,1);
  expect((await saved()).parentFocusV101).toEqual(request);
  await page.locator('.topbar .back').tap();
  await toHome(page);
  await choosePilot(page,'riku');
  await home(page).locator('.brain-link').tap();
  await screen(page,'brain').locator('[data-balance-launch]').tap();
  await expect(screen(page,'tier2-practice')).toBeVisible();
  await toHome(page);
  expect((await saved()).parentFocusV101).toEqual(request);
  await compose(page,2);
  const start=await saved();
  expect(start.parentFocusV101).toEqual({...request,attempt:start.cognitiveRun!.id});
  expect(start.progressSettings).toBeUndefined();
  await reload(page);
  const task=await compose(page,2);
  expect((await saved()).cognitiveRun).toEqual(start.cognitiveRun);
  // Count what the child sees. The script never grades, writes the answer,
  // or picks by an internal correctness flag.
  const counts=await task.locator('.compose-scene [data-compose-count]').evaluateAll(nodes=>
    nodes.map(el=>el.querySelectorAll('.compose-car, .compose-pips > i').length));
  expect(counts).toHaveLength(2);
  await task.locator('[data-compose-value="'+(counts[0]+counts[1])+'"] .tap').tap();
  await expect(task).toHaveAttribute('data-mode','answered');
  const done=await saved();
  expect(done.parentFocusV101).toBeUndefined();
  expect(done.progressSettings).toEqual(start.progressSettings);
  const analytics=readParentAnalytics(done.parentAnalyticsV1,'riku')!;
  expect(Object.keys(analytics.lifetime)).toEqual([analyticsCellKey('compose',2,'focus')]);
  expect(Object.values(analytics.lifetime)[0].counts.independent).toBe(1);
  await task.getByText('つぎの もんだい',{exact:true}).tap();
  await expect(task).toHaveAttribute('data-level','1');
  expect((await saved()).parentAnalyticsV1).toEqual(done.parentAnalyticsV1);
  expect((await stored(page))?.parentFocusV101).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v10.1 古いタブの予約確定で新しいタブの指定を上書きしない',async({page})=>{
  const ao=empty('ao'), rk=empty('riku');
  const errors=await prepare(page,ao,true,rk);
  const stale=await reviewFocus(page,'ao',2);
  const other=await page.context().newPage();
  const otherErrors=await prepare(other,ao,true,rk);
  const fresh=await reviewFocus(other,'ao',3);
  await fresh.tap();
  await expect.poll(async()=>(await stored(other))?.parentFocusV101).toMatchObject({owner:'ao',kind:'compose',level:3});
  const latest=await pilotBytes(other);
  await other.close();
  await page.bringToFront();
  await stale.tap();
  await expect(dashboard(page).locator('[data-parent-detail=compose]')).toContainText('予約できませんでした');
  await expect(page.locator('.pilot-save-notice')).toBeVisible();
  expect(await pilotBytes(page)).toEqual(latest);
  expect([...errors,...otherErrors]).toEqual([]);
});

test('v10.1 まとめから個別設定へ。固定と自動、音と初期化確認は表示中の一人だけ',async({page})=>{
  const ao=empty('ao');
  const errors=await prepare(page,ao,true,empty('riku'));
  const before=await pilotBytes(page);
  const panel=await unlock(page);
  await inspect(panel,'riku');
  await panel.locator('[data-parent-expand]').tap();
  await panel.locator('[data-parent-cell=count][data-level="1"]').tap();
  const detail=panel.locator('[data-parent-detail=count]');
  await expect(detail.locator('[data-parent-reserve]')).toHaveCount(0);
  await detail.locator('[data-parent-open-theme=numbers]').tap();
  const select=panel.locator('[data-progress-theme=numbers]');
  await expect(select).toBeVisible();
  expect(await pilotBytes(page)).toEqual(before);
  await select.selectOption('3');
  await expect.poll(async()=>(await stored(page,'riku'))?.progressSettings?.perTheme?.numbers).toBe(3);
  await panel.locator('[data-parent-restore-auto]').tap();
  await expect(select).toHaveValue('auto');
  await panel.locator('[data-parent-sound]').tap();
  await expect.poll(async()=>(await stored(page,'riku'))?.sound).toBe(true);
  await panel.locator('[data-parent-reset-open]').tap();
  const confirm=panel.locator('[data-parent-reset-for=riku]');
  await expect(confirm.locator('[data-parent-reset-confirm]')).toBeDisabled();
  await confirm.locator('input[type=checkbox]').check();
  await panel.locator('[data-pilot-choice=ao]').tap();
  await expect(panel.locator('[data-parent-reset-for]')).toHaveCount(0);
  await expect(panel.locator('[data-parent-sound]')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.app')).toHaveAttribute('data-active-pilot','ao');
  const after=await pilotBytes(page);
  expect([after[0],after[2]]).toEqual([before[0],before[2]]);
  await toHome(page);
  await expect(page.locator('.topbar .audio')).toHaveAttribute('aria-pressed','false');
  expect(errors).toEqual([]);
});
