import {expect, test, type Locator, type Page} from '@playwright/test';
import {join} from 'node:path';
import {quantityLines} from '../src/audio/lines';
import {voiceIds} from '../src/audio/voice';
import {makeSugorokuRun} from '../src/game/save';
import {boardFoundationId} from '../src/game/foundationSlots';
import {newFoundation} from '../src/learning/foundation';
import type {QuantityPlan} from '../src/learning/quantity';
import {empty, home, launchBoard, parent, prepare, screen, seek, stored, tap} from './tier1';

async function bounds(page: Page, panel: Locator) {
  await expect(panel).toBeInViewport({ratio:.99});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const core of await panel.locator('[data-core] .frame-core').all()) {
    const box = (await core.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(30);
  }
  const viewport = page.viewportSize()!;
  const controls = await panel.locator('.energy-actions').boundingBox();
  const board = await panel.locator('.quantity-board').boundingBox();
  if (controls && board) {
    const overlap = Math.min(controls.x + controls.width, board.x + board.width) > Math.max(controls.x, board.x) + .5 &&
      Math.min(controls.y + controls.height, board.y + board.height) > Math.max(controls.y, board.y) + .5;
    expect(overlap).toBe(false);
  }
  for (const target of await panel.locator('.tap').all()) {
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
    expect(box.x >= -.1 && box.y >= -.1 && box.x + box.width <= viewport.width + .1 &&
      box.y + box.height <= viewport.height + .1).toBe(true);
  }
}

async function preparedBoard(page: Page, plan: QuantityPlan) {
  const save = empty('ao');
  const run = seek({...makeSugorokuRun(save, () => 0), seed:4073, spatialVersion:undefined}, 'outfit');
  const foundation = newFoundation('ao');
  foundation.lessons.board = {id:boardFoundationId(run), source:'outfit', plan};
  const errors = await prepare(page, {...save, sugoroku:run, foundationV1:foundation}, false);
  const field = await launchBoard(page);
  const panel = field.locator('[data-quantity-task]');
  await expect(panel).toHaveAttribute('data-quantity-task', plan.task);
  return {panel, run, errors};
}

const screenshot = async (page: Page, name: string) => {
  if (process.env.MK_SHOTS && test.info().project.name === 'chromium-390x844')
    await page.screenshot({path:join(process.env.MK_SHOTS, 'mojikazu-v104-' + name + '.png')});
};

test('the live numbers menu opens a single row of five and accepts each touch once', async ({page}) => {
  const errors = await prepare(page, empty('ao'), false);
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) as string;
  });
  if (process.platform === 'win32' && test.info().project.name.startsWith('chromium')) {
    expect(renderer).toMatch(/D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|Basic Render Driver|WARP/i);
    test.info().annotations.push({type:'GPU', description:renderer});
  }
  await tap(home(page).locator('.menu-grid .tap').filter({hasText:'かず'}));
  await tap(screen(page,'numbers').getByText('おまかせ'));
  const panel = page.locator('[data-quantity-task="count"]');
  await expect(panel.locator('.five-frame .frame-cell')).toHaveCount(5);
  await bounds(page,panel);
  const cores = panel.locator('[data-core]');
  const n = await cores.count();
  for (let i = n - 1; i >= 0; i--) await tap(cores.nth(i));
  await expect(panel.locator('[data-order]')).toHaveCount(n);
  await expect(panel.locator('[data-order="1"]')).toHaveAttribute('data-core', String(n));
  await expect(panel.locator('.five-frame')).toHaveAttribute('data-frame-total','true');
  await expect(panel.getByRole('heading')).toHaveText(quantityLines.total(n));
  await tap(panel.locator('[data-quantity-choice="' + n + '"]'));
  await expect.poll(async () => (await stored(page))?.foundationV1?.last?.result).toBe('quantity-counted');
  expect(errors).toEqual([]);
});

for (const dots of [2, 1, 0] as const) {
  test('two rows, grouping, equal numeral cues and same-board repair at stage ' + dots, async ({page}) => {
    const {panel, run, errors} = await preparedBoard(page, {kind:'quantity', task:'count', value:6, choices:[5, 6, 7], dots});
    await expect(panel.locator('.five-frame .frame-cell')).toHaveCount(10);
    await expect(panel.locator('[data-five-band]')).toHaveCount(1);
    await expect(panel.locator('.quantity-choices [data-cue-level="' + dots + '"]')).toHaveCount(3);
    for (const [index, value] of [5, 6, 7].entries()) {
      const choice = panel.locator('[data-quantity-choice]').nth(index);
      await expect(choice.locator('[data-dot]')).toHaveCount(dots ? value : 0);
      await expect(choice.locator('.mini-five-frame i')).toHaveCount(dots ? 10 : 0);
      if (dots === 1) await expect(choice.locator('.mini-five-frame')).toHaveCSS('opacity', '0.35');
    }
    await bounds(page,panel);
    if (dots === 2) {
      await screenshot(page,'numeral-cue');
      const first = panel.locator('[data-core="6"]');
      await tap(first);
      await first.tap({force:true});
      await expect(panel.locator('[data-order]')).toHaveCount(1);
      for (let n = 1; n <= 5; n++) await tap(panel.locator('[data-core="' + n + '"]'));
      await expect(panel.getByRole('heading')).toHaveText('ぜんぶで ろっこ！');
      await expect(panel.locator('[data-frame-total]')).toBeVisible();
      await screenshot(page,'fiveframe-tapcount');
    }
    await tap(panel.locator('[data-quantity-choice="5"]'));
    await expect(panel.getByRole('heading')).toHaveText('ならべて くらべよう！');
    await expect(panel.locator('.compare-choice [data-dot]')).toHaveCount(5);
    await expect(panel.locator('.five-frame [data-core]')).toHaveCount(6);
    expect((await stored(page))?.sugoroku?.board.solved).toBe(run.board.solved);
    await bounds(page,panel);
    await tap(panel.locator('[data-quantity-choice="6"]'));
    await expect.poll(async () => (await stored(page))?.sugoroku?.board.solved).toBe(run.board.solved + 1);
    expect((await stored(page))?.foundationV1?.last?.result).toBe('quantity-repaired');
    expect(errors).toEqual([]);
  });
}

test('load corrects underfill and overfill with the same target rings', async ({page}) => {
  const {panel, run, errors} = await preparedBoard(page, {kind:'quantity', task:'load', value:6, choices:[], dots:2});
  const launch = panel.getByLabel('はっしゃ！');
  await expect(panel.locator('[data-ring]')).toHaveCount(6);
  const cells = panel.locator('.frame-cell');
  for (let i = 0; i < 5; i++) {
    await tap(cells.nth(i));
    await expect(cells.nth(i)).toHaveAttribute('data-lit','true');
  }
  await tap(launch);
  await expect(panel.getByRole('heading')).toHaveText('あと 1こ！');
  await tap(cells.nth(5));
  await tap(cells.nth(6));
  await tap(launch);
  await expect(panel.getByRole('heading')).toHaveText('1こ けそう！');
  await expect(panel.locator('[data-ring][data-lit]')).toHaveCount(6);
  expect((await stored(page))?.sugoroku?.board.solved).toBe(run.board.solved);
  await bounds(page,panel);
  await tap(cells.nth(6));
  await tap(launch);
  await expect.poll(async () => (await stored(page))?.sugoroku?.board.solved).toBe(run.board.solved+1);
  expect((await stored(page))?.foundationV1?.last?.result).toBe('quantity-repaired');
  expect(errors).toEqual([]);
});

test('recorded number voices decode above the production silence threshold', async ({page}) => {
  test.skip(test.info().project.name !== 'chromium-390x844');
  await prepare(page, empty('ao'), false);
  const settings = await parent(page);
  await expect(settings.locator('[data-foundation-stage="quantity"]')).toContainText('1〜5 指差し・点つき数字');
  const clips = [...new Set(Array.from({length:20}, (_,i) => i + 1).flatMap(n =>
    [quantityLines.name(n), quantityLines.count(n), quantityLines.total(n), quantityLines.group(n)].flatMap(line => voiceIds(line) ?? []))
    .concat(voiceIds(quantityLines.compare) ?? [], voiceIds(quantityLines.listenForNumber) ?? []))];
  const bad = await page.evaluate(async ids => {
    const decoder = new OfflineAudioContext(1, 1, 24000);
    const failures: string[] = [];
    for (const id of ids) {
      try {
        const response = await fetch(new URL('voices/' + id + '.mp3', document.baseURI));
        if (!response.ok) throw Error(String(response.status));
        const wave = (await decoder.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
        if (!wave.some(v => Math.abs(v) >= .008)) failures.push(id);
      } catch {
        failures.push(id);
      }
    }
    return failures;
  }, clips);
  expect(bad).toEqual([]);
});
