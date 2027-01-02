import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { giantTicketState } from '../src/game/giantTicket';
import { progression } from '../src/game/progressionV91';
import type { Save } from '../src/game/save';
import { winFight } from './direct-fight';
import { empty, home, prepare, screen, stored } from './tier1';

// The giant is the second half of a robot battle. There is no other door.
const evidence = process.env.MK_GIANT_SCREENSHOTS;
const canvasOf = (page: Page) => page.locator('canvas.giant-3d');
const shoot = async (page: Page, name: string) => {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, `mojikazu-v124-${name}.png`) });
};
const until = (page: Page, test: string, timeout = 12000) => page.waitForFunction(source => {
  const d = document.querySelector<HTMLCanvasElement>('canvas.giant-3d')?.dataset;
  return !!d && !!new Function('d', 'return ' + source)(d);
}, test, { polling: 'raf', timeout });

/** A finished board, just before its boss, with most of the fight already done. */
function boss(bits: number, used: number): Save {
  const s = empty('ao');
  return { ...s, reducedFx: false, giantEnergy: { charge: 4, bonus: 0, used },
    wanted: { ...s.wanted, hp: 9, partBreakBits: bits, breached: bits > 0, reflected: bits > 0 } as Save['wanted'],
    progressionV91: { ...progression(s), xp: 4, patrols: 1 },
    sugorokuReward: { v: 1, phase: 'pilot', qualityTier: 2, drops: [], theme: 1, atDistance: 0, tripDistance: 0, fullMovie: false,
      ownedBefore: s.owned, card: null, capsuleIndex: 0, wantedBossId: 1 } };
}
async function giantFight(page: Page, shots = false) {
  await until(page, `d.phase === 'fight'`);
  const size = page.viewportSize()!;
  const box = (await canvasOf(page).boundingBox())!;
  expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, size.width, size.height]);
  const tap = (y = .5) => page.touchscreen.tap(size.width * .55, size.height * y);
  await tap();
  await until(page, `+d.hits > 0`);
  if (shots) {
    for (let i = 0; i < 5; i++) { await tap(); await page.waitForTimeout(150); }
    await shoot(page, '2-giant-fight');
  }
  const special = page.locator('.giant-special');
  for (let i = 0; i < 300 && await canvasOf(page).getAttribute('data-phase') !== 'won'; i++) {
    if (await special.count()) await special.tap({ timeout: 2000 }).catch(() => {});
    else await tap([.5, .5, .5, .5, .3, .3, .3, .3, .72, .72, .72, .72][i % 12]);
    await page.waitForTimeout(150);
  }
  await expect(canvasOf(page)).toHaveAttribute('data-foe-hp', '0');
}

test('a perfect boss fight awakens the giant against the same rival, keeps the ticket and pays one capsule', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await prepare(page, boss(7, 0), false);
  await home(page).locator('.patrol').tap();
  const pilot = screen(page, 'pilot');
  await expect(pilot).toBeVisible();
  const card = await pilot.getAttribute('data-card');
  await winFight(pilot);
  const awaken = page.locator('.giant-awaken');
  await expect(awaken).toBeInViewport({ ratio: .98 });
  await expect(awaken).toContainText('✨ パーフェクト かくせい！');
  await expect(page.locator('[data-v90-exit]')).toBeInViewport({ ratio: .98 });
  await page.waitForTimeout(1200);
  await shoot(page, '1-awaken-button');
  const paid = (await stored(page))!;
  expect(paid.sugorokuReward?.phase).toBe('capsule');
  await awaken.tap();
  await expect(screen(page, 'giant')).toHaveAttribute('data-card', card!);
  await until(page, `d.entrance === 'tunnel' && +d.phaseAge >= 1100`);
  await shoot(page, '2a-transform');
  await giantFight(page, true);
  const next = page.getByLabel('つぎへ', { exact: true });
  await expect(next).toBeInViewport({ ratio: .98, timeout: 15000 });
  await expect(page.getByLabel('つぎの かいじゅう')).toHaveCount(0);
  await shoot(page, '2b-giant-win');
  await next.tap();
  await expect(page.locator('[data-automatic=true]')).toBeVisible();
  const after = (await stored(page))!;
  expect(after.autoGachaV100).toEqual(paid.autoGachaV100);
  expect(after.owned).toEqual(paid.owned);
  expect(giantTicketState(after).tickets).toBe(1);
  expect(errors).toEqual([]);
});

test('a ticket awakens the giant once and is spent only by winning', async ({ page }) => {
  test.setTimeout(150000);
  // A nearly charged start ends the fight with an early finisher: some plates stay on.
  const save = boss(0, 0);
  save.sugorokuReward = { ...save.sugorokuReward!, boost: { charge: 2, weakBonus: false } };
  const errors = await prepare(page, save, false);
  await home(page).locator('.patrol').tap();
  await winFight(screen(page, 'pilot'));
  await expect(page.locator('.giant-awaken')).toContainText('🌟 ひかりの チケットで へんしん！');
  await shoot(page, '1b-awaken-ticket');
  await page.locator('.giant-awaken').tap();
  await until(page, `d.phase === 'fight'`);
  expect(giantTicketState((await stored(page))!).tickets).toBe(1);
  await giantFight(page);
  await expect.poll(async () => giantTicketState((await stored(page))!).tickets).toBe(0);
  await page.getByLabel('もどる', { exact: true }).tap();
  await page.getByLabel('おわる？').tap();
  await expect(page.locator('[data-automatic=true]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the badge explains the power and never opens the giant', async ({ page }) => {
  const errors = await prepare(page, { ...empty('ao'), reducedFx: false }, false);
  await expect(home(page).locator('.version')).toHaveText('v14.0.1');
  const badge = page.locator('.giant-trigger'), modal = page.locator('.giant-ticket-modal');
  await expect(badge).toHaveAccessibleName('へんしん きっぷ ×1');
  await badge.tap();
  await expect(modal.locator('.ticket-story')).toHaveAttribute('aria-label','ロボバトルで カイザーマンにへんしん できるよ！');
  await expect(modal.locator('.giant-ticket-card')).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(500);
  await shoot(page, '3-home-badge');
  await modal.getByLabel('とじる').tap();
  await expect(screen(page, 'giant')).toHaveCount(0);
  await home(page).locator('.menu-grid .tap', { hasText: 'ロボ' }).tap();
  await badge.tap();
  await expect(modal).toBeVisible();
  expect(errors).toEqual([]);
});

test('a badge without a ticket counts the questions left', async ({ page }) => {
  await prepare(page, { ...empty('ao'), giantEnergy: { charge: 4, bonus: 0, used: 1 } }, false);
  await expect(page.locator('.giant-trigger')).toContainText('4/10');
  await page.locator('.giant-trigger').tap();
  await expect(page.locator('.giant-ticket-modal')).toContainText('あと 6もんでパワーまんたん！');
  await shoot(page, '3b-home-badge-charging');
});
