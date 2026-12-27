import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { makeSugorokuRun, offeredBoardQuestion, type Save } from '../src/game/save';
import { BOARD_SLOT_IDS, type BoardSlotId } from '../src/game/sugoroku';
import { composeVisit, rotatingKinds } from '../src/learning/curriculum';
import { newFoundation } from '../src/learning/foundation';
import { beforeRide, empty, launchBoard, prepare, questionSlot, seek, stored } from './tier1';

const shots = process.env.ROTATION_SHOTS;
const required = BOARD_SLOT_IDS.filter(id => !id.startsWith('detour-'));
// Every theme once, at the first ride and gate that offers it.
const stops = new Map<string, [number, BoardSlotId]>();
for (let turn = 0; turn < 6; turn++) for (const slot of required) {
  const kind = rotatingKinds(turn, true)[slot];
  if (!stops.has(kind)) stops.set(kind, [turn, slot]);
}

for (const [kind, [turn, slot]] of stops) test('巡回デッキの実画面：' + kind, async ({ page, browserName }, info) => {
  test.skip(!['chromium-390x844', 'chromium-1024x768', 'chromium-844x390'].includes(info.project.name), '標準縦・横と iPad 横で全ジャンル');
  const save: Save = {...empty('ao'), foundationV1: {...newFoundation('ao'), policy: {numbers: 'off', kana: 'off'}},
    progressSettings: {preset: 'auto', perTheme: {compose: 4}}};
  const run = {...makeSugorokuRun(save, () => .37, true), atPlay: turn, learningVersion: 1 as const};
  const errors = await prepare(page, {...save, sugoroku: seek(run, slot)}, browserName === 'webkit');
  const field = await launchBoard(page);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', slot);
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase', 'ready');
  await expect(field.locator('[data-spatial-renderer=loading]')).toHaveCount(0);
  await page.waitForTimeout(700); // let the entrance settle
  if (shots) {
    mkdirSync(shots, {recursive: true});
    await page.screenshot({path: shots + '/genre-' + info.project.name.replace('chromium-', '') + '-' + kind + '.png'});
  }
  // Every control of the question is on the screen, whichever station asks it.
  const cut = await field.locator('.battle-mission').evaluate(root => [...root.querySelectorAll('button, canvas, svg.dots-board, svg.maze-board')].flatMap(el => {
    const r = el.getBoundingClientRect();
    return r.width && r.height && getComputedStyle(el).visibility !== 'hidden' &&
      (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
      ? [el.className + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)] : [];
  }));
  expect(cut).toEqual([]);
  expect(errors).toEqual([]);
});

// The first muted ride that departs with compose while its picture turn is Lv4.
const opensWithCompose = Array.from({length: 52}, (_, i) => i + 1)
  .find(turn => rotatingKinds(turn, false).departure === 'compose' && composeVisit(turn) % 2 === 0)!;
test('compose Lv4：同じ合計の別の分け方が1つだけ。いれかえは出ず、誤答では進まない', async ({ page, browserName }, info) => {
  test.skip(info.project.name !== 'chromium-390x844', '標準縦');
  const save: Save = {...empty('ao'), progressSettings: {preset: 'auto', perTheme: {compose: 4}}};
  const errors = await prepare(page, beforeRide(save, 'ao', opensWithCompose), browserName === 'webkit');
  const field = await launchBoard(page, .61);
  const now = (await stored(page))!, q = offeredBoardQuestion(now, now.sugoroku!);
  if (q?.kind !== 'compose' || q.level !== 4) throw Error('Expected compose Lv4 at departure');
  const options = field.locator('[data-compose-value]');
  await expect(options).toHaveCount(3);
  const pairs = await options.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-compose-value')!.split('+').map(Number)));
  const right = pairs.filter(([a, b]) => a + b === q.total);
  expect(right).toHaveLength(1);
  expect([...right[0]].sort()).not.toEqual([...q.parts].sort());
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase', 'ready');
  if (shots) await page.screenshot({path: shots + '/compose-lv4.png'});
  const pick = (p: number[]) => field.locator('[data-compose-value="' + p.join('+') + '"] .tap').tap();
  await pick(pairs.find(p => p !== right[0] && p[0] + p[1] !== q.total)!);
  expect((await stored(page))!.sugoroku!.board.solved).toBe(0);
  if (shots) await page.screenshot({path: shots + '/compose-lv4-miss.png'});
  expect(errors).toEqual([]);
});
