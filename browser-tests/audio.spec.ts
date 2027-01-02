import { enterGateDigits, showHangarActions } from './controls';
import { tapStage } from './direct-fight';
import { openParentSettings } from './tier1';
import { legacyAudioGift } from './gacha-flow';
import { trace } from './trace';
import { solveBrain } from './layout';
import { expect, test, type Locator } from '@playwright/test';
import { saveKey } from './pilot-fixture';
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
        bgm: 0,
        sePeak: 0,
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
        // Sample the two direct inputs of the master compressor separately.
        // A loud sound effect alone must never satisfy the music assertion.
        if (d instanceof DynamicsCompressorNode) {
          const musicInput = !Reflect.has(d, 'musicConnected');
          Reflect.set(d, 'musicConnected', true);
          const meter = this.context.createAnalyser();
          Reflect.apply(connect, this, [meter]);
          const samples = new Float32Array(meter.fftSize);
          setInterval(() => {
            meter.getFloatTimeDomainData(samples);
            const rms = Math.sqrt(samples.reduce((sum,v) => sum + v*v, 0) / samples.length);
            if (musicInput) stats.bgm = rms;
            else stats.sePeak = Math.max(stats.sePeak,rms);
          },40);
        }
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
    { key: saveKey, data: { ...legacyAudioGift(), voice: false, reducedFx: true, focus: 'read', distance: 4 } },
  );
  const q = (s: string) => page.locator(s);
  const press = async (el: Locator) => el.evaluate((e) => ((e.querySelector('input') ?? e) as HTMLElement).click());
  const click = (s: string) => press(q(s));
  const check = async (selector: string) => {
    if (!await q('.settings').count()) {
      // The version name is for the grown-ups; everything a child reads is kana.
      const version = await q('.version').count() ? await q('.version').innerText() : '';
      expect((await q('body').innerText()).replace(version, '')).not.toMatch(/[一-龯]/);
      const issues = await page.evaluate(() => {
        const controls = Array.from(document.querySelectorAll<HTMLElement>(
          document.querySelector('dialog[open]') ? 'dialog button' : '.tap,button,.trace-pad canvas'
        )).filter(e => !e.closest('.part-grid,.book-grid,.letter-grid') && e.offsetWidth);
        return controls.flatMap((el,i) => {
          const b = el.getBoundingClientRect();
          const issues = [];
          if (b.width < 43.9 || b.height < 43.9 || b.left < -1 || b.top < -1 || b.right > innerWidth+1 || b.bottom > innerHeight+1 ||
              el.scrollWidth > el.clientWidth+2 || el.scrollHeight > el.clientHeight+2)
            issues.push(el.className + ' ' + [b.x,b.y,b.width,b.height,el.scrollWidth,el.scrollHeight].join(','));
          for (const other of controls.slice(i+1)) {
            const r = other.getBoundingClientRect();
            if (Math.min(b.right,r.right)-Math.max(b.left,r.left)>1 && Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>1)
              issues.push(el.className+' overlaps '+other.className);
          }
          return issues;
        });
      });
      expect.soft(issues, selector).toEqual([]);
    }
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
    expect.soft(bad, selector).toEqual([]);
  };
  await page.goto(process.env.KAISER_URL ?? '/');
  const hasAudio = await page.evaluate(() => typeof AudioContext !== 'undefined');
  if (process.platform !== 'win32' || browserName !== 'webkit') expect(hasAudio).toBe(true);
  await check('.launch');
  await expect(q('.launch')).toHaveCount(1);
  await q('.launch').tap();
  const results: Record<string, number> = {};
  async function music(id: string) {
    await expect(q('html')).toHaveAttribute('data-music', id, { timeout: 20000 });
    expect(errors).toEqual([]);
    if (!hasAudio) return;
    await page.waitForTimeout(350);
    await expect
      .poll(async () => (results[id] = await page.evaluate(() => Reflect.get(window, 'stats').bgm)))
      .toBeGreaterThan(0.0001);
  }
  await music('base');
  await expect(q('.version')).toHaveText('v14.0.1');
  await check('.patrol,.menu-grid .tap');
  await expect(q('.home-3d')).toHaveAttribute('data-arena','ocean');
  await expect(q('.stage-picker')).toHaveCount(0);
  await press(q('.menu-grid .tap').filter({hasText:'ロボ'}));
  await showHangarActions(page);
  await click('[data-scenery-open]');
  await check('.stage-picker button');
  const scenery=q('.stage-picker button').nth(layoutIndex + 1);
  await press(scenery);
  await expect(scenery).toHaveAttribute('aria-pressed','true');
  await click('[data-scenery-close]');
  await page.locator('.hangar-actions-dialog').getByRole('button',{name:'とじる',exact:true}).press('Enter');
  await click('.back');
  await expect(q('.home-3d')).toHaveAttribute('data-arena','ocean');
  await press(q('.menu-grid .tap').nth(1));
  await check('.menu-grid .tap');
  await press(q('[data-screen=letters] .menu-grid .tap').filter({ hasText: 'えらぶ' }));
  await press(q('.letter-grid .tap').filter({hasText:'し'}).first());
  await check('.trace-pad canvas');
  await trace(page,browserName);
  await click('.back');
  await press(q('.menu-grid .tap').first());
  await press(q('[data-screen=numbers] .tap').filter({ hasText: 'おまかせ' }));
  await music('belt');
  const answer = async (kind: string) => {
    const m = q('.mission-' + kind);
    await expect(m.locator('.choice').first()).toBeVisible();
    await expect(m.locator('.choice').first()).toBeEnabled();
    await check('.choice,.replay');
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
  const goal = Number(await q('.question-bar strong').textContent());
  for (let i=goal;i<10;i++) await press(q('.charge-core').nth(i));
  await click('.charge-launch');
  await expect(q('.mission-load.is-solved')).toBeVisible();
  await click('.back');
  await click('.map-link');
  await check('.stops .tap,.route-tabs .tap');
  await press(q('.stops .tap').first());
  await music('belt');
  // v6.4 patrol (focus read): count, read, word and one ひらめき question.
  await answer('count');
  await answer('read');
  await answer('word');
  const spark = q('.brain-mission:not(.is-solved)');
  await expect(spark.locator('.choice:enabled, .memory-panel:enabled').first()).toBeVisible({ timeout: 15000 });
  await check('.choice,.memory-panel,.replay');
  await solveBrain(spark);
  await expect(q('.beam-trigger')).toBeVisible();
  await check('.beam-trigger');
  // The participation window lasts 1.7s. React to its appearance inside the
  // browser even when the host is busy rendering several 3D scenes.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const button = document.querySelector<HTMLElement>('.movie-copy .tap');
      if (!button) return;
      observer.disconnect();
      (button.querySelector('input') ?? button).click();
    });
    observer.observe(document.body, {subtree:true,childList:true});
  });
  await click('.beam-trigger');
  await music('gattai');
  await check('.movie-skip .tap');
  await expect(q('.theater')).toHaveAttribute('data-participated','true');
  await music('pilot');
  await expect(q('.pilot-3d')).toHaveAttribute('data-arena', stageIds[layoutIndex]);
  await check('.pilot-top .tap');
  await tapStage(q('.pilot'));
  await expect(q('.pilot')).toHaveAttribute('data-impact','1');
  await expect(q('.pilot')).toHaveAttribute('data-foe','tele',{timeout:10000});
  await expect(q('.pilot')).toHaveAttribute('data-foe','strike');
  await music('pilot');
  // Practice does not issue a patrol reward. Resume a pre-v10 paid gift
  // to exercise the same automatic machine, its sounds and its controls.
  await click('.pilot-top .tap');
  await click('.pilot-top .tap');
  await check('.finish-actions .tap');
  await press(q('.finish-home'));
  await click('[data-saved-gift]');
  await music('capsule');
  await expect(q('.capsule-screen')).toHaveAttribute('data-automatic','true');
  await expect(q('.capsule-screen')).toHaveAttribute('data-phase','reveal',{timeout:20000});
  await check('.capsule-actions .tap');
  await click('.gacha-fit');
  await expect(q('.capsule-screen')).toHaveAttribute('data-phase','equipped');
  await click('.gacha-next');
  await expect(q('[data-screen=home]')).toBeVisible();
  await expect(q('[data-saved-gift]')).toHaveCount(0);
  await press(q('.menu-grid .tap').nth(4));
  await expect(q('[data-hangar-voucher],[data-workshop-open]')).toHaveCount(0);
  await expect(q('[data-screen=hangar]')).toBeVisible();
  await check('.category-grid .tap,.test-trigger,.theater-trigger');
  await press(q('[data-category-tab=color]'));
  await press(q('.part-grid .tap').first());
  await click('.back');
  await press(q('.menu-grid .tap').last());
  await press(q('.book-card').nth(2));
  await check('.zukan-actions .tap,.zukan-close,.zukan-read');
  for (const el of await q('.zukan-actions .tap').all()) await press(el);
  await click('.zukan-close');
  await click('.back');
  await click('.map-link');
  await click('.patrol');
  await music('boss');
  await check('.boss-badge,.battle-barriers');
  await click('.back');
  const gear = (await q('.gear').boundingBox())!;
  await page.mouse.move(gear.x+20,gear.y+20);
  await page.mouse.down();
  await expect(q('.gate')).toBeVisible();
  await page.mouse.up();
  const [a, b] = (await q('.gate label').innerText()).match(/[0-9]+/g)!.map(Number);
  await enterGateDigits(page.locator('.gate'),String(a * b));
  await click('.gate button[type=submit]');
  await openParentSettings(page);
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
  await click('[data-parent-sound]');
  if (hasAudio) {
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'stats').ctx.state)).toBe('suspended');
    const stats = await page.evaluate(() => {
      const { peak, clips, samples, sePeak } = Reflect.get(window, 'stats');
      return { peak, clips, samples, sePeak };
    });
    console.log(info.project.name, JSON.stringify({ results, ...stats }));
    expect(stats.sePeak).toBeGreaterThan(0.001);
    expect(stats.clips).toBe(0);
    expect(stats.peak).toBeLessThan(1);
  }
  expect(errors).toEqual([]);
});
