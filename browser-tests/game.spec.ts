import { openGacha } from './gacha-flow';
import { trace, tracePaths } from './trace';
import { isBrainKind, solveBrain, verifyLayout } from './layout';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { kana, voiced } from '../src/learning/curriculum';
import { newSave, readSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { setParts, sets } from '../src/game/sets';
import { categories, loadoutKey, partCatalog } from '../src/game/parts';
import { strokes } from '../src/learning/strokes';

for (const reducedFx of [true,false]) test((reducedFx?'軽量3D':'Phase 3A')+' 路線とボス5問・操縦・図鑑・成長', async ({ page, browserName }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const data = newSave();
  data.distance = 39;
  data.reducedFx = reducedFx;
  test.setTimeout(110000);
  data.numbers = { 0: 2 }; // The last review question should exercise the timed 1–10 metric.
  data.focus = 'read';
  data.voice = false;
  data.robot.emblem = '7';
  data.robot.color = 1;
  data.collected = Array.from({length:32}, (_,i)=>i).filter(i=>i!==26);
  await page.addInitScript(({key, data, ios}) => {
    localStorage.setItem(key, JSON.stringify(data));
    if (ios) {
      Object.defineProperty(navigator, 'platform', {value:'MacIntel'});
      Object.defineProperty(navigator, 'maxTouchPoints', {value:5});
      Object.defineProperty(navigator, 'vibrate', {value:undefined});
    }
    if (typeof AudioParam === 'undefined') return;
    const original = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function(v,t) {
      // D4, the first melody note of the boss track.
      if (Math.abs(v-523.251)<.01) document.documentElement.dataset.bossNote = 'yes';
      return original.call(this,v,t);
    };
  }, { key:saveKey, data, ios:browserName === 'webkit' });
  const shot = (name:string) => page.screenshot({path:info.outputPath(name+'.png'),scale:'css'});
  await page.goto('/');
  await applySafeArea(page);
  await tap(page,'はっしん');
  await verifyLayout(page,'home');
  await tap(page,'ろせん');
  await verifyLayout(page,'map',true);
  await expect(page.locator('.stops .tap')).toHaveCount(10);
  await page.locator('.stops .tap').last().scrollIntoViewIfNeeded();
  await shot('map');
  await page.locator('.stops .tap').last().tap();
  await expect(page.locator('html')).toHaveAttribute('data-music','boss');
  if (await page.evaluate(()=>typeof AudioContext !== 'undefined')) {
    await expect(page.locator('html')).toHaveAttribute('data-boss-note','yes');
  }
  await expect(page.locator('.battle-barriers i')).toHaveCount(5);
  const kinds: string[] = [];
  for (let i = 0; i < 5; i++) {
    await expect(page.getByLabel('バリア のこり '+(5-i)+'まい')).toBeVisible();
    const kind = await currentKind(page);
    kinds.push(kind);
    const q = screen(page,kind);
    await expect(q).toBeVisible();
    await verifyLayout(page,kind);
    if (i<2) await shot(kind);
    // v6.6: 10 ＋ 6 ＝ ❓ and the 🎯10 target.
    if (kind==='teens') await expect(q.locator('.ten-sum .sum-box')).toHaveText('❓');
    if (kind==='complement') await expect(q.locator('.ten-goal')).toContainText('10');
    if (isBrainKind(kind)) {
      await solveBrain(q);
      await expect(page.getByLabel('バリア のこり '+(4-i)+'まい')).toBeVisible();
      continue;
    }
    const value = kind==='word' ? await q.locator('.word-display').getAttribute('aria-label')
      : kind==='read' ? await q.locator('.letter-display strong').textContent()
      : String(kind==='complement' ? 10-await readFrame(q) : await readFrame(q));
    for (const answer of kind==='word' ? [...value!] : [value!]) {
      await pressAnswer(q.locator('.choice[aria-label="'+answer+'"], .choice:has(input[aria-label="'+answer+'"])'));
    }
    await verifyLayout(page,kind);
    await expect(page.getByLabel('バリア のこり '+(4-i)+'まい')).toBeVisible();
  }
  // v6.4: the boss line keeps numbers and letters and adds ひらめき plus the boss scan.
  expect(kinds.slice(0,2)).toEqual(['complement','teens']);
  expect(kinds.filter(isBrainKind)).toHaveLength(2);
  expect(isBrainKind(kinds[4])).toBe(true);
  await tap(page,'れんだ');
  await tap(page,'⏭️');
  const pilot = screen(page,'pilot');
  await expect(pilot).toBeVisible();
  const checkPilot = async () => {
    for (const control of await pilot.locator('.pilot-top, .pilot-stage, .pilot-pad .tap, .pilot-call').all()) {
      await expect(control).toBeInViewport({ratio:.99});
      expect(await control.evaluate(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)).toBe(true);
    }
  };
  await checkPilot();
  const gl=pilot.locator('canvas.pilot-3d');
  await expect(gl).toHaveAttribute('data-memory',/\d+,\d+/,{timeout:15000});
  const field = pilot.locator('.flight-zone');
  const box = (await field.boundingBox())!;
  await field.tap({position:{x:box.width*.42,y:box.height*.8}});
  await expect(pilot).toHaveAttribute('data-action','dash');
  await expect(gl).toHaveAttribute('data-action','dash');
  await pilot.locator('.flight-zone').tap({position:{x:60,y:24}});
  await expect(pilot).toHaveAttribute('data-action','jump');
  {
    await expect(gl).toHaveAttribute('data-action','jump');
    await expect(gl).toHaveAttribute('data-action','idle');
    await shot('city');
    await pilot.locator('.pilot-pad .red').tap();
    await expect(gl).toHaveAttribute('data-action','attack');
  }
  await expect(pilot).toHaveAttribute('data-action','attack');
  await expect(gl).toHaveAttribute('data-action','idle');
  await pilot.locator('[data-assist=together]').tap();
  await expect(pilot).toHaveAttribute('data-v90-phase','reflect',{timeout:10000});
  await tap(page,'まもる');
  await expect(gl).toHaveAttribute('data-action','guard');
  await shot('barrier');
  await expect(pilot).toHaveAttribute('data-counters','1');
  await expect(pilot).toHaveAttribute('data-ready','true');
  await pilot.locator('[data-action-v9=weak]').tap();
  await expect(pilot).toHaveAttribute('data-armor','false');
  await expect(pilot).toHaveAttribute('data-action','idle');
  await pilot.locator('[data-assist=normal]').tap();
  await tap(page,'トレイン');
  await expect(gl).toHaveAttribute('data-action','ram');
  await expect(pilot).toHaveAttribute('data-action','idle');
  await expect(gl).toBeInViewport({ratio:.99});
  await shot('train');
  await tap(page,'ロボ');
  await expect(pilot).toHaveAttribute('data-form','robot');
  {
    await expect(gl).toHaveAttribute('data-action','unfold');
    await expect(gl).toHaveAttribute('data-action','idle');
  }
  {
    await tap(page,'ビーム');
    // The beam is no longer a time-based or auto-finishing attack.
    expect(Number(await pilot.getAttribute('data-hp'))).toBeGreaterThan(0);
  }
  await expect(pilot).toHaveAttribute('data-action','beam');
  await expect(gl).toHaveAttribute('data-action','beam');
  await shot('pilot');
  await expect(pilot).toHaveAttribute('data-action','idle');
  await tap(page,'⏭️');
  await expect(screen(page,'capsule')).toHaveAttribute('data-kind','boss');
  await page.locator('.back').tap();
  await tap(page,'ずかん');
  await verifyLayout(page,'book',true);
  await expect(page.locator('.book-card')).toHaveCount(33);
  const lastCard = page.locator('.book-card').last();
  await lastCard.scrollIntoViewIfNeeded();
  await expect(lastCard).toBeInViewport({ratio:1});
  await expect(page.locator('.book-card.medal')).toHaveCount(8);
  await page.locator('.book-card').nth(26).tap();
  await expect(page.getByRole('status')).toContainText('ギャラクシ');
  await expect(page.getByRole('status')).toBeInViewport({ratio:1});
  await shot('book');
  await page.locator('.zukan-close').tap();
  await page.locator('.back').tap();
  await page.locator('.gear').press('Enter');
  const [a,b]=(await page.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await page.locator('#gate-answer').fill(String(a*b));
  await tap(page,'ひらく');
  await verifyLayout(page,'settings',true);
  await expect(page.locator('.quick-grid progress')).toHaveCount(10);
  await shot('parent');
  const saved = await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),saveKey);
  expect(saved.distance).toBe(40);
  expect(saved.stamps).toBe(1);
  // v6.4: the boss fifth is the ひらめき boss scan, so no timed 1–10 review is recorded.
  expect(Object.values(saved.quick)).toEqual([]);
  expect(Object.values(saved.brain).reduce((a: number, b) => a + Number(b), 0)).toBe(2);
  expect(errors).toEqual([]);
});

const tap = (page: Page, text: string) => page.locator('.tap').filter({ hasText: text }).first().tap();
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
async function currentKind(page: Page) {
  await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'question');
  const mission = page.locator('.battle-mission .mission[data-screen]:not(.is-solved)');
  await expect(mission).toHaveCount(1);
  return (await mission.getAttribute('data-screen'))!;
}

async function applySafeArea(page: Page) {
  await page.addStyleTag({ content: `
    @media (width: 844px) { .app { --safe-left: 59px; --safe-right: 59px; --safe-bottom: 21px; } }
    @media (height: 844px) and (orientation: portrait) { .app { --safe-top: 47px; --safe-bottom: 34px; } }
  ` });
}

async function pressAnswer(choice: Locator) {
  await expect(choice).toHaveCount(1);
  const input = choice.locator('input');
  if (await input.count()) await expect(input).toBeEnabled();
  else await expect(choice).toBeEnabled();
  await choice.tap();
}

async function verifyRotation(page: Page, browserName: string) {
  const portrait = { width: 390, height: 844 };
  const landscape = { width: 844, height: 320 };
  await page.setViewportSize(portrait);
  const canvas = page.locator('.trace-pad canvas');
  const [first, second, third] = strokes['あ'];
  await tracePaths(page, browserName, [[first]]);
  await expect(canvas).toHaveAttribute('data-stroke', '1');
  await page.setViewportSize(landscape);
  await verifyLayout(page, 'trace');
  await expect(canvas).toHaveAttribute('data-stroke', '1');
  await tracePaths(page, browserName, [[second]]);
  await expect(canvas).toHaveAttribute('data-stroke', '2');
  await tracePaths(page, browserName, [[third, 0, 16]], () => page.setViewportSize(portrait));
  await verifyLayout(page, 'trace');
  await expect(page.getByLabel('バリア のこり 4まい')).toBeVisible();
  await expect(canvas).toHaveAttribute('data-stroke', '2');
  // Resume halfway through the curved stroke without returning to its start.
  await tracePaths(page, browserName, [[third, 17]]);
  await expect(canvas).toHaveAttribute('data-stroke', '3');
}

async function readFrame(locator: Locator) {
  return locator.locator('.core-row').evaluateAll(rows => rows.reduce((n, row) => n + Number(row.getAttribute('data-lit')), 0));
}

async function finishWords(page: Page, checkLayout = false) {
  for (let i = 0; i < 4; i++) {
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'question');
    if (checkLayout) {
      await verifyLayout(page, 'word');
      // v6.6: the next empty car glows gold and is at least 56 px.
      const next = screen(page, 'word').locator('.car.next');
      await expect(next).toHaveCount(1);
      expect((await next.boundingBox())!.width).toBeGreaterThanOrEqual(55.5);
    }
    const word = (await screen(page, 'word').locator('.word-display').getAttribute('aria-label'))!;
    for (const char of word) {
      await pressAnswer(screen(page, 'word').locator(`.choice[aria-label="${char}"], .choice:has(input[aria-label="${char}"])`));
    }
    if (checkLayout) await verifyLayout(page, 'word');
    await expect(page.getByLabel(`バリア のこり ${3 - i}まい`)).toBeVisible();
  }
}

async function finishReward(page: Page, browserName: string, screenshots?: (name: string) => Promise<unknown>) {
  await verifyLayout(page, 'special');
  const beam = screen(page, 'special').locator('.beam-trigger');
  if (browserName === 'webkit') await expect(beam.locator('input[switch]')).toHaveCount(1);
  await pressAnswer(beam);
  // The charge window is short; land the remaining taps in one burst even on a busy host.
  await beam.evaluate(button => {
    const control = button.querySelector('input') ?? button as HTMLElement;
    for (let i = 0; i < 4; i++) control.click();
  });
  await expect(screen(page, 'special').getByRole('meter')).toHaveAttribute('aria-valuenow', '5');
  await screenshots?.('beam');
  await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'beam');
  await expect(screen(page, 'theater')).toBeVisible();
  await tap(page, '⏭️');
  await expect(screen(page, 'capsule')).toBeVisible();
  await verifyLayout(page, 'capsule');
  for (let i = 0; await screen(page, 'capsule').count(); i++) {
    const knock = screen(page, 'capsule').locator('.capsule-knock');
    if (browserName === 'webkit') await expect(knock.locator('input[switch]')).toHaveCount(1);
    await openGacha(page, pressAnswer);
    await verifyLayout(page, 'capsule');
    if (i === 0) {
      await screenshots?.('capsule');
      // A duplicate can upgrade an already equipped part.
      const fit = screen(page, 'capsule').locator('.gacha-fit');
      if (await fit.isEnabled()) await tap(page, 'そうび！');
      await expect(fit).toContainText('そうびずみ');
    }
    await tap(page, 'つぎへ');
  }
}

test('フィニッシュの3ボタンが収まり、続行・装備・帰還できる', async ({ page, browserName }) => {
  await page.addInitScript(emulateIOS => {
    Math.random = () => 0;
    if (emulateIOS) {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
      Object.defineProperty(navigator, 'vibrate', { value: undefined });
    }
  }, browserName === 'webkit');
  await page.goto('/');
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await page.locator('.audio').tap();
  await expect(page.locator('.audio')).toHaveAttribute('aria-pressed','false');
  const startWords = async () => {
    await tap(page, 'もじ');
    await tap(page, 'ことば');
  };
  const checkFinish = async () => {
    await verifyLayout(page, 'finish');
    const finish = screen(page, 'finish');
    if (browserName === 'webkit') await expect(finish.locator('.finish-actions input[switch]')).toHaveCount(3);
    for (const element of await finish.locator('.finish-stage, .rewards, .finish-actions .tap').all()) {
      await expect(element).toBeInViewport({ ratio: 1 });
    }
  };

  await startWords();
  await finishWords(page);
  await finishReward(page, browserName);
  await checkFinish();
  await pressAnswer(screen(page, 'finish').locator('.tap').filter({ hasText: 'もういっかい！' }));
  await expect(page.getByLabel('バリア のこり 4まい')).toBeVisible();
  await finishWords(page);
  await finishReward(page, browserName);
  await checkFinish();
  if (await page.locator('.reward-equip').count()) await tap(page,'そうび！');
  await pressAnswer(screen(page, 'finish').locator('.tap').filter({ hasText: 'ロボ' }));
  await expect(screen(page, 'hangar')).toBeVisible();
  await page.getByRole('button', { name: /きち/ }).tap();
  await startWords();
  await finishWords(page);
  await finishReward(page, browserName);
  await checkFinish();
  await tap(page, 'きち');
  await expect(screen(page, 'home')).toBeVisible();
});

test('全画面のレイアウト、解答、なぞり、保護者設定、ロボ換装', async ({ page, browserName }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ emulateIOS }) => {
    Math.random = () => .10;
    if (emulateIOS) {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
      Object.defineProperty(navigator, 'vibrate', { value: undefined });
    }
  }, { emulateIOS: browserName === 'webkit' });
  await page.goto('/');
  await applySafeArea(page);
  await verifyLayout(page, 'title');
  await tap(page, 'はっしん！');
  await page.locator('.audio').tap();
  await expect(page.locator('.audio')).toHaveAttribute('aria-pressed','false');
  await verifyLayout(page, 'home');
  await page.screenshot({ path: info.outputPath('home.png') });

  await tap(page, 'かず');
  await tap(page, 'おまかせ');
  if (browserName === 'webkit') await expect(page.locator('.choices input[switch]')).toHaveCount(3);
  for (const [index, kind] of ['count','pods','load','count'].entries()) {
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'question');
    await verifyLayout(page, kind);
    const mission = screen(page, kind);
    if (index === 0) {
      await page.screenshot({ path: info.outputPath('belt.png') });
      const correct = await readFrame(mission.locator('.belt .frame'));
      const wrong = mission.locator(`.choice[aria-label]:not([aria-label="${correct}"]), .choice:has(input[aria-label]:not([aria-label="${correct}"]))`).first();
      await pressAnswer(wrong);
      await expect(mission.getByRole('status')).toContainText('👀');
      await expect(page.getByLabel('バリア のこり 4まい')).toBeVisible();
      await expect(page.getByText('カキーン！', { exact: true })).toBeVisible();
    }
    if (kind === 'count') {
      const answer = await readFrame(mission.locator('.belt .frame'));
      await pressAnswer(mission.locator(`.choice[aria-label="${answer}"], .choice:has(input[aria-label="${answer}"])`));
    } else if (kind === 'pods') {
      const answer = Number(await mission.locator('.number-display').textContent());
      await expect(mission.locator('.q-badge')).toContainText(new RegExp(String(answer) + '\\s*は どれ？'));
      const options = mission.locator('.choice');
      for (let i = 0; i < await options.count(); i++) {
        const option = options.nth(i);
        if (await readFrame(option) === answer) { await pressAnswer(option); break; }
      }
    } else {
      const answer = Number((await mission.locator('h1').innerText()).match(/\d+/)?.[0]);
      for (let i = 0; i < answer; i++) await mission.locator('.charge-core').nth(i).tap();
      await mission.locator('.charge-launch').tap();
    }
    await verifyLayout(page, kind);
    await expect(page.getByLabel(`バリア のこり ${3 - index}まい`)).toBeVisible();
  }
  await finishReward(page, browserName, name => page.screenshot({ path: info.outputPath(`${name}.png`) }));
  await verifyLayout(page, 'finish');
  await expect(screen(page, 'finish')).toContainText('もういっかい！');
  await tap(page, 'きち');

  await tap(page, 'もじ');
  await verifyLayout(page, 'letters');
  await tap(page, 'よむ');
  await verifyLayout(page, 'read');
  await expect(screen(page, 'read').locator('.choice-icon')).toHaveCount(0);
  const glyph = await screen(page, 'read').locator('.letter-display strong').textContent();
  await pressAnswer(screen(page, 'read').locator(`.choice[aria-label="${glyph}"], .choice:has(input[aria-label="${glyph}"])`));
  await expect(screen(page, 'read').getByRole('status')).toContainText('⭐');
  await page.getByRole('button', { name: /きち/ }).tap();

  await tap(page, 'もじ');
  await tap(page, 'ことば');
  await finishWords(page, true);
  await finishReward(page, browserName);
  await verifyLayout(page, 'finish');
  await expect(screen(page, 'finish')).toContainText('もういっかい！');
  await tap(page, 'きち');

  await tap(page, 'ロボ');
  await verifyLayout(page, 'hangar');
  await expect(screen(page, 'hangar').locator('.robot')).toHaveAttribute('data-stars', /[234]/);
  const part = screen(page, 'hangar').locator('.part-grid .tap').last();
  await part.scrollIntoViewIfNeeded();
  await expect(part).toBeInViewport({ ratio: .99 });
  if (page.viewportSize()!.width > page.viewportSize()!.height) {
    // WebKit rounds intersection areas for fractional CSS pixels. Check all four
    // edges directly, including the clipping container around the canvas.
    const robot = screen(page, 'hangar').locator('.robot');
    await expect(robot).toBeVisible();
    await expect.poll(() => robot.evaluate(el => {
      const r = el.getBoundingClientRect();
      const box = el.closest('.hangar-3d')!.getBoundingClientRect();
      return r.left >= Math.max(0, box.left) && r.right <= Math.min(innerWidth, box.right)
        && r.top >= Math.max(0, box.top) && r.bottom <= Math.min(innerHeight, box.bottom);
    })).toBe(true);
    await expect.poll(() => page.locator('main').evaluate(main => main.scrollTop)).toBe(0);
  }
  await tap(page, 'とっきゅう');
  await expect(page.locator('.tap').filter({ hasText: 'とっきゅう' })).toHaveAttribute(browserName === 'webkit' ? 'data-selected' : 'aria-pressed', 'true');
  await page.getByRole('button', { name: /きち/ }).tap();
  await tap(page, 'ずかん');
  await verifyLayout(page, 'book', true);
  await screen(page, 'book').locator('.book-card').last().scrollIntoViewIfNeeded();
  await expect(screen(page, 'book').locator('.book-card').last()).toBeInViewport({ ratio: 1 });

  await page.getByRole('button', { name: /きち/ }).tap();
  await page.locator('.gear').press('Enter');
  await verifyLayout(page, 'gate');
  const equation = (await screen(page, 'gate').locator('label').textContent())!.match(/\d+/g)!;
  await page.locator('#gate-answer').fill(String(Number(equation[0]) * Number(equation[1])));
  await page.getByRole('button', { name: 'ひらく' }).tap();
  await verifyLayout(page, 'settings', true);
  await page.locator('.level-map').last().locator('[data-level]').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.level-map').last().locator('[data-level]').last()).toBeInViewport({ ratio: 1 });
  await page.getByRole('textbox', { name: 'おなまえ（ひらがな）' }).fill('あいうえおかきくけこさし');
  await page.getByRole('textbox', { name: 'おなまえ（ひらがな）' }).press('Enter');
  await expect(page.locator('.level-map')).toHaveCount(3);
  const dailyLimit = page.getByLabel('1日のミッション上限');
  await expect(dailyLimit).toHaveValue('0');
  await dailyLimit.selectOption('3');
  await page.getByRole('button', { name: /きち/ }).tap();
  await expect(page.evaluate(key => JSON.parse(localStorage.getItem(key)!).name, saveKey)).resolves.toBe('あいうえおかきくけこさし');
  await verifyLayout(page, 'home');

  await page.evaluate(({ characters, key }) => {
    const current = JSON.parse(localStorage.getItem(key)!);
    current.stamps = 3;
    current.read = Object.fromEntries(characters.map(char => [char, 2]));
    localStorage.setItem(key, JSON.stringify(current));
  }, { characters: [...kana, ...voiced], key: saveKey });
  await page.reload();
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await tap(page, 'しゅつどう');
  await verifyLayout(page, 'dock');
  await tap(page, 'きち');

  for (const mode of ['かず', 'もじ']) {
    await tap(page, mode);
    await expect(screen(page, 'dock')).toBeVisible();
    await tap(page, 'きち');
  }
  await page.evaluate(key => {
    const current = JSON.parse(localStorage.getItem(key)!);
    current.limit = 0;
    localStorage.setItem(key, JSON.stringify(current));
  }, saveKey);
  await page.reload();
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await tap(page, 'もじ');
  await tap(page, 'よむ');
  await expect(screen(page, 'read').locator('.choice')).toHaveCount(4);
  await verifyLayout(page, 'read');
  const advancedGlyph = await screen(page, 'read').locator('.letter-display strong').textContent();
  await pressAnswer(screen(page, 'read').locator(`.choice[aria-label="${advancedGlyph}"], .choice:has(input[aria-label="${advancedGlyph}"])`));
  await verifyLayout(page, 'read');
  await page.getByRole('button', { name: /きち/ }).tap();

  await tap(page, 'もじ');
  await tap(page, 'えらぶ');
  await verifyLayout(page, 'practice', true);
  await tap(page, 'し');
  await verifyLayout(page, 'trace');
  await expect(page.locator('.trace-pad canvas')).toHaveAttribute('data-glyph', 'し');
  await expect(screen(page, 'trace').locator('.replay')).toBeVisible();
  await page.screenshot({ path: info.outputPath('trace.png') });
  await trace(page, browserName);
  await verifyLayout(page, 'trace');
  await expect(screen(page, 'trace').getByRole('status')).toContainText('⭐');
  if (info.project.name.endsWith('-390x844')) {
    await page.reload();
    await applySafeArea(page);
    await tap(page, 'はっしん！');
    await tap(page, 'もじ');
    await tap(page, 'えらぶ');
    await tap(page, 'あ');
    await verifyRotation(page, browserName);
    await expect(screen(page, 'trace').getByRole('status')).toContainText('⭐');
  }
  expect(errors).toEqual([]);
});

test('インストール用画像を配信し、オフラインで起動できる', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>(resolve =>
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const details = await manifest.json();
  expect(details.orientation).toBe('any');
  for (const icon of details.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(screen(page, 'title')).toBeVisible();
  await tap(page,'はっしん');
  await tap(page,'ロボ');
  await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible({timeout:15000});
  await page.locator('.test-trigger').tap();
  const canvas=page.locator('.pilot-3d[data-memory]');
  await expect(canvas).toBeVisible({timeout:15000});
  await canvas.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
  await expect(page.locator('.pilot canvas[data-renderer=webgl]:not([data-lost])')).toBeVisible();
});

test('装備した4武器で攻撃し、必殺技とカプセルは放置でも進む', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('-390x844'), '代表サイズで武器ごとの操作と放置時のタイマーを確認します');
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  for (const weapon of [0, 1, 2, 3]) {
    const save = newSave();
    save.sound = false;
    save.reducedFx = weapon === 3;
    save.plays = weapon;
    save.owned.push('weapon:2', 'weapon:3', 'wing:2');
    save.robot.weapon = weapon;
    save.robot.wing = 2;
    save.robot.emblem = '7';
    await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), { key: saveKey, save });
    await page.reload();
    await tap(page, 'はっしん！');
    await tap(page, 'かず');
    await tap(page, 'おまかせ');
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-weapon', String(weapon));
    await expect(page.locator('.battle-3d')).toHaveAttribute('data-emblem','7');
    await expect(page.locator('.battle-3d')).toHaveAttribute('data-loadout', '0/2/' + weapon + '/0/0/7');
    const count = screen(page, 'count');
    const value = await readFrame(count.locator('.belt .frame'));
    await pressAnswer(count.locator(`.choice[aria-label="${value}"], .choice:has(input[aria-label="${value}"])`));
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'attack');
    await expect(page.getByLabel('バリア のこり 3まい')).toBeVisible();
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'question');
  }

  await page.getByRole('button', { name: /きち/ }).tap();
  await tap(page, 'もじ');
  await tap(page, 'ことば');
  await finishWords(page);
  await expect(screen(page, 'special')).toBeVisible();
  await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'beam');
  await expect(screen(page, 'special').getByRole('meter')).toHaveAttribute('aria-valuenow', '1');
  await expect(screen(page, 'theater')).toBeVisible();
  await expect(screen(page, 'capsule')).toBeVisible({ timeout: 11000 });
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  // The new machine gives separate, interruptible help for the turn and opening.
  await expect(screen(page, 'capsule').getByRole('status')).toBeVisible({timeout:23000});
  const afterOpening = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  expect(afterOpening).toEqual(stored);
  expect(errors).toEqual([]);
});

test('Phase 2Bの合体・新パーツ・特急便・星空・明日の予告', async ({ page, browserName }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const save = newSave();
  save.sound = false;
  save.name = 'はる';
  save.limit = 3;
  save.stampDays = 6;
  save.owned.push(...sets.flatMap(series => setParts(series).map(part => part.key)), 'color:3');
  save.robot = { head: 5, wing: 5, weapon: 4, shield: 5, color: 3, emblem: 'は' };
  save.stars = { 'weapon:4': 4 };
  await page.addInitScript(({ key, save, emulateIOS }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    Math.random = () => .2;
    // Check that the game remains playable without WebGL.
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      return type === 'webgl2' ? null : Reflect.apply(get, this, [type, ...args]);
    } as typeof get;
    if (emulateIOS) {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
      Object.defineProperty(navigator, 'vibrate', { value: undefined });
    }
  }, { key: saveKey, save, emulateIOS: browserName === 'webkit' });
  await page.goto('/');
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await verifyLayout(page, 'home');
  await tap(page, 'ロボ');
  await verifyLayout(page, 'hangar');
  const hangar = screen(page, 'hangar');
  await expect(hangar.locator('.robot')).toHaveAttribute('data-awakened', 'liner');

  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(hangar.locator('canvas[data-renderer=cpu]')).toBeVisible();
  await expect(hangar.locator('.part-grid .tap')).toHaveCount(9);
  for (const [tab, slot] of [['あたま', 'head'], ['つばさ', 'wing'], ['ぶき', 'weapon'], ['たて', 'shield']] as const) {
    await tap(page, tab);
    const buttons = hangar.locator('.part-grid .tap');
    for (const variant of [1, 2, 3, 0]) {
      const part = setParts(sets[variant]).find(part => part.category === slot)!;
      await buttons.nth(part.index).tap();
      expect(await page.evaluate(({ key, slot }) => JSON.parse(localStorage.getItem(key)!).robot[slot], {key:saveKey, slot})).toBe(part.index);
    }
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await tap(page, 'ガッタイ');
  const theater = screen(page, 'theater');
  await expect(theater).toHaveAttribute('data-full', 'true');
  await expect(theater.locator('canvas[data-renderer=cpu]')).toHaveAttribute('data-emblem','は');
  const join = theater.locator('.tap').filter({ hasText: '👆 ガッタイ！' });
  await expect(join).toBeVisible();
  if (browserName === 'webkit') await expect(join.locator('input[switch]')).toHaveCount(1);
  await expect(join).toBeInViewport({ ratio: 1 });
  await expect(theater.locator('.movie-skip')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('movie-join.png') });
  await join.tap();
  await expect(theater).toHaveAttribute('data-participated', 'true');
  await expect(theater.locator('canvas.movie-3d')).toHaveAttribute('data-awakened', 'liner');
  await expect(theater.locator('canvas.movie-3d')).toHaveAttribute('data-stars', '4');
  await expect(theater.locator('canvas[data-renderer=cpu]')).toHaveAttribute('data-emblem','は');
  await expect(theater).toHaveAttribute('data-phase', 'final');
  await expect(theater.locator('.movie-3d')).toHaveAttribute('data-awakened', 'liner');
  await expect(theater.locator('[data-joint][opacity]')).toHaveCount(0);
  await expect(theater.locator('.movie-view')).toBeInViewport({ ratio: 1 });
  await expect(theater.locator('canvas[data-renderer=cpu]')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('movie-awakened.png') });
  await theater.locator('.movie-skip .tap').tap();
  await expect(hangar).toBeVisible();
  await page.getByRole('button', { name: /きち/ }).tap();

  const startWords = async () => {
    await tap(page, 'もじ');
    await tap(page, 'ことば');
    await finishWords(page);
    await tap(page, 'れんだ');
    await expect(theater).toBeVisible();
  };
  await startWords();
  await expect(theater).toHaveAttribute('data-full', 'true');
  await tap(page, '⏭️');
  const capsule = screen(page, 'capsule');
  for (const kind of ['standard', 'standard', 'express', 'legend']) {
    await expect(capsule).toHaveAttribute('data-kind', kind);
    await verifyLayout(page, 'capsule');
    if (kind === 'express') {
      await expect(capsule.locator('.express-crate')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: info.outputPath('express.png') });
    }
    await openGacha(page);
    await verifyLayout(page, 'capsule');
    if (kind === 'legend') await expect(capsule).toContainText('にじ');
    await tap(page, 'つぎへ');
  }
  await tap(page, 'もういっかい！');
  await verifyLayout(page, 'break');
  await expect(screen(page, 'break')).toContainText('ひとやすみ');
  await page.screenshot({ path: info.outputPath('eye-break.png') });
  await page.locator('.eye-break button').tap();
  await finishWords(page);
  await tap(page, 'れんだ');
  await expect(theater).toHaveAttribute('data-full', 'false');
  await tap(page, '⏭️');
  while (await capsule.count()) {
    expect(await capsule.getAttribute('data-kind')).toBe('standard');
    await openGacha(page);
    await tap(page, 'つぎへ');
  }
  await tap(page, 'きち');
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key)!);
    save.stamps = 3;
    localStorage.setItem(key, JSON.stringify(save));
  }, saveKey);
  await page.reload();
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await tap(page, 'しゅつどう');
  await verifyLayout(page, 'dock');
  await expect(screen(page, 'dock')).toContainText('おやすみ');
  await expect(screen(page, 'dock').locator('.dock-bed .robot')).toBeVisible();
  await page.screenshot({ path: info.outputPath('dock.png') });
  expect(errors).toEqual([]);
});
test('コアを5個点灯して1個消し、4個でフルチャージ発射', async ({ page, browserName }, info) => {
  const data = { ...newSave(), numbers: { 1: 0, 2: 3, 3: 3, 4: 2, 5: 1 } };
  await page.addInitScript(({ key, data, ios }) => {
    localStorage.setItem(key, JSON.stringify(data));
    if (ios) {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
      Object.defineProperty(navigator, 'vibrate', { value: undefined });
    }
  }, { key: saveKey, data, ios: browserName === 'webkit' });
  await page.goto('/');
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await tap(page, 'かず');
  await tap(page, 'おまかせ');
  await pressAnswer(screen(page, 'count').locator('.choice[aria-label="1"], .choice:has(input[aria-label="1"])'));
  const pods = screen(page, 'pods');
  await pressAnswer(pods.locator('.choice:has(.row-0[data-lit="5"])'));

  const mission = screen(page, 'load');
  await expect(mission.locator('h1 strong')).toHaveText('4');
  await verifyLayout(page, 'load');
  const cores = mission.locator('.charge-core');
  await expect(cores).toHaveCount(10);
  if (browserName === 'webkit') await expect(cores.locator('input[switch]')).toHaveCount(10);
  const layout = await mission.evaluate(section => {
    const hud = section.closest('.battle-mission')!.querySelector('.battle-hud')!.getBoundingClientRect();
    const main = section.closest('main')!.getBoundingClientRect();
    const belt = section.querySelector('.charge-belt')!.getBoundingClientRect();
    const prompt = section.querySelector('.question-bar')!.getBoundingClientRect();
    const controls = [...section.querySelectorAll('.charge-core, .charge-launch, .replay')];
    const boxes = controls.map(control => control.getBoundingClientRect());
    return {
      clearance: Math.min(hud.top - main.top, ...boxes.map(box =>
        Math.min(box.top - hud.bottom, main.bottom - box.bottom, box.left - main.left, main.right - box.right))),
      overlaps: boxes.some((a, i) => boxes.slice(i + 1).some(b =>
        Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
        Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top))),
      width: Math.min(...boxes.slice(0, 10).map(box => box.width)),
      height: Math.min(...boxes.slice(0, 10).map(box => box.height)),
      columnGap: boxes[1].left - boxes[0].right,
      rowGap: boxes[5].top - boxes[0].bottom,
      split: matchMedia('(orientation: landscape)').matches ? prompt.left - belt.right : belt.top - prompt.bottom,
    };
  });
  await info.attach('core-layout', { body: JSON.stringify(layout), contentType: 'application/json' });
  expect(layout.clearance).toBeGreaterThanOrEqual(0);
  expect(layout.overlaps).toBe(false);
  expect(layout.width).toBeGreaterThanOrEqual(48);
  expect(layout.height).toBeGreaterThanOrEqual(48);
  expect(layout.columnGap).toBeGreaterThanOrEqual(6);
  expect(layout.rowGap).toBeGreaterThanOrEqual(6);
  expect(layout.split).toBeGreaterThanOrEqual(0);
  for (const index of [4, 1, 3, 0, 2]) await pressAnswer(cores.nth(index));
  await expect(mission.locator('.charge-core.lit')).toHaveCount(5);
  await expect(mission.locator('.row-0')).toHaveAttribute('data-full', 'true');
  await pressAnswer(cores.nth(1));
  await expect(mission.locator('.charge-core.lit')).toHaveCount(4);
  await expect(cores.nth(1)).not.toHaveClass(/lit/);
  await pressAnswer(mission.locator('.charge-launch'));
  await expect(mission.getByRole('status')).toContainText('⭐ +4');
  await expect(page.getByLabel('バリア のこり 1まい')).toBeVisible();
  await expect(screen(page, 'count')).toBeVisible();
});

async function monitorGL(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    const active = new Set<WebGL2RenderingContext>();
    const stats = { peak: 0, created: 0, unexpected: 0, svg: 0 };
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        const selector = 'svg.robot,svg.robot-svg,[data-joint],.pilot-scene,.startup,.render-retry';
        if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) stats.svg++;
      }
    }).observe(document, {childList:true, subtree:true});
    function count() {
      for (const gl of active) if (gl.isContextLost()) active.delete(gl);
      return active.size;
    }
    Object.assign(window, { glStats: () => ({ ...stats, active: count() }) });
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      const gl = Reflect.apply(original, this, [type, ...args]);
      if (type === 'webgl2' && gl && !active.has(gl)) {
        active.add(gl);
        stats.created++;
        stats.peak = Math.max(stats.peak, count());
        const ext = gl.getExtension('WEBGL_lose_context');
        const lose = ext.loseContext.bind(ext);
        let released = false;
        ext.loseContext = () => { released = true; lose(); };
        this.addEventListener('webglcontextlost', () => { if (!released) stats.unexpected++; });
      }
      return gl;
    } as typeof original;
  });
  return async (expected: number) => {
    const stats = await page.evaluate(() => (window as any).glStats());
    console.log(stats);
    expect(stats).toMatchObject({ peak: 1, active: expected, created: 1, unexpected: 0, svg: 0 });
    expect(errors).toEqual([]);
  };
}

async function patrol4(page: Page) {
  if (await screen(page, 'home').count()) await tap(page, 'ろせん');
  await tap(page, 'しゅつどう');
  await solvePatrol4(page);
}

async function solvePatrol4(page: Page, boss = false) {
  for (let i = 0; i < (boss ? 5 : 4); i++) {
    await expect(page.getByLabel('バリア のこり ' + ((boss ? 5 : 4) - i) + 'まい')).toBeVisible();
    const kind = await currentKind(page);
    const q = screen(page, kind);
    await verifyLayout(page, kind);
    if (isBrainKind(kind)) {
      await solveBrain(q);
    } else if (kind === 'pods') {
      const wanted = Number(await q.locator('.number-display').textContent());
      for (const choice of await q.locator('.choice').all()) {
        if (await readFrame(choice) === wanted) { await pressAnswer(choice); break; }
      }
    } else {
      const value = kind === 'count' ? String(await q.locator('.filled, .star-pair i').count()) : kind === 'read'
        ? await q.locator('.letter-display strong').textContent() : await q.locator('.word-display').getAttribute('aria-label');
      for (const c of kind === 'word' ? [...value!] : [value!]) {
        await pressAnswer(q.locator('.choice[aria-label="' + c + '"], .choice:has(input[aria-label="' + c + '"])'));
      }
    }
  }
  await page.locator('.beam-trigger').tap();
  await expect(screen(page, 'theater')).toBeVisible({ timeout: 15000 });
}

test('旧セーブの10回から基地・路線マップ・再出動で6回連続パトロールできる', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const { playSettingsVersion, ...legacy } = newSave();
  // Only current-format saves belong in a pilot slot. Exercise the legacy
  // conversion explicitly without importing the old shared key into either slot.
  const data = { ...legacy, limit: 5, stamps: 10, todayRuns: 10, sound: false, focus: 'read' };
  const save = readSave({ getItem: () => JSON.stringify(data) });
  expect(save.limit).toBe(0);
  await page.addInitScript(({ key, save }) => {
    localStorage.setItem(key, JSON.stringify(save));
    Math.random = () => .5;
  }, { key: saveKey, save });

  await page.goto('/');
  await tap(page, 'はっしん！');
  await expect(page.locator('.topbar strong')).toContainText('×10');
  await tap(page, 'ろせん');
  await tap(page, 'しゅつどう');

  for (let run = 1; run <= 6; run++) {
    await solvePatrol4(page, run === 6);
    await tap(page, '⏭️');
    const pilot = screen(page, 'pilot');
    await expect(pilot.locator('canvas.pilot-3d[data-memory]')).toBeVisible();
    await tap(page, 'アタック');
    await expect(pilot).toHaveAttribute('data-action', 'attack');
    await tap(page, '⏭️');
    const capsule = screen(page, 'capsule');
    await expect(capsule).toBeVisible();
    while (await capsule.count()) {
      await openGacha(page);
      await tap(page, 'つぎへ');
    }
    const finish = screen(page, 'finish');
    await expect(finish).toBeVisible();
    await expect(finish.getByText('もういっかい！')).toBeVisible();
    if (run <= 2) {
      await tap(page, 'きち');
      await expect(page.locator('.topbar strong')).toContainText(`×${10 + run}`);
      await tap(page, 'ろせん');
      const map = screen(page, 'map');
      if (run === 1) await map.locator('.gold').tap();
      else await map.locator('.stops .tap:enabled').first().tap();
    } else if (run < 6) {
      await tap(page, 'もういっかい！');
    }
  }

  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  expect(stored).toMatchObject({ limit: 0, stamps: 16, todayRuns: 16 });
  expect(errors).toEqual([]);
});

test('Phase 3B 通し・参加・短縮スキップ・再鑑賞', async ({ page }, info) => {
  test.setTimeout(150000);
  const verify = await monitorGL(page);
  const save = newSave();
  save.focus = 'read';
  save.sound = false;
  save.robot = { head: 5, wing: 5, weapon: 4, shield: 5, color: 3, emblem: '7' };
  save.owned.push(...setParts(sets[0]).map(p => p.key), 'color:3');
  await page.addInitScript(({key,save}) => localStorage.setItem(key, JSON.stringify(save)), {key:saveKey,save});
  const shot = (name:string) => page.screenshot({path:info.outputPath(name+'.png'),scale:'css'});
  const ready = async (s:string) => {
    const canvas = page.locator(s+'[data-memory]');
    await expect(canvas).toBeInViewport({ratio:.99,timeout:15000});
    return canvas;
  };
  await page.goto('/');
  await applySafeArea(page);
  await tap(page,'はっしん');
  const home = await ready('.home-3d');
  await verifyLayout(page,'home');
  await shot('home');
  await page.locator('.pose-trigger').tap();
  await expect(home).toHaveAttribute('data-pose','salute');
  await page.waitForTimeout(430);
  await shot('pose');
  await patrol4(page);
  const movie = page.locator('.movie-3d[data-memory]');
  const theater = screen(page,'theater');
  // Record short cuts in the page. Screenshot encoding on a software GPU can
  // take longer than the entire 600 ms eye flash.
  const phases = await theater.evaluateHandle(node => {
    const values: string[] = [];
    const record = () => {
      const phase = node.getAttribute('data-phase')!;
      if (phase === 'join') node.querySelector<HTMLElement>('.gold input,.gold:not(:has(input))')?.click();
      else if (phase !== 'train') values.push(phase);
      if (phase === 'final') observer.disconnect();
    };
    const observer = new MutationObserver(record);
    record();
    observer.observe(node, { attributes:true, attributeFilter:['data-phase'] });
    return values;
  });
  await expect(theater).toHaveAttribute('data-participated','true');
  await expect(movie).toHaveAttribute('data-awakened','liner');
  await shot('join');
  await page.waitForSelector('.theater[data-phase="assemble"]');
  await page.waitForTimeout(690);
  await shot('assemble');
  await expect.poll(() => phases.jsonValue(), {timeout:10000, intervals:[80]}).toContain('eyes');
  await shot('eyes');
  await ready('.pilot-3d');
  expect(await phases.jsonValue()).toEqual(['assemble','eyes','final']);
  await phases.dispose();
  await shot('pilot');
  await tap(page,'⏭️');
  const capsule = screen(page,'capsule');
  await verifyLayout(page,'capsule');
  while (await capsule.count()) {
    await openGacha(page);
    await verifyLayout(page,'capsule');
    await tap(page,'つぎへ');
  }
  await ready('.finish .home-3d');
  await verifyLayout(page,'finish');
  await shot('finish');
  if (await page.locator('.reward-equip').count()) await tap(page,'そうび！');
  await tap(page,'ロボ');
  const hangar = await ready('.hangar-3d canvas');
  await verifyLayout(page,'hangar');
  const box = (await hangar.boundingBox())!;
  await page.mouse.move(box.x+box.width*.25,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.7,box.y+box.height/2,{steps:6});
  await page.mouse.up();
  await page.locator('.part-grid .tap').first().tap();
  await expect(hangar).toHaveAttribute('data-pose',/[1-9]/);
  await tap(page,'ガッタイ');
  await ready('.movie-3d');
  await expect(theater).toHaveAttribute('data-full','true');
  await page.waitForSelector('.theater[data-phase="final"]');
  await page.waitForTimeout(820);
  await shot('final');
  await expect(theater).toHaveAttribute('data-phase','end',{timeout:12000});
  await expect(theater.locator('.movie-view')).toBeInViewport({ratio:.99});
  await shot('end');
  await tap(page,'もういちど');
  await ready('.movie-3d');
  await tap(page,'⏭️');
  await ready('.hangar-3d canvas');
  await page.locator('.back').tap();
  await ready('.home-3d');
  await patrol4(page);
  await ready('.movie-3d');
  await expect(theater).toHaveAttribute('data-full','false');
  await tap(page,'⏭️');
  await ready('.pilot-3d');
  await tap(page,'⏭️');
  await expect(capsule).toBeVisible();
  await verify(1);
});

test('Phase 3B 基地と格納庫の30往復', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('390x844'));
  test.setTimeout(300000);
  const verify = await monitorGL(page);
  // Compare the same animation instant on each mount. The rotating platform
  // and flickering nozzles otherwise upload different visible meshes.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb => raf(() => cb(300000));
  });
  await page.goto('/');
  await tap(page,'はっしん');
  const samples = await page.evaluate(async () => {
    const samples: string[] = [];
    const wait = async (selector: string) => {
      const deadline = performance.now() + 20000;
      for (;;) {
        const canvas = document.querySelector<HTMLCanvasElement>(selector);
        if (canvas?.dataset.memory) return canvas.dataset.memory;
        if (performance.now() > deadline) throw Error('No rendered frame ' + selector);
        await new Promise(requestAnimationFrame);
      }
    };
    samples.push(await wait('.home-3d'));
    for (let i = 0; i < 30; i++) {
      const button = document.querySelectorAll<HTMLElement>('.menu-grid .tap')[4];
      (button.querySelector('input') ?? button).click();
      samples.push(await wait('.hangar-3d canvas'));
      document.querySelector<HTMLButtonElement>('.back')!.click();
      samples.push(await wait('.home-3d'));
    }
    return samples;
  });
  console.log(info.project.name, samples.slice(0,2), samples.slice(-2));
  await verify(1);
  expect([...new Set(samples.filter((_, i) => i % 2 === 0))]).toEqual([samples[0]]);
  expect([...new Set(samples.filter((_, i) => i % 2 === 1))]).toEqual([samples[1]]);
  await tap(page,'ずかん');
  await expect(page.locator('canvas')).toHaveCount(0);
  await verify(1);
});

for (const reducedFx of [false,true]) test('CPU 3D reducedFx=' + reducedFx, async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('390x844'));
  const errors:string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const save = { ...newSave(), sound:false, reducedFx, focus:'read' };
  await page.addInitScript(({save,key}) => {
    localStorage.setItem(key, JSON.stringify(save));
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if(type === 'webgl2') {
        document.documentElement.dataset.probe = 'true';
        return null;
      }
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  }, {save,key:saveKey});
  await page.goto('/');
  await tap(page,'はっしん');
  await expect(page.locator('.home-hero canvas[data-renderer=cpu]')).toBeVisible();
  await patrol4(page);
  await expect(page.locator('.movie-view canvas[data-renderer=cpu]')).toBeVisible();
  await tap(page,'👆 ガッタイ');
  await expect(page.locator('.movie-view canvas[data-renderer=cpu]')).toBeVisible();
  await tap(page,'⏭️');
  await expect(page.locator('.pilot canvas[data-renderer=cpu]')).toBeVisible();
  await tap(page,'⏭️');
  await page.locator('.back').tap();
  await tap(page,'ロボ');
  await expect(page.locator('.hangar canvas[data-renderer=cpu]')).toBeVisible();
  expect(await page.locator('html').getAttribute('data-probe')).toBe('true');
  expect(errors).toEqual([]);
});

test('Phase 3B WebGL喪失後も同じ再生時刻で続行', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('390x844'));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await tap(page, 'はっしん');
  const lose = (selector: string) => page.locator(selector + '[data-memory]').evaluate(canvas => {
    canvas.setAttribute('data-lost', 'true');
    (canvas as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await lose('.home-3d');
  await expect(page.locator('.home-hero canvas[data-renderer=webgl]:not([data-lost])')).toBeVisible();
  await tap(page, 'ロボ');
  await tap(page, 'ガッタイ');
  await page.waitForSelector('.theater[data-phase="final"]');
  await lose('.movie-3d');
  await expect(page.locator('.movie-view canvas[data-renderer=webgl]:not([data-lost])')).toBeVisible();
  await expect(page.locator('.movie-view svg.robot')).toHaveCount(0);
  await tap(page, '⏭️');
  await expect(screen(page, 'hangar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('3D 全経路30周で描画資源を解放', async ({page}, info) => {
  test.skip(info.project.name !== 'chromium-390x844');
  test.setTimeout(600000);
  const verify = await monitorGL(page);
  const save = {...newSave(), sound:false, limit:0, focus:'read', distance:1};
  await page.addInitScript(({key,save}) => {
    localStorage.setItem(key, JSON.stringify(save));
    // Accelerate question locks and scripted waits only. Keep real RAF and GPU uploads.
    const timer = window.setTimeout.bind(window);
    window.setTimeout = ((fn: TimerHandler, delay: number, ...args: any[]) =>
      timer(fn, [250,780,1400,980,2000].includes(delay) ? 70 : delay, ...args)) as typeof window.setTimeout;
    const samples: string[] = [];
    Object.assign(window,{samples});
    const get = HTMLCanvasElement.prototype.getContext;
    const seen = new WeakSet<HTMLCanvasElement>();
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type === 'webgl2' && !seen.has(this)) {
        seen.add(this);
        new MutationObserver(records => {
          for (const record of records) if (record.oldValue) samples.push(record.oldValue);
        }).observe(this,{attributes:true,attributeOldValue:true,attributeFilter:['data-released']});
      }
      return Reflect.apply(get, this, [type, ...args]);
    } as typeof get;
  }, {key:saveKey,save});
  await page.goto('/');
  await tap(page,'はっしん');
  const stats = await page.evaluate(async () => {
    const wait = async (sel: string) => {
      const stop = performance.now() + 15000;
      while (!document.querySelector(sel)) {
        if (performance.now() > stop) throw Error(sel + ' ' + document.body.innerText);
        await new Promise(requestAnimationFrame);
      }
      return document.querySelector<HTMLElement>(sel)!;
    };
    const click = async (sel:string) => (await wait(sel)).click();
    const render = (sel:string) => wait(sel + '[data-memory]');
    const count = (el:Element) => el.querySelectorAll('.filled').length;
    const baseline = [];
    for (let round = 0; round < 30; round++) {
      const home = await render('.home-hero canvas');
      baseline.push(home.dataset.memory);
      await click('.map-link');
      await click('.stops .tap');
      await render('.battle-3d');
      for (let i = 0; i < 4; i++) {
        await wait('.battle-barriers[aria-label="バリア のこり ' + (4 - i) + 'まい"]');
        await wait('.battle-hud[data-phase="question"]');
        await wait('.mission:not(.is-solved) .choice:enabled, .mission-memory:not(.is-solved)[data-phase="input"], .mission-maze:not(.is-solved) .maze-board, .mission-dots:not(.is-solved) .dots-board, .mission-tangram:not(.is-solved) .tangram-board');
        const q = document.querySelector<HTMLElement>('.mission:not(.is-solved)')!;
        const kind = q.dataset.screen!;
        if (kind === 'maze') {
          // 🌀 Tap the route cell by cell (start → ⚡ / ① ② ③ → goal), each tap one ride.
          const svg = q.querySelector<SVGSVGElement>('svg.maze-board')!;
          const adj = JSON.parse(svg.dataset.adj!) as number[][];
          const items = Object.entries(JSON.parse(svg.dataset.items!) as Record<string, { t: string; n?: number }>);
          const path = (from: number, to: number) => {
            const prev = new Map([[from, -1]]), queue = [from];
            while (queue.length) { const c = queue.shift()!; for (const v of adj[c]) if (!prev.has(v)) { prev.set(v, c); queue.push(v); } }
            const out = [to];
            while (out[0] !== from) out.unshift(prev.get(out[0])!);
            return out;
          };
          const stops = [...items.filter(([, i]) => i.t === 'core').map(([c]) => +c),
            ...items.filter(([, i]) => i.t === 'num').sort((a, b) => a[1].n! - b[1].n!).map(([c]) => +c), +svg.dataset.goal!];
          let cur = Number(q.dataset.cell);
          const route: number[] = [];
          for (const stop of stops) { route.push(...path(cur, stop).slice(1)); cur = stop; }
          const cols = Number(svg.dataset.cols);
          for (const cell of route) {
            while (q.dataset.busy) await new Promise(requestAnimationFrame);
            const p = new DOMPoint((cell % cols) * 100 + 50, Math.floor(cell / cols) * 100 + 50).matrixTransform(svg.getScreenCTM()!);
            for (const type of ['pointerdown', 'pointerup']) svg.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
              clientX: p.x, clientY: p.y, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0 }));
            await new Promise(requestAnimationFrame);
          }
        } else if (kind === 'dots') {
          // ⭐ Tap the dots in order.
          const svg = q.querySelector<SVGSVGElement>('svg.dots-board')!;
          const pts = JSON.parse(svg.dataset.pts!) as [number, number][];
          for (const [x, y] of pts.slice(Number(q.dataset.idx))) {
            const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!);
            for (const type of ['pointerdown', 'pointerup']) svg.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
              clientX: p.x, clientY: p.y, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0 }));
            await new Promise(requestAnimationFrame);
          }
        } else if (kind === 'tangram') {
          // 🧩 The third 💡 places a piece together.
          while (!q.dataset.won) { q.querySelector<HTMLElement>('.hint-button')!.click(); await new Promise(requestAnimationFrame); }
        } else if (kind === 'memory') {
          const lit = Array.from(q.querySelectorAll<HTMLElement>('[data-order]')).sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order));
          for (const face of lit) face.closest<HTMLElement>('.memory-panel')!.click();
        } else if (['shape', 'pattern', 'compare', 'order', 'odd'].includes(kind)) {
          q.querySelector<HTMLElement>('.choice:has([data-correct])')!.click();
        } else if (kind === 'pods') {
          const n = Number(q.querySelector('.number-display')!.textContent);
          Array.from(q.querySelectorAll<HTMLElement>('.choice')).find(el => count(el) === n)!.click();
        } else {
          const value = kind === 'count' ? String(count(q)) : kind === 'read' ?
            q.querySelector('.letter-display strong')!.textContent : q.querySelector('.word-display')!.getAttribute('aria-label');
          for (const letter of value!) await click('.choice[aria-label="' + letter + '"]');
        }
      }
      await click('.beam-trigger');
      await render('.movie-3d');
      await click('.movie-skip .tap');
      await render('.pilot-3d');
      await click('.pilot-top .tap');
      await wait('.capsule-screen');
      while (document.querySelector('.capsule-screen')) {
        for(let n=0;n<3;n++){
          const active = '.capsule-screen:is([data-phase=ready],[data-phase=unopened]) .capsule-knock';
          await wait('.capsule-screen[data-open], '+active);
          if(document.querySelector('.capsule-screen[data-open]')) break;
          await click(active);
          await new Promise(requestAnimationFrame);
        }
        await wait('.capsule-screen[data-open]');
        await render('.gacha-canvas');
        await click('.capsule-actions .gold:not(.capsule-knock)');
        await new Promise(requestAnimationFrame);
      }
      await render('.finish canvas');
      document.querySelector<HTMLElement>('.reward-equip')?.click();
      await click('.finish-actions .blue:not(.reward-equip)');
      await render('.hangar-3d canvas');
      await click('.back');
    }
    await render('.home-hero canvas');
    return {baseline, samples:(window as any).samples as string[]};
  });
  await verify(1);
  console.log('30 rounds', stats.samples.length, [...new Set(stats.samples)], stats.baseline);
  expect(stats.samples.length).toBeGreaterThanOrEqual(210);
  expect([...new Set(stats.samples)]).toEqual(['0,0']);
});

test('装備直後のWebGLピクセルと保存・再出撃', async ({page},info) => {
  test.skip(info.project.name !== 'chromium-390x844');
  test.setTimeout(150000);
  const verify = await monitorGL(page);
  const save = {...newSave(), sound:false, limit:0, duplicateStreak:4, focus:'read',
    owned:partCatalog.filter(part => part.key !== 'color:2').map(part => part.key)};
  await page.addInitScript(({save,key}) => {
    localStorage.setItem(key, JSON.stringify(save));
    // Same city, same enemy position and same idle pose on both visits.
    let seed = 57;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    document.addEventListener('click', event => {
      if ((event.target as Element).closest('.test-trigger')) seed = 57;
    }, true);
    const raf = requestAnimationFrame.bind(window);
    // Keep the pilot pose fixed for A/B, but let the gacha render its
    // timed reveal and equipment transition on the real frame clock.
    window.requestAnimationFrame = fn => raf(t => fn(document.querySelector('.gacha-canvas') ? t : 300000));
    const previous = new Map<string, Uint8Array>();
    const measurements: Record<string, number[]> = {};
    Object.assign(window, {measurements});
    new MutationObserver(records => {
      for (const record of records) {
        const el = record.target as HTMLCanvasElement;
        if (!el.isConnected || !el.dataset.memory || !el.dataset.loadout) continue;
        const name = el.closest<HTMLElement>('[data-screen]')?.dataset.screen;
        if (!name || (name === 'capsule' && measurements.capsule)) continue;
        if (!['hangar','home','pilot','capsule','finish'].includes(name)) continue;
        // The gacha can lower its pixel ratio during the reveal. Sample the
        // same CSS area before and after fitting, independent of buffer size.
        const width = name === 'capsule' ? 256 : el.width;
        const height = name === 'capsule' ? 256 : el.height;
        const pixels = new Uint8Array(width * height * 4);
        if (name === 'capsule') {
          const sample = document.createElement('canvas');
          sample.width = width;
          sample.height = height;
          const ctx = sample.getContext('2d')!;
          ctx.drawImage(el, 0, 0, width, height);
          pixels.set(ctx.getImageData(0, 0, width, height).data);
        } else {
          const gl = el.getContext('webgl2')!;
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        }
        const before = previous.get(name);
        if (before) {
          if (before.length !== pixels.length) throw Error('Different frame sizes: ' + name);
          let n = 0;
          for (let i=0; i<pixels.length; i+=4)
            if (Math.abs(pixels[i]-before[i]) + Math.abs(pixels[i+1]-before[i+1]) +
              Math.abs(pixels[i+2]-before[i+2]) > 65) n++;
          (measurements[name] ??= []).push(n);
        }
        previous.set(name,pixels);
      }
    }).observe(document, {subtree:true,attributes:true,attributeFilter:['data-loadout']});
  },{save,key:saveKey});
  await page.goto('/');
  const ready = async (selector:string) => {
    const robot = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).robot, saveKey);
    await expect(page.locator(selector)).toHaveAttribute('data-loadout',loadoutKey(robot),{timeout:15000});
    return robot;
  };
  await tap(page,'はっしん');
  await ready('.home-hero canvas');
  await tap(page,'ロボ');
  await ready('.hangar-3d canvas');
  await page.locator('.test-trigger').tap();
  await ready('.pilot-3d');
  await page.locator('.pilot-top .tap').tap();
  await ready('.hangar-3d canvas');
  for (const [i,slot] of categories.entries()) {
    await page.locator('.category-grid .tap').nth(i).tap();
    await page.locator('.part-grid .tap').nth(1).tap();
    expect((await ready('.hangar-3d canvas'))[slot]).toBe(1);
  }
  await page.locator('.back').tap();
  await ready('.home-hero canvas');
  await patrol4(page);
  await tap(page,'⏭️');
  await ready('.pilot-3d');
  await tap(page,'⏭️');
  const open = async () => {
    await openGacha(page);
    return ready('.capsule-screen[data-open] .gacha-canvas');
  };
  const before = await open();
  await expect(page.locator('.capsule-screen')).toHaveAttribute('data-new','true');
  await tap(page,'そうび！');
  await expect(page.locator('.capsule-screen')).toHaveAttribute('data-phase','equipped');
  const after = await ready('.capsule-screen[data-open] .gacha-canvas');
  expect(after).toEqual({...before, color:2});
  await tap(page,'つぎへ');
  while (await page.locator('.capsule-screen').count()) {
    await open();
    await tap(page,'つぎへ');
  }
  expect(await ready('.finish canvas')).toEqual(after);
  await tap(page,'きち');
  expect(await ready('.home-hero canvas')).toEqual(after);
  await tap(page,'ロボ');
  await page.locator('.test-trigger').tap();
  expect(await ready('.pilot-3d')).toEqual(after);
  // A/B on the very same station and boss, changing only the newly acquired part.
  await page.locator('.pilot-top .tap').tap();
  await page.locator('.category-grid .tap').nth(4).tap();
  await page.locator('.part-grid .tap').nth(1).tap();
  await page.locator('.test-trigger').tap();
  expect(await ready('.pilot-3d')).toEqual(before);
  const data = await page.evaluate(() => (window as any).measurements);
  console.log('changed pixels', data);
  await verify(1);
  expect(data.hangar.slice(1,6)).toHaveLength(5);
  for (const n of [...data.hangar.slice(1,6),data.capsule[0],data.home[1],data.pilot[2]]) expect(n).toBeGreaterThan(50);
});

test('視差軽減・浮動小数点描画なしでもタイトルとドックと格納庫の3Dを維持',async ({page}) => {
  const verify = await monitorGL(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(({save,key}) => {
    localStorage.setItem(key, JSON.stringify(save));
    const original = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function(name: string) {
      return name === 'EXT_color_buffer_float' ? null : original.call(this,name);
    } as typeof original;
  }, {key: saveKey, save:{...newSave(), sound:false, limit:3, stamps:3}});
  await page.goto('/');
  await applySafeArea(page);
  const ready = async (name:string) => {
    await expect(screen(page,name).locator('canvas[data-memory]')).toBeInViewport({ratio:.99});
    await verifyLayout(page,name);
  };
  await ready('title');
  await tap(page,'はっしん');
  await ready('home');
  await tap(page,'ろせん');
  await verifyLayout(page,'map',true);
  await page.locator('.back').tap();
  await tap(page,'しゅつどう');
  await ready('dock');
  await tap(page,'きち');
  await tap(page,'ロボ');
  await ready('hangar');
  await tap(page,'ガッタイ');
  await expect(page.locator('.movie-3d[data-memory]')).toBeVisible();
  await verify(1);
});


for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test('v4.2 全画面3Dピクセル ' + reducedMotion, async ({page}, info) => {
    test.setTimeout(120000);
    const verify = await monitorGL(page);
    await page.emulateMedia({reducedMotion});
    await page.addInitScript(({key,save}) => {
      localStorage.setItem(key,JSON.stringify(save));
      const raf = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => raf(t => {
        callback(t);
        (window as any).inspectFrame?.();
      });
    }, {key:saveKey, save:{...newSave(), sound:false, focus:'read'}});
    const check = async (name: string, selector: string) => {
      const canvas = page.locator(selector + '[data-loadout]');
      await expect(canvas).toBeInViewport({ratio:.95, timeout:15000});
      await expect(canvas).toHaveAttribute('data-renderer', reducedMotion === 'reduce' ? 'webgl' : /^(webgl|bloom)$/);
      const stats = await canvas.evaluate(async element => {
        const el = element as HTMLCanvasElement;
        const gl = el.getContext('webgl2')!;
        // Read on the same animation frame, before WebKit discards the back buffer.
        return new Promise((resolve,reject) => {
          const timeout = setTimeout(() => reject(Error('Empty WebGL frame: ' + el.outerHTML)), 4000);
          (window as any).inspectFrame = () => {
            const {width,height} = el;
            const pixels = new Uint8Array(width*height*4);
            gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            let lit = 0;
            const colors = new Set<number>();
            for (let j=0;j<pixels.length;j+=4) {
              if (!pixels[j+3] || Math.max(pixels[j],pixels[j+1],pixels[j+2]) < 85) continue;
              lit++;
              colors.add((pixels[j]>>4)*256+(pixels[j+1]>>4)*16+(pixels[j+2]>>4));
            }
            if (lit <= 100 || colors.size <= 12) return;
            clearTimeout(timeout);
            delete (window as any).inspectFrame;
            resolve({width,height,lit,colors:colors.size,renderer:el.dataset.renderer});
          };
        });
      });
      console.log(info.project.name, reducedMotion, name, JSON.stringify(stats));
      await page.screenshot({path: info.outputPath(name+'.png'),scale:'css'});
    };
    await page.goto(process.env.KAISER_URL || '/');
    await check('title','.title-screen canvas');
    await tap(page,'はっしん');
    await expect(page.locator('.version')).toHaveText('3D v9.0');
    await check('home','.home-hero canvas');
    await tap(page,'ろせん');
    await tap(page,'しゅつどう');
    await check('battle','.battle-3d');
    await solvePatrol4(page);
    await page.waitForSelector('.theater[data-phase=final]');
    await check('theater','.movie-3d');
    await check('pilot','.pilot-3d');
    await tap(page,'⏭️');
    await check('capsule','.capsule-visual canvas');
    while (await page.locator('.capsule-screen').count()) {
      await openGacha(page);
      await check('reward','.capsule-screen[data-open] .gacha-canvas');
      await tap(page,'つぎへ');
    }
    await check('finish','.finish-stage canvas');
    if (await page.locator('.reward-equip').count()) await tap(page,'そうび！');
    await tap(page,'ロボ');
    await check('hangar','.hangar-3d canvas');
    await verify(1);
  });
}
