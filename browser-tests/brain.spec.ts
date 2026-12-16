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
  await expect(menu).toHaveText(['🔢かず', '✏️もじ', '🔷ひらめき', '🗺️ぼうけん ちず', '🔧ロボ', '📖ずかん']);
  const boxes = await menu.evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
  // Two rows of three, same size, nothing cut off.
  expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(2);
  expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(3);
  for (const b of boxes) {
    expect(b.height).toBeGreaterThanOrEqual(47);
    expect(b.bottom).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
  }
  await expect(page.locator('.version')).toHaveText('3D v9.6.1');
  await shot('home');

  await press(page.locator('.brain-link'));
  await verifyLayout(page, 'brain');
  await recorded('ひらめきラボ！ すきな あそびを えらぼう！');
  await expect(screen(page, 'brain').locator('.tap')).toHaveText(['🎲 おまかせ', '🔷かたち', '🚄パターン', '📡スキャン', '⚡メモリー', '🌀めいろ', '⭐てんつなぎ', '🧩タングラム', '🚃 れんけつ・しゃこ', '🔤 えきめい・しりとり', '🌉 3D はしを なおそう！', '📷 3D えきの カメラ！', '🔄 3D くるりん てんしゃだい！', '🧱 3D かくれた にもつ ぶろっく！', '🚃 わけっこ しゃこ', '🗺️ しれい マップえき', '📢 おはなし はいたつえき', '⚖️ シーソー けいりょうじょ', '🪞 かさね・かがみ・おりがみ']);
  for (const kind of ['bridge','camera','turntable','cargo']) {
    await expect(screen(page, 'brain').locator('[data-spatial-launch="'+kind+'"]')).toBeInViewport({ratio:.99});
  }
  await shot('brain-menu');

  // 🔷 かたち: two wrong predictions show model hints; neither marks the answer.
  await press(screen(page, 'brain').locator('.tap', { hasText: 'かたち' }));
  const shape = page.locator('.brain-mission[data-screen="shape"]');
  await expect(shape).toBeVisible();
  await recorded('かたち！ ぴったり あう パーツは どれ？');
  await verifyLayout(page, 'shape');
  await shot('shape');
  const wrong = shape.locator('.choice:not(:has([data-correct]))');
  await expect(wrong.first()).toBeEnabled();
  await press(wrong.first());
  await expect(page.locator('[data-answer-hint]')).toBeVisible();
  await expect(shape.locator('.corner-dots,.choice.glow,.choice.tried')).toHaveCount(0);
  const gate=page.locator('[data-answer-scaffold]');
  await expect(gate).toHaveAttribute('data-revision','1');
  await expect(gate).toHaveAttribute('data-phase','ready');
  await press(wrong.nth(1));
  await expect(gate).toHaveAttribute('data-phase','hint');
  await expect(shape.locator('.choice.glow,.choice.tried')).toHaveCount(0);
  await shot('shape-hint');
  await expect(gate).toHaveAttribute('data-revision','2');
  await expect(gate).toHaveAttribute('data-phase','ready');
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
  await expect(page.locator('[data-answer-hint]')).toBeVisible();
  await expect(train.locator('.brain-track .hop,.brain-track .unit,.choice.glow,.choice.tried')).toHaveCount(0);
  await shot('pattern-hint');
  await expect(gate).toHaveAttribute('data-phase','ready');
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

test('v9.1 route repeat mixes ひらめき, then 36 HP, ring, reflect, star, victory, no free capsule', async ({ page }, info) => {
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
  const card = await pilot.getAttribute('data-card');
  await expect(pilot).toHaveAttribute('data-limit', '30');
  await expect(pilot).toHaveAttribute('data-hp', '36');
  await expect(pilot.locator('.fuel')).toHaveAttribute('style', /--battle: 30s/);
  const outside = await pilot.locator('.pilot-pad .tap, .pilot-top .tap').evaluateAll((taps) => taps
    .map((t) => t.getBoundingClientRect())
    .filter((r) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.height < 47));
  expect(outside).toEqual([]);
  // Assisted windows wait for both distinct inputs. Neither step is autoplay.
  await press(pilot.locator('[data-assist=together]'));
  for (let cycle=0;cycle<3;cycle++) {
    await expect(pilot).toHaveAttribute('data-v90-phase','reflect',{timeout:12000});
    await expect(pilot.locator('.pilot-pad[data-warn] .defend.pulse')).toBeVisible();
    if (!cycle) await shot('pilot-warning');
    const before=Number(await pilot.getAttribute('data-hp'));
    await press(pilot.locator('[data-action-v9=guard]'));
    expect(Number(await pilot.getAttribute('data-hp'))).toBeLessThan(before);
    if (await pilot.getAttribute('data-v90-phase')==='won') break;
    await expect(pilot).toHaveAttribute('data-enemy','stun',{timeout:4000});
    await expect(pilot).toHaveAttribute('data-ready','true');
    if (!cycle) await shot('pilot-ready');
    await press(pilot.locator('[data-action-v9=weak]'));
    if (await pilot.getAttribute('data-v90-phase')==='won') break;
  }
  await expect(pilot).toHaveAttribute('data-hp','0');
  await expect(pilot).toHaveAttribute('data-v90-phase','won');
  await expect(pilot).toHaveAttribute('data-cue','purify',{timeout:5000});
  await expect(pilot.locator('.kaiju-card')).toBeVisible();
  await expect(pilot).toHaveAttribute('data-action','victory',{timeout:5000});
  expect(await pilot.getAttribute('data-card')).toBe(card);
  await press(pilot.locator('[data-v90-exit]'));
  await expect(screen(page,'finish')).toBeVisible({timeout:4000});
  await expect(screen(page,'capsule')).toHaveCount(0);
  const progress=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).progressionV91,saveKey);
  expect(progress).toMatchObject({xp:0,cores:0,patrols:0,stamps:0,vouchers:0});
  expect(errors).toEqual([]);
  void recorded;
});

test('v6.4 every かたち and パターン level fits, before and during hints', async ({ page }, info) => {
  test.setTimeout(230000);
  const { errors } = await boot(page, info);
  const seen: string[] = [];
  // Lv2 (compose, AAB/ABB/ABC and holes) first, then everything up to Lv3 (rotate/mirror, size and turn).
  for (const brain of [{ 'shape:1': 2, 'pattern:1': 2 }, { 'shape:1': 2, 'shape:2': 2, 'pattern:1': 2, 'pattern:2': 2 }]) {
    await page.addInitScript(({ key, brain }) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...save, brain, learningEngineV1: undefined, todayRuns: 0 }));
    }, { key: saveKey, brain });
    for (const kind of ['shape', 'pattern']) {
      await page.goto('/');
      await press(page.locator('.launch'));
      await press(page.locator('.brain-link'));
      await press(screen(page, 'brain').locator('.tap', { hasText: kind === 'shape' ? 'かたち' : 'パターン' }));
      for (let left = 3; left >= 0; left--) {
        const q = page.locator(`.brain-mission[data-screen="${kind}"]:not(.is-solved)`);
        await expect(q).toBeVisible({timeout:8000});
        const turning=await q.getAttribute('data-task')==='rotate';
        if(!turning) await expect(q.locator('.choice:has([data-correct])')).toBeEnabled({ timeout: 8000 });
        seen.push(`${kind}:${await q.getAttribute('data-level')}:${await q.getAttribute('data-task')}`);
        await verifyLayout(page, kind);
        if(turning) {
          await q.locator('[data-turntable-dial]').tap();
          await q.locator('[data-turntable-fit]').tap();
        } else await press(q.locator('.choice:not(:has([data-correct]))').first());
        await expect(page.locator('[data-answer-hint]')).toBeVisible();
        await verifyLayout(page, kind);
        await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready');
        await verifyLayout(page, kind);
        await solveBrain(q);
        await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
      }
      await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });
    }
  }
  console.log(info.project.name, seen.join(' '));
  expect(seen.filter((s) => /:(2|3):/.test(s)).length).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});
