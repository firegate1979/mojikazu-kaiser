import { expect, test, type Locator } from '@playwright/test';
import { newSave, saveKey } from '../src/game/save';
import { stageIds } from '../src/game/stages';

// Windows Playwright WebKit is built without Web Audio. Run the same flow there
// for layout, and require real native output on Linux WebKit and Chromium.
test('Phase 6 music, battle, settings and native output', async ({ page, browserName }, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const layoutIndex = ['390x844', '375x667', '375x560', '844x390', '667x375', '844x320', '1024x768'].findIndex(
    (x) => info.project.name.endsWith(x),
  );
  await page.addInitScript(
    ({ key, data }) => {
      localStorage.setItem(key, JSON.stringify(data));
      if (typeof AudioContext === 'undefined') return;
      const connect = AudioNode.prototype.connect;
      const stats = {
        rms: 0,
        peak: 0,
        clips: 0,
        samples: 0,
        ctx: null as AudioContext | null,
        cores: [] as number[],
      };
      Object.assign(window, { stats });
      const set = AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime = function (v, t) {
        if (document.querySelector('.charge-core')) stats.cores.push(v);
        return set.call(this, v, t);
      };
      AudioNode.prototype.connect = function (this: AudioNode, d: AudioNode, ...args: number[]) {
        if (d === this.context.destination) {
          const ctx = (stats.ctx = this.context as AudioContext);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 4096;
          Reflect.apply(connect, this, [analyser]);
          Reflect.apply(connect, analyser, [d]);
          const samples = new Float32Array(analyser.fftSize);
          setInterval(() => {
            if (ctx.state !== 'running') return;
            analyser.getFloatTimeDomainData(samples);
            let energy = 0;
            for (const s of samples) {
              energy += s * s;
              stats.peak = Math.max(stats.peak, Math.abs(s));
              if (Math.abs(s) >= 0.999) stats.clips++;
            }
            stats.samples += samples.length;
            stats.rms = Math.sqrt(energy / samples.length);
          }, 40);
          return d;
        }
        return Reflect.apply(connect, this, [d, ...args]);
      } as typeof connect;
    },
    { key: saveKey, data: { ...newSave(), voice: false, reducedFx: true, focus: 'read', distance: 4 } },
  );
  const q = (s: string) => page.locator(s);
  const press = async (el: Locator) => el.evaluate((e) => ((e.querySelector('input') ?? e) as HTMLElement).click());
  const click = (s: string) => press(q(s));
  const check = async (selector: string) => {
    await expect(q(selector).first()).toBeVisible();
    const bad = await q(selector).evaluateAll((nodes) =>
      nodes
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return (
            b.left < -1 ||
            b.top < -1 ||
            b.right > innerWidth + 1 ||
            b.bottom > innerHeight + 1 ||
            b.width < 1 ||
            b.height < 1 ||
            el.scrollWidth > el.clientWidth + 2 ||
            el.scrollHeight > el.clientHeight + 2
          );
        })
        .map((e) => e.className),
    );
    expect(bad, selector).toEqual([]);
  };
  await page.goto(process.env.KAISER_URL ?? '/');
  const hasAudio = await page.evaluate(() => typeof AudioContext !== 'undefined');
  if (process.platform !== 'win32' || browserName !== 'webkit') expect(hasAudio).toBe(true);
  await expect(q('.brand small')).toHaveText('3D v6.0');
  await q('.launch').tap();
  const results: Record<string, number> = {};
  async function music(id: string) {
    await expect(q('html')).toHaveAttribute('data-music', id, { timeout: 20000 });
    expect(errors).toEqual([]);
    if (!hasAudio) return;
    await page.waitForTimeout(350);
    await expect
      .poll(async () => (results[id] = await page.evaluate(() => Reflect.get(window, 'stats').rms)))
      .toBeGreaterThan(0.0001);
  }
  await music('base');
  await check('.patrol,.menu-grid .tap');
  await press(q('.stage-picker button').nth(layoutIndex + 1));
  await press(q('.menu-grid .tap').first());
  await music('belt');
  const answer = async (kind: string) => {
    const m = q('.mission-' + kind);
    await expect(m.locator('.choice').first()).toBeVisible();
    await expect(m.locator('.choice').first()).toBeEnabled();
    const value =
      kind === 'word'
        ? await m.locator('.word-display').getAttribute('aria-label')
        : kind === 'read'
          ? await m.locator('.letter-display strong').textContent()
          : String(await m.locator('.frame .filled').count());
    for (const v of kind === 'word' ? [...value!] : [value!])
      await press(m.locator('.choice[aria-label="' + v + '"],.choice:has(input[aria-label="' + v + '"])'));
  };
  await answer('count');
  await expect(q('.mission-pods .choice').first()).toBeVisible();
  await expect(q('.mission-pods .choice').first()).toBeEnabled();
  const pods = Number(await q('.number-display').textContent());
  for (const el of await q('.mission-pods .choice').all())
    if ((await el.locator('.filled').count()) === pods) await press(el);
  await expect(q('.charge-core').first()).toBeEnabled();
  await check('.charge-core,.charge-launch');
  for (const el of await q('.charge-core').all()) await press(el);
  await expect(q('.charge-core.lit')).toHaveCount(10);
  if (hasAudio) {
    const freqs: number[] = await page.evaluate(() => Reflect.get(window, 'stats').cores);
    for (const n of [84, 86, 88, 89, 91, 93, 95, 96, 98, 100])
      expect(freqs.some((f) => Math.abs(f - 440 * 2 ** ((n - 69) / 12)) < 0.01)).toBe(true);
  }
  await click('.back');
  await click('.map-link');
  await press(q('.stops .tap').first());
  await music('belt');
  await answer('count');
  await expect(q('.mission-pods .choice').first()).toBeVisible();
  await expect(q('.mission-pods .choice').first()).toBeEnabled();
  const count = Number(await q('.number-display').textContent());
  for (const el of await q('.mission-pods .choice').all())
    if ((await el.locator('.filled').count()) === count) await press(el);
  await answer('read');
  await answer('word');
  await expect(q('.beam-trigger')).toBeVisible();
  await click('.beam-trigger');
  await music('gattai');
  await check('.movie-skip .tap');
  await music('pilot');
  await expect(q('.pilot-3d')).toHaveAttribute('data-arena', stageIds[layoutIndex]);
  await check('.pilot-pad .tap,.pilot-top .tap');
  for (let i = 0; i < 6; i++) await click('.pilot-pad .red');
  await expect(q('.pilot')).toHaveAttribute('data-combo', '6', { timeout: 15000 });
  await expect(q('.enemy-alert')).toBeVisible({ timeout: 21000 });
  await click('.defend .blue');
  await expect(q('.pilot')).toHaveAttribute('data-counters', '1', { timeout: 8000 });
  await expect(q('.pilot')).toHaveAttribute('data-cue', 'purify', { timeout: 12000 });
  await music('pilot');
  await click('.pilot-top .tap');
  await music('capsule');
  await check('.capsule-knock');
  for (let i = 0; i < 3; i++) {
    await click('.capsule-knock');
    await page.waitForTimeout(140);
  }
  if (await q('.capsule-knock').count()) await click('.capsule-knock');
  await check('.capsule-actions .tap');
  await click('.back');
  await click('.patrol');
  await music('boss');
  await check('.boss-badge,.battle-barriers');
  await click('.back');
  await click('.gear');
  const [a, b] = (await q('.gate label').innerText()).match(/[0-9]+/g)!.map(Number);
  await q('#gate-answer').fill(String(a * b));
  await click('.gate button');
  const rows = q('.settings .toggle-row');
  await expect(rows.first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const row = rows.nth(i);
    await row.scrollIntoViewIfNeeded();
    await check('.settings .toggle-row:nth-of-type(' + (i + 1) + ')');
    const box = row.locator('input');
    const before = await box.isChecked();
    await box.click();
    await expect(box).toBeChecked({ checked: !before });
    await box.click();
  }
  for (const slider of await q('.settings input[type=range]').all()) {
    await slider.scrollIntoViewIfNeeded();
    await expect(slider).toBeInViewport({ ratio: 1 });
  }
  await click('.audio');
  if (hasAudio) {
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'stats').ctx.state)).toBe('suspended');
    const stats = await page.evaluate(() => {
      const { peak, clips, samples } = Reflect.get(window, 'stats');
      return { peak, clips, samples };
    });
    console.log(info.project.name, JSON.stringify({ results, ...stats }));
    expect(stats.clips).toBe(0);
    expect(stats.peak).toBeLessThan(1);
  }
  expect(errors).toEqual([]);
});
