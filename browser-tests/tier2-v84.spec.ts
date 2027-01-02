import { expect, test, type Locator, type Page } from '@playwright/test';
import { currentSugorokuQuestion, makeSugorokuRun, type Save } from '../src/game/save';
import { pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { tier2QuestionFor, type Tier2Kind as Kind, type Tier2Question as Q } from '../src/game/tier2Practice';
import {
  allSix, choosePilot, empty, enter, genuineTarget, home, launchBoard, parent, prepare,
  questionSlot, run, screen, seek, stored, tap, toHome,
} from './tier1';

const kinds = ['balance', 'fold'] as const;
const draws = { balance: .47, fold: .18 };
const short = /^(chromium|webkit)-(375x560|375x667|667x375|844x320)$/;
const session = (page: Page) => screen(page, 'tier2-practice');
const mission = (page: Page, kind: Kind) => page.locator('[data-' + kind + '-mission]');
const pick = (m: Locator, kind: Kind, i: number) => m.locator('[data-' + kind + '-choice="' + i + '"]');
const exercise = (s: Save | null, k: Kind) => k === 'balance' ? s?.balanceExercise : s?.foldExercise;
const record = (s: Save | null, k: Kind) => k === 'balance' ? s?.balanceProgress : s?.foldProgress;
const other = (kind: Kind) => kind === 'balance' ? 'fold' : 'balance';

async function launch(page: Page, kind: Kind) {
  await home(page).locator('.brain-link').tap();
  const lab = screen(page, 'brain');
  const menu=lab.locator('details');
  if(await menu.getAttribute('open')===null)await menu.locator('summary').tap();
  const entry = (id: string) => lab.locator('[data-' + id + '-launch]');
  for (const id of ['share', 'gridmap', 'story', ...kinds]) {
    const target=entry(id);
    await target.scrollIntoViewIfNeeded();
    await genuineTarget(target);
  }
  await tap(entry(kind));
  await expect(session(page)).toHaveAttribute('data-tier2-kind', kind);
}

async function practice(page: Page, kind: Kind, level: number, pilot: PilotId = 'ao') {
  await launch(page, kind);
  await expect(session(page)).toHaveAttribute('data-level', String(level));
  const cursor = exercise(await stored(page, pilot), kind);
  if (!cursor) throw Error('Missing ' + kind + ' exercise');
  const q = tier2QuestionFor(kind, cursor);
  expect(q.level).toBe(level);
  await check(page, q);
  return q;
}

async function check(page: Page, q: Q) {
  const k = q.kind, m = mission(page, k);
  await expect(m).toHaveAttribute('data-' + k + '-phase', 'play');
  await expect(m).toHaveAttribute('data-' + k + '-mode', q.mode);
  await expect(m).toHaveAttribute('data-' + k + '-level', String(q.level));
  const copy = await m.evaluate(el => [(el as HTMLElement).innerText,
    ...[...el.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label'))].join(' '));
  expect(copy).not.toMatch(/\p{Script=Han}/u);
  await expect(m.locator('h1')).toBeInViewport({ ratio: .97 });
  await expect(m.locator('[data-' + k + '-listen]')).toBeInViewport({ ratio: .97 });
  await genuineTarget(m.locator('[data-' + k + '-hint]'));
  const n = q.kind === 'balance' ? q.options.length : q.choices.length;
  await expect(m.locator('[data-' + k + '-choice]')).toHaveCount(n);
  for (let i = 0; i < n; i++) await genuineTarget(pick(m, k, i));
  if (q.kind === 'balance') {
    const scales = m.locator('[data-balance-scale]');
    await expect(scales).toHaveCount(q.level < 3 ? 1 : 2);
    for (const [i, clue] of q.clues.entries()) {
      const scale = scales.nth(i);
      await expect(scale).toBeInViewport({ ratio: .97 });
      const slope = await scale.evaluate(el => {
        const y = (s: string) => el.querySelector('[data-balance-pan="' + s + '"]')!.getBoundingClientRect().top;
        return Math.sign(Math.round(y('left') - y('right'))) || 0;
      });
      expect(slope).toBe(Math.sign(clue.left.weight - clue.right.weight));
    }
  }
}

// Read live SVG only while the current question is still mounted and not yet
// advanced. A correct choice written to storage alone cannot satisfy this test.
async function solve(page: Page, q: Q, reduced: boolean, pilot: PilotId = 'ao') {
  const m = mission(page, q.kind);
  const watch = await m.evaluateHandle((root, { key, kind }) => {
    const read = () => JSON.parse(localStorage.getItem(key) ?? '{}');
    const board = !!root.closest('[data-screen=sugoroku]');
    const initial = read().sugoroku?.board.solved;
    const visible = (e: Element | null) => {
      const r = e?.getBoundingClientRect();
      return !!r && r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 &&
        r.top >= -1 && r.bottom <= innerHeight + 1;
    };
    const result = { verified: false, intermediate: false, pair: false, slopes: [] as number[],
      cargo: [] as (string|null)[], blocks: 0, heights: [] as number[],
      dots: [] as number[], diamonds: [] as number[], clipped: false };
    let frame = 0;
    function paint() {
      if (!root.isConnected) return;
      frame = requestAnimationFrame(paint);
      if (root.getAttribute('data-' + kind + '-phase') !== 'reveal') return;
      const state = read();
      if (board ? initial !== state.sugoroku?.board.solved : state[kind + 'Exercise']?.answered) return;
      const done = root.matches('[data-' + kind + '-verified=true]') ||
        !!root.querySelector('[data-' + kind + '-verified=true]');
      if (kind === 'balance') {
        const scale = root.querySelector('[data-balance-scale]');
        const pan = (side: string) => scale?.querySelector('[data-balance-pan="' + side + '"]');
        const a = pan('left'), b = pan('right');
        if (!a || !b || !visible(scale)) return;
        const slope = Math.round(a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        if (result.slopes.at(-1) !== slope) result.slopes.push(slope);
        // The Lv4 equality key has its own two miniatures. Inspect only
        // cargo in the group beside each actual left/right tray rectangle.
        const parcels = [...scale!.querySelectorAll('[data-balance-pan] ~ g [data-balance-cargo]')];
        if (parcels.length) {
          const y = Math.round(parcels[0].getBoundingClientRect().top * 10);
          if (result.heights.at(-1) !== y) result.heights.push(y);
        }
        if (done && visible(a) && visible(b)) {
          result.cargo = parcels.map(el => el.getAttribute('data-balance-cargo'));
          result.blocks = scale!.querySelectorAll('[data-balance-block]').length;
          result.verified = true;
        }
      } else {
        if (visible(root.querySelector('[data-fold-frame=moving]'))) result.intermediate = true;
        const after = root.querySelector('[data-fold-frame=after]');
        const proof = after?.querySelector('[data-fold-proof]');
        if (!done || !proof || !visible(after)) return;
        result.pair = visible(root.querySelector('[data-fold-frame=before]'));
        const cells = (name: string) => [...proof.querySelectorAll('[data-fold-' + name + ']')].map(dot => {
          if (!visible(dot)) result.clipped = true;
          return Number(dot.getAttribute('data-fold-' + name));
        }).sort((a, b) => a - b);
        result.dots = cells('dot');
        result.diamonds = cells('diamond');
        result.verified = true;
      }
    }
    paint();
    return () => { cancelAnimationFrame(frame); return result; };
  }, { key: pilotSaveKey(pilot), kind: q.kind });
  await tap(pick(m, q.kind, q.answer));
  await expect(m).toHaveCount(0, { timeout: 30000 });
  const seen = await watch.evaluate(stop => stop());
  await watch.dispose();
  expect(seen.verified, JSON.stringify(seen)).toBe(true);
  if (q.kind === 'balance') {
    expect(Math.sign(seen.slopes.at(-1)!) || 0).toBe(Math.sign(q.proof.left.weight - q.proof.right.weight));
    if (q.mode === 'unit') expect(seen.blocks).toBe(q.proof.left.weight * 2);
    else expect(seen.cargo).toEqual([q.proof.left.cargo, q.proof.right.cargo]);
    // For an exactly level prediction the parcels drop but the beam must not tilt.
    const level = q.mode === 'equal' && q.proof.left.weight === q.proof.right.weight;
    if (reduced || level) expect(seen.slopes).toHaveLength(1);
    if (!reduced) expect(level ? seen.heights.length : seen.slopes.length).toBeGreaterThan(1);
  } else {
    expect(seen.pair).toBe(reduced);
    expect(seen.intermediate).toBe(!reduced);
    expect(seen.clipped).toBe(false);
    expect(seen.dots).toEqual(q.choices[q.answer].dots);
    expect(seen.diamonds).toEqual(q.choices[q.answer].diamonds);
  }
}

function observation(q: Q, first: boolean) {
  const evidence = { independent: Number(first), supported: Number(!first) };
  return { [q.level]: { ...evidence, completed: 1, recent: [first], byMode: { [q.mode]: evidence } } };
}

for (const kind of kinds) {
  for (const level of [1, 2, 3, 4] as const) {
    test('v8.4 ' + kind + ' Lv' + level + '：実タッチで予想・確かめてから記録', async ({ page }, info) => {
      test.skip(!short.test(info.project.name), '小型縦と短横');
      test.setTimeout(120000);
      const ao = empty('ao');
      ao.progressSettings = { preset: 'auto', perTheme: { [kind]: level } };
      ao.reducedFx = /667x375|844x320/.test(info.project.name);
      const errors = await prepare(page, ao, true);
      let q = await practice(page, kind, level);
      const m = mission(page, kind);
      if (level === 2 || level === 4) {
        if (level === 2) await tap(pick(m, kind, q.answer ? 0 : 1));
        else await tap(m.locator('[data-' + kind + '-hint]'));
        const flag = level === 2 ? 'wrong' : 'assisted';
        await expect.poll(async () => exercise(await stored(page), kind)?.progress?.[flag]).toBe(true);
        expect(record(await stored(page), kind)).toBeUndefined();
        await expect(m).toHaveAttribute('data-' + kind + '-phase', 'play');
        if (level === 2) {
          await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-revision', '1');
          const original = q;
          q = tier2QuestionFor(kind, exercise(await stored(page), kind)!);
          expect(q.id).not.toBe(original.id);
          expect(q.mode).toBe(original.mode);
          await check(page, q);
        }
      }
      await solve(page, q, ao.reducedFx);
      await expect(session(page).locator('.cog-result')).toBeVisible();
      const completed = await stored(page);
      expect(record(completed, kind)).toEqual(observation(q, level % 2 === 1));
      expect(record(completed, other(kind))).toBeUndefined();
      expect(completed?.cognitiveDaily).toBe(1);
      if (level === 4) {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enter(page);
        await launch(page, kind);
        await expect(session(page).locator('.cog-result')).toBeVisible();
        expect(record(await stored(page), kind)).toEqual(record(completed, kind));
        await session(page).locator('.cog-result-actions .tap').tap();
        await expect(m).toHaveAttribute('data-' + kind + '-phase', 'play');
        const next = exercise(await stored(page), kind)!;
        expect(tier2QuestionFor(kind, next).id).not.toBe(q.id);
      }
      expect(errors).toEqual([]);
    });
  }

  test('v8.4 全6：' + kind + '・めいろ・4立体を含む10問と報酬1回', async ({ page, browserName }, info) => {
    test.skip(!/^(chromium|webkit)-390x844$/.test(info.project.name), '標準縦');
    test.setTimeout(460000);
    const ao = empty('ao');
    const level = kind === 'balance' ? 3 : 4;
    ao.progressSettings = { preset: 'auto', perTheme: { [kind]: level, turntable: 4, cargo: 4, bridge: 3, camera: 4 } };
    const scored = await allSix(page, browserName, ao, draws[kind], kind, async q => {
      if (q.kind !== kind || q.level !== level) throw Error('Incorrect manual board level');
      await check(page, q);
      await solve(page, q, true);
    });
    expect(record(scored, kind)?.[level]).toMatchObject({ completed: 1, independent: 1, supported: 0 });
    expect(record(scored, other(kind))).toBeUndefined();
  });

  test('v8.4 短横の盤：' + kind + ' 誤答を再開、正解は一度だけ', async ({ page }, info) => {
    test.skip(!/^(chromium|webkit)-844x320$/.test(info.project.name), '最小高');
    test.setTimeout(160000);
    const ao = empty('ao');
    ao.reducedFx = false;
    ao.progressSettings = { preset: 'auto', perTheme: { [kind]: 4 } };
    ao.sugoroku = seek(makeSugorokuRun(ao, () => draws[kind]), 'rescue');
    const q = currentSugorokuQuestion(ao.sugoroku);
    if (q?.kind !== kind || q.level !== 4) throw Error('Incorrect rescue question');
    const errors = await prepare(page, ao, true, empty('riku'));
    const field = await launchBoard(page);
    await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'rescue');
    await expect(field).toHaveAttribute('data-tier2-active', kind);
    await expect(field.locator('.sg-checkpoint-name')).toContainText(kind === 'balance' ? 'けいりょうじょ' : 'おりがみ');
    await check(page, q);
    await tap(pick(mission(page, kind), kind, q.answer ? 0 : 1));
    await expect.poll(async () => (await run(page)).tier2Input?.wrong).toBe(true);
    const mid = await run(page);
    expect(record(await stored(page), kind)).toBeUndefined();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await enter(page);
    await launchBoard(page);
    expect(await run(page)).toEqual(mid);
    await check(page, q);
    await solve(page, q, false);
    await expect.poll(async () => (await run(page)).board.solved).toBe(mid.board.solved + 1);
    expect((await run(page)).tier2Input).toBeUndefined();
    expect(record(await stored(page), kind)).toEqual(observation(q, false));
    expect(record(await stored(page, 'riku'), kind)).toBeUndefined();
    expect(errors).toEqual([]);
  });
}

test('v8.4 保護者：自動と手動・二つの観察カードと実物ヒントを二人で分離', async ({ page }, info) => {
  test.skip(!/^(chromium|webkit)-(375x667|667x375)$/.test(info.project.name), '縦横');
  test.setTimeout(190000);
  // Distinctive test names avoid matching the middle of a word like 量りくらべ.
  const errors = await prepare(page, { ...empty('ao'), name: 'あおいろ' }, true, { ...empty('riku'), name: 'そらいろ' });
  await expect(home(page).locator('.version')).toHaveText('v14.0.1');
  const settings = await parent(page);
  await expect(settings.locator('[data-progress-theme]')).toHaveCount(20);
  const menu = settings.locator('[data-progress-themes]');
  const card = (k: Kind) => settings.locator('[data-' + k + '-observations]');
  const row = (k: Kind, level: number) => card(k).locator('[data-' + k + '-observation-level="' + level + '"]');
  async function set(kind: Kind, value: string) {
    if (await menu.getAttribute('open') === null) await menu.locator('summary').tap();
    const selector = menu.locator('[data-progress-theme=' + kind + ']');
    await selector.selectOption(value);
    await expect(selector).toHaveValue(value);
  }
  async function select(id: PilotId) {
    await settings.locator('[data-pilot-choice=' + id + ']').tap();
    await expect(settings).toHaveAttribute('data-parent-pilot', id);
  }
  for (const k of kinds) {
    await expect(card(k)).toBeVisible();
    await expect(card(k)).not.toContainText(/ランキング|順位|偏差値|きょうだい|あおいろ|そらいろ|%|％/);
    await expect(card(k).locator('[data-' + k + '-home-tip="1"]')).toContainText(k === 'balance' ? 'スポンジ' : '透ける紙');
    await set(k, '3');
    await set(k, 'auto');
  }
  await set('fold', '2');
  await select('riku');
  await set('balance', '3');
  await set('fold', '4');
  await expect(page.locator('main')).toHaveAttribute('data-pilot', 'ao');
  expect((await stored(page))?.progressSettings?.perTheme).toMatchObject({ balance: 'auto', fold: 2 });
  expect((await stored(page, 'riku'))?.progressSettings?.perTheme).toMatchObject({ balance: 3, fold: 4 });
  await toHome(page);
  const a = await practice(page, 'balance', 1);
  await solve(page, a, true);
  await toHome(page);
  const before = await stored(page);
  await choosePilot(page, 'riku');
  const b = await practice(page, 'fold', 4, 'riku');
  await tap(mission(page, 'fold').locator('[data-fold-hint]'));
  await solve(page, b, true, 'riku');
  await toHome(page);
  await parent(page);
  await expect(settings).toHaveAttribute('data-parent-pilot', 'riku');
  await expect(row('balance', 1)).toHaveAttribute('data-balance-observation-status', 'unobserved');
  await expect(row('fold', 4)).toHaveAttribute('data-fold-observation-status', 'supported');
  await expect(row('fold', 4).locator('[data-fold-count=supported]')).toHaveText('1問');
  await expect(card('fold').locator('[data-fold-home-tip="4"]')).toContainText('穴を2つ');
  await select('ao');
  await expect(row('balance', 1)).toHaveAttribute('data-balance-observation-status', 'independent');
  await expect(row('balance', 1).locator('[data-balance-count=independent]')).toHaveText('1問');
  await expect(row('fold', 4)).toHaveAttribute('data-fold-observation-status', 'unobserved');
  expect(await stored(page)).toEqual(before);
  expect((await stored(page, 'riku'))?.foldProgress).toEqual(observation(b, false));
  expect(errors).toEqual([]);
});
