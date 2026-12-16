import {lineUpTrain} from './turn-helpers';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  currentSugorokuQuestion, makeSugorokuRun, type Save, type SugorokuRun,
} from '../src/game/save';
import { activePilotKey, newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import {
  boardReducer, currentBoardChallenge, type BoardAction, type BoardSlotId,
} from '../src/game/sugoroku';
import { newSpatialExercise, spatialQuestionFor } from '../src/game/spatialPractice';
import { isBrain } from '../src/learning/curriculum';
import { isComposeAnswer } from '../src/learning/compose';
import { bridgeHint, bridgeMatches, editBridge } from '../src/learning/spatial';
import { mirrorTurntable, rotateTurntable } from '../src/learning/spatialTurntable';
import { strokes } from '../src/learning/strokes';
import { dotPoints, mazeRoute, solveBrain } from './layout';
import { tracePaths } from './trace';
import type { ProgressLevel } from '../src/game/progressSettings';

type NewKind = 'turntable' | 'cargo';
const projectPair = /^(chromium-375x560|webkit-844x320)$/;
const screen = (page: Page, name: string) => page.locator('[data-screen="' + name + '"]');
const home = (page: Page) => screen(page, 'home');
const board = (page: Page) => screen(page, 'sugoroku');
const shell = (page: Page) => screen(page, 'spatial-practice');
const panel = (page: Page, kind: NewKind) => page.locator('.spatial-mission[data-spatial-kind="' + kind + '"]');
const scene = (panel: Locator) => panel.locator('[data-spatial-presentation]');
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
  await page.goto(process.env.MK_URL || '/', { waitUntil: 'domcontentloaded' });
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
async function practice(page: Page, kind: NewKind, answered = false) {
  await home(page).locator('.brain-link').tap();
  const launch = screen(page, 'brain').locator('[data-spatial-launch="' + kind + '"]');
  await expect(launch).toBeVisible();
  await launch.tap();
  await expect(shell(page)).toHaveAttribute('data-spatial-mode', answered ? 'answered' : 'practice');
  if (!answered) await expect(panel(page, kind)).toBeVisible();
  return panel(page, kind);
}
async function trial(page: Page, kind: NewKind, id: PilotId = 'ao') {
  const value = (await stored(page, id))?.spatialExercises?.[kind];
  if (!value) throw Error('Expected a stored ' + kind + ' exercise in ' + id);
  return value;
}
async function question<K extends NewKind>(page: Page, kind: K, id: PilotId = 'ao') {
  const q = spatialQuestionFor(kind, await trial(page, kind, id));
  if (q.kind !== kind) throw Error('Stored exercise resolved as ' + q.kind + ' rather than ' + kind);
  return q as Extract<ReturnType<typeof spatialQuestionFor>, { kind: K }>;
}
async function actualRenderer(mission: Locator, cpu: boolean) {
  const art = scene(mission);
  await expect(art).toHaveAttribute('data-spatial-renderer', cpu ? 'fallback' : '3d', { timeout: 24000 });
  await expect(art).toBeInViewport({ ratio: .94 });
  if (cpu) {
    await expect(art.locator('svg[data-spatial-svg]')).toBeVisible();
    await expect(mission.page().locator('canvas[data-shared-webgl]')).toHaveCount(0);
  } else {
    await expect(art.locator('canvas[data-shared-webgl][data-spatial-scene]')).toBeVisible();
    await expect(mission.page().locator('canvas[data-shared-webgl]')).toHaveCount(1);
  }
  // Only the children's content, not the Parent screen's deliberately mature wording.
  const copy = await mission.evaluate(el => [
    (el as HTMLElement).innerText,
    ...[...el.querySelectorAll('[aria-label]')].map(node => node.getAttribute('aria-label')),
  ].join(' '));
  expect(copy).not.toMatch(/\p{Script=Han}/u);
  return art;
}
async function touchPoint(button: Locator) {
  await expect(button).toBeEnabled();
  const where = await button.evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const area = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) *
      Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return { x, y, width: r.width, height: r.height, inView: area / (r.width * r.height),
      hit: el.contains(document.elementFromPoint(x, y)) };
  });
  expect(where.width).toBeGreaterThanOrEqual(43.8);
  expect(where.height).toBeGreaterThanOrEqual(43.8);
  expect(where.inView).toBeGreaterThanOrEqual(.94);
  expect(where.hit, 'visible center must dispatch to the actual touch control').toBe(true);
  return where;
}
async function realTap(button: Locator) {
  const where = await touchPoint(button);
  await button.page().touchscreen.tap(where.x, where.y);
}

async function recordReveal(mission: Locator) {
  // Capture the actual renderer markers before the timed interstitial unmounts.
  return mission.evaluateHandle(root => {
    const data: Array<{ phase: string | null; turning: string | null; cube: string | null; camera: string | null; angle: number | null; cubes: number | null; layers: number | null; watchdog: boolean; shared: number }> = [];
    const collect = () => {
      const art = root.querySelector('[data-spatial-presentation]');
      const surface = art?.querySelector('[data-spatial-camera]');
      const number = (key: string) => {
        const value = surface?.getAttribute(key);
        return value == null ? null : Number(value);
      };
      const item = {
        phase: root.getAttribute('data-spatial-phase'),
        turning: art?.querySelector('[data-spatial-turntable]')?.getAttribute('data-spatial-turntable') ?? null,
        cube: art?.querySelector('[data-spatial-cargo]')?.getAttribute('data-spatial-cargo') ?? null,
        camera: surface?.getAttribute('data-spatial-camera') ?? null,
        angle: number('data-spatial-turntable-angle'),
        cubes: number('data-spatial-cubes'),
        layers: number('data-spatial-layers'),
        watchdog: art?.hasAttribute('data-spatial-watchdog') ?? false,
        shared: document.querySelectorAll('canvas[data-shared-webgl]').length,
      };
      if (JSON.stringify(item) !== JSON.stringify(data.at(-1))) data.push(item);
    };
    const observer = new MutationObserver(collect);
    observer.observe(root, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['data-spatial-phase', 'data-spatial-turntable', 'data-spatial-cargo', 'data-spatial-renderer', 'data-spatial-camera', 'data-spatial-turntable-angle', 'data-spatial-cubes', 'data-spatial-layers', 'data-spatial-watchdog'] });
    collect();
    return () => { observer.disconnect(); return data; };
  });
}
async function assertRealReveal(mission: Locator, kind: NewKind, answer: Locator,
  committed: () => Promise<boolean>, cpu: boolean, geometry: { angle: number } | { cubes: number; layers: number }, motion = false) {
  const buffer = await recordReveal(mission);
  await realTap(answer);
  await expect.poll(committed, { timeout: 26000 }).toBe(true);
  const data = await buffer.evaluate(close => close());
  await buffer.dispose();
  expect(data.every(frame => frame.shared <= 1)).toBe(true);
  expect(data.some(frame => frame.phase === 'reveal' && frame.shared === (cpu ? 0 : 1) &&
    !frame.watchdog && (kind === 'turntable'
      ? frame.turning === 'settled' && 'angle' in geometry && frame.angle === geometry.angle
      : frame.cube === 'separated' && frame.camera === 'iso' && 'cubes' in geometry &&
        frame.cubes === geometry.cubes && frame.layers === geometry.layers)),
    'a genuinely rendered settled / separated pose precedes completion').toBe(true);
  if (motion) expect(data.some(frame => frame.phase === 'reveal' && !frame.watchdog &&
    (kind === 'turntable' ? frame.turning === 'turning' : frame.cube === 'separating'))).toBe(true);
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
async function level(settings: Locator, kind: NewKind, value: ProgressLevel | 'auto') {
  const menu = settings.locator('[data-progress-themes]');
  if (await menu.getAttribute('open') === null) await menu.locator('summary').tap();
  const select = menu.locator('[data-progress-theme="' + kind + '"]');
  await select.selectOption(String(value));
  await expect(select).toHaveValue(String(value));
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

// Legacy deck consistency: projections are still derivable from the
// rotatable car. Check them independently, not as separate on-screen hints.
function totalsFromProjections(c: {
  footprint: { cols: number; rows: number; occupied: readonly boolean[] };
  frontHeights: readonly number[]; sideHeights?: readonly number[];
}) {
  const { cols, occupied } = c.footprint;
  const totals: number[] = [];
  const heights: number[] = [];
  const walk = (i: number) => {
    if (i === occupied.length) {
      for (let x = 0; x < cols; x++) {
        if (Math.max(...heights.filter((_, index) => index % cols === x)) !== c.frontHeights[x]) return;
      }
      if (c.sideHeights?.some((h, z) => Math.max(...heights.slice(z * cols, (z + 1) * cols)) !== h)) return;
      totals.push(heights.reduce((total, h) => total + h, 0));
    } else {
      for (const height of occupied[i] ? [1, 2, 3] : [0]) {
        heights[i] = height;
        walk(i + 1);
      }
    }
  };
  walk(0);
  return totals;
}

function legalLv4Fixture(kind: NewKind, useful: (q: ReturnType<typeof spatialQuestionFor>) => boolean) {
  for (let seed = 0; seed < 100; seed++) {
    const trial = newSpatialExercise(kind, undefined, 4, 4, () => ((Math.imul(seed, 0x9e3779b1) >>> 0) + .5) / 0x100000000);
    if (useful(spatialQuestionFor(kind, trial))) return trial;
  }
  throw Error('Expected a deterministic legal Lv4 fixture for ' + kind);
}

const pick = (mission: Locator, index: number) => mission.locator('[data-spatial-choice="' + index + '"]');

for (const lvl of [1, 2, 3, 4] as const) {
  test('v8.0 立体 Lv' + lvl + '：鏡像の誤答・実回転／見えない箱と断面の実描画', async ({ page, browserName }, info) => {
    test.skip(!projectPair.test(info.project.name), '最短縦Chromeまたは最短横WPE（強制SVG）');
    test.skip((lvl === 2 || lvl === 3) && browserName === 'webkit', '中間レベルの実操作はChromium代表');
    test.setTimeout(225000);
    const cpu = browserName === 'webkit';
    const save = empty('ao');
    save.reducedFx = lvl !== 4;
    save.progressSettings = { preset: 'auto', perTheme: { turntable: lvl, cargo: lvl } };
    // Seed exercises, never outcomes: high levels must exercise a 180/270°
    // motion and side evidence, rather than depend on a convenient random draw.
    if (lvl === 4) save.spatialExercises = {
      turntable: legalLv4Fixture('turntable', q => q.kind === 'turntable' && q.quarters === (cpu ? 2 : 3)),
      cargo: legalLv4Fixture('cargo', q => q.kind === 'cargo' && !!q.sideHeights && q.hidden.length >= 2),
    };
    const errors = await prepare(page, save, cpu);
    let dial = await practice(page, 'turntable');
    let t = await question(page, 'turntable');
    expect(t.level).toBe(lvl);
    expect(t.choices[t.answer]).toEqual(rotateTurntable(t.house, t.quarters));
    await expect(dial).toHaveAttribute('data-spatial-level', String(lvl));
    await expect(dial.locator('[data-turn-degrees],[data-spatial-choice]')).toHaveCount(0);
    await expect(dial.locator('[data-rotor-reference]')).toBeVisible();
    await expect(dial.locator('[data-rotor-dial]')).toBeInViewport({ratio:.94});
    await expect(dial.locator('[data-rotor-swap]')).toHaveCount(lvl>=3?1:0);
    await expect(dial.locator('[data-rotor-fit]')).toBeDisabled();
    const tArt = await actualRenderer(dial, cpu);
    await expect(tArt.locator('[data-spatial-turntable]')).toHaveAttribute('data-spatial-turntable', 'waiting');
    await expect(tArt.locator('[data-spatial-turntable-angle]')).toHaveCount(0);
    if (lvl >= 3) {
      const mirrored = rotateTurntable(mirrorTurntable(t.house), t.quarters);
      const mirrorChoice = t.choices.findIndex(choice => JSON.stringify(choice) === JSON.stringify(mirrored));
      expect(mirrorChoice).toBeGreaterThanOrEqual(0);
      expect(mirrorChoice).not.toBe(t.answer);
      const opponent = await lineUpTrain(dial,t,true);
      await realTap(opponent);
      const gate = page.locator('[data-answer-scaffold]');
      await expect(gate).toHaveAttribute('data-phase', 'hint');
      await expect(dial.locator('[data-choice-state]')).toHaveCount(0);
      await expect(dial).toHaveAttribute('data-spatial-phase', 'play');
      await expect(tArt.locator('[data-spatial-turntable]')).toHaveAttribute('data-spatial-turntable', 'waiting');
      await expect.poll(async () => (await trial(page, 'turntable')).progress?.wrong).toBe(1);
      const before = await trial(page, 'turntable');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enter(page);
      dial = await practice(page, 'turntable');
      await expect(gate).toHaveAttribute('data-misses', '1');
      await expect(gate).toHaveAttribute('data-revision', '1');
      const revised = await trial(page, 'turntable');
      expect(revised.serial).toBe(before.serial);
      const original = t;
      t = await question(page, 'turntable');
      expect(t.id).not.toBe(original.id);
      expect(t.level).toBe(original.level);
      expect(t.choices[t.answer]).toEqual(rotateTurntable(t.house, t.quarters));
      await actualRenderer(dial, cpu);
    }
    await assertRealReveal(dial, 'turntable', await lineUpTrain(dial,t),
      async () => Boolean((await trial(page, 'turntable')).answered), cpu, { angle: t.quarters * 90 }, lvl === 4);
    expect((await stored(page))?.spatialScores?.turntable).toMatchObject({ seen: 1, first: lvl >= 3 ? 0 : 1 });
    await toHome(page);
    const cargo = await practice(page, 'cargo');
    const c = await question(page, 'cargo');
    expect(c.level).toBe(lvl);
    const stacks = c.house.stacks;
    const cubes = stacks.reduce((sum, stack) => sum + stack.length, 0);
    const fronts = Array.from({ length: c.house.cols }, (_, col) =>
      Math.max(...stacks.filter((_, i) => i % c.house.cols === col).map(stack => stack.length)));
    expect(c.frontHeights).toEqual(fronts);
    expect(c.footprint.occupied).toEqual(stacks.map(stack => stack.length > 0));
    expect(c.hidden).toHaveLength(cubes - fronts.reduce((x, y) => x + y, 0));
    expect(c.visible).toHaveLength(fronts.reduce((x, y) => x + y, 0));
    expect(totalsFromProjections(c)).toEqual([cubes]);
    expect(c.choices.filter(choice => choice === cubes)).toEqual([cubes]);
    expect(c.choices[c.answer]).toBe(cubes);
    await expect(cargo).toHaveAttribute('data-spatial-level', String(lvl));
    await expect(cargo.locator('[data-cargo-footprint],[data-cargo-side],.spatial-cargo-clues')).toHaveCount(0);
    await expect(cargo.locator('[data-cargo-orbit]')).toBeInViewport({ ratio: .95 });
    await touchPoint(cargo.locator('[data-cargo-rotate]'));
    for (const [i, count] of c.choices.entries()) {
      await expect(pick(cargo, i)).toHaveAttribute('data-cargo-count', String(count));
      await expect(pick(cargo, i)).toHaveAccessibleName(count + ' こ');
    }
    const cArt = await actualRenderer(cargo, cpu);
    await expect(cArt.locator('[data-spatial-camera]')).toHaveAttribute('data-spatial-camera', 'front');
    await expect(cArt.locator('[data-spatial-cargo]')).toHaveAttribute('data-spatial-cargo', 'waiting');
    await expect(cArt.locator('[data-spatial-cubes],[data-spatial-layers]')).toHaveCount(0);
    await expect(cargo.locator('[data-cargo-mark]')).toHaveCount(c.visible.length);
    await assertRealReveal(cargo, 'cargo', pick(cargo, c.answer),
      async () => Boolean((await trial(page, 'cargo')).answered),
      cpu, { cubes, layers: Math.max(...stacks.map(stack => stack.length)) }, lvl === 4);
    const after = await stored(page);
    expect(after?.spatialScores?.cargo).toMatchObject({ seen: 1, first: 1 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await enter(page);
    await practice(page, 'cargo', true);
    expect((await stored(page))?.spatialScores).toEqual(after?.spatialScores);
    expect(await question(page, 'cargo')).toEqual(c);
    expect(errors).toEqual([]);
  });
}

test('v8.0 ひらめき：縦横の最短画面で4つの立体入口を同時に押せる', async ({ page }, info) => {
  test.skip(!projectPair.test(info.project.name), '最短画面の実タッチ領域を検証');
  const errors = await prepare(page, empty('ao'), true);
  await expect(home(page).locator('.version')).toHaveText('3D v9.6.1');
  await home(page).locator('.brain-link').tap();
  const menu = screen(page, 'brain');
  const actions = menu.locator('[data-spatial-launch]');
  await expect(actions).toHaveCount(4);
  for (const kind of ['bridge', 'camera', 'turntable', 'cargo']) {
    const control = actions.and(menu.locator('[data-spatial-launch="' + kind + '"]'));
    await expect(control).toBeVisible();
    const semanticControl = control.locator('input').or(control.and(page.locator('button')));
    await expect(semanticControl).toHaveAccessibleName(/\S/);
    await touchPoint(control);
  }
  await realTap(actions.and(menu.locator('[data-spatial-launch=cargo]')));
  await expect(panel(page, 'cargo')).toBeVisible();
  expect(errors).toEqual([]);
});

test('v8.0 親：テーマ別の強制レベルと自動復帰はあお・りく独立', async ({ page }, info) => {
  test.skip(!projectPair.test(info.project.name), '親の実画面は代表縦横');
  test.setTimeout(175000);
  const ao: Save = { ...empty('ao'), distance: 4, spatialScores: { cargo: { level: 2, seen: 5, first: 4, recent: [] } } };
  const rk: Save = { ...empty('riku'), distance: 1 };
  const errors = await prepare(page, ao, true, rk);
  let settings = await parent(page);
  await expect(settings).toHaveAttribute('data-parent-pilot', 'ao');
  await expect(settings.locator('[data-progress-theme]')).toHaveCount(20);
  await level(settings, 'turntable', 4);
  await level(settings, 'cargo', 3);
  await level(settings, 'cargo', 'auto');
  await expect(settings.locator('[data-spatial-score=cargo]')).toBeVisible();
  await expect(settings.locator('[data-spatial-score=turntable]')).toHaveCount(0);
  expect((await stored(page))?.progressSettings).toMatchObject({ preset: 'auto', perTheme: { turntable: 4, cargo: 'auto' } });
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot', 'riku');
  await expect(page.locator('main')).toHaveAttribute('data-pilot', 'ao');
  await expect(settings.locator('[data-spatial-score=cargo]')).toHaveCount(0);
  await level(settings, 'cargo', 3);
  expect((await stored(page, 'riku'))?.progressSettings?.perTheme).toEqual({ cargo: 3 });
  expect((await stored(page))?.progressSettings?.perTheme).toEqual({ turntable: 4, cargo: 'auto' });
  await toHome(page);
  await practice(page, 'turntable');
  expect((await question(page, 'turntable')).level).toBe(4);
  await toHome(page);
  await practice(page, 'cargo');
  expect((await question(page, 'cargo')).level).toBe(2);
  const beforeSwitch = await stored(page);
  await toHome(page);
  await choosePilot(page, 'riku');
  await practice(page, 'turntable');
  expect((await question(page, 'turntable', 'riku')).level).toBe(1);
  await toHome(page);
  await practice(page, 'cargo');
  expect((await question(page, 'cargo', 'riku')).level).toBe(3);
  expect(await stored(page)).toEqual(beforeSwitch);
  expect((await stored(page, 'riku'))?.spatialScores?.cargo).toBeUndefined();
  expect((await stored(page))?.distance).toBe(4);
  expect((await stored(page, 'riku'))?.distance).toBe(1);
  expect(errors).toEqual([]);
});

const mandatory = [
  ['departure', 0], ['power', 6], ['switch', 12], ['maze', 18],
  ['middle-scan', 24], ['middle-link', 24], ['rescue', 30], ['outfit', 36],
  ['final-scan', 42], ['final-charge', 42],
] as const satisfies readonly (readonly [BoardSlotId, number])[];
const questionSlot = (field: Locator) => field.locator('.battle-mission[data-question-slot]');
const firstSide = ['power', 'rescue', 'outfit'] as const;

async function launchBoard(page: Page) {
  await home(page).locator('.patrol').tap();
  const field = board(page);
  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute('data-version', '3');
  return field;
}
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

async function solveBoard(field: Locator, browserName: string, cpu: boolean) {
  const page = field.page(), prev = await run(page);
  const q = currentSugorokuQuestion(prev);
  if (!q || prev.board.v !== 3) throw Error('Expected a legal v3 question');
  if (q.kind === 'share' || q.kind === 'gridMap' || q.kind === 'story' || q.kind === 'balance' || q.kind === 'fold') throw Error('A saved v8.0 deck silently opted into a later lesson');
  const slot = currentBoardChallenge(prev.board)?.slotId;
  if (!slot) throw Error('Missing stable board slot');
  const idx = prev.board.solved;
  const solved = async () => (await run(page)).board.solved === idx + 1;
  if (q.kind === 'turntable' || q.kind === 'cargo') {
    const mission = panel(page, q.kind);
    await expect(field).toHaveAttribute('data-spatial-active', 'true');
    await expect(mission).toHaveAttribute('data-spatial-level', '4');
    await actualRenderer(mission, cpu);
    const geom = q.kind === 'turntable' ? { angle: q.quarters * 90 } : {
      cubes: q.house.stacks.reduce((n, stack) => n + stack.length, 0),
      layers: Math.max(...q.house.stacks.map(stack => stack.length)),
    };
    await assertRealReveal(mission, q.kind, q.kind==='turntable'?await lineUpTrain(mission,q):pick(mission,q.answer), solved, cpu, geom);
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
    await expect(mission).not.toHaveAttribute('data-matched', /.+/);
    await expect(mission.locator('[data-bridge-tool=check]')).toBeEnabled();
    await mission.locator('[data-bridge-tool=check]').tap();
  } else if (q.kind === 'camera') {
    const mission = field.locator('.spatial-mission[data-spatial-kind=camera]');
    await realTap(pick(mission, q.answer));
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

test('v8.0 新規盤 全6：必須めいろ・新2テーマ・固定10問・報酬は一度', async ({ page, browserName }, info) => {
  test.skip(!/^(chromium|webkit)-390x844$/.test(info.project.name), '両ブラウザで標準縦の全行程を確認');
  test.setTimeout(440000);
  const save = empty('ao');
  save.progressSettings = { preset: 'auto', perTheme: { turntable: 4, cargo: 4, bridge: 3, camera: 4 } };
  // An existing v8.0 departure retains all four spatial topics without Share.
  save.sugoroku = makeSugorokuRun(save, () => .583, false, 3, 2);
  const errors = await prepare(page, save, true);
  const field = await launchBoard(page);
  expect((await run(page)).spatialVersion).toBe(2);
  let pos = 0;
  const newSlots: Partial<Record<NewKind, BoardSlotId>> = {};
  for (const [i, [slot, target]] of mandatory.entries()) {
    if (pos !== target) {
      await rollSix(field, target);
      pos = target;
    }
    if (slot === 'switch') await field.getByLabel('ごほうびせん').tap();
    await expect(field).toHaveAttribute('data-phase', 'question');
    await expect(field).toHaveAttribute('data-pos', String(target));
    await expect(questionSlot(field)).toHaveAttribute('data-question-slot', slot);
    await expect(questionSlot(field)).toHaveAttribute('data-question-ordinal', String(i));
    const kind = await solveBoard(field, browserName, true);
    if (kind === 'turntable' || kind === 'cargo') {
      expect(newSlots[kind]).toBeUndefined();
      expect(firstSide).toContain(slot);
      newSlots[kind] = slot;
    }
    if (slot === 'maze') expect(kind).toBe('maze');
    if (slot === 'middle-link') expect(kind).toBe('bridge');
    if (slot === 'final-scan') expect(kind).toBe('camera');
  }
  expect(Object.keys(newSlots).sort()).toEqual(['cargo', 'turntable']);
  expect(newSlots.cargo).not.toBe(newSlots.turntable);
  await expect(field).toHaveAttribute('data-phase', 'complete');
  expect((await run(page)).board).toMatchObject({ v: 3, solved: 10, remaining: 0,
    rolls: [6, 6, 6, 6, 6, 6, 6], completedSlots: mandatory.map(([slot]) => slot) });
  await field.locator('.sg-goal').tap();
  await expect(screen(page, 'theater')).toBeVisible();
  const after = await stored(page);
  expect(after).toMatchObject({ plays: 1, distance: 1, stamps: 1, sugorokuReward: { phase: 'theater', capsuleIndex: 0 },
    spatialScores: { turntable: { seen: 1, first: 1 }, cargo: { seen: 1, first: 1 } } });
  expect(after?.sugoroku).toBeUndefined();
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect(await stored(page)).toMatchObject({ plays: 1, distance: 1, stamps: 1 });
  expect((await stored(page))?.spatialScores).toEqual(after?.spatialScores);
  expect(errors).toEqual([]);
});

test('v8.0 短横の盤：立体だけが描画を所有し、回答後のレールに一枚で戻す', async ({ page, browserName }, info) => {
  test.skip(!/^(chromium-844x320|webkit-844x320)$/.test(info.project.name), '極短横でChrome WebGL・WPE SVGを確認');
  test.setTimeout(150000);
  const cpu = browserName === 'webkit';
  const save = empty('ao');
  save.progressSettings = { preset: 'auto', perTheme: { turntable: 4, cargo: 4 } };
  const start = makeSugorokuRun(save, () => .583, false, 3, 2);
  const q = firstSide.map(slot => seek(start, slot))
    .find(run => currentSugorokuQuestion(run)?.kind === 'cargo');
  if (!q) throw Error('Expected a stable cargo from a legal v8.0 state');
  const errors = await prepare(page, { ...save, sugoroku: q }, cpu);
  const field = await launchBoard(page);
  const current = currentBoardChallenge((await run(page)).board)?.slotId;
  expect(current).toBe(currentBoardChallenge(q.board)?.slotId);
  await expect(field.locator('.sg-map [data-rail-stage]')).toHaveCount(0);
  await expect(field.locator('canvas[data-mission-pair]')).toHaveAttribute('data-mission-pair',cpu ? 'battle' : 'split');
  await expect(panel(page, 'cargo')).toBeVisible();
  await solveBoard(field, browserName, cpu);
  await expect(field).not.toHaveAttribute('data-spatial-active', /.*/);
  if (cpu) {
    await expect(field.locator('.sg-map [data-rail-stage=fallback] svg').first()).toBeVisible();
    await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(0);
  } else {
    await expect(field.locator('.sg-map [data-rail-stage="3d"] canvas[data-shared-webgl]')).toBeVisible({ timeout: 24000 });
    await expect(page.locator('canvas[data-shared-webgl]')).toHaveCount(1);
  }
  expect((await stored(page))?.spatialScores?.cargo).toMatchObject({ seen: 1, first: 1 });
  expect(errors).toEqual([]);
});
