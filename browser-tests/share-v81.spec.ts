import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  currentSugorokuQuestion, makeSugorokuRun, type Save, type SugorokuRun,
} from '../src/game/save';
import { activePilotKey, newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import {
  boardReducer, currentBoardChallenge, type BoardAction, type BoardSlotId,
} from '../src/game/sugoroku';
import { newShareExercise, recordShareObservation, shareQuestionFor } from '../src/game/sharePractice';
import type { ShareQuestion } from '../src/learning/share';
import { isBrain } from '../src/learning/curriculum';
import { isComposeAnswer } from '../src/learning/compose';
import { bridgeHint, bridgeMatches, editBridge } from '../src/learning/spatial';
import { strokes } from '../src/learning/strokes';
import { dotPoints, mazeRoute, solveBrain } from './layout';
import { tracePaths } from './trace';
import type { ProgressLevel } from '../src/game/progressSettings';

const practiceProjects = /^(chromium-375x560|chromium-375x667|chromium-667x375|webkit-844x320)$/;
const screen = (page: Page, name: string) => page.locator('[data-screen="' + name + '"]');
const home = (page: Page) => screen(page, 'home');
const board = (page: Page) => screen(page, 'sugoroku');
const stored = (page: Page, id: PilotId = 'ao'): Promise<Save | null> =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), pilotSaveKey(id));
const empty = (id: PilotId): Save => ({
  ...newPilotSave(id), sound: false, voice: false, bgmOn: false, seOn: false, reducedFx: true,
});

async function enter(page: Page) {
  await screen(page, 'title').locator('.launch').tap();
  await expect(home(page)).toBeVisible();
}
async function prepare(page: Page, save: Save, cpu: boolean, riku?: Save) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: save.reducedFx ? 'reduce' : 'no-preference' });
  await page.addInitScript(({ ao, rk, aoId, rkId, cpu }) => {
    if (!localStorage.getItem(aoId)) localStorage.setItem(aoId, JSON.stringify(ao));
    if (rk && !localStorage.getItem(rkId)) localStorage.setItem(rkId, JSON.stringify(rk));
    if (!cpu) return;
    // Force absence of WebGL2 only. The actual product draws and grades SVG.
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, name: string, ...rest: unknown[]) {
      return name === 'webgl2' ? null : Reflect.apply(get, this, [name, ...rest]);
    } as typeof get;
  }, { ao: save, rk: riku, aoId: pilotSaveKey('ao'), rkId: pilotSaveKey('riku'), cpu });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await enter(page);
  return errors;
}
async function toHome(page: Page) {
  const back = page.locator('.topbar .back');
  if (!await home(page).isVisible()) await back.press('Enter');
  const menu = screen(page, 'brain');
  await expect(home(page).or(menu)).toBeVisible();
  if (await menu.isVisible()) await back.press('Enter');
  await expect(home(page)).toBeVisible();
}
async function parent(page: Page) {
  await page.locator('.topbar .gear').press('Enter');
  const gate = screen(page, 'gate');
  await expect(gate).toBeVisible();
  const factors = (await gate.locator('.gate label').innerText()).match(/\d+/g);
  if (!factors || factors.length !== 2) throw Error('Expected parent gate multiplication');
  await gate.locator('#gate-answer').fill(String(Number(factors[0]) * Number(factors[1])));
  await gate.locator('.gate button').press('Enter');
  const settings = screen(page, 'settings');
  await expect(settings.locator('[data-parent-progress]')).toBeVisible();
  return settings;
}
async function choosePilot(page: Page, id: PilotId) {
  const button = home(page).locator('[data-pilot-choice="' + id + '"]');
  await button.tap();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(key => localStorage.getItem(key), activePilotKey)).toBe(id);
}
async function run(page: Page): Promise<SugorokuRun> {
  const value = (await stored(page))?.sugoroku;
  if (!value) throw Error('expected a stored board');
  return value;
}
function seek(run: SugorokuRun, goal: BoardSlotId) {
  let board = run.board;
  for (let i = 0; i < 115; i++) {
    if (board.v !== 3) throw Error('fixture cannot replace v3 run with another board');
    const here = currentBoardChallenge(board);
    if (here?.slotId === goal) return { ...run, board };
    let action: BoardAction;
    if (board.phase === 'idle') action = { type: 'roll', value: 6 };
    else if (board.phase === 'moving') action = { type: 'step', pos: board.pos, turn: board.turn };
    else if (board.phase === 'branch') action = { type: 'choose', branch: 'reward' };
    else if (here) action = { type: 'solve', index: board.solved, slotId: here.slotId };
    else throw Error('board could not reach ' + goal);
    const next = boardReducer(board, action);
    if (next === board) throw Error('reducer rejected legal fixture event');
    board = next;
  }
  throw Error('could not reach ' + goal);
}

const mandatory = [
  ['departure', 0], ['power', 6], ['switch', 12], ['maze', 18],
  ['middle-scan', 24], ['middle-link', 24], ['rescue', 30], ['outfit', 36],
  ['final-scan', 42], ['final-charge', 42],
] as const satisfies readonly (readonly [BoardSlotId, number])[];
const questionSlot = (field: Locator) => field.locator('.battle-mission[data-question-slot]');
const firstSide = ['power', 'rescue', 'outfit'] as const;

async function rollSix(field: Locator, target: number) {
  const dice = field.getByLabel('さいころを ふる');
  await expect(dice).toBeInViewport({ ratio: .95 });
  await expect(field).toHaveAttribute('data-dice-limit', '6');
  const page = field.page(), before = (await run(page)).board;
  if (before.v !== 3) throw Error('Expected the v3 dice state');
  const boardProgress = await field.evaluateHandle(root => {
    const frames: string[] = [];
    const inspect = () => {
      const frame = root.getAttribute('data-phase') + ':' + root.getAttribute('data-pos');
      if (frame !== frames.at(-1)) frames.push(frame);
    };
    const watch = new MutationObserver(inspect);
    watch.observe(root, { attributes: true, attributeFilter: ['data-phase', 'data-pos'] });
    inspect();
    return () => { watch.disconnect(); return frames; };
  });
  // Only the result of the real synchronous dice control is deterministic.
  // No step, animation, progress, reward, or drawing callback is replaced.
  await dice.evaluate(node => {
    const original = Math.random;
    Math.random = () => .999;
    try {
      const control = node.querySelector('input') ?? node as HTMLElement;
      control.click();
      control.click();
    } finally { Math.random = original; }
  });
  expect((await run(page)).board).toMatchObject({ roll: 6, remaining: 6, turn: before.turn + 1 });
  await expect(field).toHaveAttribute('data-phase', /^(branch|question)$/, { timeout: 32000 });
  await expect(field).toHaveAttribute('data-pos', String(target));
  const frames = await boardProgress.evaluate(end => end());
  await boardProgress.dispose();
  expect(frames[0]).toBe('idle:' + (target - 6));
  expect(frames.filter(frame => /^(branch|question):/.test(frame))).toEqual([await field.getAttribute('data-phase') + ':' + target]);
  expect(frames).toEqual(expect.arrayContaining(Array.from({ length: 6 }, (_, i) => 'moving:' + (target - 6 + i))));
}

const share = (page: Page) => page.locator('[data-share-mission]');
const passenger = (round: Locator, i: number) => round.locator('[data-share-passenger="' + i + '"]');
const seat = (round: Locator, i: number) => round.locator('[data-share-seat="' + i + '"]');
const cargo = (round: Locator, i: number) => round.locator('[data-share-cargo="' + i + '"]');
const destination = (round: Locator, which: number | 'depot') =>
  round.locator('[data-share-destination="' + which + '"]');
const confirm = (round: Locator) => round.locator('[data-share-confirm]');
const observation = (settings: Locator, n: number) =>
  settings.locator('[data-share-observations] [data-share-observation-level="' + n + '"]');
const getShareTrial = async (page: Page, id: PilotId = 'ao') => {
  const trial = (await stored(page, id))?.shareExercise;
  if (!trial) throw Error('Expected local Share exercise in active slot ' + id);
  return trial;
};
const activeQuestion = async (page: Page, id: PilotId = 'ao') => shareQuestionFor(await getShareTrial(page, id));

async function genuineTarget(target: Locator) {
  await expect(target).toBeVisible();
  const actual = await target.evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const intersect = Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)) *
      Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
    return { x, y, width: r.width, height: r.height,
      cover: intersect / (r.width * r.height), receives: el.contains(document.elementFromPoint(x, y)) };
  });
  expect(actual.width, 'distinct targets must offer at least 48 CSS px').toBeGreaterThanOrEqual(47.8);
  expect(actual.height, 'distinct targets must offer at least 48 CSS px').toBeGreaterThanOrEqual(47.8);
  expect(actual.cover).toBeGreaterThanOrEqual(.95);
  expect(actual.receives, 'touch point must hit the actual visible control, not an overlay').toBe(true);
  return actual;
}
async function tap(target: Locator) {
  await expect(target).toBeEnabled();
  const at = await genuineTarget(target);
  await target.page().touchscreen.tap(at.x, at.y);
}
async function practice(page: Page) {
  await home(page).locator('.brain-link').tap();
  const launch = screen(page, 'brain').locator('[data-share-launch]');
  const semantic = launch.locator('input').or(launch.and(page.locator('button')));
  await expect(semantic).toHaveAccessibleName(/わけっこ/);
  await tap(launch);
  return share(page);
}
async function childCopy(round: Locator) {
  const copy = await round.evaluate(el => [
    (el as HTMLElement).innerText,
    ...[...el.querySelectorAll('[aria-label]')].map(item => item.getAttribute('aria-label')),
  ].join(' '));
  expect(copy, 'hands-on play has no visible/announced arithmetic or count-reading').not.toMatch(/[0-9０-９＝=÷×\p{Script=Han}]/u);
}
type Link = { from: number; to: number; drawing: number; visible: boolean; bounded: boolean; endpoints: boolean };
async function linkStatus(round: Locator): Promise<Link[]> {
  return round.locator('[data-share-link]').evaluateAll(items => items.map(el => {
    const node = (el.matches('line,path,polyline') ? el : el.querySelector('line,path,polyline')) as SVGGeometryElement | null;
    const length = node?.getTotalLength?.() ?? 0;
    const from = Number(el.getAttribute('data-share-from')), to = Number(el.getAttribute('data-share-to'));
    const frame = el.closest('[data-share-mission]');
    const source = frame?.querySelector('[data-share-passenger="' + from + '"]')?.getBoundingClientRect();
    const target = frame?.querySelector('[data-share-seat="' + to + '"]')?.getBoundingClientRect();
    const ctm = node?.getScreenCTM();
    const start = node && ctm ? node.getPointAtLength(0).matrixTransform(ctm) : null;
    const end = node && ctm ? node.getPointAtLength(length).matrixTransform(ctm) : null;
    const owner = node?.ownerSVGElement;
    const a = owner?.getBoundingClientRect();
    const r = node?.getBoundingClientRect();
    const css = node && getComputedStyle(node);
    return {
      from, to, drawing: length,
      endpoints: !!(start && end && source && target) &&
        Math.abs(start.x - (source.left + source.width / 2)) <= 3 &&
        Math.abs(end.x - (target.left + target.width / 2)) <= 3 &&
        Math.abs(start.y - (source.bottom - 5)) <= 3 && Math.abs(end.y - (target.top + 5)) <= 3,
      visible: !!css && css.display !== 'none' && css.visibility === 'visible' && Number(css.opacity) > 0,
      bounded: !!a && !!r && r.left >= a.left - 2 && r.right <= a.right + 2 &&
        r.top >= a.top - 2 && r.bottom <= a.bottom + 2 &&
        r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1,
    };
  }));
}
async function makePair(round: Locator, from: number, to: number) {
  await tap(passenger(round, from));
  await expect(passenger(round, from)).toHaveAttribute('aria-pressed', 'true');
  await tap(seat(round, to));
  await expect(passenger(round, from)).toHaveAttribute('data-share-paired', String(to));
  await expect(seat(round, to)).toHaveAttribute('data-share-paired', String(from));
}
function relation(q: ShareQuestion) {
  return q.passengers > q.seats ? 'shortage' : q.seats > q.passengers ? 'surplus' : 'exact';
}
function comparison(q: ShareQuestion) {
  return q.passengers > q.seats ? 'passengers' : q.seats > q.passengers ? 'seats' : 'same';
}
async function pairAll(round: Locator, q: ShareQuestion) {
  for (let i = 0; i < Math.min(q.passengers, q.seats); i++) {
    if (await passenger(round, i).getAttribute('data-share-paired') !== String(i)) await makePair(round, i, i);
  }
  const paired = Math.min(q.passengers, q.seats);
  await expect(round.locator('[data-share-link]')).toHaveCount(paired);
  const links = await linkStatus(round);
  expect(links.map(l => l.from).sort((a, b) => a - b)).toEqual(Array.from({ length: paired }, (_, i) => i));
  expect(links.every(l => l.from === l.to && l.drawing > 2 && l.visible && l.bounded && l.endpoints)).toBe(true);
}
async function chooseRelation(round: Locator, q: ShareQuestion) {
  if (q.level === 3) await tap(round.locator('[data-share-compare="' + comparison(q) + '"]'));
  else if (q.level === 2) await tap(round.locator('[data-share-relationship="' + relation(q) + '"]'));
}
async function place(round: Locator, item: number, where: number | 'depot') {
  await tap(cargo(round, item));
  await expect(cargo(round, item)).toHaveAttribute('aria-pressed', 'true');
  await tap(destination(round, where));
  await expect(cargo(round, item)).toHaveAttribute('data-share-assigned', String(where));
}
function distribution(q: ShareQuestion) {
  const each = Math.floor(q.passengers / q.carriages);
  return { each, extra: q.passengers % q.carriages,
    placements: Array.from({ length: q.passengers }, (_, i) => i < each * q.carriages ? Math.floor(i / each) : 'depot' as const) };
}
async function solveShare(round: Locator, q: ShareQuestion) {
  if (q.level < 4) {
    await pairAll(round, q);
    await chooseRelation(round, q);
  } else {
    for (const [item, where] of distribution(q).placements.entries()) {
      if (await cargo(round, item).getAttribute('data-share-assigned') !== String(where)) await place(round, item, where);
    }
  }
  await tap(confirm(round));
}
async function observeProof(round: Locator) {
  return round.evaluateHandle(root => {
    const frames: Array<{ phase: string | null; links: number; loosePassengers: number; looseSeats: number; remainder: number }> = [];
    const add = () => {
      const next = {
        phase: root.getAttribute('data-share-phase'),
        links: root.querySelectorAll('[data-share-link]').length,
        loosePassengers: root.querySelectorAll('[data-share-unmatched=passenger]').length,
        looseSeats: root.querySelectorAll('[data-share-unmatched=seat]').length,
        remainder: root.querySelectorAll('[data-share-remainder]').length,
      };
      if (JSON.stringify(frames.at(-1)) !== JSON.stringify(next)) frames.push(next);
    };
    const watch = new MutationObserver(add);
    watch.observe(root, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['data-share-phase', 'data-share-link', 'data-share-unmatched', 'data-share-remainder'] });
    add();
    return () => { watch.disconnect(); return frames; };
  });
}
async function settingsLevel(settings: Locator, value: ProgressLevel | 'auto') {
  const menu = settings.locator('[data-progress-themes]');
  if (await menu.getAttribute('open') === null) await menu.locator('summary').tap();
  const select = menu.locator('[data-progress-theme=share]');
  await select.selectOption(String(value));
  await expect(select).toHaveValue(String(value));
}

function fixture(level: ProgressLevel, useful: (q: ShareQuestion) => boolean) {
  for (let i = 0; i < 100; i++) {
    const seed = Math.imul(i, 0x9e3779b1) >>> 0;
    const trial = newShareExercise(undefined, level, level, () => (seed + .5) / 0x100000000);
    if (useful(shareQuestionFor(trial))) return trial;
  }
  throw Error('Could not find valid uncompromised Share fixture for level ' + level);
}

for (const lvl of [1, 2, 3, 4] as const) {
  test('v8.1 わけっこ Lv' + lvl + '：一対一の証拠・あまり・保存', async ({ page, browserName }, info) => {
    test.skip(!practiceProjects.test(info.project.name), '最短縦Chromium・最短横WPEの実タッチ代表');
    test.setTimeout(260000);
    const save = empty('ao');
    save.reducedFx = lvl !== 4;
    save.progressSettings = { preset: 'auto', perTheme: { share: lvl } };
    save.shareExercise = fixture(lvl, q => lvl === 1 ? q.passengers >= 3 :
      lvl === 2 ? q.passengers > q.seats :
        lvl === 3 ? (browserName === 'webkit' ? q.passengers > q.seats : q.seats > q.passengers) :
          q.passengers % q.carriages > 0 && Math.floor(q.passengers / q.carriages) >= 2);
    const errors = await prepare(page, save, browserName === 'webkit');
    let round = await practice(page);
    let q = await activeQuestion(page);
    expect(q.level).toBe(lvl);
    await expect(round).toHaveAttribute('data-share-level', String(lvl));
    await expect(round).toHaveAttribute('data-share-phase', 'play');
    await expect(round.locator('canvas')).toHaveCount(0);
    await childCopy(round);
    await expect(confirm(round)).toBeDisabled();
    if (q.level < 4) {
      await expect(round.locator('[data-share-passenger]')).toHaveCount(q.passengers);
      await expect(round.locator('[data-share-seat]')).toHaveCount(q.seats);
      for (let i = 0; i < q.passengers; i++) await genuineTarget(passenger(round, i));
      for (let i = 0; i < q.seats; i++) await genuineTarget(seat(round, i));
      if (q.level === 3) {
        expect(q.wider).toBeDefined();
        expect(q.wider).not.toBe(comparison(q));
        const bogus = round.locator('[data-share-compare="' + q.wider + '"]');
        await expect(bogus).toBeDisabled();
        const spread = await round.locator('[data-share-row]').evaluateAll(rows => Object.fromEntries(rows.map(row => {
          const cells = [...row.querySelectorAll('button')].map(x => x.getBoundingClientRect());
          return [row.getAttribute('data-share-spread'),
            Math.max(...cells.map(r => r.right)) - Math.min(...cells.map(r => r.left))];
        })));
        expect(spread.wide).toBeGreaterThan(spread.compact);

      }
      await makePair(round, 0, 0);
      await expect(round.locator('[data-share-link]')).toHaveCount(1);
      if (q.level === 1) {
        await tap(passenger(round, 1));
        await tap(seat(round, 0));
        await expect(seat(round, 0)).toHaveAttribute('data-share-paired', '0');
        await expect(passenger(round, 1)).not.toHaveAttribute('data-share-paired', /.+/);
        await expect(round.locator('[data-share-link]')).toHaveCount(1);
        await tap(seat(round, 0));
      }
      const partial = await getShareTrial(page);
      expect(partial.progress?.state).toMatchObject({ kind: 'pairs', pairs: [[0, 0]] });
      if (q.level === 1 || q.level === 3) {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enter(page);
        round = await practice(page);
        expect(await activeQuestion(page)).toEqual(q);
        expect(await getShareTrial(page)).toEqual(partial);
        await expect(round.locator('[data-share-link][data-share-from="0"][data-share-to="0"]')).toHaveCount(1);
      }
      if (q.level === 1) {
        await tap(passenger(round, 0));
        await tap(round.locator('[data-share-detach]'));
        await expect(round.locator('[data-share-link]')).toHaveCount(0);
        await tap(round.locator('[data-share-undo]'));
        await expect(round.locator('[data-share-link]')).toHaveCount(1);
      }
      await pairAll(round, q);
      if (q.level >= 2) {
        await expect(confirm(round)).toBeDisabled();
        if (q.level === 3) {
          const wrongByAppearance = round.locator('[data-share-compare="' + q.wider + '"]');
          await tap(wrongByAppearance);
          await expect(wrongByAppearance).toHaveAttribute('aria-pressed', 'true');
          await tap(confirm(round));
          await expect(round).toHaveAttribute('data-share-phase', 'play');
          await expect.poll(async () => (await getShareTrial(page)).progress?.wrong).toBe(1);
        }
        await chooseRelation(round, q);
      }
    } else {
      await expect(round.locator('[data-share-cargo]')).toHaveCount(q.passengers);
      await expect(round.locator('[data-share-destination]')).toHaveCount(q.carriages + 1);
      for (let i = 0; i < q.passengers; i++) await genuineTarget(cargo(round, i));
      for (let i = 0; i < q.carriages; i++) await genuineTarget(destination(round, i));
      await genuineTarget(destination(round, 'depot'));
      const plan = distribution(q);
      const onTrain = plan.each * q.carriages;
      expect(plan.extra).toBeGreaterThan(0);
      for (let i = 0; i < onTrain; i++) await place(round, i, Math.floor(i / plan.each));
      // A fair and maximal split is NOT yet a completed answer without
      // explicitly dropping the remaining parcels at the depot.
      await expect(confirm(round)).toBeDisabled();
      for (let i = onTrain; i < q.passengers; i++) await place(round, i, 'depot');
      const misplaced = Array.from({ length: q.carriages }, (_, car) => car * plan.each);
      for (const item of misplaced) await place(round, item, 'depot');
      await expect(round.locator('[data-share-remainder]')).toHaveCount(plan.extra + q.carriages);
      for (let car = 0; car < q.carriages; car++) {
        await expect(round.locator('[data-share-cargo][data-share-assigned="' + car + '"]')).toHaveCount(plan.each - 1);
      }
      await tap(confirm(round));
      await expect(round).toHaveAttribute('data-share-phase', 'play');
      await expect.poll(async () => (await getShareTrial(page)).progress?.wrong).toBe(1);
      const defeated = await getShareTrial(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enter(page);
      round = await practice(page);
      q = await activeQuestion(page);
      expect(await getShareTrial(page)).toEqual(defeated);
      for (const item of misplaced) await place(round, item, Math.floor(item / plan.each));
      await expect(round.locator('[data-share-remainder]')).toHaveCount(plan.extra);
      for (let car = 0; car < q.carriages; car++) {
        await expect(round.locator('[data-share-cargo][data-share-assigned="' + car + '"]')).toHaveCount(plan.each);
      }
    }
    const pregrade = await getShareTrial(page);
    const expectedIndependent = !pregrade.progress?.assisted && !pregrade.progress?.wrong;
    const watch = await observeProof(round);
    await tap(confirm(round));
    await expect.poll(async () => Boolean((await getShareTrial(page)).answered), { timeout: 20000 }).toBe(true);
    const proof = await watch.evaluate(finish => finish());
    await watch.dispose();
    expect(proof.some(frame => frame.phase === 'reveal' && (q.level === 4
      ? frame.remainder === q.passengers % q.carriages
      : frame.links === Math.min(q.passengers, q.seats) &&
        frame.loosePassengers === Math.max(0, q.passengers - q.seats) &&
        frame.looseSeats === Math.max(0, q.seats - q.passengers)))).toBe(true);
    expect(expectedIndependent).toBe(lvl < 3);
    const scores = (await stored(page))?.shareProgress;
    expect(scores?.[lvl]).toMatchObject({ completed: 1, independent: Number(expectedIndependent),
      supported: Number(!expectedIndependent) });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await enter(page);
    await practice(page);
    await expect(screen(page, 'share-practice')).toHaveAttribute('data-share-mode', 'answered');
    expect((await getShareTrial(page)).answered).toBe(true);
    expect((await stored(page))?.shareProgress).toEqual(scores);
    if (lvl === 1 || lvl === 4) {
      await toHome(page);
      const settings = await parent(page);
      await expect(observation(settings, lvl)).toHaveAttribute('data-share-observation-status',
        lvl === 1 ? 'independent' : 'supported');
      await expect(settings.locator('[data-share-home-tip]')).toHaveCount(1);
    }
    expect(errors).toEqual([]);
  });
}

test('v8.1 親の観察：個別・唯一の提案・無順位・自動の次の段階', async ({ page }, info) => {
  test.skip(!practiceProjects.test(info.project.name), '最短縦横代表');
  test.setTimeout(215000);
  const ao = empty('ao'), ri = empty('riku');
  // Legitimate prior observations via exactly the same production reducer.
  for (let i = 0; i < 5; i++) ao.shareProgress = recordShareObservation(ao.shareProgress, 1, i !== 0);
  ri.shareProgress = recordShareObservation(ri.shareProgress, 3, false);
  const errors = await prepare(page, ao, true, ri);
  await expect(home(page).locator('.version')).toHaveText('3D v8.1');
  await expect(page.locator('[data-share-observations]')).toHaveCount(0);
  await expect(page.locator('[data-share-home-tip]')).toHaveCount(0);
  const settings = await parent(page);
  await expect(settings).toHaveAttribute('data-parent-pilot', 'ao');
  await expect(settings.locator('[data-progress-theme]')).toHaveCount(16);
  await expect(observation(settings, 1)).toHaveAttribute('data-share-observation-status', 'independent');
  await expect(observation(settings, 2)).toHaveAttribute('data-share-observation-status', 'unobserved');
  const content = settings.locator('[data-share-observations]');
  await expect(content.locator('[data-share-observation-level]')).toHaveCount(4);
  await expect(content.locator('[data-share-home-tip]')).toHaveAttribute('data-share-home-tip', '2');
  const privateWords = /ランキング|順位|スコア|得点|偏差値|同年代|きょうだい|あお|りく|%|％/;
  await expect(content).not.toContainText(privateWords);
  await settingsLevel(settings, 4);
  await settingsLevel(settings, 'auto');
  expect((await stored(page))?.progressSettings?.perTheme?.share).toBe('auto');
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot', 'riku');
  await expect(page.locator('main')).toHaveAttribute('data-pilot', 'ao');
  await expect(observation(settings, 1)).toHaveAttribute('data-share-observation-status', 'unobserved');
  await expect(observation(settings, 3)).toHaveAttribute('data-share-observation-status', 'supported');
  await expect(content.locator('[data-share-home-tip]')).toHaveAttribute('data-share-home-tip', '3');
  await expect(content).not.toContainText(privateWords);
  await settingsLevel(settings, 3);
  expect((await stored(page, 'riku'))?.progressSettings?.perTheme?.share).toBe(3);
  await toHome(page);
  const first = await practice(page);
  await expect(first).toHaveAttribute('data-share-level', '2');
  await toHome(page);
  const aoBeforeSwitch = await stored(page);
  await choosePilot(page, 'riku');
  await expect(page.locator('[data-share-home-tip]')).toHaveCount(0);
  const second = await practice(page);
  await expect(second).toHaveAttribute('data-share-level', '3');
  expect(await stored(page)).toEqual(aoBeforeSwitch);
  expect((await stored(page, 'ao'))?.shareProgress).toEqual(ao.shareProgress);
  expect((await stored(page, 'riku'))?.shareProgress).toEqual(ri.shareProgress);
  expect(errors).toEqual([]);
});

async function solveBoard(field: Locator, browserName: string) {
  const page = field.page(), prev = await run(page);
  const q = currentSugorokuQuestion(prev);
  if (!q || prev.board.v !== 3) throw Error('Expected a legal v3 question');
  const slot = currentBoardChallenge(prev.board)?.slotId;
  if (!slot) throw Error('Missing stable board slot');
  const idx = prev.board.solved;
  const solved = async () => (await run(page)).board.solved === idx + 1;
  if (q.kind === 'share') {
    const mission = share(page);
    await expect(mission).toHaveAttribute('data-share-level', String(q.level));
    await childCopy(mission);
    await solveShare(mission, q);
  } else if (q.kind === 'turntable' || q.kind === 'cargo') {
    const mission = field.locator('.spatial-mission[data-spatial-kind="' + q.kind + '"]');
    await expect(field).toHaveAttribute('data-spatial-active', 'true');
    await expect(mission.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-renderer', 'fallback');
    await expect(mission).toHaveAttribute('data-spatial-level', '4');
    await mission.locator('[data-spatial-choice="' + q.answer + '"]').tap();
  } else if (q.kind === 'bridge') {
    const mission = field.locator('.spatial-mission[data-spatial-kind=bridge]');
    let house = q.initial;
    for (let i = 0; i < 18 && !bridgeMatches(q, house); i++) {
      const next = bridgeHint(q, house);
      if (!next) throw Error('A valid bridge needs an edit');
      await mission.locator(next.edit.type === 'remove' ? '[data-bridge-tool=remove]' : '[data-block-color="' + next.edit.color + '"]').tap();
      await mission.locator('[data-spatial-cell="' + next.cell + '"]').tap();
      house = editBridge(q, house, next.cell, next.edit);
    }
    expect(house).toEqual(q.target);
    await expect(mission).toHaveAttribute('data-matched', 'true');
    await mission.locator('[data-bridge-tool=check]').tap();
  } else if (q.kind === 'camera') {
    const mission = field.locator('.spatial-mission[data-spatial-kind=camera]');
    await mission.locator(`[data-spatial-choice="${q.answer}"]`).tap();
  } else if (q.kind === 'compose') {
    const value = q.choices.find(choice => isComposeAnswer(q, choice));
    expect(value).toBeDefined();
    const label = typeof value === 'number' ? String(value) : (value as readonly number[]).join('+');
    const mission = field.locator('[data-compose]');
    await mission.locator('[data-compose-value="' + label + '"] .tap').tap();
    if (q.level === 3) await mission.locator('[data-compose-continue] .tap').tap();
  } else if (q.kind === 'mora') {
    const mission = field.locator('[data-screen=mora]');
    const values = q.task === 'chain' ? q.route.slice(1) : [q.answer];
    for (const value of values) await mission.locator('.mora-pick[data-option="' + value + '"]').tap();
  } else if (q.kind === 'trace') {
    const canvas = field.locator('.trace-pad canvas');
    const glyph = (await canvas.getAttribute('data-glyph'))!;
    await tracePaths(page, browserName, strokes[glyph].map(path => [path]));
  } else if (q.kind === 'maze') {
    const maze = field.locator('[data-screen=maze]');
    await expect(maze).toHaveAttribute('data-resumable', 'true');
    const svg = maze.locator('svg.maze-board');
    await expect(svg).toBeInViewport({ ratio: .97 });
    const cols = Number(await svg.getAttribute('data-cols'));
    const path = await mazeRoute(maze);
    expect(path.length).toBeGreaterThan(3);
    for (let i = 1; i < path.length; i++) {
      const delta = path[i] - path[i - 1];
      const key = delta === 1 ? 'ArrowRight' : delta === -1 ? 'ArrowLeft' :
        delta === cols ? 'ArrowDown' : delta === -cols ? 'ArrowUp' : null;
      if (!key) throw Error('Maze path must move one adjacent segment');
      await svg.press(key);
      if (i < path.length - 1) await expect(maze).toHaveAttribute('data-cell', String(path[i]));
    }
  } else if (q.kind === 'dots' && browserName === 'webkit') {
    const mission = field.locator('.mission-dots');
    const svg = mission.locator('svg.dots-board');
    const dots = (await dotPoints(mission)).length;
    for (let i = 0; i < dots; i++) {
      await expect(mission).toHaveAttribute('data-idx', String(i));
      const point = (await dotPoints(mission))[i];
      expect(await svg.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), point)).toBe(true);
      await page.touchscreen.tap(point.x, point.y);
      if (i < dots - 1) {
        await expect(mission).toHaveAttribute('data-idx', String(i + 1));
        await page.waitForTimeout(280);
      }
    }
  } else if (isBrain(q)) {
    await solveBrain(field.locator('.mission-' + q.kind));
  } else if (q.kind === 'load') {
    const mission = field.locator('.mission-load');
    for (let i = 1; i <= q.value; i++) await mission.getByLabel('コア ' + i, { exact: true }).tap();
    await mission.locator('.charge-launch').tap();
  } else if (q.kind === 'pods') {
    await field.getByLabel('ポッド ' + (1 + q.options.indexOf(q.value)), { exact: true }).tap();
  } else {
    for (const value of q.kind === 'word' ? [...q.value] : [String(q.value)]) {
      await field.getByLabel(value, { exact: true }).tap();
    }
  }
  await expect.poll(solved, { timeout: 30000 }).toBe(true);
  const after = await run(page);
  expect(after.pending).toBeUndefined();
  expect(after.board.v).toBe(3);
  if (after.board.v === 3) expect(after.board.completedSlots).toEqual([...prev.board.completedSlots, slot]);
  return q.kind;
}

async function launchBoard(page: Page, stableDraw?: number) {
  const launch = home(page).locator('.patrol');
  if (stableDraw === undefined) await launch.tap();
  else {
    // Fix only the seed on the genuine, synchronous new-patrol command.
    // Do not create a pre-filled board or replace any product transition.
    await launch.evaluate((node, value) => {
      const original = Math.random;
      try {
        Math.random = () => value;
        (node.querySelector('input') ?? node as HTMLElement).click();
      } finally { Math.random = original; }
    }, stableDraw);
  }
  const field = board(page);
  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute('data-version', '3');
  return field;
}

test('v8.1 全6：必須めいろ・従来4立体・わけっこ1問・全10問後に報酬', async ({ page, browserName }, info) => {
  test.skip(!/^(chromium|webkit)-390x844$/.test(info.project.name), '全行程は両エンジンの標準縦で実操作');
  test.setTimeout(460000);
  const save = empty('ao');
  save.progressSettings = { preset: 'auto', perTheme: { share: 1, turntable: 4, cargo: 4, bridge: 3, camera: 4 } };
  const errors = await prepare(page, save, true);
  const field = await launchBoard(page, .03);
  const fresh = await run(page);
  expect(fresh).toMatchObject({ seed: 128849018, spatialVersion: 3 });
  let pos = 0;
  const themes = new Map<string, BoardSlotId>();
  for (const [i, [slot, target]] of mandatory.entries()) {
    if (target !== pos) {
      await rollSix(field, target);
      pos = target;
    }
    if (slot === 'switch') await field.getByLabel('ごほうびせん').tap();
    await expect(field).toHaveAttribute('data-phase', 'question');
    await expect(field).toHaveAttribute('data-pos', String(target));
    await expect(questionSlot(field)).toHaveAttribute('data-question-slot', slot);
    await expect(questionSlot(field)).toHaveAttribute('data-question-ordinal', String(i));
    const kind = await solveBoard(field, browserName);
    if (kind === 'share' || kind === 'turntable' || kind === 'cargo') expect(firstSide).toContain(slot);
    if (['share', 'turntable', 'cargo', 'maze', 'camera', 'bridge'].includes(kind)) {
      expect(themes.get(kind)).toBeUndefined();
      themes.set(kind, slot);
    }
    if (slot === 'maze') expect(kind).toBe('maze');
    if (slot === 'middle-link') expect(kind).toBe('bridge');
    if (slot === 'final-scan') expect(kind).toBe('camera');
  }
  expect([...themes.keys()].sort()).toEqual(['bridge', 'camera', 'cargo', 'maze', 'share', 'turntable']);
  expect(themes.get('share')).toBe('power');
  await expect(field).toHaveAttribute('data-phase', 'complete');
  expect((await run(page)).board).toMatchObject({ v: 3, solved: 10, remaining: 0,
    rolls: [6, 6, 6, 6, 6, 6, 6], completedSlots: mandatory.map(([slot]) => slot) });
  await field.locator('.sg-goal').tap();
  await expect(screen(page, 'theater')).toBeVisible();
  const scored = await stored(page);
  expect(scored).toMatchObject({ plays: 1, distance: 1, stamps: 1,
    sugorokuReward: { phase: 'theater', capsuleIndex: 0 },
    shareProgress: { 1: { independent: 1, supported: 0, completed: 1 } },
    spatialScores: { bridge: { seen: 1 }, camera: { seen: 1 }, cargo: { seen: 1 }, turntable: { seen: 1 } } });
  expect(scored?.sugoroku).toBeUndefined();
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect((await stored(page))?.shareProgress).toEqual(scored?.shareProgress);
  expect(await stored(page)).toMatchObject({ plays: 1, distance: 1, stamps: 1 });
  expect(errors).toEqual([]);
});

test('v8.1 短横の盤：同じ組を保存再開、一度の評価で次へ', async ({ page, browserName }, info) => {
  test.skip(!/^(chromium|webkit)-844x320$/.test(info.project.name), '最短横の盤内タッチと保存復帰');
  test.setTimeout(175000);
  const ao = empty('ao'), ri = empty('riku');
  ao.progressSettings = { preset: 'auto', perTheme: { share: 2 } };
  ao.sugoroku = seek(makeSugorokuRun(ao, () => .03, false, 3, 3), 'power');
  const q = currentSugorokuQuestion(ao.sugoroku);
  if (q?.kind !== 'share') throw Error('Expected the seeded legal Share gate');
  const errors = await prepare(page, ao, browserName === 'webkit', ri);
  let field = await launchBoard(page);
  let mission = share(page);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'power');
  await expect(field.locator('.sg-checkpoint-name')).toContainText('わけっこ しゃこ');
  await expect(mission).toHaveAttribute('data-share-level', '2');
  await makePair(mission, 0, 0);
  const mid = await run(page);
  expect(currentSugorokuQuestion(mid)).toEqual(q);
  expect((await stored(page))?.shareProgress).toBeUndefined();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await enter(page);
  field = await launchBoard(page);
  mission = share(page);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'power');
  expect(await run(page)).toEqual(mid);
  await expect(mission.locator('[data-share-link][data-share-from="0"][data-share-to="0"]')).toHaveCount(1);
  await solveShare(mission, q);
  await expect.poll(async () => (await run(page)).board.solved).toBe(2);
  expect((await stored(page))?.shareProgress?.[2]).toMatchObject({ completed: 1, independent: 1, supported: 0 });
  expect((await stored(page, 'riku'))?.shareProgress).toBeUndefined();
  expect(errors).toEqual([]);
});
