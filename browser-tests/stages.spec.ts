import { showHangarActions } from './controls';
import { tapStage } from './direct-fight';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { solveMaze, solveDots, solveTangram } from './layout';

import { stageIds } from '../src/game/stages';

// Use real WebGL/CPU frames, stepping past waits with Playwright's clock.
async function press(control: Locator) {
  await control.evaluate((el) => ((el.querySelector('input') ?? el) as HTMLElement).click());
}
// v9.4: daily practice scenery lives only inside the hangar. It must not
// become a route selector on the child's one-tap adventure screen.
async function scenery(page: Page,index: number,stayInHangar=false) {
  await expect(page.locator('.home-screen .stage-picker')).toHaveCount(0);
  await press(page.locator('.home-screen .menu-grid .tap').filter({hasText:'ロボ'}));
  await showHangarActions(page);
  await press(page.locator('[data-scenery-open]'));
  const choice=page.locator('.stage-picker button').nth(index+1);
  await expect(choice).toBeInViewport({ratio:.95});
  await press(choice);
  await expect(choice).toHaveAttribute('aria-pressed','true');
  await layout(page,'.stage-picker button[aria-pressed=true]');
  await press(page.locator('[data-scenery-close]'));
  if(!stayInHangar) {
    await page.locator('.hangar-actions-dialog').getByRole('button',{name:'とじる',exact:true}).press('Enter');
    await press(page.locator('.topbar .back'));
  }
}
async function start(page: Page, distance: number, reducedFx = false) {
  const save = {
    ...newSave(),
    name: 'あお',
    sound: false,
    distance, reducedFx,
    focus: 'read',
    collected: Array.from({ length: 32 }, (_, i) => i),
  };
  await page.addInitScript(
    ({ save, key }) => {
      localStorage.setItem(key, JSON.stringify(save));
      const stats = { released: [] as string[], contexts: 0, lost: 0 };
      Object.assign(window, { stats });
      const seen = new WeakSet<HTMLCanvasElement>();
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type === 'webgl2') args[0] = { ...(args[0] as object), preserveDrawingBuffer: true };
        const result = Reflect.apply(get, this, [type, ...args]);
        if (result && type === 'webgl2' && !seen.has(this)) {
          seen.add(this);
          stats.contexts++;
          this.addEventListener('webglcontextlost', () => stats.lost++);
          new MutationObserver((records) => {
            for (const record of records) if (record.oldValue !== null) stats.released.push(record.oldValue);
          }).observe(this, { attributes: true, attributeOldValue: true, attributeFilter: ['data-released'] });
        }
        return result;
      } as typeof get;
    },
    { save, key: saveKey },
  );
  const time = new Date();
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(+time + 1000));
  await page.goto(process.env.KAISER_URL ?? '/');
  await press(page.locator('.launch'));

  await step(page, 100);
}
const brainKinds = ['shape', 'pattern', 'compare', 'order', 'odd', 'memory', 'maze', 'dots', 'tangram'];
// The right answer of a ひらめき question; ⚡ メモリー first plays its flash on the paused clock.
async function solveBrain(page: Page, q: Locator) {
  if (await q.getAttribute('data-screen') === 'maze') return solveMaze(q, ms => step(page, ms));
  if (await q.getAttribute('data-screen') === 'dots') return solveDots(q);
  if (await q.getAttribute('data-screen') === 'tangram') return solveTangram(q);
  if (await q.getAttribute('data-screen') === 'memory') {
    for (let t = 0; t < 15000 && await q.getAttribute('data-phase') !== 'input'; t += 500) await step(page, 500);
    for (const n of [1, 2, 3]) {
      const panel = q.locator(`.memory-panel:has([data-order="${n}"])`);
      if (await panel.count()) await press(panel);
    }
  } else await press(q.locator('.choice:has([data-correct])'));
}
async function step(page: Page, ms: number) {
  await page.clock.fastForward(ms);
  await page.clock.fastForward(40);
}

async function layout(page: Page, selector: string) {
  const bad = await page.locator(selector).evaluateAll((nodes) => {
    const boxes = nodes.map((n) => n.getBoundingClientRect());
    return nodes
      .filter((n, i) => {
        const b = boxes[i];
        return (
          b.width < 1 ||
          b.height < 1 ||
          b.left < -0.5 ||
          b.top < -0.5 ||
          b.right > innerWidth + 1 ||
          b.bottom > innerHeight + 1 ||
          n.scrollWidth > n.clientWidth + 1 ||
          n.scrollHeight > n.clientHeight + 1 ||
          boxes.some(
            (r, j) =>
              j < i &&
              Math.min(r.right, b.right) > Math.max(r.left, b.left) + 1 &&
              Math.min(r.bottom, b.bottom) > Math.max(r.top, b.top) + 1,
          )
        );
      })
      .map((n) => n.className + ' ' + n.textContent);
  });
  expect(bad).toEqual([]);
}

test('Daily stages, direct attacks and land impacts', async ({page},info) => {
  test.setTimeout(600000);
  const errors: string[] = [];
  page.on('pageerror',e => errors.push(e.message));
  page.on('console',m => { if (m.type()==='error' || /renderer restart|Disabling 3D/.test(m.text())) errors.push(m.text()); });
  await start(page,49);
  const click = (selector: string) => press(page.locator(selector));
  const frame = async (which: string, arena: string) => {
    expect(errors).toEqual([]);
    const canvas = page.locator('.'+which+'-3d');
    await expect(canvas).toHaveAttribute('data-arena',arena);
    await expect(canvas).toHaveAttribute('data-renderer',/webgl|bloom/);
  };
  const stats = () => page.evaluate(() => Reflect.get(window,'stats'));
  await expect(page.locator('.version')).toHaveText('v14.0.1');
  await page.screenshot({path:info.outputPath('home.png'),scale:'css'});
  await layout(page,'.home-hero canvas,.home-actions .patrol,.home-actions .menu-grid .tap');
  const ids = [...stageIds,'dark-orbit'];
  for (const [index,id] of ids.entries()) {
    if (index < 7) {
      await scenery(page,index);
      await step(page,50);
    }
    await click('.map-link');
    await expect(page.locator('.route-tabs .tap')).toHaveCount(5);
    await press(page.locator('.route-tabs .tap').nth(3));
    if (index < 7) await press(page.locator('.stops .tap').nth(9));
    else await click('.rival');
    await step(page,310);
    await frame('battle',id);
    await layout(page,'.battle-hud,.choice,.replay');
    await layout(page,'.boss-badge,.battle-barriers');
    if (index === 1) await page.screenshot({path:info.outputPath('quiz.png'),scale:'css'});
    for (let i = 0; i < 5; i++) {
      await step(page,300);
      const kind = (await page.locator('.battle-mission .mission[data-screen]').getAttribute('data-screen'))!;
      const q = page.locator('.mission-'+kind);
      if (brainKinds.includes(kind)) {
        await solveBrain(page, q);
        await step(page,810);
        continue;
      }
      const n = await q.locator('.core-row').evaluateAll(rows => rows.reduce((s,r)=>s+Number(r.getAttribute('data-lit')),0));
      const value = kind === 'word' ? await q.locator('.word-display').getAttribute('aria-label')
        : kind === 'read' ? await q.locator('.letter-display strong').textContent() : String(kind==='complement' ? 10-n : n);
      for (const answer of kind === 'word' ? [...value!] : [value!])
        await press(q.locator('.choice[aria-label="'+answer+'"], .choice:has(input[aria-label="'+answer+'"])'));
      await step(page,810);
    }
    await click('.beam-trigger');
    await step(page,1510);
    await step(page,2050);
    await frame('movie',id);
    await step(page,900);
    if (index < 2 && info.project.name === 'chromium-390x844')
      await page.screenshot({path:info.outputPath(id+'-train.png'),scale:'css'});
    await step(page,index===0 ? 5500 : 2600);
    await step(page,index===0 ? 1800 : 1000);
    await frame('pilot',id);
    await layout(page,'.pilot-top .tap,.pilot-3d');
    const pilot = page.locator('.pilot-3d');
    await step(page,2700);
    if (info.project.name.endsWith('390x844')) await page.screenshot({path:info.outputPath(id+'.png'),scale:'css'});
    await tapStage(page.locator('.pilot'),'high');
    await step(page,220);
    await expect(pilot).toHaveAttribute('data-weapon-visible','true');
    await expect(page.locator('.pilot')).toHaveAttribute('data-impact','1');
    await step(page,450);
    await expect(pilot).toHaveAttribute('data-impact','land');
    await click('.pilot-top .tap');
    await click('.pilot-top .tap');
    await click('.back');
    await step(page,100);
    expect(errors).toEqual([]);
  }
  if (info.project.name.endsWith('390x844')) {
    const memory = [];
    for (let i=0;i<30;i++) {
      await scenery(page,i%7);
      await click('.map-link');
      await click('.patrol');
      await step(page,120);
      await frame('battle',stageIds[i%7]);
      memory.push(await page.locator('.battle-3d').getAttribute('data-memory'));
      await click('.back');
      // Keep the 6-second roar cycle aligned across measurements.
      await step(page,5800);
    }
    // Visibility of individual limbs changes as the actors move. Compare resident
    // textures by stage and require both counters to reach zero on every unmount.
    const textures = memory.map(value => value!.split(',')[1]);
    for (const start of [7,14,21]) expect(textures.slice(start,start+7)).toEqual(textures.slice(0,7));
    expect((await stats()).released.length).toBeGreaterThanOrEqual(100);
  }
  await click('.map-link');
  const result = await stats();
  console.log(info.project.name,result.contexts,result.lost,result.released.length,[...new Set(result.released)]);
  expect(result.contexts).toBe(1);
  expect(result.lost).toBe(0);
  expect(result.released.length).toBeGreaterThan(22);
  expect([...new Set(result.released)]).toEqual(['0,0']);
  expect(errors).toEqual([]);
});

test('30 full stage round trips with reduced effects', async ({page},info) => {
  test.skip(!info.project.name.endsWith('375x560'));
  test.setTimeout(400000);
  const errors: string[] = [];
  page.on('pageerror',e => errors.push(e.message));
  page.on('console',m => { if (m.type()==='error' || m.text().includes('renderer restart')) errors.push(m.text()); });
  await start(page,0,true);
  for (let i=0;i<30;i++) {
    const pick = i%stageIds.length;
    await scenery(page,pick,true);
    await step(page,80);
    await showHangarActions(page);
    await press(page.locator('.test-trigger'));
    await step(page,120);
    const canvas = page.locator('.pilot-3d');
    await expect(canvas).toHaveAttribute('data-arena',stageIds[pick]);
    await expect(canvas).toHaveAttribute('data-renderer','webgl');
    if (i < 7) {
      await tapStage(page.locator('.pilot'),'low');
      await step(page,240);
      await expect(canvas).toHaveAttribute('data-weapon-visible','true');
      await expect(page.locator('.pilot')).toHaveAttribute('data-impact','1');
    }
    await press(page.locator('.pilot-top .tap'));
    await press(page.locator('.pilot-top .tap'));
    await step(page,100);
    await press(page.locator('.back'));
    await step(page,100);
  }
  const stats = await page.evaluate(() => Reflect.get(window,'stats'));
  console.log(info.project.name,stats.contexts,stats.lost,stats.released.length,[...new Set(stats.released)]);
  expect(stats.contexts).toBe(1);
  expect(stats.lost).toBe(0);
  expect(stats.released.length).toBeGreaterThanOrEqual(120);
  expect([...new Set(stats.released)]).toEqual(['0,0']);
  expect(errors).toEqual([]);
});

test('Published bundle and ocean patrol', async ({page},info) => {
  test.skip(!process.env.KAISER_URL || !info.project.name.endsWith('390x844'));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.text().includes('renderer restart')) errors.push(m.text()); });
  const bundle = page.waitForResponse(response => /assets\/index-[^/]+\.js$/.test(response.url()));
  const html = await page.goto(process.env.KAISER_URL!);
  expect(html?.status()).toBe(200);
  const js = await bundle;
  expect(js.status()).toBe(200);
  console.log(info.project.name, js.url(), js.status());
  await press(page.locator('.launch'));
  await expect(page.locator('.version')).toHaveText('v14.0.1');
  await scenery(page,1);
  await press(page.locator('.map-link'));
  await press(page.locator('.patrol'));
  const canvas = page.locator('.battle-3d');
  await expect(canvas).toHaveAttribute('data-arena','ocean');
  await expect(canvas).toHaveAttribute('data-renderer','webgl');
  await expect(canvas).toHaveAttribute('data-memory',/^[1-9]/);
  expect(errors).toEqual([]);
});
