import { expect, test, type Locator, type Page } from '@playwright/test';
import { kana, voiced } from '../src/learning/curriculum';
import { newSave, saveKey } from '../src/game/save';
import { setParts, sets } from '../src/game/sets';
import { strokes } from '../src/learning/strokes';

for (const three of [false,true]) test((three?'Phase 3A':'Phase 2C')+' 路線とボス5問・操縦・図鑑・成長', async ({ page, browserName }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const data = newSave();
  data.distance = 39;
  data.reducedFx = !three;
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
      if (Math.abs(v-293.665)<.01) document.documentElement.dataset.bossNote = 'yes';
      return original.call(this,v,t);
    };
  }, { key:saveKey, data, ios:browserName === 'webkit' });
  const shot = (name:string) => page.screenshot({path:info.outputPath(name+'.png'),scale:'css'});
  await page.goto('/');
  await applySafeArea(page);
  await tap(page,'はっしん');
  await verifyLayout(page,'home');
  await tap(page,'マップ');
  await verifyLayout(page,'map',true);
  await expect(page.locator('.stops .tap')).toHaveCount(40);
  await page.locator('.stops .tap').last().scrollIntoViewIfNeeded();
  await shot('map');
  await page.locator('.stops .tap').last().tap();
  await expect(page.locator('html')).toHaveAttribute('data-music','boss');
  if (await page.evaluate(()=>typeof AudioContext !== 'undefined')) {
    await expect(page.locator('html')).toHaveAttribute('data-boss-note','yes');
  }
  await expect(page.locator('.battle-barriers i')).toHaveCount(5);
  for (const [i,kind] of ['complement','teens','read','word','count'].entries()) {
    const q = screen(page,kind);
    await expect(q).toBeVisible();
    await verifyLayout(page,kind);
    if (i<2) await shot(kind);
    const value = kind==='word' ? await q.locator('.word-display').getAttribute('aria-label')
      : kind==='read' ? await q.locator('.letter-display strong').textContent()
      : String(kind==='complement' ? 10-await readFrame(q) : await readFrame(q));
    for (const answer of kind==='word' ? [...value!] : [value!]) {
      await pressAnswer(q.locator('.choice[aria-label="'+answer+'"], .choice:has(input[aria-label="'+answer+'"])'));
    }
    await verifyLayout(page,kind);
    await expect(page.getByLabel('バリア のこり '+(4-i)+'まい')).toBeVisible();
  }
  await tap(page,'ひっさつ ビーム');
  await tap(page,'スキップ');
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
  if(three)await expect(gl).toHaveAttribute('data-memory',/\d+,\d+/,{timeout:15000});
  else await expect(pilot.locator('.robot text')).toHaveText('7');
  const field = pilot.locator('.flight-zone');
  const box = (await field.boundingBox())!;
  await field.tap({position:{x:box.width*.42,y:box.height*.8}});
  await expect(pilot).toHaveAttribute('data-action','dash');
  if(three)await expect(gl).toHaveAttribute('data-action','dash');
  await pilot.locator('.flight-zone').tap({position:{x:60,y:24}});
  await expect(pilot).toHaveAttribute('data-action','jump');
  if(three){
    await expect(gl).toHaveAttribute('data-action','jump');
    await expect(gl).toHaveAttribute('data-action','idle');
    await shot('city');
    await pilot.locator('.pilot-pad .red').tap();
    await expect(gl).toHaveAttribute('data-action','attack');
  }else await pilot.locator('.target-tap').tap();
  await expect(pilot).toHaveAttribute('data-action','attack');
  if(three)await expect(gl).toHaveAttribute('data-action','idle');
  else await pilot.locator('.pilot-pad .tap').first().tap();
  await tap(page,'バリア');
  if(three)await expect(gl).toHaveAttribute('data-action','guard');
  else await expect(pilot.locator('.hex')).toBeVisible();
  await shot('barrier');
  await expect(pilot).toHaveAttribute('data-counters','1');
  await tap(page,'へんけい');
  if(three)await expect(gl).toHaveAttribute('data-action','ram');
  else await expect(pilot.locator('.train text')).toHaveText('7');
  await expect(pilot).toHaveAttribute('data-action','idle');
  await expect(three?gl:pilot.locator('.train')).toBeInViewport({ratio:.99});
  await shot('train');
  await tap(page,'ロボに');
  await expect(pilot).toHaveAttribute('data-form','robot');
  if(three){
    await expect(gl).toHaveAttribute('data-action','unfold');
    await expect(gl).toHaveAttribute('data-action','idle');
  }
  if(three){
    await tap(page,'ひっさつ こうせん');
    // Repeated taps must arrive within the 1.5 second charge window even on software GPUs.
    await pilot.locator('.gold').evaluate(button=>{
      const control=button.querySelector('input')??button;
      for(let i=0;i<4;i++)control.click();
    });
    await expect(pilot.locator('.pilot-call')).toContainText('★★★★★');
  }else for (let n=0;n<3;n++) await tap(page,'ひっさつ こうせん');
  await expect(pilot).toHaveAttribute('data-action','beam');
  if(three)await expect(gl).toHaveAttribute('data-action','beam');
  await shot('pilot');
  await expect(pilot).toHaveAttribute('data-action','idle');
  await tap(page,'カプセルへ');
  await expect(screen(page,'capsule')).toHaveAttribute('data-kind','boss');
  await page.locator('.back').tap();
  await tap(page,'ずかん');
  await verifyLayout(page,'book',true);
  await expect(page.locator('.book-card')).toHaveCount(32);
  const lastCard = page.locator('.book-card').last();
  await lastCard.scrollIntoViewIfNeeded();
  await expect(lastCard).toBeInViewport({ratio:1});
  await expect(page.locator('.book-card.medal')).toHaveCount(8);
  await page.locator('.book-card').nth(26).tap();
  await expect(page.getByRole('status')).toContainText('ギャラクシオン');
  await expect(page.getByRole('status')).toBeInViewport({ratio:1});
  await shot('book');
  await page.locator('.back').tap();
  await page.locator('.gear').tap();
  const [a,b]=(await page.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await page.locator('#gate-answer').fill(String(a*b));
  await tap(page,'ひらく');
  await verifyLayout(page,'settings',true);
  await expect(page.locator('.quick-grid progress')).toHaveCount(10);
  await shot('parent');
  const saved = await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),saveKey);
  expect(saved.distance).toBe(40);
  expect(saved.stamps).toBe(1);
  expect(Object.values(saved.quick)).toEqual([expect.objectContaining({seen:1})]);
  expect(errors).toEqual([]);
});

const tap = (page: Page, text: string) => page.locator('.tap').filter({ hasText: text }).first().tap();
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);

async function applySafeArea(page: Page) {
  await page.addStyleTag({ content: `
    @media (width: 844px) { .app { --safe-left: 59px; --safe-right: 59px; --safe-bottom: 21px; } }
    @media (height: 844px) and (orientation: portrait) { .app { --safe-top: 47px; --safe-bottom: 34px; } }
  ` });
}

async function verifyLayout(page: Page, name: string, allowScroll = false) {
  const view = screen(page, name);
  await expect(view).toBeVisible();
  const defects = await view.evaluate((section, allowScroll) => {
    const main = section.closest('main')!;
    const mainBox = main.getBoundingClientRect();
    const landscape = matchMedia('(orientation: landscape)').matches;
    const shortLandscape = landscape && innerHeight <= 500;
    const problems: string[] = [];
    if (main.scrollWidth > main.clientWidth + 1) problems.push('horizontal scrolling');
    if (!allowScroll && main.scrollHeight > main.clientHeight + 1) {
      problems.push(`unexpected vertical scrolling: ${main.scrollHeight} > ${main.clientHeight}`);
    }
    const hud = section.closest('.battle-mission')?.querySelector<HTMLElement>('.battle-hud');
    const controls = Array.from(section.querySelectorAll<HTMLElement>('.tap, .trace-pad canvas, h1, .stamps, .mission-feedback, .rewards, .belt, .number-display, .letter-display, .word-display, .set-progress, .daily-card, .dock-preview'))
      .filter(control => control.getClientRects().length);
    if (hud) controls.push(hud);
    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      const scroller = control.closest('.part-grid');
      if (rect.left < mainBox.left - 1 || rect.right > mainBox.right + 1) {
        problems.push(`outside viewport: ${control.textContent}`);
      }
      if (!allowScroll && !scroller && (rect.top < mainBox.top - 1 || rect.bottom > mainBox.bottom + 1)) {
        problems.push(`vertically outside viewport: ${control.textContent}`);
      }
      if (control.scrollWidth > control.clientWidth + 2 || control.scrollHeight > control.clientHeight + 2) {
        problems.push(`clipped content: ${control.textContent}`);
      }
      if (control.classList.contains('tap') && rect.height < 47) problems.push('short tap target');
      if (control instanceof HTMLCanvasElement && (rect.width < (shortLandscape ? 225 : 240) ||
        Math.abs(rect.width - rect.height) > .1)) problems.push(`small or distorted trace pad: ${rect.width} × ${rect.height}`);
    }
    if (landscape) {
      const columns = [
        ['.title-head', '.launch'], ['.home-hero', '.home-actions'], ['.question-bar', '.choices'],
        ['.trace-pad', '.question-bar'], ['.finish-stage', '.finish-actions'], ['.hangar-preview', '.hangar-controls'],
      ];
      for (const [target, action] of columns) {
        const left = section.querySelector(target)?.getBoundingClientRect();
        const right = section.querySelector(action)?.getBoundingClientRect();
        if (left && right && left.right > right.left) problems.push(`columns overlap: ${target} / ${action}`);
      }
    }
    for (let i = 0; i < controls.length; i++) {
      const a = controls[i].getBoundingClientRect();
      for (const other of controls.slice(i + 1)) {
        if (controls[i].contains(other) || other.contains(controls[i])) continue;
        if (other.closest('.part-grid') !== controls[i].closest('.part-grid')) continue;
        const b = other.getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) problems.push('overlapping controls');
      }
    }
    return problems;
  }, allowScroll);
  expect(defects, name).toEqual([]);
}

async function pressAnswer(choice: Locator) {
  await expect(choice).toHaveCount(1);
  const input = choice.locator('input');
  if (await input.count()) await expect(input).toBeEnabled();
  else await expect(choice).toBeEnabled();
  await choice.tap();
}

async function strokePoints(page: Page, path: string) {
  return page.evaluate(path => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    element.setAttribute('d', path);
    return Array.from({ length: 30 }, (_, i) => {
      const { x, y } = element.getPointAtLength(element.getTotalLength() * i / 29);
      return { x, y };
    });
  }, path);
}

async function tracePaths(
  page: Page, browserName: string, paths: [path: string, first?: number, last?: number][],
  beforeRelease?: () => Promise<void>,
) {
  const canvas = page.locator('.trace-pad canvas');
  await expect(canvas).toHaveAttribute('aria-disabled', 'false');
  const bounds = (await canvas.boundingBox())!;
  const scrollBefore = await page.locator('main').evaluate(main => main.scrollTop);
  const touch = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  for (const [path, first, last] of paths) {
    const points = (await strokePoints(page, path)).slice(first, last);
    const pixels = points.map(point => ({
      x: bounds.x + point.x * bounds.width / 100,
      y: bounds.y + point.y * bounds.height / 100,
    }));
    const [start, ...moves] = pixels;
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (const move of moves) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [move] });
      }
      await beforeRelease?.();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      for (const move of moves) await page.mouse.move(move.x, move.y);
      await beforeRelease?.();
      await page.mouse.up();
    }
  }
  await touch?.detach();
  await expect(page.locator('main').evaluate(main => main.scrollTop)).resolves.toBe(scrollBefore);
}

async function trace(page: Page, browserName: string) {
  const canvas = page.locator('.trace-pad canvas');
  const glyph = (await canvas.getAttribute('data-glyph'))!;
  const paths = strokes[glyph];
  await tracePaths(page, browserName, paths.map(path => [path]));
  await expect(canvas).toHaveAttribute('data-stroke', String(paths.length));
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
    if (checkLayout) await verifyLayout(page, 'word');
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
  for (let i = 0; i < 5; i++) await pressAnswer(beam);
  await expect(screen(page, 'special').getByRole('meter')).toHaveAttribute('aria-valuenow', '5');
  await screenshots?.('beam');
  await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'beam');
  await expect(screen(page, 'theater')).toBeVisible();
  await tap(page, 'スキップ');
  await expect(screen(page, 'capsule')).toBeVisible();
  await verifyLayout(page, 'capsule');
  const total = Number((await screen(page, 'capsule').locator('h1 small').textContent())!.split('/')[1]);
  for (let i = 0; i < total; i++) {
    const knock = screen(page, 'capsule').locator('.capsule-knock');
    if (browserName === 'webkit') await expect(knock.locator('input[switch]')).toHaveCount(1);
    for (let n = 0; n < 4 && await knock.count(); n++) await pressAnswer(knock);
    await verifyLayout(page, 'capsule');
    if (i === 0) {
      await screenshots?.('capsule');
      await tap(page, 'いま すぐ そうび');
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
  await page.getByRole('button', { name: '🔊 おと ON' }).tap();
  await tap(page, 'はっしん！');
  const startWords = async () => {
    await tap(page, 'もじ レーザー');
    await tap(page, 'ことば れんけつ');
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
  await verifyLayout(page, 'break');
  await page.getByRole('button', { name: /おうちのひと用/ }).tap();
  await expect(page.getByLabel('バリア のこり 4まい')).toBeVisible();
  await finishWords(page);
  await finishReward(page, browserName);
  await checkFinish();
  await pressAnswer(screen(page, 'finish').locator('.tap').filter({ hasText: 'ロボ かいぞう' }));
  await expect(screen(page, 'hangar')).toBeVisible();
  await page.getByRole('button', { name: /きち/ }).tap();
  await startWords();
  await finishWords(page);
  await finishReward(page, browserName);
  await verifyLayout(page, 'dock');
  await tap(page, 'きちに かえる');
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
  await page.getByRole('button', { name: '🔊 おと ON' }).tap();
  await expect(page.getByRole('button', { name: '🔇 おと OFF' })).toBeVisible();
  await tap(page, 'はっしん！');
  await verifyLayout(page, 'home');
  await page.screenshot({ path: info.outputPath('home.png') });

  await tap(page, 'かず チャージ');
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
      await expect(mission.getByRole('status')).toContainText('おしい');
      await expect(page.getByLabel('バリア のこり 4まい')).toBeVisible();
      await expect(page.getByText('べー！', { exact: true })).toBeVisible();
    }
    if (kind === 'count') {
      const answer = await readFrame(mission.locator('.belt .frame'));
      await pressAnswer(mission.locator(`.choice[aria-label="${answer}"], .choice:has(input[aria-label="${answer}"])`));
    } else if (kind === 'pods') {
      const answer = Number(await mission.locator('.number-display').textContent());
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
  await expect(screen(page, 'finish')).toContainText('カイザー・ヘンシン！');
  await tap(page, 'きちへ もどる');

  await tap(page, 'もじ レーザー');
  await verifyLayout(page, 'letters');
  await tap(page, 'もじ キャッチ');
  await verifyLayout(page, 'read');
  const glyph = await screen(page, 'read').locator('.letter-display strong').textContent();
  await pressAnswer(screen(page, 'read').locator(`.choice[aria-label="${glyph}"], .choice:has(input[aria-label="${glyph}"])`));
  await expect(screen(page, 'read').getByRole('status')).toContainText('イッパツ');
  await page.getByRole('button', { name: /きち/ }).tap();

  await tap(page, 'もじ レーザー');
  await tap(page, 'ことば れんけつ');
  await finishWords(page, true);
  await finishReward(page, browserName);
  await verifyLayout(page, 'finish');
  await expect(screen(page, 'finish')).toContainText('シンカ・ガッタイ！');
  await tap(page, 'きちへ もどる');

  await tap(page, 'ロボ かいぞう');
  await verifyLayout(page, 'hangar');
  await expect(screen(page, 'hangar').locator('.robot')).toHaveAttribute('data-stars', /[234]/);
  const part = screen(page, 'hangar').locator('.part-grid .tap').last();
  await part.scrollIntoViewIfNeeded();
  await expect(part).toBeInViewport({ ratio: .99 });
  if (page.viewportSize()!.width > page.viewportSize()!.height) {
    await expect(screen(page, 'hangar').locator('.robot')).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.locator('main').evaluate(main => main.scrollTop)).toBe(0);
  }
  await tap(page, '超特急ヘッド');
  await expect(page.locator('.tap').filter({ hasText: '超特急ヘッド' })).toHaveAttribute(browserName === 'webkit' ? 'data-selected' : 'aria-pressed', 'true');
  await page.getByRole('button', { name: /きち/ }).tap();
  await tap(page, 'ずかん');
  await verifyLayout(page, 'book', true);
  await screen(page, 'book').locator('.book-card').last().scrollIntoViewIfNeeded();
  await expect(screen(page, 'book').locator('.book-card').last()).toBeInViewport({ ratio: 1 });

  await page.getByRole('button', { name: /きち/ }).tap();
  await page.getByRole('button', { name: 'おうちのひと' }).tap();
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
  await page.getByRole('button', { name: /きち/ }).tap();
  await expect(page.getByRole('heading', { name: 'あいうえおかきくけこさし カイザー' })).toBeVisible();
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
  await tap(page, 'きょうの パトロール');
  await verifyLayout(page, 'dock');
  await tap(page, 'きちに かえる');

  for (const mode of ['かず チャージ', 'もじ レーザー']) {
    await tap(page, mode);
    await expect(screen(page, 'dock')).toBeVisible();
    await tap(page, 'きちに かえる');
  }
  await page.evaluate(key => {
    const current = JSON.parse(localStorage.getItem(key)!);
    current.limit = 0;
    localStorage.setItem(key, JSON.stringify(current));
  }, saveKey);
  await page.reload();
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await tap(page, 'もじ レーザー');
  await tap(page, 'もじ キャッチ');
  await expect(screen(page, 'read').locator('.choice')).toHaveCount(4);
  await verifyLayout(page, 'read');
  const advancedGlyph = await screen(page, 'read').locator('.letter-display strong').textContent();
  await pressAnswer(screen(page, 'read').locator(`.choice[aria-label="${advancedGlyph}"], .choice:has(input[aria-label="${advancedGlyph}"])`));
  await verifyLayout(page, 'read');
  await page.getByRole('button', { name: /きち/ }).tap();

  await tap(page, 'もじ レーザー');
  await tap(page, 'もじを えらぶ');
  await verifyLayout(page, 'practice', true);
  await tap(page, 'し');
  await verifyLayout(page, 'trace');
  await expect(page.locator('.trace-pad canvas')).toHaveAttribute('data-glyph', 'し');
  await expect(screen(page, 'trace').locator('.replay')).toBeVisible();
  await page.screenshot({ path: info.outputPath('trace.png') });
  await trace(page, browserName);
  await verifyLayout(page, 'trace');
  await expect(screen(page, 'trace').getByRole('status')).toContainText('かんせい');
  if (info.project.name.endsWith('-390x844')) {
    await page.reload();
    await applySafeArea(page);
    await tap(page, 'はっしん！');
    await tap(page, 'もじ レーザー');
    await tap(page, 'もじを えらぶ');
    await tap(page, 'あ');
    await verifyRotation(page, browserName);
    await expect(screen(page, 'trace').getByRole('status')).toContainText('かんせい');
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
  await tap(page,'ロボ かいぞう');
  await expect(page.locator('.hangar-3d canvas[data-memory]')).toBeVisible({timeout:15000});
  await page.locator('.test-trigger').tap();
  const canvas=page.locator('.pilot-3d[data-memory]');
  await expect(canvas).toBeVisible({timeout:15000});
  await canvas.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
  await expect(page.locator('.pilot svg.robot')).toBeVisible();
});

test('装備した4武器で攻撃し、必殺技とカプセルは放置でも進む', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('-390x844'), '代表サイズで武器ごとの操作と放置時のタイマーを確認します');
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
    await tap(page, 'かず チャージ');
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-weapon', String(weapon));
    await expect(page.locator('.battle-hud .robot text')).toHaveText('7');
    await expect(page.locator('.battle-hud .rig-wing path')).toHaveCount(7);
    const count = screen(page, 'count');
    const value = await readFrame(count.locator('.belt .frame'));
    await pressAnswer(count.locator(`.choice[aria-label="${value}"], .choice:has(input[aria-label="${value}"])`));
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'attack');
    await expect(page.getByLabel('バリア のこり 3まい')).toBeVisible();
    await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'question');
  }

  await page.getByRole('button', { name: /きち/ }).tap();
  await tap(page, 'もじ レーザー');
  await tap(page, 'ことば れんけつ');
  await finishWords(page);
  await expect(screen(page, 'special')).toBeVisible();
  await expect(page.locator('.battle-hud')).toHaveAttribute('data-phase', 'beam');
  await expect(screen(page, 'special').getByRole('meter')).toHaveAttribute('aria-valuenow', '1');
  await expect(screen(page, 'theater')).toBeVisible();
  await expect(screen(page, 'capsule')).toBeVisible({ timeout: 11000 });
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  await expect(screen(page, 'capsule').getByRole('status')).toBeVisible();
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
  save.stampDays = 6;
  save.owned.push(...sets.flatMap(series => setParts(series).map(part => part.key)), 'color:3');
  save.robot = { head: 5, wing: 5, weapon: 4, shield: 5, color: 3, emblem: 'は' };
  save.stars = { 'weapon:4': 4 };
  await page.addInitScript(({ key, save, emulateIOS }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    Math.random = () => .2;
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
  await tap(page, 'ロボ かいぞう');
  await verifyLayout(page, 'hangar');
  const hangar = screen(page, 'hangar');
  await expect(hangar.locator('.robot')).toHaveAttribute('data-awakened', 'liner');
  // Keep exercising all SVG variants even when this browser also supports 3D.
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(hangar.locator('svg.robot')).toBeVisible();
  await expect(hangar.locator('.series-badge strong')).toHaveText(['4/4', '4/4', '4/4', '4/4']);
  for (const [tab, slot] of [['あたま', 'head'], ['つばさ', 'wing'], ['みぎうで', 'weapon'], ['たて', 'shield']] as const) {
    await tap(page, tab);
    const buttons = hangar.locator('.part-grid .tap');
    for (const variant of [1, 2, 3, 0]) {
      const part = setParts(sets[variant]).find(part => part.category === slot)!;
      await buttons.nth(part.index).tap();
      await expect(hangar.locator(`[data-series-part="${slot}"][data-variant="${variant}"]`)).toHaveCount(slot === 'wing' ? 2 : 1);
    }
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await tap(page, 'がったいムービー');
  const theater = screen(page, 'theater');
  await expect(theater).toHaveAttribute('data-full', 'true');
  await expect(theater.locator('.movie-train text')).toHaveText('は');
  await expect(theater.locator('.movie-train path[fill="#e7a72c"]')).toHaveCount(1);
  const join = theater.locator('.tap').filter({ hasText: '👆 ガッタイ！' });
  await expect(join).toBeVisible();
  if (browserName === 'webkit') await expect(join.locator('input[switch]')).toHaveCount(1);
  await expect(join).toBeInViewport({ ratio: 1 });
  await expect(theater.locator('.movie-skip')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('movie-join.png') });
  await join.tap();
  await expect(theater).toHaveAttribute('data-participated', 'true');
  await expect(theater.locator('.robot')).toHaveAttribute('data-awakened', 'liner');
  await expect(theater.locator('.robot')).toHaveAttribute('data-stars', '4');
  await expect(theater.locator('.robot text')).toHaveText('は');
  await expect(theater).toHaveAttribute('data-phase', 'final');
  await expect(theater.getByRole('heading')).toContainText('かくせい');
  await expect(theater.locator('[data-joint][opacity]')).toHaveCount(0);
  await expect(theater.locator('[data-joint="weapon"]')).toHaveAttribute('transform', /rotate\(-/);
  await expect(theater.locator('.movie-copy')).toBeInViewport({ ratio: 1 });
  await expect.poll(() => theater.locator('.rig-hover').evaluate(robot => {
    const view = robot.closest('.movie-view')!.getBoundingClientRect();
    return Array.from(robot.querySelectorAll<SVGGeometryElement>('path, rect, ellipse, circle')).every(shape => {
      const matrix = shape.getScreenCTM()!;
      const length = shape.getTotalLength();
      if (!length) return true;
      return Array.from({ length: 41 }, (_, i) => {
        const { x, y } = shape.getPointAtLength(length * i / 40).matrixTransform(matrix);
        return x >= view.left && x <= view.right && y >= view.top && y <= view.bottom;
      }).every(Boolean);
    });
  })).toBe(true);
  await page.screenshot({ path: info.outputPath('movie-awakened.png') });
  await theater.locator('.movie-skip .tap').tap();
  await expect(hangar).toBeVisible();
  await page.getByRole('button', { name: /きち/ }).tap();

  const startWords = async () => {
    await tap(page, 'もじ レーザー');
    await tap(page, 'ことば れんけつ');
    await finishWords(page);
    await tap(page, 'ひっさつ ビーム');
    await expect(theater).toBeVisible();
  };
  await startWords();
  await expect(theater).toHaveAttribute('data-full', 'true');
  await tap(page, 'スキップ');
  const capsule = screen(page, 'capsule');
  for (const kind of ['standard', 'standard', 'express', 'legend']) {
    await expect(capsule).toHaveAttribute('data-kind', kind);
    await verifyLayout(page, 'capsule');
    if (kind === 'express') {
      await expect(capsule.locator('.express-crate')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: info.outputPath('express.png') });
    }
    for (let i = 0; i < 4 && await capsule.locator('.capsule-knock').count(); i++) {
      await tap(page, 'トントン');
    }
    await verifyLayout(page, 'capsule');
    if (kind === 'legend') await expect(capsule).toContainText('レジェンドオーロラ');
    await tap(page, 'つぎへ');
  }
  await tap(page, 'もういっかい！');
  await verifyLayout(page, 'break');
  await expect(screen(page, 'break')).toContainText('まどの そとの とおく');
  await page.screenshot({ path: info.outputPath('eye-break.png') });
  await page.getByRole('button', { name: /おうちのひと用/ }).tap();
  await finishWords(page);
  await tap(page, 'ひっさつ ビーム');
  await expect(theater).toHaveAttribute('data-full', 'false');
  await tap(page, 'スキップ');
  while (await capsule.count()) {
    expect(await capsule.getAttribute('data-kind')).toBe('standard');
    for (let i = 0; i < 4 && await capsule.locator('.capsule-knock').count(); i++) {
      await tap(page, 'トントン');
    }
    await tap(page, 'つぎへ');
  }
  await tap(page, 'きちへ もどる');
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key)!);
    save.stamps = 3;
    localStorage.setItem(key, JSON.stringify(save));
  }, saveKey);
  await page.reload();
  await applySafeArea(page);
  await tap(page, 'はっしん！');
  await tap(page, 'きょうの パトロール');
  await verifyLayout(page, 'dock');
  await expect(screen(page, 'dock').locator('.dock-preview')).toContainText('あしたの よこく');
  await expect(screen(page, 'dock').locator('.dock-silhouette .robot')).toBeVisible();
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
  await tap(page, 'かず チャージ');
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
  await expect(mission.getByRole('status')).toContainText('イッパツ・フルチャージ');
  await expect(page.getByLabel('バリア のこり 1まい')).toBeVisible();
  await expect(screen(page, 'count')).toBeVisible();
});
