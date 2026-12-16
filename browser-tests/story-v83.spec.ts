import { expect, test, type Locator, type Page } from '@playwright/test';
import { voiceManifest } from '../src/audio/voiceManifest';
import { currentSugorokuQuestion, makeSugorokuRun } from '../src/game/save';
import { newStoryExercise, recordStoryObservation, storyQuestionFor, type StoryEvidence } from '../src/game/storyPractice';
import type { StoryLevel, StoryMode, StoryQuestion } from '../src/learning/story';
import {
  allSix, choosePilot, empty, enter, genuineTarget, home, launchBoard, parent, prepare,
  questionSlot, run, screen, seek, stored, tap, toHome,
} from './tier1';

// Block only the test context's service worker: Playwright cannot simulate
// a missing recording if the worker serves it without calling page.route.
test.use({ serviceWorkers: 'block' });

const short = /^(chromium|webkit)-(375x560|844x320)$/;
const mission = (page: Page) => page.locator('[data-story-mission]');
const session = (page: Page) => screen(page, 'story-practice');
const choice = (m: Locator, id: string) => m.locator('[data-story-choice="' + id + '"]');
const replay = (m: Locator) => m.locator('[data-story-replay]');
const audio = (page: Page) => page.locator('.topbar .audio');
const controls = (m: Locator) => m.locator('[data-story-choice]');

function fixture(level: StoryLevel, mode: StoryMode, audible: boolean) {
  const ao = empty('ao');
  ao.sound = ao.voice = audible;
  ao.progressSettings = { preset: 'auto', perTheme: { story: level } };
  // Find a normal reproducible exercise. No input, grading, exposure or answer is injected.
  for (let i = 0; i < 128; i++) {
    const draw = (Math.imul(i, 0x9e3779b1) >>> 0) / 0x100000000;
    ao.storyExercise = newStoryExercise(undefined, level, level, () => draw);
    const q = storyQuestionFor(ao.storyExercise);
    if (q.mode === mode) return { ao, q };
  }
  throw Error('Missing story mode: ' + mode);
}

async function openStory(page: Page) {
  await home(page).locator('.brain-link').tap();
  const lab = screen(page, 'brain');
  const launch = lab.locator('[data-story-launch]');
  await expect(launch.locator('input').or(launch.and(page.locator('button')))).toHaveAccessibleName(/おはなし/);
  for (const key of ['share', 'gridmap']) await genuineTarget(lab.locator('[data-' + key + '-launch]'));
  await tap(launch);
  await expect(session(page)).toBeVisible();
  return mission(page);
}

async function choices(m: Locator, list: StoryQuestion['cards']) {
  await expect(controls(m)).toHaveCount(list.length);
  for (const c of list) {
    const button = choice(m, c.id);
    await genuineTarget(button);
    await expect(button.locator('input').or(button.and(m.page().locator('button')))).toHaveAccessibleName(c.label);
  }
}
async function answerPhase(m: Locator, q: StoryQuestion, exposure: 'visual' | 'heard') {
  await expect(m).toHaveAttribute('data-story-phase', 'answer', { timeout: 30000 });
  await expect(m).toHaveAttribute('data-story-exposure', exposure);
  await expect(m).toHaveAttribute('data-story-mode', q.mode);
  await expect(m).toHaveAttribute('data-story-level', String(q.level));
  await expect(m.locator('canvas')).toHaveCount(0);
  const panels = m.locator('[data-story-panels]');
  await expect(m.locator('[data-sample-workspace]')).toHaveCount(exposure === 'visual' ? 1 : 0);
  if (exposure === 'visual') await expect(panels).toBeInViewport({ ratio: .95 });
  else await expect(panels).toHaveCount(0);
  const copy = await m.evaluate(el => [(el as HTMLElement).innerText,
    ...[...el.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label'))].join(' '));
  expect(copy).not.toMatch(/\p{Script=Han}/u);
  await genuineTarget(replay(m));
  await choices(m, q.cards);
}
async function solve(m: Locator, q: StoryQuestion) {
  for (const [i, id] of q.answer.entries()) {
    if (i === 1 && q.mode === 'delivery') await choices(m, q.stations);
    await tap(choice(m, id));
  }
  await expect(m).toHaveCount(0, { timeout: 25000 });
}

function observation(kind: StoryEvidence) {
  return { completed: 1, independent: 0, supported: 0, visual: 0, [kind]: 1,
    recent: kind === 'visual' ? [] : [kind === 'independent'] };
}
async function completed(page: Page, q: StoryQuestion, kind: StoryEvidence) {
  await expect(session(page)).toHaveAttribute('data-story-mode', 'answered');
  const result = await stored(page);
  expect(result?.storyProgress).toEqual({ [q.level]: observation(kind) });
  expect(result?.storyExercise).toMatchObject({ answered: true, progress: { id: q.id, answers: q.answer } });
  expect(result?.cognitiveDaily).toBe(1);
}

// Observe the real MP3 -> decode -> running source -> natural end chain. A fetch,
// scheduling, a silent buffer or the "ended" event from stop() cannot pass alone.
type Trace = { started: string[]; ended: string[]; canceled: string[]; exposedAfter: string[][]; leaks: string[] };
async function watchAudio(page: Page, q: StoryQuestion) {
  const ids = q.lines.map(line => {
    expect(voiceManifest[line], line).toBeTruthy();
    return voiceManifest[line];
  });
  await page.addInitScript(wanted => {
    const trace: Trace = { started: [], ended: [], canceled: [], exposedAfter: [], leaks: [] };
    Object.assign(window, { storyAudioTrace: trace });
    const bytes = new WeakMap<ArrayBuffer, string>(), buffers = new WeakMap<AudioBuffer, string>();
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const body = await read.call(this);
      const id = this.url.match(/\/voices\/([^/]+)\.mp3$/)?.[1];
      if (this.ok && id && wanted.includes(id)) {
        bytes.set(body, id);
        // The player protects the cached response by decoding a slice.
        const slice = body.slice.bind(body);
        body.slice = (...args) => {
          const copy = slice(...args);
          bytes.set(copy, id);
          return copy;
        };
      }
      return body;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (this: BaseAudioContext, data: ArrayBuffer, ...rest: unknown[]) {
      const id = bytes.get(data);
      const future = Reflect.apply(decode, this, [data, ...rest]) as Promise<AudioBuffer>;
      if (id) void future.then(b => {
        if (b.getChannelData(0).some(x => Math.abs(x) > .008)) buffers.set(b, id);
      }).catch(() => {});
      return future;
    } as typeof decode;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: number[]) {
      const result = Reflect.apply(start, this, args);
      const id = this.buffer && buffers.get(this.buffer);
      if (id && this.buffer && this.context.state === 'running') {
        const until = (args[0] ?? this.context.currentTime) + (args[2] ?? this.buffer.duration);
        trace.started.push(id);
        this.addEventListener('ended', () => {
          (this.context.currentTime + .05 < until ? trace.canceled : trace.ended).push(id);
        }, { capture: true, once: true });
      }
      return result;
    } as typeof start;
    let visible = false;
    const observe = () => {
      const m = document.querySelector('[data-story-mission]');
      const hasChoices = !!m?.querySelector('[data-story-choice]');
      if (m?.matches('[data-story-phase=listening],[data-story-phase=ready]') &&
          (hasChoices || m.querySelector('[data-story-panels]'))) trace.leaks.push(m.textContent ?? '');
      if (hasChoices && !visible) trace.exposedAfter.push([...trace.ended]);
      visible = hasChoices;
    };
    new MutationObserver(observe).observe(document, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['data-story-phase', 'data-story-choice', 'data-story-panels'] });
  }, ids);
  const trace = () => page.evaluate(() => Reflect.get(window, 'storyAudioTrace') as Trace);
  return { ids, trace };
}

test('v9.6.1 おはなし：絵の練習だけに見本、順番と操作面を分離', async ({ page }) => {
  const { ao, q } = fixture(4, 'events', false); // widest sequence: introduction, two stops
  const errors = await prepare(page, ao, true);
  const m = await openStory(page);
  await page.addStyleTag({content: `
    @media (width:844px) { .app { --safe-left:59px; --safe-right:59px; --safe-bottom:21px } }
    @media (height:844px) and (orientation:portrait) { .app { --safe-top:47px; --safe-bottom:34px } }
  `});
  await answerPhase(m, q, 'visual');
  const sample = m.locator('[data-sample]');
  const workspace = m.locator('[data-workspace]');
  await expect(sample.locator('[data-story-panels] .story-frame')).toHaveCount(3);
  await expect(sample.locator('button')).toHaveCount(0);
  await expect(controls(workspace)).toHaveCount(3);
  await tap(choice(workspace, q.answer[0]));
  await genuineTarget(workspace.locator('[data-story-undo]'));
  await expect(sample).toBeInViewport({ ratio: .99 });
  await expect(workspace).toBeInViewport({ ratio: .99 });
  const layout = await m.evaluate(root => {
    const box = (selector: string) => root.querySelector(selector)!.getBoundingClientRect();
    const model = box('[data-sample]'), work = box('[data-workspace]');
    const wide = matchMedia('(orientation:landscape)').matches;
    const size = (r: DOMRect) => wide ? r.width : r.height;
    const main = root.closest('main')!;
    return {
      overflow: main.scrollHeight - main.clientHeight,
      ratio: size(model) / (size(model) + size(work)),
      before: wide ? model.right <= work.left : model.bottom <= work.top,
      contained: Array.from(root.querySelectorAll('.story-frame, .story-icon, button')).every(el => {
        const area = el.closest('[data-sample],[data-workspace]');
        if (!area) return true;
        const r = el.getBoundingClientRect(), panel = area.getBoundingClientRect();
        return r.left >= panel.left && r.right <= panel.right && r.top >= panel.top && r.bottom <= panel.bottom;
      }),
    };
  });
  expect(layout.ratio).toBeCloseTo(.28, 2);
  expect(layout.before).toBe(true);
  expect(layout.contained).toBe(true);
  expect(layout.overflow).toBeLessThanOrEqual(2);
  await tap(choice(workspace, q.answer[1]));
  await completed(page, q, 'visual');
  expect(errors).toEqual([]);
});

for (const repeat of [false, true]) {
  test('v8.3 実録音：' + (repeat ? '順に積み込み・途中から無料の再生' : '物語の全三文と最後の問いが終わるまで選べない'), async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium-375x667', '実MP3・小型縦');
    test.setTimeout(105000);
    const { ao, q } = repeat ? fixture(3, 'order', true) : fixture(4, 'events', true);
    const { ids, trace } = await watchAudio(page, q);
    expect(ids).toHaveLength(repeat ? 2 : 4);
    const errors = await prepare(page, ao, true);
    const m = await openStory(page);
    await expect(m).toHaveAttribute('data-story-phase', 'listening');
    await expect(controls(m)).toHaveCount(0);
    await expect(m.locator('[data-story-panels]')).toHaveCount(0);
    await answerPhase(m, q, 'heard');
    expect(await trace()).toEqual({ started: ids, ended: ids, canceled: [], exposedAfter: [ids], leaks: [] });
    await tap(choice(m, q.answer[0]));
    await expect.poll(async () => (await stored(page))?.storyExercise?.progress?.answers).toEqual([q.answer[0]]);
    if (repeat) {
      await tap(replay(m));
      await expect(m).toHaveAttribute('data-story-phase', 'listening');
      await expect(controls(m)).toHaveCount(0);
      await expect(m).toHaveAttribute('data-story-phase', 'answer', { timeout: 30000 });
      const twice = ids.concat(ids);
      expect(await trace()).toEqual({ started: twice, ended: twice, canceled: [], exposedAfter: [ids, twice], leaks: [] });
      const before = await stored(page);
      expect(before?.storyExercise?.progress).toEqual({ id: q.id, exposure: 'heard', started: true, replayed: true, answers: [q.answer[0]] });
      expect(before?.storyProgress).toBeUndefined();
      expect(before?.cognitiveDaily ?? 0).toBe(0);
    }
    await tap(choice(m, q.answer[1]));
    await completed(page, q, repeat ? 'supported' : 'independent');
    expect(errors).toEqual([]);
  });
}

for (const exit of ['missing', 'mute', 'visual'] as const) {
  test('v8.3 聴取の中断：' + exit + ' で絵の練習へ・聞き取りの証拠にしない', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium-375x667', '実MP3のエラーと再生中断');
    test.setTimeout(110000);
    const { ao, q } = exit === 'missing' ? fixture(1, 'item', true) : fixture(4, 'where', true);
    const { ids, trace } = await watchAudio(page, q);
    let failed = 0;
    if (exit === 'missing') await page.route('**/voices/' + ids[0] + '.mp3', route => {
      failed++;
      return route.abort();
    });
    const errors = await prepare(page, ao, true);
    const m = await openStory(page);
    if (exit !== 'missing') {
      await expect.poll(async () => (await trace()).started).toEqual(ids);
      await expect(controls(m)).toHaveCount(0);
      if (exit === 'mute') await audio(page).tap();
      else await tap(m.locator('[data-story-practice]'));
      await expect.poll(async () => (await trace()).canceled.length).toBeGreaterThan(0);
    }
    await answerPhase(m, q, 'visual');
    if (exit === 'missing') {
      expect(failed).toBeGreaterThan(0);
      expect((await trace()).started).toEqual([]);
    }
    if (exit === 'mute') {
      await expect(audio(page)).toHaveAttribute('aria-pressed', 'false');
      await audio(page).tap();
      await expect(m).toHaveAttribute('data-story-exposure', 'visual');
    }
    expect((await trace()).leaks).toEqual([]);
    await solve(m, q);
    await completed(page, q, 'visual');
    expect(errors).toEqual([]);
  });
}

for (const lv of [2, 3] as const) {
  test('v8.3 無音のLv' + lv + '：' + (lv === 2 ? '荷物と届け先の両方が必要' : '逆順はやり直し・再開しても一回'), async ({ page }, info) => {
    test.skip(!short.test(info.project.name), '小型縦・短横');
    test.setTimeout(145000);
    const { ao, q } = fixture(lv, lv === 2 ? 'delivery' : 'order', false);
    const errors = await prepare(page, ao, true);
    const m = await openStory(page);
    await answerPhase(m, q, 'visual');
    await expect(replay(m)).toBeDisabled();
    const [a, b] = q.answer;
    const first = lv === 2 ? q.cards.find(c => c.id !== a)!.id : b;
    await tap(choice(m, first));
    await expect.poll(async () => (await stored(page))?.storyExercise?.progress?.answers).toEqual([first]);
    await expect(m.locator('[data-story-error]')).toHaveCount(0);
    await genuineTarget(m.locator('[data-story-undo]'));
    expect((await stored(page))?.storyProgress).toBeUndefined();
    if (lv === 2) {
      await choices(m, q.stations);
      await tap(choice(m, b)); // right station, wrong cargo
      await expect(m.locator('[data-story-error=wrong]')).toBeVisible();
      await tap(choice(m, a));
      await tap(choice(m, q.stations.find(c => c.id !== b)!.id)); // right cargo, wrong station
      await expect(m.locator('[data-story-error=wrong]')).toBeVisible();
    } else {
      await expect(choice(m, b)).toBeDisabled();
      await tap(choice(m, a));
      await expect(m.locator('[data-story-error=reversed]')).toContainText('じゅんばん');
      await expect.poll(async () => (await stored(page))?.storyExercise?.progress?.wrong).toBe(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enter(page);
      await openStory(page);
    }
    await answerPhase(m, q, 'visual');
    expect((await stored(page))?.storyExercise?.progress).toEqual({ id: q.id, exposure: 'visual', wrong: true, answers: [] });
    expect((await stored(page))?.storyProgress).toBeUndefined();
    await solve(m, q);
    await completed(page, q, 'visual');
    if (lv === 3) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enter(page);
      await openStory(page);
      await completed(page, q, 'visual');
    }
    expect(errors).toEqual([]);
  });
}

test('v8.3 保護者：自動・手動と聞き直し・絵の記録を二人で分離', async ({ page }, info) => {
  test.skip(!/^(chromium|webkit)-(375x667|667x375)$/.test(info.project.name), '標準の縦横');
  test.setTimeout(165000);
  const ao = empty('ao'), ri = empty('riku');
  for (let i = 0; i < 5; i++) ao.storyProgress = recordStoryObservation(ao.storyProgress, 1, i ? 'independent' : 'supported');
  ri.storyProgress = recordStoryObservation(undefined, 3, 'visual');
  const errors = await prepare(page, ao, true, ri);
  await expect(home(page).locator('.version')).toHaveText('3D v9.6.1');
  await expect(page.locator('[data-story-observations]')).toHaveCount(0);
  const settings = await parent(page);
  const card = settings.locator('[data-story-observations]');
  const row = (level: StoryLevel) => card.locator('[data-story-observation-level="' + level + '"]');
  await expect(card).toContainText('聞き取り・おはなし');
  await expect(card).not.toContainText(/ランキング|順位|偏差値|きょうだい|あお|りく|%|％/);
  await expect(row(1)).toHaveAttribute('data-story-observation-status', 'independent');
  await expect(row(1).locator('[data-story-count]')).toHaveText(['4問', '1問', '0問']);
  await expect(card.locator('[data-story-home-tip="2"]')).toContainText('椅子');
  await expect(settings.locator('[data-progress-theme]')).toHaveCount(20);
  const menu = settings.locator('[data-progress-themes]');
  const selector = menu.locator('[data-progress-theme=story]');
  async function setLevel(value: string) {
    if (await menu.getAttribute('open') === null) await menu.locator('summary').tap();
    await selector.selectOption(value);
    await expect(selector).toHaveValue(value);
  }
  await setLevel('3');
  await setLevel('auto');
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(settings).toHaveAttribute('data-parent-pilot', 'riku');
  await expect(page.locator('main')).toHaveAttribute('data-pilot', 'ao');
  await expect(row(1)).toHaveAttribute('data-story-observation-status', 'unobserved');
  await expect(row(3)).toHaveAttribute('data-story-observation-status', 'visual');
  await expect(row(3).locator('[data-story-count]')).toHaveText(['0問', '0問', '1問']);
  await expect(card.locator('[data-story-home-tip="3"]')).toContainText('空き箱');
  await setLevel('4');
  expect((await stored(page, 'riku'))?.progressSettings?.perTheme?.story).toBe(4);
  expect((await stored(page))?.progressSettings?.perTheme?.story).toBe('auto');
  await toHome(page);
  await expect(await openStory(page)).toHaveAttribute('data-story-level', '2');
  await toHome(page);
  const before = await stored(page);
  await choosePilot(page, 'riku');
  const m = await openStory(page);
  await expect(m).toHaveAttribute('data-story-level', '4');
  const e = (await stored(page, 'riku'))?.storyExercise;
  if (!e) throw Error('Missing second pilot practice');
  await solve(m, storyQuestionFor(e));
  await toHome(page);
  await parent(page);
  await expect(settings).toHaveAttribute('data-parent-pilot', 'riku');
  await expect(row(4).locator('[data-story-count]')).toHaveText(['0問', '0問', '1問']);
  expect(await stored(page)).toEqual(before);
  expect((await stored(page, 'riku'))?.storyProgress).toEqual({ ...ri.storyProgress, 4: observation('visual') });
  expect(errors).toEqual([]);
});

test('v8.3 全6：おはなし・めいろ・4立体を含む10問と報酬1回', async ({ page, browserName }, info) => {
  test.skip(!/^(chromium|webkit)-390x844$/.test(info.project.name), '両エンジンの標準縦');
  test.setTimeout(460000);
  const save = empty('ao');
  save.progressSettings = { preset: 'auto', perTheme: { story: 4, turntable: 4, cargo: 4, bridge: 3, camera: 4 } };
  const scored = await allSix(page, browserName, save, .05, 'story', 'rescue', async q => {
    if (q.kind !== 'story' || q.mode !== 'what' || q.level !== 4) throw Error('Expected Lv4 cargo memory');
    const m = mission(page);
    await answerPhase(m, q, 'visual');
    await solve(m, q);
  });
  expect(scored?.storyProgress).toEqual({ 4: observation('visual') });
  expect(scored?.shareProgress).toBeUndefined();
  expect(scored?.gridMapProgress).toBeUndefined();
});

test('v8.3 短横の盤：絵を見た順序の一手目を再開・進行と記録は一回', async ({ page }, info) => {
  test.skip(!/^(chromium|webkit)-844x320$/.test(info.project.name), '横長の最小高');
  test.setTimeout(170000);
  const ao = empty('ao'), ri = empty('riku');
  ao.progressSettings = { preset: 'auto', perTheme: { story: 4 } };
  ao.sugoroku = seek(makeSugorokuRun(ao, () => .29), 'rescue');
  const q = currentSugorokuQuestion(ao.sugoroku);
  if (q?.kind !== 'story' || q.mode !== 'events' || q.level !== 4) throw Error('Expected station sequence');
  const errors = await prepare(page, ao, true, ri);
  const field = await launchBoard(page);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'rescue');
  await expect(field.locator('.sg-checkpoint-name')).toContainText('おはなし はいたつえき');
  const m = mission(page);
  await answerPhase(m, q, 'visual');
  await tap(choice(m, q.answer[0]));
  await expect.poll(async () => (await run(page)).storyInput?.answers).toEqual([q.answer[0]]);
  const mid = await run(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await enter(page);
  await launchBoard(page);
  expect(await run(page)).toEqual(mid);
  await expect(m).toHaveAttribute('data-story-exposure', 'visual');
  await expect(choice(m, q.answer[0])).toBeDisabled();
  await tap(choice(m, q.answer[1]));
  await expect.poll(async () => (await run(page)).board.solved).toBe(mid.board.solved + 1);
  expect((await stored(page))?.storyProgress).toEqual({ 4: observation('visual') });
  expect((await stored(page, 'riku'))?.storyProgress).toBeUndefined();
  expect(errors).toEqual([]);
});

test('v8.3 盤の実録音：救援駅でも案内を重ねずに全編聞いて一回で正解', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-390x844', '標準縦・実MP3');
  test.setTimeout(135000);
  const ao = empty('ao'), ri = empty('riku');
  ao.sound = ao.voice = true;
  ao.progressSettings = { preset: 'auto', perTheme: { story: 4 } };
  ao.sugoroku = seek({ ...makeSugorokuRun(ao, () => .05), learningVersion: 1 }, 'rescue');
  const q = currentSugorokuQuestion(ao.sugoroku);
  if (q?.kind !== 'story' || q.mode !== 'what' || q.level !== 4) throw Error('Expected a spoken item memory');
  const { ids, trace } = await watchAudio(page, q);
  const errors = await prepare(page, ao, true, ri);
  const field = await launchBoard(page);
  const m = mission(page);
  await expect(questionSlot(field)).toHaveAttribute('data-question-slot', 'rescue');
  await expect(m).toHaveAttribute('data-story-phase', 'listening');
  await expect(controls(m)).toHaveCount(0);
  await expect(page.locator('[data-answer-help]')).toHaveCount(0);
  await answerPhase(m, q, 'heard');
  expect(await trace()).toEqual({ started: ids, ended: ids, canceled: [], exposedAfter: [ids], leaks: [] });
  const before = await run(page);
  expect(before.storyInput).toMatchObject({ id: q.id, exposure: 'heard' });
  expect((await stored(page))?.storyProgress).toBeUndefined();
  await solve(m, q);
  await expect.poll(async () => (await run(page)).board.solved).toBe(before.board.solved + 1);
  expect((await stored(page))?.storyProgress).toEqual({ 4: observation('independent') });
  expect((await stored(page))?.learningEngineV1?.skills.story).toMatchObject({ independent: 1, recoveredTransfer: 0 });
  expect((await stored(page, 'riku'))?.storyProgress).toBeUndefined();
  expect(errors).toEqual([]);
});
