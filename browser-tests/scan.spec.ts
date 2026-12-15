import { expect, test, type Locator, type Page } from '@playwright/test';
import { newSave, saveKey } from '../src/game/save';
import { voiceManifest } from '../src/audio/voiceManifest';
import { splitSpeech } from '../src/audio/voiceText';
import { brainLines } from '../src/audio/lines';
import { verifyLayout } from './layout';

// 3D v6.5: 📡 スキャン (くらべる・なんばんめ・なかまはずれ) and ⚡ メモリー at every level,
// with their hints, the 4+1 ひらめき lab and the parents' five-area radar.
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
      const speak = speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { if (u.text.trim()) voice.fallback.push(u.text); speak(u); };
    }
  }, { key: saveKey, data: { ...newSave(), reducedFx: true, ...data } });
  await page.goto('/');
  await press(page.locator('.launch'));
  await expect(screen(page, 'home')).toBeVisible();
  const audio = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
  const recorded = async (text: string) => {
    for (const sentence of splitSpeech(text)) {
      const id = voiceManifest[sentence];
      expect(id, sentence).toBeTruthy();
      if (audio) await expect.poll(() => clips.get(id), { message: sentence, timeout: 10000 }).toBe(200);
      else expect(await page.evaluate((url) => fetch(url).then((r) => r.status), `voices/${id}.mp3`), sentence).toBe(200);
    }
  };
  const checkVoice = async () => {
    const v = await page.evaluate(() => Reflect.get(window, 'voice') as { starts: number; fallback: string[] });
    // With Web Audio nothing falls back to the browser voice; without it (Windows WebKit) every line is still recorded.
    if (audio) expect(v.fallback).toEqual([]);
    else expect(v.fallback.filter((text) => splitSpeech(text).some((sentence) => !voiceManifest[sentence]))).toEqual([]);
    expect([...clips.values()].filter((status) => status !== 200)).toEqual([]);
    return v;
  };
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  return { errors, recorded, checkVoice, shot };
}

async function setBrain(page: Page, brain: Record<string, number>) {
  await page.evaluate(({ key, brain }) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...save, brain, todayRuns: 0, stamps: 0 }));
  }, { key: saveKey, brain });
}
async function openGame(page: Page, label: string) {
  await page.goto('/');
  await press(page.locator('.launch'));
  await press(page.locator('.brain-link'));
  await press(screen(page, 'brain').locator('.tap', { hasText: label }));
}

const lv = (kinds: string[], upTo: number) => Object.fromEntries(kinds.flatMap((kind) => Array.from({ length: upTo }, (_, i) => [`${kind}:${i + 1}`, 2])));
const scanKinds = ['compare', 'order', 'odd'];

test('v6.5 ひらめき lab and 📡 スキャン: every くらべる, なんばんめ and なかまはずれ level fits, before and during hints', async ({ page }, info) => {
  test.setTimeout(420000);
  const { errors, recorded, checkVoice, shot } = await boot(page, info);
  await press(page.locator('.brain-link'));
  await verifyLayout(page, 'brain');
  await expect(screen(page, 'brain').locator('.tap')).toHaveText(['🎲 おまかせ', '🔷かたち', '🚄パターン', '📡スキャン', '⚡メモリー', '🌀めいろ', '⭐てんつなぎ', '🧩タングラム']);
  // v6.9: seven games — 2 + 2 + 2 + one full-width row in portrait, 4 + 3 in landscape.
  const boxes = await screen(page, 'brain').locator('.brain-grid .tap').evaluateAll((taps) => taps.map((t) => t.getBoundingClientRect().toJSON() as DOMRect));
  const landscape = await page.evaluate(() => matchMedia('(orientation: landscape)').matches);
  expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(landscape ? 2 : 4);
  expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(landscape ? 4 : 2);
  await recorded(brainLines.menu);
  await shot('lab');

  const needed: Record<number, string[]> = {
    1: ['compare:1:long', 'compare:1:tall', 'compare:1:big', 'order:1:front', 'order:1:top', 'order:1:next', 'odd:1:color'],
    2: ['compare:2:short', 'compare:2:small', 'compare:2:heavy', 'order:2:front', 'order:2:top', 'odd:2:category'],
    3: ['compare:3:long', 'compare:3:short', 'order:3:right', 'odd:3:turn'],
  };
  const seen = new Set<string>();
  const shots = new Set<string>();
  for (const level of [1, 2, 3]) {
    // The games are picked at random: play until every screen of this level has been checked.
    // Mastery is reset before each run, as playing raises it and would unlock the next level.
    for (let run = 0; run < 40 && needed[level].some((key) => !seen.has(key)); run++) {
      await setBrain(page, lv(scanKinds, level - 1));
      await openGame(page, 'スキャン');
      if (!run && level === 1) await recorded('スキャン！');
      for (let left = 3; left >= 0; left--) {
        await expect(page.locator('.scan-mission:not(.is-solved) .choice:has([data-correct])')).toBeEnabled({ timeout: 8000 });
        const q = page.locator('.scan-mission');
        const kind = (await q.getAttribute('data-screen'))!;
        const key = `${kind}:${await q.getAttribute('data-level')}:${await q.getAttribute('data-task')}`;
        const fresh = !seen.has(key);
        seen.add(key);
        if (!fresh) {
          await press(q.locator('.choice:has([data-correct])'));
          await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
          continue;
        }
        await verifyLayout(page, kind);
        // v6.6: a picture badge says what to look for; long/short and big/small carry a mini bar.
        const task0 = key.split(':')[2];
        await expect(q.locator('.question-bar .q-badge .q-icon')).toBeVisible();
        if (['long', 'short', 'tall', 'big', 'small'].includes(task0)) await expect(q.locator(`.q-bar[data-bar="${task0}"]`)).toBeVisible();
        if (task0 === 'front') {
          await expect(q.locator('.scan-loco .loco-flag')).toHaveText('まえ');
          await expect(q.locator('.q-badge')).toContainText('まえから');
        }
        if (task0 === 'top') await expect(q.locator('.q-badge')).toContainText('うえから');
        await expect(q.locator('.scan-radar, .radar-sweep')).toHaveCount(0);
        if (!shots.has(key)) { shots.add(key); await shot(key.replace(/:/g, '-')); }
        // First miss: the moving hint (and its voice), still fitting the screen.
        await press(q.locator('.choice:not(:has([data-correct]))').first());
        await expect(q).toHaveAttribute('data-hint', '1');
        await expect(page.locator('.battle-enemy .enemy-call')).toBeVisible();
        const task = key.split(':')[2];
        if (kind === 'odd') await expect(q.locator('.choice.family-hop')).toHaveCount(3);
        if (task === 'heavy') await expect(q.locator('.seesaw-down')).toBeVisible();
        if (kind === 'compare' && key.startsWith('compare:3')) await expect(q.locator('.scan-choices[data-aligned]')).toBeVisible();
        if (task === 'front' || task === 'top') await expect(q.locator('.count-badge').first()).toBeVisible();
        if (task === 'right') await expect(q.locator('.kaiser-hand')).toBeVisible();
        await page.waitForTimeout(700);
        await verifyLayout(page, kind);
        await shot(key.replace(/:/g, '-') + '-hint');
        await press(q.locator('.choice:has([data-correct])'));
        await expect(q.locator('.lock-on')).toBeVisible();
        await expect(q.getByRole('status')).toHaveText('⭐ +1');
        if (task === 'front' || task === 'top') {
          // いち、に、さん！ The count runs from the front (or top) up to the answer.
          const nth = Number(await q.locator('.q-badge .q-n').textContent());
          await expect(q.locator('.count-badge')).toHaveCount(nth);
          await expect(q.locator('.choice:has([data-correct]) .count-badge')).toHaveText(String(nth));
        }
        await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
      }
      await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });
    }
  }
  console.log(info.project.name, [...seen].sort().join(' '));
  for (const level of [1, 2, 3]) expect(needed[level].filter((key) => !seen.has(key)), `Lv${level}`).toEqual([]);
  for (const line of [brainLines.long, brainLines.tall, brainLines.big, brainLines.short, brainLines.small, brainLines.heavy,
    brainLines.align, brainLines.tops, brainLines.sizes, brainLines.seesaw, brainLines.nextTo, brainLines.beside, brainLines.rightOf,
    brainLines.redHand, brainLines.odd, brainLines.family, brainLines.scanWin]) await recorded(line);
  await checkVoice();
  expect(errors).toEqual([]);
});

test('v6.5 ⚡ メモリー: flash, voice and order memory with input guard, slower re-flash and 🔊', async ({ page }, info) => {
  test.setTimeout(420000);
  const { errors, recorded, checkVoice, shot } = await boot(page, info);
  const needed = ['1:place', '2:place', '2:heard', '3:order'];
  const seen = new Set<string>();
  let replayed = false;
  for (const level of [1, 2, 3]) {
    for (let run = 0; run < 6 && needed.filter((k) => k.startsWith(`${level}:`)).some((k) => !seen.has(k)); run++) {
      await setBrain(page, lv(['memory'], level - 1));
      await openGame(page, 'メモリー');
      for (let left = 3; left >= 0; left--) {
        await expect(page.locator('.mission-memory:not(.is-solved)')).toBeVisible({ timeout: 8000 });
        const q = page.locator('.mission-memory');
        const key = `${await q.getAttribute('data-level')}:${await q.getAttribute('data-task')}`;
        const fresh = !seen.has(key);
        seen.add(key);
        const lit = q.locator('.memory-panel:has([data-correct])');
        const order = async () => (await lit.evaluateAll((els) => els.map((el) => Number(el.querySelector('[data-order]')!.getAttribute('data-order')))))
          .sort((a, b) => a - b);
        const tapInOrder = async () => {
          for (const n of await order()) {
            const panel = q.locator(`.memory-panel:has([data-order="${n}"])`);
            if (!(await panel.evaluate((el) => el.classList.contains('got')))) await press(panel);
          }
        };
        if (key !== '2:heard') {
          // While the panels flash they cannot be pressed.
          // Under heavy load the whole flash window can pass between two checks, so wait for either
          // a visible flash or the input phase, and only check the flash itself when it was caught.
          const caught = await page.waitForFunction(() => {
            const section = document.querySelector('.mission-memory');
            if (!section) return null;
            if (section.getAttribute('data-phase') === 'input') return 'missed';
            return section.querySelector('.memory-panel.lit') ? 'flash' : null;
          }, undefined, { timeout: 8000 }).then((h) => h.jsonValue());
          if (caught === 'flash') {
            await verifyLayout(page, 'memory');
            if (fresh) await shot(`memory-${key.replace(':', '-')}-flash`);
          }
          // Tap a lit panel in the same frame as checking that it is still flashing: the tap must be ignored.
          const tappedWhileShowing = await q.evaluate((section) => {
            if (section.getAttribute('data-phase') !== 'show') return false;
            const panel = section.querySelector<HTMLElement>('.memory-panel:has([data-correct])')!;
            (panel.querySelector('input') ?? panel).click();
            return true;
          });
          if (tappedWhileShowing) await expect(q.locator('.memory-panel.got')).toHaveCount(0);
        }
        if (key === '2:heard' && fresh) {
          // v6.6: after the voice the heard colours show as chips for a moment, then hide.
          await expect(q.locator('.memory-chips .memory-chip').first()).toBeVisible({ timeout: 8000 });
          await verifyLayout(page, 'memory');
          await shot('memory-2-heard-chips');
        }
        await expect(q).toHaveAttribute('data-phase', 'input', { timeout: 10000 });
        await expect(q.locator('.memory-chips')).toHaveCount(0);
        await verifyLayout(page, 'memory');
        if (fresh) await shot(`memory-${key.replace(':', '-')}`);
        if (fresh) {
          // One right panel, then a wrong one: nothing found is lost, the same panels flash again (slower).
          const first = (await order())[0];
          await press(q.locator(`.memory-panel:has([data-order="${first}"])`));
          await expect(q.locator('.memory-panel.got')).toHaveCount(1);
          await press(q.locator('.memory-panel:not(:has([data-correct]))').first());
          await expect(q).toHaveAttribute('data-hint', '1');
          await expect(page.locator('.battle-enemy .enemy-call')).toBeVisible();
          await expect(q).toHaveAttribute('data-phase', 'show');
          await expect(q.locator('.memory-panel.got')).toHaveCount(1);
          await expect(q).toHaveAttribute('data-phase', 'input', { timeout: 12000 });
          // A second miss: what is left glows.
          await press(q.locator('.memory-panel:not(:has([data-correct]))').first());
          await expect(q).toHaveAttribute('data-hint', '2');
          await expect(q).toHaveAttribute('data-phase', 'input', { timeout: 12000 });
          await expect(q.locator('.memory-panel.glow').first()).toBeVisible();
          await verifyLayout(page, 'memory');
          if (fresh) await shot(`memory-${key.replace(':', '-')}-hint`);
          await tapInOrder();
          await expect(q.getByRole('status')).toHaveText('⭐ +1');
        } else if (!replayed) {
          // 🔊 shows it again: still solved first try, but no longer a one-look full charge.
          replayed = true;
          await press(q.locator('.replay'));
          await expect(q).toHaveAttribute('data-phase', 'show');
          await expect(q).toHaveAttribute('data-phase', 'input', { timeout: 10000 });
          await tapInOrder();
          await expect(q.getByRole('status')).toHaveText('⭐ +2');
        } else {
          await tapInOrder();
          await expect(q.getByRole('status')).toHaveText('⭐ +4');
        }
        await expect(page.getByLabel(`バリア のこり ${left}まい`)).toBeVisible();
      }
      await expect(screen(page, 'special')).toBeVisible({ timeout: 8000 });
    }
  }
  console.log(info.project.name, [...seen].sort().join(' '));
  expect(needed.filter((key) => !seen.has(key))).toEqual([]);
  await recorded('メモリー！ よく みててね！');
  for (const line of [brainLines.tapLit, brainLines.tapOrder, brainLines.again, brainLines.sayAgain, brainLines.memoryWin]) await recorded(line);
  await checkVoice();
  expect(errors).toEqual([]);
});

test('v6.5 parents: five-area pentagon radar, mastery and first-try bars, ひらめき中心', async ({ page }, info) => {
  const { errors, shot } = await boot(page, info, {
    numbers: { 1: 2, 2: 2, 3: 2, 4: 1 }, read: { あ: 2, い: 1 },
    brain: { 'shape:1': 2, 'shape:2': 1, 'pattern:1': 2, 'compare:1': 2, 'order:1': 1, 'memory:1': 2 },
    brainStats: { shape: { seen: 6, first: 5 }, pattern: { seen: 4, first: 2 }, compare: { seen: 3, first: 3 }, memory: { seen: 5, first: 3 } },
  });
  await page.locator('.gear').press('Enter');
  const [a, b] = (await page.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await page.locator('#gate-answer').fill(String(a * b));
  await press(page.locator('.gate .tap'));
  await verifyLayout(page, 'settings', true);
  const panel = page.locator('[data-balance]');
  await panel.scrollIntoViewIfNeeded();
  const radar = panel.locator('svg.balance-radar');
  await expect(radar).toBeVisible();
  await expect(radar.locator('.radar-shape')).toHaveAttribute('points', /^(\S+ ){4}\S+$/);
  await expect(radar).toHaveAttribute('aria-label', /^5分野のバランス：かず \d+%、もじ \d+%、かたち・めいろ \d+%、きそく \d+%、スキャン・きおく \d+%$/);
  // Every axis label sits inside the drawing and the drawing inside the panel.
  const fit = await radar.evaluate((svg) => {
    const box = svg.getBoundingClientRect();
    const host = svg.closest('.panel')!.getBoundingClientRect();
    const labels = [...svg.querySelectorAll('text')].map((t) => t.getBoundingClientRect());
    return {
      size: [box.width, box.height],
      inPanel: box.left >= host.left - 1 && box.right <= host.right + 1,
      labels: labels.filter((l) => l.left < box.left - 1 || l.right > box.right + 1 || l.top < box.top - 1 || l.bottom > box.bottom + 1).length,
    };
  });
  expect(fit.size[0]).toBeGreaterThan(150);
  expect(fit.inPanel).toBe(true);
  expect(fit.labels).toBe(0);
  const bars = panel.locator('.balance-bar');
  await expect(bars).toHaveCount(14);
  await expect(panel.locator('.balance-bar', { hasText: /^めいろ/ })).toContainText('0 / 0');
  await expect(bars.nth(2)).toContainText('かたち');
  await expect(panel.locator('.balance-bar', { hasText: 'くらべる' })).toContainText('100%');
  await expect(panel.locator('.balance-bar', { hasText: 'きおく（メモリー）' })).toContainText('60%');
  const overflow = await bars.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length);
  expect(overflow).toBe(0);
  await shot('parent-radar');
  await page.locator('select').first().selectOption('brain');
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), saveKey);
  expect(saved.focus).toBe('brain');
  expect(errors).toEqual([]);
});
