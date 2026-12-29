import { enterGateDigits } from './controls';
import {lineUpTrain} from './turn-helpers';
import { expect, type Locator, type Page } from '@playwright/test';
import {
  currentSugorokuQuestion, startJourney, type Save, type SugorokuRun,
} from '../src/game/save';
import { activePilotKey, newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import {
  boardReducer, currentBoardChallenge, type BoardAction, type BoardSlotId,
} from '../src/game/sugoroku';
import type { ShareQuestion } from '../src/learning/share';
import { isBrain, rotatingKinds } from '../src/learning/curriculum';
import { newFoundation } from '../src/learning/foundation';
import { acknowledgeGate, newJourney, settleJourney } from '../src/game/journeyV1';
import { isComposeAnswer } from '../src/learning/compose';
import { bridgeHint, bridgeMatches, editBridge } from '../src/learning/spatial';
import { strokes } from '../src/learning/strokes';
import { dotPoints, mazeRoute, solveBrain } from './layout';
import { tracePaths } from './trace';
import type { BalanceQuestion } from '../src/learning/balance';
import type { FoldQuestion } from '../src/learning/fold';
import type { StoryQuestion } from '../src/learning/story';
import type { GridMapQuestion } from '../src/learning/gridMap';

export const screen = (page: Page, name: string) => page.locator('[data-screen="' + name + '"]');
export const home = (page: Page) => screen(page, 'home');
const board = (page: Page) => screen(page, 'sugoroku');
export const stored = (page: Page, id: PilotId = 'ao'): Promise<Save | null> =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), pilotSaveKey(id));
export const empty = (id: PilotId): Save => ({
  ...newPilotSave(id), sound: false, voice: false, bgmOn: false, seOn: false, reducedFx: true,
});

export async function enter(page: Page) {
  // Headless WebKit can miss the tap acknowledgement while the home scene
  // replaces the title. Only the title uses the keyboard; play remains touch.
  const launch = screen(page, 'title').locator('.launch');
  if (page.context().browser()?.browserType().name() === 'webkit') await launch.press('Enter', { timeout: 60000 });
  else await launch.tap();
  await expect(home(page)).toBeVisible();
}
export async function prepare(page: Page, save: Save, cpu: boolean, riku?: Save) {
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
export async function toHome(page: Page) {
  const back = page.locator('.topbar .back');
  if (!await home(page).isVisible()) await back.press('Enter');
  const menu = screen(page, 'brain');
  await expect(home(page).or(menu)).toBeVisible();
  if (await menu.isVisible()) await back.press('Enter');
  await expect(home(page)).toBeVisible();
}
export async function parent(page: Page) {
  await page.locator('.topbar .gear').press('Enter');
  const gate = screen(page, 'gate');
  await expect(gate).toBeVisible();
  const factors = (await gate.locator('.gate label').innerText()).match(/\d+/g);
  if (!factors || factors.length !== 2) throw Error('Expected parent gate multiplication');
  await enterGateDigits(gate,String(Number(factors[0]) * Number(factors[1])));
  await gate.locator('.gate button[type=submit]').press('Enter');
  return openParentSettings(page);
}

// v10.1 opens with a read-only summary of both pilots. Existing settings
// scenarios still exercise the selected child's controls through the real UI.
export async function openParentSettings(page: Page) {
  const settings = screen(page, 'settings');
  await expect(settings).toHaveAttribute('data-parent-pilot', 'both');
  const id = await page.locator('.app').getAttribute('data-active-pilot');
  if (id !== 'ao' && id !== 'riku') throw Error('Expected active child');
  await settings.locator('[data-pilot-choice="' + id + '"]').press('Enter');
  await expect(settings).toHaveAttribute('data-parent-pilot', id);
  await settings.locator('[data-parent-tab=settings]').press('Enter');
  await expect(settings.locator('[data-parent-progress]')).toBeVisible();
  for (const name of ['legacy', 'equipment']) {
    const details = settings.locator('details[data-parent-' + name + ']');
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').press('Enter');
  }
  return settings;
}
export async function choosePilot(page: Page, id: PilotId) {
  const button = home(page).locator('[data-pilot-choice="' + id + '"]');
  await button.tap();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(key => localStorage.getItem(key), activePilotKey)).toBe(id);
}
export async function run(page: Page): Promise<SugorokuRun> {
  const value = (await stored(page))?.sugoroku;
  if (!value) throw Error('expected a stored board');
  return value;
}
export function seek(run: SugorokuRun, goal: BoardSlotId) {
  let board = run.board;
  for (let i = 0; i < 115; i++) {
    if (board.v !== 3) throw Error('fixture cannot replace v3 run with another board');
    const here = currentBoardChallenge(board);
    if (here?.slotId === goal) return { ...run, board };
    let action: BoardAction;
    if (board.phase === 'idle') action = { type: 'roll', value: 6 };
    else if (board.phase === 'moving') action = { type: 'step', pos: board.pos, turn: board.turn, segment: board.events?.segment };
    else if (board.phase === 'event') action = { type: 'event', pos: board.pos, turn: board.turn };
    else if (board.phase === 'branch') action = { type: 'choose', branch: 'reward' };
    else if (here) action = { type: 'solve', index: board.solved, slotId: here.slotId };
    else throw Error('board could not reach ' + goal);
    const next = boardReducer(board, action);
    if (next === board) throw Error('reducer rejected legal fixture event');
    board = next;
  }
  throw Error('could not reach ' + goal);
}

// A fresh departure follows the event path. The squares below are question
// positions: the banana (12→11) and wind (23→21) run *after* these gates.
const mandatory = [
  ['departure', 0], ['power', 6], ['switch', 12], ['maze', 17],
  ['middle-scan', 23], ['middle-link', 23], ['rescue', 27], ['outfit', 33],
  ['final-scan', 39], ['final-charge', 39],
] as const satisfies readonly (readonly [BoardSlotId, number])[];
export const questionSlot = (field: Locator) => field.locator('.battle-mission[data-question-slot]');

async function rollSix(field: Locator, target: number) {
  await expect(field).toHaveAttribute('data-phase', 'idle', { timeout: 30000 });
  await expect(field).toHaveAttribute('data-pos', String(target - 6));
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

export async function genuineTarget(target: Locator) {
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
export async function tap(target: Locator) {
  await expect(target).toBeEnabled();
  const at = await genuineTarget(target);
  await target.page().touchscreen.tap(at.x, at.y);
}

type Lesson = ShareQuestion | GridMapQuestion | StoryQuestion | BalanceQuestion | FoldQuestion;
type LessonSolver = (question: Lesson) => Promise<void>;
export async function solveBoard(field: Locator, browserName: string, solveLesson: LessonSolver) {
  const page = field.page(), prev = await run(page);
  const q = currentSugorokuQuestion(prev);
  if (!q || prev.board.v !== 3) throw Error('Expected a legal v3 question');
  const slot = currentBoardChallenge(prev.board)?.slotId;
  if (!slot) throw Error('Missing stable board slot');
  const idx = prev.board.solved;
  const energy=field.locator('.energy-panel');
  const foundationLoad=await energy.isVisible();
  if (prev.learningVersion && !foundationLoad) await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase', 'ready');
  const solved = async () => (await run(page)).board.solved === idx + 1;
  if (foundationLoad) {
    const slots=energy.locator('[data-energy-slot=empty]');
    const missing=await slots.count();
    for(let i=0;i<missing;i++) await slots.first().tap();
  } else if (q.kind === 'share' || q.kind === 'gridMap' || q.kind === 'story' || q.kind === 'balance' || q.kind === 'fold') {
    await solveLesson(q);
  } else if (q.kind === 'turntable' || q.kind === 'cargo') {
    const mission = field.locator('.spatial-mission[data-spatial-kind="' + q.kind + '"]');
    await expect(field).toHaveAttribute('data-spatial-active', 'true');
    await expect(mission.locator('[data-spatial-presentation]')).toHaveAttribute('data-spatial-renderer', browserName === 'webkit' ? 'fallback' : '3d', {timeout:22000});
    await expect(mission).toHaveAttribute('data-spatial-level', '4');
    if(q.kind==='turntable') await (await lineUpTrain(mission,q)).tap();
    else await mission.locator('[data-spatial-choice="' + q.answer + '"]').tap();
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

export async function launchBoard(page: Page, stableDraw?: number) {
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

/** A pilot whose next departure is ride number `serial` of the rotating deck. */
export function beforeRide(fixture: Save, id: PilotId, serial: number): Save {
  let journeyV1 = newJourney(id);
  for (let i = 1; i < serial; i++) {
    const away = startJourney({...fixture, journeyV1}, id);
    const landed = settleJourney(away, away.sugoroku!.journeyRide!)!;
    journeyV1 = acknowledgeGate({...fixture, journeyV1: landed}, id, landed.pendingGate!).journeyV1!;
  }
  expect(journeyV1.lastSettledSerial).toBe(serial - 1);
  return {...fixture, journeyV1, foundationV1: {...newFoundation(id), policy: {numbers: 'off', kana: 'off'}}};
}

async function companion(field: Locator, q: Lesson) {
  if (q.kind === 'balance') await field.locator('[data-balance-choice="' + q.answer + '"]').tap();
  else if (q.kind === 'fold') await field.locator('[data-fold-choice="' + q.answer + '"]').tap();
  else if (q.kind === 'share' && q.level === 1) {
    for (let i = 0; i < Math.min(q.passengers, q.seats); i++) {
      await field.locator('[data-share-passenger="' + i + '"]').tap();
      await field.locator('[data-share-seat="' + i + '"]').tap();
    }
    await field.locator('[data-share-confirm]').tap();
  } else throw Error('No plain solution for ' + q.kind);
}

/** Exercise an ordinary new patrol. Freeze only its initial draw and each die.
 * The ride number picks the themes: take a muted ride where `lesson` meets as
 * few of the other lesson themes as possible, and play those plainly. */
export async function allSix(page: Page, browserName: string, fixture: Save, stableDraw: number,
  lesson: Lesson['kind'], solveLesson: LessonSolver) {
  const others = (serial: number) => {
    const kinds: string[] = mandatory.map(([slot]) => rotatingKinds(serial, false)[slot]);
    return kinds.includes(lesson) ? kinds.filter(kind => ['share', 'gridMap', 'story', 'balance', 'fold'].includes(kind)).length : 9;
  };
  const serial = Array.from({ length: 11 }, (_, i) => i + 1).sort((a, b) => others(a) - others(b))[0];
  const deck = rotatingKinds(serial, false), save = beforeRide(fixture, 'ao', serial);
  const errors = await prepare(page, save, browserName === 'webkit');
  const field = await launchBoard(page, stableDraw);
  const fresh = await run(page);
  expect(fresh).toMatchObject({ seed: Math.floor(stableDraw * 0x100000000), spatialVersion: 8, learningVersion: 1, journeyRide: { serial } });
  expect(fresh.journeyRide?.eventVersion).toBe(1);
  let pos = 0;
  for (const [i, [slot, target]] of mandatory.entries()) {
    if (target !== pos) {
      await rollSix(field, target);
      pos = target;
    }
    if (slot === 'switch') await field.locator('[data-route-choice=reward] .gold').tap(); // named after the world
    await expect(field).toHaveAttribute('data-phase', 'question');
    await expect(field).toHaveAttribute('data-pos', String(target));
    await expect(questionSlot(field)).toHaveAttribute('data-question-slot', slot);
    await expect(questionSlot(field)).toHaveAttribute('data-question-ordinal', String(i));
    expect(await solveBoard(field, browserName, q => q.kind === lesson ? solveLesson(q) : companion(field, q))).toBe(deck[slot]);
  }
  await expect(field).toHaveAttribute('data-phase', 'complete');
  expect((await run(page)).board).toMatchObject({ v: 3, solved: 10, remaining: 0, events: { high: 39, used: 20 },
    rolls: [6, 6, 6, 6, 6, 6, 6], completedSlots: mandatory.map(([slot]) => slot) });
  await field.locator('.sg-goal').tap();
  await expect(screen(page, 'theater')).toBeVisible();
  const scored = await stored(page);
  expect(scored).toMatchObject({ plays: 1, distance: 1, stamps: 1,
    sugorokuReward: { phase: 'theater', capsuleIndex: 0 },
    spatialScores: Object.fromEntries(mandatory.map(([slot]) => deck[slot])
      .filter(kind => ['bridge', 'camera', 'cargo', 'turntable'].includes(kind)).map(kind => [kind, { seen: 1 }])) });
  expect(scored?.sugoroku).toBeUndefined();
  await page.reload({ waitUntil: 'domcontentloaded' });
  const saved = await stored(page);
  expect(saved?.shareProgress).toEqual(scored?.shareProgress);
  expect(saved?.balanceProgress).toEqual(scored?.balanceProgress);
  expect(saved?.foldProgress).toEqual(scored?.foldProgress);
  expect(saved?.storyProgress).toEqual(scored?.storyProgress);
  expect(saved?.gridMapProgress).toEqual(scored?.gridMapProgress);
  expect(await stored(page)).toMatchObject({ plays: 1, distance: 1, stamps: 1 });
  expect(errors).toEqual([]);
  return scored;
}
