import { expect, test, type Locator, type Page } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { voiceManifest } from '../src/audio/voiceManifest';
import { splitSpeech } from '../src/audio/voiceText';
import { brainLines, lines } from '../src/audio/lines';
import { dotFigures, dotLabel, figureById } from '../src/learning/dots';
import { puzzleById, tangramPuzzles } from '../src/learning/tangram';
import { dotPoints, solveDots, solveTangram, tangramState, verifyLayout } from './layout';

// 3D v6.8 ⭐ てんつなぎ and v6.9 🧩 タングラム: every level by drag and by tap, errorless guidance,
// the assist that fades away, the three-step 💡 hint and the guide-less second play.
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const press = (el: Locator) => el.evaluate((e) => ((e.querySelector('input') ?? e) as HTMLElement).click());

async function boot(page: Page, info: { outputPath: (name: string) => string }, data: Record<string, unknown> = {}) {
  const errors: string[] = [];
  const clips = new Map<string, number>();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /No neural voice/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { const id = r.url().match(/\/voices\/([0-9a-f]{12})\.mp3$/)?.[1]; if (id) clips.set(id, r.status()); });
  await page.addInitScript(({ key, data }) => {
    if (!sessionStorage.getItem('booted')) localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem('booted', '1');
  }, { key: saveKey, data: { ...newSave(), reducedFx: true, ...data } });
  await page.goto('/');
  await press(page.locator('.launch'));
  await expect(screen(page, 'home')).toBeVisible();
  const audio = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
  /** Every sentence of `text` has a neural clip, and (with Web Audio) the game really fetched it. */
  const recorded = async (text: string) => {
    for (const sentence of splitSpeech(text)) {
      const id = voiceManifest[sentence];
      expect(id, sentence).toBeTruthy();
      if (audio) await expect.poll(() => clips.get(id), { message: sentence, timeout: 10000 }).toBe(200);
      else expect(await page.evaluate((url) => fetch(url).then((r) => r.status), `voices/${id}.mp3`), sentence).toBe(200);
    }
  };
  const done = () => {
    expect(errors).toEqual([]);
    expect([...clips.values()].filter((status) => status !== 200)).toEqual([]);
  };
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  return { recorded, done, shot };
}
async function openGame(page: Page, label: string) {
  await press(page.locator('.brain-link'));
  await verifyLayout(page, 'brain');
  await press(screen(page, 'brain').locator('.tap', { hasText: label }));
}
const saved = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), saveKey);
const barrier = (page: Page, left: number) => expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible({ timeout: 10000 });

test('v6.8 ⭐ てんつなぎ Lv1–4: drag and tap, errorless next-dot help, assist that fades', async ({ page }, info) => {
  test.setTimeout(240000);
  const { recorded, done, shot } = await boot(page, info);
  await openGame(page, 'てんつなぎ');
  for (let i = 0; i < 4; i++) {
    const next = page.locator('.mission-dots:not(.is-solved)');
    await expect(next).toBeVisible({ timeout: 10000 });
    await expect(next).toHaveAttribute('data-level', String(i + 1));
    const f = figureById((await next.getAttribute('data-figure'))!)!;
    const q = page.locator(`.mission-dots[data-figure="${f.id}"]`).last();
    await verifyLayout(page, 'dots');
    await shot(`dots-lv${i + 1}`);
    if (i === 0) {
      // Lv1: dotted guide, arrow and a pulsing next dot; a wrong dot never fails, the right one sparkles.
      await recorded(brainLines.dotsWhat);
      await expect(q).toHaveAttribute('data-assist', '0');
      expect(await q.locator('.dots-guide').count()).toBeGreaterThan(0);
      await expect(q.locator('.dot.next.pulse')).toHaveCount(1);
      const pts = await dotPoints(q);
      await page.mouse.click(pts[0].x, pts[0].y);
      await expect(q).toHaveAttribute('data-idx', '1');
      await expect(q.locator('.dots-arrow')).toHaveCount(1);
      const idx = 1;
      await page.mouse.click(pts[idx + 1].x, pts[idx + 1].y);
      await expect(q).toHaveAttribute('data-misses', '1');
      await expect(q).toHaveAttribute('data-idx', String(idx));
      await expect(q.locator('.dot-spark')).toHaveCount(1);
      await recorded(lines.dotNext(dotLabel(f, idx)));
    } else {
      await expect(q).toHaveAttribute('data-assist', '1');
      await expect(q.locator('.dots-guide')).toHaveCount(0);
    }
    if (i === 3) expect(f.labels, 'Lv4 is a kana row').toBeTruthy();
    if (i === 2) expect((f.start ?? 1) > 1 || f.pts.length >= 12).toBe(true);
    await solveDots(q, i % 2 ? 'tap' : 'drag');
    await expect(q).toHaveAttribute('data-won', 'true');
    await recorded(lines.dotWin(f.name));
    await shot(`dots-lv${i + 1}-done`);
    await barrier(page, 3 - i);
    const record = (await saved(page)).dotsProgress[f.id];
    // One slip keeps the assist; a clean run makes it thinner.
    expect(record).toMatchObject(i === 0 ? { assist: 0, rank: 1, plays: 1 } : { assist: 2, rank: 2, plays: 1 });
  }
  done();
});

test('v6.8 ⭐ てんつなぎ: a cleared figure comes back without help and earns ⚡イッパツ・レーザー', async ({ page }, info) => {
  test.setTimeout(120000);
  const lv1 = dotFigures.filter((f) => f.lv === 1);
  const dotsProgress = Object.fromEntries(lv1.map((f) => [f.id, f.id === 'star' ? { assist: 2, rank: 2, plays: 1 } : { assist: 1, rank: 2, plays: 6 }]));
  const { recorded, done, shot } = await boot(page, info, { dotsProgress });
  await openGame(page, 'てんつなぎ');
  const q = page.locator('.mission-dots[data-figure="star"]');
  await expect(q).toBeVisible();
  await expect(q).toHaveAttribute('data-assist', '2');
  await expect(q.locator('.dots-guide')).toHaveCount(0);
  await expect(q.locator('.dots-arrow')).toHaveCount(0);
  await expect(q.locator('.dot.pulse')).toHaveCount(0);
  // Left alone, the next dot starts to pulse after a while.
  await expect(q.locator('.dot.next.pulse')).toHaveCount(1, { timeout: 6000 });
  await verifyLayout(page, 'dots');
  await shot('dots-no-help');
  await solveDots(q, 'tap');
  await expect(q).toHaveAttribute('data-won', 'true');
  await recorded(brainLines.dotsPerfect);
  await expect.poll(async () => (await saved(page)).dotsProgress.star).toMatchObject({ assist: 2, rank: 3, plays: 2 });
  done();
});

test('v6.9 🧩 タングラム Lv1–4: hints, drag-snap, tap rotation and wrong-turn help', async ({ page }, info) => {
  test.setTimeout(300000);
  const { recorded, done, shot } = await boot(page, info);
  await openGame(page, 'タングラム');
  for (let i = 0; i < 4; i++) {
    const q = page.locator('.mission-tangram:not(.is-solved)');
    await expect(q).toBeVisible({ timeout: 10000 });
    await expect(q).toHaveAttribute('data-level', String(i + 1));
    const id = (await q.getAttribute('data-puzzle'))!;
    const one = page.locator(`.mission-tangram[data-puzzle="${id}"]`).last();
    await expect(one).toHaveAttribute('data-guide', 'true');
    expect(await one.locator('.tangram-guide').count()).toBeGreaterThan(0);
    await verifyLayout(page, 'tangram');
    await page.waitForTimeout(400);
    await shot(`tangram-lv${i + 1}`);
    if (i === 0) {
      // 💡 three steps: the slot glows, then a ghost shows the way round, then it is placed together.
      await recorded(brainLines.tangram);
      await press(one.locator('.hint-button'));
      await expect(one.locator('.tangram-hint')).toHaveCount(1);
      await expect(one.locator('.tangram-hint.ghost')).toHaveCount(0);
      await recorded(brainLines.tangramHint1);
      await press(one.locator('.hint-button'));
      await expect(one.locator('.tangram-hint.ghost')).toHaveCount(1);
      await recorded(brainLines.tangramHint2);
      await shot('tangram-hint');
      await press(one.locator('.hint-button'));
      await expect(one).toHaveAttribute('data-placed', '1');
      await expect(one).toHaveAttribute('data-hints', '3');
      await expect(one.locator('.tangram-hint')).toHaveCount(0);
      await recorded(brainLines.tangramHint3);
    }
    if (i === 2) {
      // Lv3: a tap turns a piece 90°; a piece dropped the wrong way round asks for a turn.
      await recorded(brainLines.tangramTap);
      const st = await tangramState(one);
      const sameType = (t: string) => st.slots.filter((s) => s.type === t).length;
      // Pieces start turned away (only a square comes the right way round).
      const away = st.pieces.filter((p) => ((p.rot - st.slots[p.k].rot) % 360 + 360) % 360 % st.slots[p.k].sym !== 0);
      expect(away.length).toBeGreaterThan(0);
      const piece = away.find((p) => sameType(p.type) === 1) ?? away[0], k = piece.k;
      const m = st.toScreen, at = { x: m[0] * piece.x + m[2] * piece.y + m[4], y: m[1] * piece.x + m[3] * piece.y + m[5] };
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.mouse.move(st.screen[k].x, st.screen[k].y, { steps: 8 });
      await page.mouse.up();
      await expect(one).toHaveAttribute('data-selected', String(k));
      await expect(one.locator('[data-piece="' + k + '"]')).not.toHaveClass(/dragging/);
      await recorded(brainLines.tangramTurn);
      await expect(one).toHaveAttribute('data-placed', '0');
      const before = await one.locator(`[data-piece="${k}"]`).getAttribute('data-rot');
      // Use a new touch pointer after the captured mouse drag. Read the current SVG
      // transform so the tap stays on the piece even when the board has reflowed.
      const tapPiece = async () => {
        const state = await tangramState(one);
        const piece = state.pieces.find(p => p.k === k)!;
        const [a,b,c,d,e,f] = state.toScreen;
        await page.touchscreen.tap(a * piece.x + c * piece.y + e, b * piece.x + d * piece.y + f);
      };
      await tapPiece();
      await expect(one.locator(`[data-piece="${k}"]`)).toHaveAttribute('data-rot', String((Number(before) + 90) % 360));
      // Turning it on its shadow until it is the right way round clicks it in.
      for (let turns = 1; turns < 4 && await one.getAttribute('data-placed') === '0'; turns++) {
        await tapPiece();
        await expect(one.locator(`[data-piece="${k}"]`)).toHaveAttribute('data-rot', String((Number(before) + 90 * (turns + 1)) % 360));
      }
      await expect(one.locator(`[data-piece="${k}"]`)).toHaveAttribute('data-placed', 'true');
      await recorded(brainLines.tangramSnap);
    }
    if (i === 3) expect((await tangramState(one)).step).toBe(45);
    await solveTangram(one, i % 2 ? 'tap' : 'drag');
    await expect(one).toHaveAttribute('data-won', 'true');
    await recorded(lines.tangramWin(puzzleById(id)!.name));
    await recorded(brainLines.tangramNoGuide);
    await shot(`tangram-lv${i + 1}-done`);
    await barrier(page, 3 - i);
    expect((await saved(page)).tangramProgress[id]).toMatchObject({ stage: 1, plays: 1 });
  }
  done();
});

test('v6.9 🧩 タングラム: the second play is a bare shadow, and no hints is a full clear', async ({ page }, info) => {
  test.setTimeout(120000);
  const lv1 = tangramPuzzles.filter((p) => p.lv === 1);
  const tangramProgress = Object.fromEntries(lv1.map((p) => [p.id, p.id === 'shield' ? { stage: 1, plays: 1 } : { stage: 3, plays: 9 }]));
  const { recorded, done, shot } = await boot(page, info, { tangramProgress });
  await openGame(page, 'タングラム');
  const q = page.locator('.mission-tangram[data-puzzle="shield"]');
  await expect(q).toBeVisible();
  await expect(q).not.toHaveAttribute('data-guide', /.*/);
  await expect(q.locator('.tangram-guide')).toHaveCount(0);
  await recorded(brainLines.tangramShadow);
  await verifyLayout(page, 'tangram');
  await page.waitForTimeout(400);
  await shot('tangram-shadow');
  await solveTangram(q, 'tap');
  await expect(q).toHaveAttribute('data-won', 'true');
  await expect(q).toHaveAttribute('data-hints', '0');
  await recorded(brainLines.tangramPerfect);
  await expect.poll(async () => (await saved(page)).tangramProgress.shield).toMatchObject({ stage: 3, plays: 2 });
  done();
});
