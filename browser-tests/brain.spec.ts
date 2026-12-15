import { expect, test, type Locator, type Page } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { voiceManifest } from '../src/audio/voiceManifest';
import { splitSpeech } from '../src/audio/voiceText';
import { isBrainKind, solveBrain, verifyLayout } from './layout';

// 3D v6.4: the 6-button home, 🔷 かたち / 🚄 パターン with hints and neural voice,
// and the 30-second one-kaiju reward battle.
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const press = (el: Locator) => el.evaluate((e) => (e as HTMLElement).click());

async function boot(page: Page, info: { outputPath: (name: string) => string }, data: Record<string, unknown> = {}) {
  const errors: string[] = [];
  const clips = new Map<string, number>();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /No neural voice/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { const id = r.url().match(/\/voices\/([0-9a-f]{12})\.mp3$/)?.[1]; if (id) clips.set(id, r.status()); });
  await page.addInitScript(({ key, data }) => {
    localStorage.setItem(key, JSON.stringify(data));
    const voice = { starts: 0, fallback: [] as string[] };
    Object.assign(window, { voice });
    if (typeof BaseAudioContext !== 'undefined') {
      const buffers = new WeakSet<AudioBuffer>();
      const decode = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = function (this: BaseAudioContext, ...args: unknown[]) {
        const result = Reflect.apply(decode, this, args) as Promise<AudioBuffer> | undefined;
        void result?.then?.((buffer) => buffers.add(buffer)).catch(() => {});
        return result;
      } as typeof decode;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: number[]) {
        if (this.buffer && buffers.has(this.buffer)) voice.starts++;
        return Reflect.apply(start, this, args);
      } as typeof start;
    }
    if ('speechSynthesis' in window) {
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { if (u.text.trim()) voice.fallback.push(u.text); };
    }
  }, { key: saveKey, data: { ...newSave(), ...data } });
  await page.goto('/');
  await press(page.locator('.launch'));
  await expect(screen(page, 'home')).toBeVisible();
  const voice = () => page.evaluate(() => Reflect.get(window, 'voice') as { starts: number; fallback: string[] });
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  const audio = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
  // Every sentence of `text` has a recorded clip, served with HTTP 200 (and fetched for playback where audio exists).
  const recorded = async (text: string) => {
    for (const sentence of splitSpeech(text)) {
      const id = voiceManifest[sentence];
      expect(id, sentence).toBeTruthy();
      if (audio) await expect.poll(() => clips.get(id), { message: sentence, timeout: 10000 }).toBe(200);
      else expect(await page.evaluate((url) => fetch(url).then((r) => r.status), `voices/${id}.mp3`), sentence).toBe(200);
    }
  };
  return { errors, shot, recorded, voice, audio };
}

test('v6.4 home 3×2 menu, ひらめき かたち and パターン with hints, combos and neural voice', async ({ page, browserName }, info) => {
  test.setTimeout(120000);
  const { errors, shot, recorded, voice, audio } = await boot(page, info, { reducedFx: true });
  await verifyLayout(page, 'home');
  const menu = page.locator('.home-actions .menu-grid .tap');
  await expect(menu).toHaveText(['🔢かず', '✏️もじ', '🔷ひらめき', '🗺️ろせん', '🔧ロボ', '📖ずかん']);
  const boxes = await menu.evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
  // Two rows of three, same size, nothing cut off.
  expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(2);
  expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(3);
  for (const b of boxes) {
    expect(b.height).toBeGreaterThanOrEqual(47);
    expect(b.bottom).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
  }
  await expect(page.locator('.version')).toHaveText('3D v8.4');
  await shot('home');

  await press(page.locator('.brain-link'));
  await verifyLayout(page, 'brain');
  await recorded('ひらめきラボ！ すきな あそびを えらぼう！');
  await expect(screen(page, 'brain').locator('.tap')).toHaveText(['🎲 おまかせ', '🔷かたち', '🚄パターン', '📡スキャン', '⚡メモリー', '🌀めいろ', '⭐てんつなぎ', '🧩タングラム', '🚃 れんけつ・しゃこ', '🔤 えきめい・しりとり', '🌉 3D はしを なおそう！', '📷 3D えきの カメラ！', '🔄 3D くるりん てんしゃだい！', '🧱 3D かくれた にもつ ぶろっく！', '🚃 わけっこ しゃこ', '🗺️ しれい マップえき', '📢 おはなし はいたつえき', '⚖️ シーソー けいりょうじょ', '🪞 かさね・かがみ・おりがみ']);
  for (const kind of ['bridge','camera','turntable','cargo']) {
    await expect(screen(page, 'brain').locator('[data-spatial-launch="'+kind+'"]')).toBeInViewport({ratio:.99});
  }
  await shot('brain-menu');

  // 🔷 かたち: wrong twice (hint, then the answer glows), then the 3D combo breaks a barrier.
  await press(screen(page, 'brain').locator('.tap', { hasText: 'かたち' }));
  const shape = page.locator('.brain-mission[data-screen="shape"]');
  await expect(shape).toBeVisible();
  await recorded('かたち！ ぴったり あう パーツは どれ？');
  await verifyLayout(page, 'shape');
  await shot('shape');
  const wrong = shape.locator('.choice:not(:has([data-correct]))');
  await expect(wrong.first()).toBeEnabled();
  await press(wrong.first());
  await expect(shape).toHaveAttribute('data-hint', '1');
  await expect(shape.locator('.corner-dots')).toBeVisible();
  await expect(page.locator('.battle-enemy .enemy-call')).toBeVisible();
  await recorded('おしい！ かどの かずを みてみよう！');
  await press(wrong.nth(1));
  await expect(shape.locator('.choice.glow:has([data-correct])')).toBeVisible();
  await recorded('ひかっている ものを タッチ！');
  await shot('shape-hint');
  await press(shape.locator('.choice:has([data-correct])'));
  await expect(shape.locator('.brain-socket[data-filled]')).toBeVisible();
  await expect(shape.getByRole('status')).toHaveText('⭐ +1');
  await recorded('ガシャン！ そうちゃく かんりょう！');
  await expect(page.getByLabel('バリア のこり 3まい')).toBeVisible();
  // The next three, first try: full charge.
  for (let left = 2; left >= 0; left--) {
    const next = page.locator('.brain-mission[data-screen="shape"]:not(.is-solved)');
    await expect(next.locator('.choice:has([data-correct])')).toBeEnabled({ timeout: 8000 });
    await verifyLayout(page, 'shape');
    await press(next.locator('.choice:has([data-correct])'));
    await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
  }
  await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });

  // 🚄 パターン from a fresh home.
  await page.goto('/');
  await press(page.locator('.launch'));
  await press(page.locator('.brain-link'));
  await press(screen(page, 'brain').locator('.tap', { hasText: 'パターン' }));
  const train = page.locator('.brain-mission[data-screen="pattern"]');
  await expect(train).toBeVisible();
  await expect(train.locator('.brain-car.slot')).toHaveCount(1);
  await verifyLayout(page, 'pattern');
  await recorded('パターン！ つぎに つながる しゃりょうは どれ？');
  await shot('pattern');
  const trainWrong = train.locator('.choice:not(:has([data-correct]))').first();
  await expect(trainWrong).toBeEnabled();
  await press(trainWrong);
  await expect(train.locator('.brain-track .hop').first()).toBeVisible();
  await expect(train.locator('.brain-track .unit')).toHaveCount(2);
  await recorded('おしい！ ゆびで なぞって いっしょに いおう！');
  await shot('pattern-hint');
  await press(train.locator('.choice:has([data-correct])'));
  await expect(train.locator('.brain-car.snap')).toBeVisible();
  await expect(train.getByRole('status')).toHaveText('⭐ +1');
  await recorded('ガチャン！ れんけつ かんりょう！ はっしゃ オーライ！');
  await expect(page.getByLabel('バリア のこり 3まい')).toBeVisible();

  const v = await voice();
  expect(v.fallback).toEqual([]);
  if (browserName === 'chromium') expect(v.starts).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('v6.4 patrol mixes ひらめき, then a 30-second battle: special at 7 s, reflect, dizzy, rainbow finish, one kaiju, capsule', async ({ page }, info) => {
  test.setTimeout(150000);
  const { errors, shot, recorded } = await boot(page, info, { reducedFx: true, focus: 'read', sound: true, voice: false });
  await press(page.locator('.map-link'));
  await press(page.locator('.patrol'));
  const kinds: string[] = [];
  for (let i = 0; i < 4; i++) {
    const q = page.locator('.battle-mission [data-screen]:not(.is-solved)').first();
    await expect(q).toBeVisible();
    const kind = (await q.getAttribute('data-screen'))!;
    kinds.push(kind);
    if (isBrainKind(kind)) {
      await solveBrain(q);
    } else {
      const value = kind === 'word' ? await q.locator('.word-display').getAttribute('aria-label')
        : kind === 'read' ? await q.locator('.letter-display strong').textContent()
        : String(await q.locator('.frame .filled, .star-pair i').count());
      for (const c of kind === 'word' ? [...value!] : [value!]) {
        const choice = q.locator(`.choice[aria-label="${c}"]`);
        await expect(choice).toBeEnabled();
        await press(choice);
      }
    }
    await expect(page.getByLabel(`バリア のこり ${3 - i}まい`)).toBeVisible({ timeout: 8000 });
  }
  expect(kinds.filter(isBrainKind)).toHaveLength(1);
  await press(page.locator('.beam-trigger'));
  await expect(screen(page, 'theater')).toBeVisible({ timeout: 10000 });
  await press(page.locator('.movie-skip .tap'));
  const pilot = screen(page, 'pilot');
  await expect(pilot).toBeVisible({ timeout: 10000 });
  const t0 = Date.now();
  await pilot.evaluate((el) => {
    const log: string[] = [];
    Object.assign(window, { cueLog: log });
    const start = performance.now();
    let last = '';
    new MutationObserver(() => {
      const d = (el as HTMLElement).dataset;
      const line = [d.enemy, d.action, d.hp, d.counters].join(' ');
      if (line !== last) log.push(((performance.now() - start) / 1000).toFixed(2) + ' ' + (last = line));
    }).observe(el, { attributes: true });
  });
  const card = await pilot.getAttribute('data-card');
  await expect(pilot).toHaveAttribute('data-limit', '30');
  await expect(pilot).toHaveAttribute('data-hp', '40');
  await expect(pilot.locator('.fuel')).toHaveAttribute('style', /--battle: 30s/);
  const outside = await pilot.locator('.pilot-pad .tap, .pilot-top .tap').evaluateAll((taps) => taps
    .map((t) => t.getBoundingClientRect())
    .filter((r) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.height < 47));
  expect(outside).toEqual([]);
  // Keep attacking from 5.5 s: the special still comes at 7 s (super armour), the guard pulses,
  // and a guard pressed during the warning reflects it. The page reacts the instant the warning starts.
  await page.waitForTimeout(5500 - (Date.now() - t0));
  const reaction = await pilot.evaluate((el: HTMLElement) => new Promise<{ pulse: boolean; warn: boolean; cue: string; action: string; hp: number }>((resolve) => {
    const red = el.querySelector<HTMLElement>('.pilot-pad .red')!;
    const timer = setInterval(() => red.click(), 250);
    const check = () => {
      if (el.dataset.cue !== 'charge') return;
      observer.disconnect();
      clearInterval(timer);
      red.click();
      // 150 ms later Kaiser is attacking and the warning is still running (super armour); then guard.
      setTimeout(() => {
        const state = { pulse: !!el.querySelector('.pilot-pad[data-warn] .defend.pulse'), warn: !!el.querySelector('.pilot-pad[data-warn]'),
          cue: el.dataset.cue!, action: el.dataset.action!, hp: Number(el.dataset.hp) };
        el.querySelector<HTMLElement>('.defend .tap')!.click();
        resolve(state);
      }, 150);
    };
    const observer = new MutationObserver(check);
    observer.observe(el, { attributes: true, subtree: true });
    check();
  }));
  const warnAt = (Date.now() - t0) / 1000;
  expect(warnAt).toBeGreaterThan(6.2);
  expect(warnAt).toBeLessThan(9.5);
  expect(reaction).toMatchObject({ pulse: true, warn: true, cue: 'charge', action: 'attack' });
  const before = reaction.hp;
  await shot('pilot-warning');
  await expect(pilot).toHaveAttribute('data-counters', '1', { timeout: 6000 });
  await expect(pilot).toHaveAttribute('data-enemy', 'stun', { timeout: 4000 });
  // The reflection takes 30% (12 of 40).
  expect(before - Number(await pilot.getAttribute('data-hp'))).toBeGreaterThanOrEqual(12);
  await shot('pilot-dizzy');
  // The rainbow beam lights up by 20 s; wait out any second warning, then finish.
  await expect(pilot).toHaveAttribute('data-ready', 'true', { timeout: 20000 });
  await expect(pilot.locator('.pilot-pad .gold.charged')).toBeVisible();
  await expect(pilot.locator('.pilot-pad[data-warn]')).toHaveCount(0, { timeout: 8000 });
  await shot('pilot-ready');
  await press(pilot.locator('.pilot-pad .gold'));
  await expect(pilot).toHaveAttribute('data-action', 'charge');
  for (let i = 0; i < 3; i++) await press(pilot.locator('.pilot-pad .gold'));
  await expect(pilot).toHaveAttribute('data-enemy', 'down', { timeout: 6000 });
  const downAt = Date.now();
  expect((downAt - t0) / 1000).toBeLessThan(30.5);
  expect(await pilot.locator('.fuel i').evaluate((i) => getComputedStyle(i).animationPlayState)).toBe('paused');
  await expect(pilot).toHaveAttribute('data-cue', 'purify', { timeout: 5000 });
  await expect(pilot.locator('.kaiju-card')).toBeVisible();
  await expect(pilot).toHaveAttribute('data-action', 'victory', { timeout: 5000 });
  expect(await pilot.getAttribute('data-card')).toBe(card);
  await expect(screen(page, 'capsule')).toBeVisible({ timeout: 4000 });
  const scene = (Date.now() - downAt) / 1000;
  expect(scene).toBeGreaterThan(4);
  expect(scene).toBeLessThan(7.5);
  expect(errors).toEqual([]);
  void recorded;
});

test('v6.4 every かたち and パターン level fits, before and during hints', async ({ page }, info) => {
  test.setTimeout(150000);
  const { errors } = await boot(page, info);
  const seen: string[] = [];
  // Lv2 (compose, AAB/ABB/ABC and holes) first, then everything up to Lv3 (rotate/mirror, size and turn).
  for (const brain of [{ 'shape:1': 2, 'pattern:1': 2 }, { 'shape:1': 2, 'shape:2': 2, 'pattern:1': 2, 'pattern:2': 2 }]) {
    await page.addInitScript(({ key, brain }) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...save, brain, todayRuns: 0 }));
    }, { key: saveKey, brain });
    for (const kind of ['shape', 'pattern']) {
      await page.goto('/');
      await press(page.locator('.launch'));
      await press(page.locator('.brain-link'));
      await press(screen(page, 'brain').locator('.tap', { hasText: kind === 'shape' ? 'かたち' : 'パターン' }));
      for (let left = 3; left >= 0; left--) {
        const q = page.locator(`.brain-mission[data-screen="${kind}"]:not(.is-solved)`);
        await expect(q.locator('.choice:has([data-correct])')).toBeEnabled({ timeout: 8000 });
        seen.push(`${kind}:${await q.getAttribute('data-level')}:${await q.getAttribute('data-task')}`);
        await verifyLayout(page, kind);
        await press(q.locator('.choice:not(:has([data-correct]))').first());
        await expect(q).toHaveAttribute('data-hint', '1');
        await verifyLayout(page, kind);
        await page.waitForTimeout(700);
        await verifyLayout(page, kind);
        await press(q.locator('.choice:has([data-correct])'));
        await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
      }
      await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });
    }
  }
  console.log(info.project.name, seen.join(' '));
  expect(seen.filter((s) => /:(2|3):/.test(s)).length).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});
