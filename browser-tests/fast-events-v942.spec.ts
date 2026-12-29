import { test, expect, type Page, type Locator } from '@playwright/test';
import { pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { currentSugorokuQuestion, readSugorokuRun, startJourney, type Save } from '../src/game/save';
import { boardReducer, currentBoardChallenge, newBoard, type BoardAction, type ExpeditionBoard } from '../src/game/sugoroku';
import { choosePilot, empty, enter, genuineTarget, home, launchBoard, prepare, questionSlot, run, screen, solveBoard, stored, toHome } from './tier1';

const marks = [3, 10, 12, 16, 23, 29, 34];
const speed = '.sg-hasten';
const faces = [6, 6, 6, 6];
const timeout = 35000;

// Feed real inputs to the production reducer up to a specified durable state.
// Neither p/H nor any latch, awarded item, queue or random face is patched.
function checkpoint(dice: number[], at: (b: ExpeditionBoard) => boolean = b => b.phase === 'idle',
  owner: PilotId = 'ao', legacy = false): Save {
  const start = startJourney({ ...empty(owner), reducedFx: false }, owner, () => .583);
  const course = start.sugoroku!;
  if (legacy) {
    // A ticket issued before events existed uses the original v3 board.
    const { eventVersion: _, ...ticket } = course.journeyRide!;
    course.journeyRide = { ...ticket, routeVersion: 1 };
    start.journeyV1 = { v:1, owner, routeVersion:1, serial:1, lastSettledSerial:0, daySeals:[] };
    course.board = newBoard(3);
  }
  let b = course.board;
  for (let i = 0; i < 125; i++) {
    if (b.v !== 3) throw Error('wrong board');
    if (b.turn === dice.length && at(b)) {
      const sugoroku = { ...course, board: b };
      expect(readSugorokuRun(sugoroku)?.board).toEqual(b);
      return { ...start, sugoroku };
    }
    const action: BoardAction = b.phase === 'idle' ? { type: 'roll', value: dice[b.turn] } :
      b.phase === 'moving' ? { type: 'step', pos: b.pos, turn: b.turn, segment: b.events?.segment } :
      b.phase === 'branch' ? { type: 'choose', branch: 'reward' } :
      b.phase === 'event' ? { type: 'event', pos: b.pos, turn: b.turn } :
      b.phase === 'lucky' ? { type: 'lucky', pos: b.pos, turn: b.turn, value: 0 } :
      { type: 'solve', slotId: currentBoardChallenge(b)?.slotId, index: b.solved };
    const next = boardReducer(b, action);
    if (next === b) throw Error('Unreachable stop: ' + JSON.stringify(action));
    b = next;
  }
  throw Error('Checkpoint not reached');
}

async function shot(page: Page, name: string) {
  if (process.env.MK_SHOTS) await page.screenshot({
    path: process.env.MK_SHOTS + '/' + test.info().project.name + '-v942-' + name + '.png', scale: 'css',
  });
}
async function stage(field: Locator, svg: boolean, legacy = false) {
  const scene = field.locator(svg ? '[data-rail-stage=fallback]' : '[data-rail-stage="3d"]');
  await expect(scene).toBeVisible({ timeout });
  if (!svg) {
    await expect(scene.locator('canvas[data-shared-webgl]')).toHaveAttribute('data-rail-fps', /\d+/, { timeout });
    if (!legacy) await expect(scene.locator('canvas[data-rail-events]')).toHaveAttribute('data-rail-events', '7');
  }
  await expect(scene.locator('[data-rail-number] text')).toHaveText(Array.from({ length: 38 }, (_, i) => String(i + 1)));
  if (svg) await expect(scene.locator('[data-svg-event]')).toHaveCount(legacy ? 0 : marks.length);
  await expect(scene.locator('[data-rail-mark][data-event-kind]')).toHaveCount(legacy ? 0 : marks.length);
  if (!legacy) expect(await scene.locator('[data-rail-mark][data-event-kind]').evaluateAll(nodes =>
    nodes.map(node => Number(node.getAttribute('data-rail-mark'))).sort((a,b) => a-b))).toEqual(marks);
}
async function begin(page: Page, ao: Save, svg: boolean, riku = empty('riku')) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    const seen = new Set<WebGL2RenderingContext>();
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      const ctx = Reflect.apply(get, this, [kind, ...args]);
      if (ctx && kind === 'webgl2') seen.add(ctx);
      return ctx;
    } as typeof get;
    Object.defineProperty(window, '__contexts942', { get: () => seen.size });
  });
  await prepare(page, ao, svg, riku);
  const field = await launchBoard(page);
  // In SVG mode the first question takes the place of the board.
  if (ao.sugoroku?.board.phase !== 'question') await stage(field, svg);
  return field;
}
test.afterEach(async ({ page, browserName }) => {
  expect(await page.pageErrors()).toEqual([]);
  expect(await page.evaluate(() => Reflect.get(window, '__contexts942'))).toBe(browserName === 'webkit' ? 0 : 1);
});

async function resume(page: Page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await enter(page);
  return launchBoard(page);
}
async function idle(field: Locator, pos: number, high: number, used: number) {
  await expect(field).toHaveAttribute('data-phase', 'idle', { timeout });
  await expect(field).toHaveAttribute('data-pos', String(pos));
  await expect(field).toHaveAttribute('data-high', String(high));
  await expect(field.locator(speed)).toHaveCount(0);
  expect((await run(field.page())).board).toMatchObject({ pos, remaining: 0, events: { high, used } });
  const activated = marks.filter((_, i) => used & (1 << i));
  await expect(field.locator('[data-rail-mark][data-event-used=true]')).toHaveCount(activated.length);
  await expect(field.locator('[data-rail-number][data-high-reached=true]')).toHaveCount(high);
  if (await field.locator('[data-rail-stage=fallback]').count()) {
    expect(await field.locator('[data-svg-event][data-dim=true]').evaluateAll(nodes =>
      nodes.map(n => Number(n.getAttribute('data-svg-event'))))).toEqual(activated);
  } else await expect(field.locator('canvas[data-rail-events]')).toHaveAttribute('data-event-bits', String(used));
}
// Draw on the genuine control only. The second activation must not reroll.
async function draw(button: Locator, value: number, limit = 6) {
  await genuineTarget(button);
  await button.evaluate((node, sample) => {
    const random = Math.random;
    try {
      Math.random = () => sample;
      const control = node.querySelector('input') ?? node as HTMLElement;
      control.click(); control.click();
    } finally { Math.random = random; }
  }, (value - .25) / limit);
}
async function roll(field: Locator, value: number, limit = 6) {
  await expect(field).toHaveAttribute('data-dice-limit', String(limit));
  await draw(field.locator('.sg-die'), value, limit);
}

// Record on mutation, not by polling: a software GPU can take longer than
// a pip to answer a round trip. No timer, RAF or renderer is replaced.
async function watch(field: Locator) {
  return field.evaluateHandle(root => {
    const labels = [...root.querySelectorAll('[data-rail-number] text')];
    const reads: string[] = [], times: number[] = [], pips: string[] = [], reverse: number[] = [];
    const scenes = new Set<string>(), problems = new Set<string>();
    let top = '', first = '', second = '', fast = false, observing = false;
    const start = performance.now();
    const sample = () => {
      const data = (root as HTMLElement).dataset;
      if (root.querySelector('[data-answer-scaffold][data-phase=observing]')) observing = true;
      if (data.phase === 'event' || data.phase === 'lucky') scenes.add(data.pos!);
      if (data.phase !== 'moving') return;
      if (data.speed === 'fast') fast = true;
      if (labels.length !== 38 || labels.some((node, i) => !node.isConnected || node.textContent !== String(i+1)))
        problems.add('plates lost');
      if (root.querySelector('.sg-die:enabled,.sg-die input:enabled')) problems.add('live roller');
      const die = root.querySelector<HTMLElement>('.sg-dice');
      const vehicle = root.querySelector('canvas[data-rail-at],[data-train]');
      const pos = Number(vehicle?.getAttribute('data-rail-at'));
      if (data.direction === '-1' && Number.isInteger(pos) && reverse.at(-1) !== pos) reverse.push(pos);
      if (!die) return;
      const stage = die.dataset.read!;
      if (stage !== reads.at(-1)) {
        reads.push(stage); times.push(Math.round(performance.now() - start));
        const lit = [...die.querySelectorAll('[data-top] [data-lit]')].map(el => el.getAttribute('data-group')).join('');
        if (stage === 'first') first = lit;
        if (stage === 'second') second = lit;
        if (stage === 'number') top = [...die.querySelectorAll('[data-value]')].map(el => el.getAttribute('data-value')).join('');
      }
      if (stage === 'moving' && root.hasAttribute('data-dice-landed') &&
        Number(root.querySelector('[data-step-reached]')?.getAttribute('data-step-pos')) === pos) {
        const next = [pos, die.dataset.counted, root.querySelectorAll('[data-slot][data-lit]').length].join(':');
        if (pips.at(-1) !== next) pips.push(next);
      }
    };
    const observer = new MutationObserver(sample);
    observer.observe(root, { subtree: true, attributes: true, childList: true });
    return () => {
      observer.disconnect();
      return { reads, times, top, first, second, pips, fast, reverse, observing, scenes: [...scenes], problems: [...problems] };
    };
  });
}

for (const quick of [false, true]) {
  test('v9.4.2 ' + (quick ? '早送り' : '通常') + '：六の点と列車は一対一、連打しても一投で迷路へ', async ({ page, browserName }) => {
    const field = await begin(page, checkpoint([6,6]), browserName === 'webkit');
    await idle(field, 11, 12, 4);
    const record = await watch(field);
    await roll(field, 6);
    if (quick) {
      const button = field.locator(speed);
      await expect(button).toBeEnabled();
      await genuineTarget(button);
      await button.tap();
    }
    await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'maze', { timeout });
    await expect(field.locator('svg.maze-board')).toBeVisible();
    const trace = await record.evaluate(read => read());
    console.log('six → maze', quick ? 'fast' : 'normal', trace.times, trace.pips);
    expect(trace.problems).toEqual([]);
    expect(trace.fast).toBe(quick);
    expect(trace.observing).toBe(true);
    expect(trace.reads).toEqual(['rolling', 'spots', 'first', 'second', 'number', 'moving']);
    expect([trace.top, trace.first, trace.second]).toEqual(['123456', '111', '222']);
    expect(trace.pips).toEqual([1,2,3,4,5,6].map(n => [11 + n, n, n].join(':')));
    expect((await run(page)).board).toMatchObject({ rolls: [6,6,6], pos: 17, batch: 'maze', events: { high: 17, used: 4 } });
    await expect(field.locator(speed)).toHaveCount(0);
  });
}

test('v9.4.2 虹：星と小さいさいころは二者択一。再起動・交代・追加の十二で滑らない', async ({ page, browserName }) => {
  const svg = browserName === 'webkit';
  const field = await begin(page, checkpoint([6,2]), svg, checkpoint([6,4], b => b.phase === 'lucky', 'riku'));
  await roll(field, 2);
  await expect(field).toHaveAttribute('data-phase', 'lucky', { timeout });
  const star = field.locator('[data-lucky=star]'), bonus = field.locator('[data-lucky=roll]');
  await genuineTarget(star); await genuineTarget(bonus);
  await expect(field.locator('.sg-event-dock')).toHaveText('');
  await expect(field.locator('.sg-die,' + speed)).toHaveCount(0);
  await shot(page, 'lucky');
  const before = (await run(page)).board;
  await resume(page);
  await stage(field, svg);
  expect((await run(page)).board).toEqual(before);
  const record = await watch(field);
  await draw(bonus, 2, 3);
  await idle(field, 12, 12, 2);
  const trace = await record.evaluate(read => read());
  expect(trace.top).toBe('123321');
  expect(trace.problems).toEqual([]);
  expect(trace.pips).toEqual(['11:1:1','12:2:2']);
  const ao = await run(page);
  expect(ao.board).toMatchObject({ rolls: [6,2,2], events: { mini: 2, star: false } });
  await toHome(page);
  await choosePilot(page, 'riku');
  await launchBoard(page);
  await expect(star).toBeVisible();
  await star.tap();
  await expect(field).toHaveAttribute('data-phase', 'idle', { timeout });
  expect((await stored(page, 'riku'))?.sugoroku?.board).toMatchObject({ rolls: [6,4], pos: 10, events: { mini: 0, star: true } });
  expect((await run(page)).board).toEqual(ao.board);
});

test('v9.4.2 風で二歩戻る → 同じ風を踏む → 救援 → 加速 → 装備。再開しても一回ずつ', async ({ page, browserName }) => {
  const svg = browserName === 'webkit';
  const field = await begin(page, checkpoint([6,6,6,3]), svg);
  const record = await watch(field);
  await roll(field, 3);
  await idle(field, 21, 23, 20);
  const trace = await record.evaluate(read => read());
  expect(trace.problems).toEqual([]);
  expect(trace.scenes).toEqual(['23']);
  expect(trace.reverse.slice(-2)).toEqual([22,21]);
  await shot(page, 'wind');
  await resume(page);
  await stage(field, svg);
  const again = await watch(field);
  await roll(field, 2);
  await idle(field, 23, 23, 20);
  expect((await again.evaluate(read => read())).scenes).toEqual([]);
  await roll(field, 6);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'rescue', { timeout });
  const rescue = await run(page);
  expect(rescue.board).toMatchObject({ pos: 29, events: { used: 20, high: 29 } });
  await resume(page);
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase', 'ready', { timeout });
  expect((await run(page)).board).toEqual(rescue.board);
  const q = currentSugorokuQuestion(rescue);
  if (q?.kind !== 'cargo') throw Error('expected real cargo at the rescue gate');
  await field.locator('[data-spatial-choice="'+q.answer+'"]').tap();
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'outfit', { timeout });
  expect((await run(page)).board).toMatchObject({
    pos: 32, events: { high: 32, used: 52 }, rolls: [6,6,6,3,3,2,6],
    completedSlots: ['departure','power','switch','maze','middle-scan','middle-link','rescue'],
  });
});

test('v9.4.2 泡は次の一投だけ。小さい面・三歩・寄り道後に元のさいころ', async ({ page, browserName }) => {
  const field = await begin(page, checkpoint([6,6,4]), browserName === 'webkit');
  await roll(field, 1);
  await idle(field, 16, 16, 12);
  await expect(field.locator('svg.sg-bubble-die')).toBeVisible();
  await shot(page, 'bubble');
  await resume(page);
  await stage(field, browserName === 'webkit');
  const record = await watch(field);
  await roll(field, 3, 3);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'detour-second', { timeout });
  const trace = await record.evaluate(read => read());
  expect(trace.top).toBe('123321');
  expect(trace.pips).toEqual(['17:1:1','18:2:2','19:3:3']);
  const at19 = await run(page);
  expect(at19.board).toMatchObject({ pos: 19, rolls: [6,6,4,1,3], events: { bubble: false, smallDie: true } });
  const q = currentSugorokuQuestion(at19);
  if (q?.kind !== 'balance') throw Error('expected balance at the detour');
  await expect(field.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready', { timeout });
  await field.locator('[data-balance-choice="'+q.answer+'"]').tap();
  await idle(field, 19, 19, 12);
  await expect(field).toHaveAttribute('data-dice-limit', '6');
  await expect(field.locator('svg.sg-bubble-die')).toHaveCount(0);
});

for (const [dice, face, pos, bits] of [[[2], 1, 5, 1], [[...faces, 6, 6], 1, 34, 84]] as const) {
  test('v9.4.2 乗車中の再読込：' + (pos === 5 ? '加速は寄り道を発生させない' : '踏切で休みにならない'), async ({ page, browserName }) => {
    const field = await begin(page, checkpoint([...dice]), browserName === 'webkit');
    await roll(field, face);
    // The draw is durable even if the tab closes before the result.
    expect((await run(page)).board).toMatchObject({ rolls: [...dice, face], remaining: face });
    await resume(page);
    await idle(field, pos, pos, bits);
    expect((await run(page)).board).toMatchObject({ rolls: [...dice, face] });
    await shot(page, String(pos));
  });
}

test('v9.4.2 旧旅券は十二で止まり、新規旅券のバナナだけが一回戻す', async ({ page, browserName }) => {
  const svg = browserName === 'webkit';
  const field = await begin(page, checkpoint([6,2]), svg, checkpoint([6,2], undefined, 'riku', true));
  await roll(field, 4);
  await idle(field, 11, 12, 4);
  await roll(field, 1);
  await idle(field, 12, 12, 4);
  const before = await run(page);
  await toHome(page);
  await choosePilot(page, 'riku');
  await launchBoard(page);
  await stage(field, svg, true);
  await roll(field, 4);
  await expect(field).toHaveAttribute('data-phase', 'idle', { timeout });
  await expect(field).toHaveAttribute('data-pos', '12');
  await resume(page);
  const ticket = (await stored(page, 'riku'))!.sugoroku!;
  expect(ticket.journeyRide).toMatchObject({ owner: 'riku', worldId: 'ocean', serial: 1 });
  expect(ticket.journeyRide?.eventVersion).toBeUndefined();
  expect(ticket.board).not.toHaveProperty('events');
  expect(ticket.board).toMatchObject({ rolls: [6,2,4], pos: 12 });
  expect((await run(page)).board).toEqual(before.board);
});

test('v9.4.2 保存失敗：追加の目を引き直さず、再試行後も一歩ずつ', async ({ page, browserName }) => {
  const field = await begin(page, checkpoint([6,4], b => b.phase === 'lucky'), browserName === 'webkit');
  const previous = (await run(page)).board;
  const undo = await page.evaluateHandle(key => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, value) {
      if (k === key) throw new DOMException('quota', 'QuotaExceededError');
      set.call(this, k, value);
    };
    return () => { Storage.prototype.setItem = set; };
  }, pilotSaveKey('ao'));
  await draw(field.locator('[data-lucky=roll]'), 3, 3);
  const retry = page.locator('[data-board-retry]');
  await expect(retry).toBeVisible();
  expect((await run(page)).board).toEqual(previous);
  await undo.evaluate(restore => restore());
  await retry.tap();
  await idle(field, 13, 13, 2);
  expect((await run(page)).board).toMatchObject({ rolls: [6,4], events: { mini: 3, star: false } });
});

test('v9.4.2 星一個はこの乗車の操縦だけ。再読込でも二重加算なし', async ({ page, browserName }) => {
  const save = checkpoint([6,4,5,6,6,6,6], b => b.phase === 'complete');
  const field = await begin(page, save, browserName === 'webkit');
  await field.locator('.sg-goal').tap();
  const pilot = screen(page,'pilot');
  await expect(screen(page,'theater').or(pilot)).toBeVisible();
  await page.evaluate(() => {
    const skip = document.querySelector<HTMLElement>('.movie-skip .tap');
    (skip?.querySelector('input') ?? skip)?.click();
  });
  for (let i = 0; i < 2; i++) {
    if (i) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enter(page);
      await home(page).locator('.patrol').tap();
    }
    await expect(pilot).toHaveAttribute('data-ride-star', 'true', { timeout });
    await expect(pilot).toHaveAttribute('data-charge', '1');
    await expect(pilot.locator('[data-lit=true]')).toHaveCount(1);
    expect((await stored(page))?.sugorokuReward).toMatchObject({ qualityTier: 0, phase: 'pilot', rideStar: true });
  }
  await pilot.locator('.pilot-top .tap').first().tap();
  await pilot.locator('.pilot-top .tap').first().tap();
  await expect(screen(page, 'capsule')).toHaveAttribute('data-automatic', 'true', { timeout });
  const paid = (await stored(page))!;
  expect(paid.sugorokuReward?.rideStar).toBeUndefined();
  expect(paid.progressionV91).toMatchObject({ patrols: 1, stamps: 0, boost: 0, vouchers: 0, cores: 0 });
  expect(paid.autoGachaV100).toMatchObject({ owner:'ao', count:1 });
  expect(paid.sugorokuReward?.drops).toHaveLength(1);
  expect((await stored(page, 'riku'))?.sugorokuReward).toBeUndefined();
});


test('v9.4.2 全7マスと寄り道3駅を実走し、迷路を含む13問で森を開通', async ({ page, browserName }, info) => {
  test.skip(!info.project.name.endsWith('390x844'), '標準縦');
  test.setTimeout(300000);
  const save = empty('ao');
  save.progressSettings = { preset:'auto', perTheme:{ balance:3, turntable:4, cargo:4, bridge:3, camera:4 } };
  const field = await begin(page, startJourney(save, 'ao', () => .47), browserName === 'webkit');
  const faces = [3,1,4,2,5,1,6,5,3,2,4];
  const slots: string[] = [];
  for (let i = 0; i < 30; i++) {
    await expect(field).toHaveAttribute('data-phase', /^(idle|question|branch|lucky|complete)$/, { timeout });
    const { board } = await run(page);
    if (board.v !== 3) throw Error('Expected expedition');
    if (board.phase === 'complete') break;
    if (board.phase === 'idle') {
      if (!board.turn) await stage(field, browserName === 'webkit');
      expect(board.turn).toBeLessThan(faces.length);
      await roll(field, faces[board.turn], board.events?.bubble ? 3 : 6);
    } else if (board.phase === 'branch') await field.getByLabel('ごほうびせん').tap();
    else if (board.phase === 'lucky') await field.locator('[data-lucky=star]').tap();
    else if (board.phase === 'question') {
      const slot = currentBoardChallenge(board)!.slotId;
      expect(slots).not.toContain(slot);
      slots.push(slot);
      const kind = await solveBoard(field, browserName, async q => {
        if (q.kind !== 'balance' && q.kind !== 'fold') throw Error('Unexpected lesson ' + q.kind);
        await field.locator('[data-' + q.kind + '-choice="' + q.answer + '"]').tap();
      });
      if (slot === 'maze') expect(kind).toBe('maze');
    }
  }
  expect(slots).toContain('maze');
  expect((await run(page)).board).toMatchObject({
    phase:'complete', pos:38, rolls:faces, solved:13, completedSlots:slots, events:{ high:38, used:127 },
  });
  await field.locator('.sg-goal').tap();
  await expect(screen(page, 'theater')).toBeVisible();
  expect((await stored(page))?.journeyV1?.pendingGate).toMatchObject({ from:'ocean', to:'dino', serial:1 });
});
