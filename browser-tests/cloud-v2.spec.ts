import { devices, expect, test, type Browser, type Page } from '@playwright/test';
import { fakeCloud } from '../src/cloud/fakeServer';
import { pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import type { Save } from '../src/game/save';
import {newFoundation} from '../src/learning/foundation';
import { empty, enter, home, parent, screen, stored } from './tier1';

// Two iPads (two browser contexts) and one family cloud. The Worker is the
// in-memory v2 protocol fake routed at the real public origin. Build without
// VITE_FAMILY_SYNC_ORIGIN (the v2 client then uses the public Worker origin).
const ORIGIN = 'https://mojikazu-family-woff.kichijoji-osaki-clinic.workers.dev';
const SHOTS = process.env.CLOUD_SHOTS_DIR;
type Cloud = ReturnType<typeof fakeCloud>;

async function ipad(browser: Browser, cloud: Cloud, baseURL: string, ao: Save, riku: Save) {
  const ctx = await browser.newContext({ ...devices['iPad Mini landscape'], viewport: { width: 1024, height: 768 }, baseURL, serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' });
  await ctx.route(ORIGIN + '/**', async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': new URL(baseURL).origin, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>LINE WORKS (test)</p>' });
    try {
      const res = await cloud.fetch(req.url(), { method: 'POST', headers: req.headers(), body: req.postData() ?? '' });
      return route.fulfill({ status: res.status, headers: { ...cors, 'content-type': 'application/json' }, body: await res.text() });
    } catch { return route.abort('internetdisconnected'); }
  });
  await ctx.addInitScript(({ a, r, aoId, rkId }) => {
    if (!localStorage.getItem(aoId)) localStorage.setItem(aoId, JSON.stringify(a));
    if (!localStorage.getItem(rkId)) localStorage.setItem(rkId, JSON.stringify(r));
  }, { a: ao, r: riku, aoId: pilotSaveKey('ao'), rkId: pilotSaveKey('riku') });
  const page = await ctx.newPage();
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(screen(page, 'title')).toBeVisible();
  return { ctx, page };
}
async function login(page: Page, cloud: Cloud) {
  const settings = await parent(page);
  const panel = settings.getByTestId('cloud-panel');
  await expect(panel).toHaveAttribute('data-cloud-status', 'none');
  await expect(panel.getByTestId('cloud-login')).toHaveText(/LINE WORKS で家族クラウドにログイン/);
  const popup = page.context().waitForEvent('page');
  await panel.getByTestId('cloud-login').click();
  await (await popup).close();
  await expect(panel).toHaveAttribute('data-cloud-status', 'pending');
  cloud.approveAll();                                  // parent taps 「この端末をログインする」
  await panel.getByTestId('cloud-check').click();
  await expect(panel).toHaveAttribute('data-cloud-status', 'active');
  return { settings, panel };
}
async function leaveSettings(page:Page) {
  await page.bringToFront();
  await page.locator('.topbar .back').click();
  await expect(home(page)).toBeVisible({timeout:15000});
}
const resume = (p: Page) => p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
const doc = (c: Cloud, id: PilotId) => c.slots.get(id)?.doc as Partial<Save> | undefined;

test('2 iPads: あお continues on the other iPad, pilot switch pulls first, sound and name stay per iPad', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'chromium-1024x768', 'one iPad layout in Chromium is enough for the hand-off');
  test.setTimeout(180000);
  const cloud = fakeCloud(ORIGIN);
  const foundationV1 = {...newFoundation('ao'), total:5,
    kanaProgress:{letters:{あ:{level:7}},priority:[],turn:0,recent:[]}};
  const played: Save = { ...empty('ao'), plays: 6, distance: 240, totalTests: 12, bgm: 0.15, name: 'あお', foundationV1 };
  const A = await ipad(browser, cloud, baseURL!, played, { ...empty('riku'), plays: 2 });
  await enter(A.page);
  const { panel } = await login(A.page, cloud);
  await expect.poll(() => doc(cloud, 'ao')?.plays, { timeout: 15000 }).toBe(6);
  await expect.poll(() => doc(cloud, 'riku')?.plays, { timeout: 15000 }).toBe(2);
  if (SHOTS) await panel.screenshot({ path: `${SHOTS}/kaiser-panel.png` });
  await leaveSettings(A.page);

  // iPad B: new device; after login + back home, あお continues from iPad A
  const B = await ipad(browser, cloud, baseURL!, empty('ao'), empty('riku'));
  await enter(B.page);
  await login(B.page, cloud);
  await leaveSettings(B.page);
  await expect.poll(async () => (await stored(B.page, 'ao'))?.plays, { timeout: 15000 }).toBe(6);
  const b = (await stored(B.page, 'ao'))!;
  expect(b).toMatchObject({ distance: 240, totalTests: 12, foundationV1:{total:5,kanaProgress:{letters:{あ:{level:7}}}} });
  expect(b.bgm).not.toBe(0.15);                          // device-only sound setting
  await expect.poll(async () => (await stored(B.page, 'riku'))?.plays, { timeout: 15000 }).toBe(2);

  // B changes あお's parent setting (a committed save) → A picks it up when it comes back
  await B.page.bringToFront();
  await B.page.reload({waitUntil:'domcontentloaded'});
  await enter(B.page);
  const settings = await parent(B.page);
  await settings.locator('[data-progress-preset=first]').press('Enter');
  await expect.poll(() => JSON.stringify(doc(cloud, 'ao')?.progressSettings ?? null), { timeout: 15000 })
    .toBe(JSON.stringify((await stored(B.page, 'ao'))!.progressSettings));
  await leaveSettings(B.page);
  await A.page.bringToFront();
  await resume(A.page);
  await expect.poll(async () => JSON.stringify((await stored(A.page, 'ao'))?.progressSettings ?? null), { timeout: 15000 })
    .toBe(JSON.stringify(doc(cloud, 'ao')?.progressSettings));

  // switching to りく on iPad B pulls りく first (☁️ つづきを よみこみちゅう…)
  await B.page.bringToFront();
  const choose = home(B.page).locator('[data-pilot-choice="riku"]');
  await choose.tap();
  await expect(B.page.getByTestId('cloud-loading')).toHaveText(/つづきを よみこみちゅう/);
  await expect(B.page.getByTestId('cloud-loading')).toHaveCount(0, { timeout: 5000 });
  await expect(choose).toHaveAttribute('aria-pressed', 'true');
  for (const p of cloud.pushes) for (const k of ['bgm', 'se', 'sound', 'voice', 'name']) expect(p.doc).not.toHaveProperty(k);
  await A.ctx.close();
  await B.ctx.close();
});
