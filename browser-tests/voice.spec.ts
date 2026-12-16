import { legacyAudioGift } from './gacha-flow';
import { trace } from './trace';
import { solveBrain } from './layout';
import { expect, test, type Locator } from '@playwright/test';
import { saveKey } from './pilot-fixture';

// Real browser audio: every line must come from the recorded neural voice pack,
// audibly (RMS on the clip output), and never from the speechSynthesis fallback.
test('neural voice pack plays through Web Audio on every main screen', async ({ page, browserName }, info) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  const clips = new Map<string, number>();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /No neural voice/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (/\/voices\/[0-9a-f]{12}\.mp3$/.test(r.url())) clips.set(r.url(), r.status()); });
  await page.addInitScript(({ key, data }) => {
    localStorage.setItem(key, JSON.stringify(data));
    const voice = { starts: 0, rms: 0, fallback: [] as string[], peak: 0, clipped: 0 };
    Object.assign(window, { voice });
    if (typeof BaseAudioContext === 'undefined') return;
    const buffers = new WeakSet<AudioBuffer>();
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (this: BaseAudioContext, data: ArrayBuffer, ...rest: unknown[]) {
      const result = Reflect.apply(decode, this, [data, ...rest]) as Promise<AudioBuffer>;
      void result.then((buffer) => buffers.add(buffer)).catch(() => {});
      return result;
    } as typeof decode;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: number[]) {
      if (this.buffer && buffers.has(this.buffer)) {
        voice.starts++;
        const meter = this.context.createAnalyser();
        this.connect(meter);
        const samples = new Float32Array(meter.fftSize);
        const timer = setInterval(() => {
          meter.getFloatTimeDomainData(samples);
          let energy = 0;
          for (const s of samples) {
            energy += s * s;
            voice.peak = Math.max(voice.peak, Math.abs(s));
          }
          voice.rms = Math.max(voice.rms, Math.sqrt(energy / samples.length));
        }, 30);
        setTimeout(() => clearInterval(timer), 8000);
      }
      return Reflect.apply(start, this, args);
    } as typeof start;
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      if (u.text.trim()) voice.fallback.push(u.text);
    };
  }, { key: saveKey, data: { ...legacyAudioGift(), voice: true, reducedFx: true, focus: 'read', distance: 4 } });
  const q = (s: string) => page.locator(s);
  const press = async (el: Locator) => el.evaluate((e) => ((e.querySelector('input') ?? e) as HTMLElement).click());
  const click = (s: string) => press(q(s));
  const heard: Record<string, number> = {};
  // Waits for a new neural clip to start and be audible since the last checkpoint.
  async function hear(label: string) {
    await expect.poll(() => page.evaluate(() => {
      const v = Reflect.get(window, 'voice');
      return v.starts > 0 && v.rms > 0.01 ? v.rms : 0;
    }), { message: label, timeout: 15000 }).toBeGreaterThan(0.01);
    const v = await page.evaluate(() => {
      const v = Reflect.get(window, 'voice');
      const out = { starts: v.starts, rms: v.rms, fallback: [...v.fallback] };
      v.starts = 0;
      v.rms = 0;
      return out;
    });
    heard[label] = Math.round(v.rms * 1000) / 1000;
    expect(v.fallback, label).toEqual([]);
  }
  const answer = async (kind: string) => {
    const m = q('.mission-' + kind);
    await expect(m.locator('.choice').first()).toBeEnabled();
    const value = kind === 'word' ? await m.locator('.word-display').getAttribute('aria-label')
      : kind === 'read' ? await m.locator('.letter-display strong').textContent()
      : String(await m.locator('.frame .filled').count());
    for (const v of kind === 'word' ? [...value!] : [value!])
      await press(m.locator('.choice[aria-label="' + v + '"],.choice:has(input[aria-label="' + v + '"])'));
  };

  await page.goto(process.env.KAISER_URL ?? '/');
  const hasAudio = await page.evaluate(() => typeof AudioContext !== 'undefined');
  await q('.launch').tap();
  if (!hasAudio) {
    // Windows WebKit has no Web Audio. Verify the actual voice assets and board UI.
    expect([process.platform, browserName]).toEqual(['win32', 'webkit']);
    await click('.patrol');
    await expect(q('.sg-board')).toBeVisible();
    const { voiceIds } = await import('../src/audio/voice');
    const { diceTexts, sugorokuLines } = await import('../src/audio/lines');
    for (const line of [...Object.values(sugorokuLines), ...diceTexts]) {
      const ids = voiceIds(line);
      expect(ids).toBeDefined();
      for (const id of ids!) {
        const clip = await page.request.get(new URL('voices/' + id + '.mp3', page.url()).href);
        expect(clip.status()).toBe(200);
        expect((await clip.body()).length).toBeGreaterThan(2000);
      }
    }
    expect(errors).toEqual([]);
    return;
  }
  await hear('start: ロケットで しゅつどう！');
  await expect(q('.version')).toHaveText('3D v10.1');
  await click('.patrol');
  await expect(q('.sg-board')).toBeVisible();
  await hear('すごろく: 鉄道パトロール');
  await click('.back');
  await press(q('.menu-grid .tap').first());
  await press(q('[data-screen=numbers] .tap').filter({ hasText: 'おまかせ' }));
  await hear('numbers: question');
  await answer('count');
  await hear('numbers: feedback');
  await expect(q('.mission-pods .choice').first()).toBeEnabled();
  const pods = Number(await q('.number-display').textContent());
  for (const el of await q('.mission-pods .choice').all())
    if ((await el.locator('.filled').count()) === pods) await press(el);
  await hear('numbers: pods + next question');
  await click('.back');
  await press(q('.menu-grid .tap').nth(1));
  await hear('letters menu');
  await press(q('[data-screen=letters] .menu-grid .tap').filter({ hasText: 'えらぶ' }));
  await press(q('.letter-grid .tap').filter({ hasText: 'し' }).first());
  await hear('trace: ビームで「し」を なぞろう！');
  await trace(page, browserName);
  await click('.back');
  await click('.map-link');
  await hear('map');
  await press(q('.stops .tap').first());
  await hear('patrol: first question');
  await answer('count');
  await answer('read');
  await hear('hiragana read');
  await answer('word');
  // v6.4: one ひらめき question per patrol, with a neural-voice hint and win line.
  const spark = q('.brain-mission:not(.is-solved)');
  const memory = await spark.getAttribute('data-screen') === 'memory';
  if (memory) await expect(spark).toHaveAttribute('data-phase', 'input', { timeout: 15000 });
  else await expect(spark.locator('.choice').first()).toBeEnabled();
  await hear('ひらめき question');
  await press(spark.locator(memory ? '.memory-panel:not(:has([data-correct]))' : '.choice:not(:has([data-correct]))').first());
  await hear('ひらめき hint');
  await solveBrain(spark);
  await hear('ひらめき win');
  await expect(q('.beam-trigger')).toBeVisible();
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const button = document.querySelector<HTMLElement>('.movie-copy .tap');
      if (!button) return;
      observer.disconnect();
      (button.querySelector('input') ?? button).click();
    });
    observer.observe(document.body, { subtree: true, childList: true });
  });
  await click('.beam-trigger');
  await hear('special move shout');
  await expect(q('html')).toHaveAttribute('data-music', 'gattai', { timeout: 20000 });
  await hear('gattai movie');
  await expect(q('html')).toHaveAttribute('data-music', 'pilot', { timeout: 30000 });
  await hear('pilot start');
  await click('[data-assist=together]');
  await expect(q('.pilot')).toHaveAttribute('data-v90-phase','reflect',{ timeout: 25000 });
  await hear('enemy special warning');
  await click('[data-action-v9=guard]');
  await expect(q('.pilot')).toHaveAttribute('data-ready', 'true', { timeout: 22000 });
  await hear('weak point ready');
  await click('.pilot-top .tap');
  await expect(q('[data-screen=finish]')).toBeVisible();
  await hear('mission clear');
  await press(q('.finish-home'));
  await hear('back at base');
  await click('[data-saved-gift]');
  await expect(q('html')).toHaveAttribute('data-music', 'capsule', { timeout: 20000 });
  await expect(q('.capsule-screen')).toHaveAttribute('data-automatic','true');
  await expect(q('.capsule-screen')).toHaveAttribute('data-phase','reveal',{timeout:20000});
  await hear('automatic capsule open');
  await click('.gacha-fit');
  await expect(q('.capsule-screen')).toHaveAttribute('data-phase','equipped');
  await hear('one tap equip');
  await click('.gacha-next');
  await expect(q('[data-screen=home]')).toBeVisible();
  await expect(q('[data-saved-gift]')).toHaveCount(0);
  await press(q('.menu-grid .tap').nth(4));
  await hear('hangar');
  await expect(q('[data-hangar-voucher],[data-workshop-open]')).toHaveCount(0);
  await expect(q('[data-screen=hangar]')).toBeVisible();
  await press(q('[data-category-tab=color]'));
  await hear('hangar category');
  await press(q('.part-grid .tap').first());
  await hear('equip part');
  await click('.back');
  await press(q('.menu-grid .tap').last());
  await hear('zukan');
  await press(q('.book-card').first());
  await hear('zukan card');
  await click('.zukan-read');
  await hear('zukan read');
  const status = [...clips.values()];
  console.log(info.project.name, JSON.stringify({ heard, clips: status.length,
    peak: await page.evaluate(() => Reflect.get(window, 'voice').peak) }));
  expect(status.length).toBeGreaterThan(15);
  expect(status.filter((s) => s !== 200)).toEqual([]);
  expect(errors).toEqual([]);
});

// A fetched file alone is not playback: replay, hint, and arrival must start
// real decoded sources even when the music and effects buses are disabled.
test('v8.2 しれいの声：きく・ヒント・到着の録音を再生', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-375x667', '実音声の確認はChromiumの小型縦');
  test.setTimeout(110000);
  const { voiceManifest } = await import('../src/audio/voiceManifest');
  const { gridMapQuestionFor } = await import('../src/game/gridMapPractice');
  const { empty, home, prepare, stored, tap } = await import('./tier1');
  const save = empty('ao');
  save.sound = save.voice = true;
  save.progressSettings = { preset: 'auto', perTheme: { gridMap: 3 } };
  const clips = new Set<string>();
  page.on('response', r => {
    const id = r.url().match(/\/voices\/([0-9a-f]{12})\.mp3$/)?.[1];
    if (r.status() === 200 && id) clips.add(id);
  });
  await page.addInitScript(() => {
    const played: number[] = [];
    Object.assign(window, { gridPlayed: played });
    const buffers = new WeakSet<AudioBuffer>();
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (this: BaseAudioContext, ...args: unknown[]) {
      const promise = Reflect.apply(decode, this, args) as Promise<AudioBuffer>;
      void promise.then(buffer => buffers.add(buffer)).catch(() => {});
      return promise;
    } as typeof decode;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: number[]) {
      const result = Reflect.apply(start, this, args);
      if (this.buffer && buffers.has(this.buffer) && this.context.state === 'running') played.push(this.buffer.duration);
      return result;
    } as typeof start;
  });
  const errors = await prepare(page, save, true);
  await home(page).locator('.brain-link').tap();
  await tap(page.locator('[data-gridmap-launch]'));
  const trial = (await stored(page))?.gridMapExercise;
  if (!trial) throw Error('Expected active map practice');
  const q = gridMapQuestionFor(trial);
  for (const line of [q.voice, q.hint, q.win]) {
    const id = voiceManifest[line];
    expect(id, line).toBeTruthy();
    await expect.poll(() => clips.has(id), { message: line }).toBe(true);
  }
  const count = () => page.evaluate(() => (Reflect.get(window, 'gridPlayed') as number[]).filter(d => d > .1).length);
  for (const control of ['[data-gridmap-listen]', '[data-gridmap-hint]', '[data-gridmap-cell="' + q.answer + '"]']) {
    const before = await count();
    await tap(page.locator(control));
    await expect.poll(count, { message: control, timeout: 10000 }).toBeGreaterThan(before);
  }
  await expect(page.locator('[data-screen=gridmap-practice]')).toHaveAttribute('data-gridmap-mode', 'answered');
  expect((await stored(page))?.gridMapProgress?.[3]).toMatchObject({ independent: 0, supported: 1 });
  expect(errors).toEqual([]);
});
