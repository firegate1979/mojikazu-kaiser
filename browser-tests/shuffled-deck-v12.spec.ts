import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { boardTurn, currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy, startJourney, upgradeSugorokuDeck, type Save } from '../src/game/save';
import { boardReducer } from '../src/game/sugoroku';
import { rotatingKinds } from '../src/learning/curriculum';
import { beforeRide, empty, launchBoard, prepare, questionSlot, seek, stored } from './tier1';

const shots = process.env.V12_SHOTS;
const layout = 'chromium-1024x768'; // the twins' iPad
const shoot = async (page: import('@playwright/test').Page, name: string) => {
  if (!shots) return;
  mkdirSync(shots, {recursive: true});
  await page.waitForTimeout(900);
  await page.screenshot({path: shots + '/' + name + '.png'});
};

test('ホームに v12.4 カイザーマン覚醒 と出る', async ({ page }, info) => {
  test.skip(info.project.name !== layout && info.project.name !== 'chromium-390x844', 'iPad と iPhone');
  const errors = await prepare(page, empty('ao'), false);
  await expect(page.locator('.version')).toHaveText('v12.4 カイザーマン覚醒');
  await expect(page.locator('.version')).toBeInViewport({ratio: .95});
  await shoot(page, 'v12-home-' + info.project.name.replace('chromium-', ''));
  expect(errors).toEqual([]);
});

for (const serial of [45, 46, 47]) test('連続3周の出発1問目：' + serial + '周目', async ({ page }, info) => {
  test.skip(info.project.name !== layout, 'iPad 横');
  // Numbers and kana foundations stay on Auto, as on Ao's own save.
  const errors = await prepare(page, {...beforeRide(empty('ao'), 'ao', serial), foundationV1: undefined}, false);
  const field = await launchBoard(page, .37);
  const run = (await stored(page))!.sugoroku!;
  expect(run).toMatchObject({spatialVersion: 8, journeyRide: {serial}});
  const kind = rotatingKinds(boardTurn(run), false).departure;
  expect([44, 45, 46, 47, 48].filter(s => rotatingKinds(s, false).departure === kind)).toEqual([serial]);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'departure');
  await expect(questionSlot(field)).toHaveAttribute('data-mission-kind', kind);
  await expect(field.locator('[data-spatial-renderer=loading]')).toHaveCount(0);
  await shoot(page, 'v12-departure-' + serial + '-' + kind);
  expect(errors).toEqual([]);
});

test('26マス目で止まっていた旧デッキの盤は、続きから新しいデッキで遊べる', async ({ page }, info) => {
  test.skip(info.project.name !== layout, 'iPad 横');
  const start = startJourney(empty('ao'), 'ao', () => .37), old = start.sugoroku!;
  let run = seek({...old, ...makeSugorokuRun(start, () => .37, false, 3, 6), board: old.board, learningVersion: 1, journeyRide: old.journeyRide}, 'rescue');
  const save: Save = prepareBoardStudy({...start, sugoroku: run});
  run = save.sugoroku!;
  const errors = await prepare(page, save, false);
  const field = await launchBoard(page), now = (await stored(page))!;
  expect(now.sugoroku).toMatchObject({spatialVersion: 8, board: run.board, seed: run.seed, earned: run.earned});
  const expected = currentSugorokuQuestion(upgradeSugorokuDeck(save).sugoroku!)!.kind;
  await expect(field).toHaveAttribute('data-pos', String(run.board.pos));
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'rescue');
  await expect(questionSlot(field)).toHaveAttribute('data-mission-kind', expected);
  await shoot(page, 'v12-upgraded-board');
  // The same place after a restart, and the reducer still accepts the next step.
  await page.reload({waitUntil: 'domcontentloaded'});
  expect((await stored(page))!.sugoroku).toEqual(now.sugoroku);
  expect(boardReducer(now.sugoroku!.board, {type: 'solve', index: now.sugoroku!.board.solved, slotId: 'rescue'}).solved).toBe(run.board.solved + 1);
  expect(errors).toEqual([]);
});

test('かたち Lv4 の ななめ向きも、見本と同じ向きに回せば必ず解ける', async ({ page }, info) => {
  test.skip(info.project.name !== layout, 'iPad 横');
  const base = {...beforeRide(empty('ao'), 'ao', 6), progressSettings: {preset: 'auto' as const, perTheme: {shape: 4 as const}}};
  const serial = Array.from({length: 26}, (_, i) => i + 1).find(s => rotatingKinds(s, false).departure === 'shape')!;
  const errors = await prepare(page, {...base, journeyV1: beforeRide(empty('ao'), 'ao', serial).journeyV1}, false);
  const field = await launchBoard(page, .11), q = currentSugorokuQuestion((await stored(page))!.sugoroku!)!;
  if (q.kind !== 'shape') throw Error('Expected shape');
  const mission = field.locator('[data-turntable]');
  await expect(mission).toHaveAttribute('data-turntable-step', '45');
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase', 'ready');
  await shoot(page, 'v12-shape-lv4-' + q.target.replace(/\W/g, '_'));
  expect(errors).toEqual([]);
});
