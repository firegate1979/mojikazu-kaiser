import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeSugorokuRun, newSave, questionsForSugoroku, type Save } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { boardReducer, type Branch, type QuestionKind } from '../src/game/sugoroku';
import { isBrain } from '../src/learning/curriculum';
import { isComposeAnswer } from '../src/learning/compose';
import { solveBrain } from './layout';

const canvas = 'canvas[data-shared-webgl]';
const labels = ['まち', 'うみ', 'かざん', 'ゆきやま', 'うちゅう'];
const read = (page: Page): Promise<Save> => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);

// Seed 8 gives short, directly selectable thinking questions. Traverse real transitions
// rather than patching pos, solved, turn or event flags in a localStorage payload.
function fixture(theme = 1, dice: number[] = [], branch: Branch = 'reward'): Save {
  const save = { ...newSave(), sound:false, reducedFx:true };
  const run = makeSugorokuRun(save,()=>8 / 2**32,undefined,2);
  let b = run.board;
  for (const value of dice) {
    b = boardReducer(b, { type:'roll', value });
    expect(b.phase).toBe('moving');
    while (b.phase === 'moving') b = boardReducer(b, { type:'step' });
    if (b.phase === 'branch') b = boardReducer(b, { type:'choose', branch });
    if (b.phase === 'question') b = boardReducer(b, { type:'solve', index:b.solved });
    expect(b.phase).toBe('idle');
  }
  return { ...save, sugoroku:{ ...run, theme, board:b, earned:2*b.solved } };
}

async function open(page: Page, save: Save, denyGL = false) {
  await page.addInitScript(({key,save,denyGL}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    if (!denyGL) return;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type === 'webgl2' ? null : Reflect.apply(get, this, [type, ...args]);
    } as typeof get;
  }, {key:saveKey, save, denyGL});
  await page.goto('/');
  return enter(page, denyGL);
}

async function enter(page: Page, denyGL = false) {
  await page.locator('.launch').click();
  const home = page.locator('.home-screen canvas.home-3d');
  await expect(home).toHaveAttribute('data-renderer', /^(webgl|bloom|cpu)$/, {timeout:20000});
  const gl = await home.getAttribute('data-renderer') !== 'cpu';
  if (denyGL) expect(gl).toBe(false);
  await page.locator('.patrol').click();
  const board = page.locator('[data-screen=sugoroku]');
  await expect(board).toHaveAttribute('data-version', '2');
  const scene = board.locator(gl ? '[data-rail-stage="3d"]' : '[data-rail-stage="fallback"],canvas.battle-3d[data-mission-pair]');
  await expect(scene).toBeVisible({timeout:20000});
  if (!gl && await board.getAttribute('data-phase')!=='question') await expect(scene.locator('svg').first()).toBeVisible();
  return {board, gl, scene};
}

// The short pip/landing phases can pass between Playwright polls. Observe each
// DOM transition; a hidden or off-map badge is not a counted step.
async function watch(board: Locator) {
  return board.evaluateHandle(root => {
    const frames: string[] = [], arrivals = new Map<number,string>();
    const positions = new Map<number,string>();
    const sampled: string[] = [];
    const map = root.querySelector('.sg-map')!;
    const visible = (el: Element, box: DOMRect) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility === 'visible' &&
        r.left >= box.left-1 && r.right <= box.right+1 && r.top >= box.top-1 && r.bottom <= box.bottom+1;
    };
    let last = '', sides = '', top = '', rotation = '', announced = '', marks: number[] = [];
    const observer = new MutationObserver(() => {
      const die = root.querySelector<HTMLElement>('.sg-dice');
      if (!die) return;
      const stage = die.dataset.read!;
      const face = die.querySelector<HTMLElement>('[data-top]')!;
      const dock = root.querySelector<HTMLElement>('.sg-dice-dock')!;
      if (stage !== last) {
        last = stage;
        const digits = die.querySelector('.sg-dice-roll')?.textContent ?? '';
        const live = root.querySelector('[role=status]')?.textContent ?? '';
        const group = (key:string) => [...face.querySelectorAll('[data-'+key+']')].map(el=>el.getAttribute('data-group')).join('');
        frames.push([stage, group('lit'), group('past'), digits, live].join(':'));
        if (stage === 'number') {
          sides = [...die.querySelectorAll('.sg-dice-face')].map(el=>el.getAttribute('data-value')).join('');
          top = [face.dataset.value, face.querySelectorAll('.sg-dice-pip').length, die.dataset.steps].join(':');
          // Transform the actual face normal, not just the element marked data-top.
          const matrix = (el:Element) => new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, 'matrix(1,0,0,1,0,0)'));
          const m = matrix(die.querySelector('.sg-dice-cube')!).multiply(matrix(face));
          rotation = [m.m31,m.m32,m.m33].map(v=>Math.round(v)).join(',');
          if (visible(face,map.getBoundingClientRect()) && visible(die.querySelector('.sg-dice-roll')!, map.getBoundingClientRect())) announced = digits;
          marks = [...map.querySelectorAll('[data-step-pos]')].map(el=>Number(el.getAttribute('data-step-pos')));
        }
      }
      if (stage!=='moving') return;
      const count = Number(die.dataset.counted);
      const ring = map.querySelector<SVGGElement>('[data-step-reached]');
      // Projection and React can update in different frames. The real vehicle
      // must reach each logical stop *and* a distinct physical track knot.
      const train = map.querySelector<HTMLElement>('canvas[data-shared-webgl],[data-train]');
      const sample = [count,ring?.dataset.stepPos,train?.dataset.railAt,train?.dataset.railFps].join('/');
      if (sampled.at(-1)!==sample) sampled.push(sample);
      // During the hold and the start of the next step the same reached ring
      // remains on screen; record the corresponding train transform throughout.
      if (train?.dataset.railAt && train.dataset.railKnot && Number(train.dataset.railAt) === Number(ring?.dataset.stepPos))
        positions.set(count,train.dataset.railKnot);
      if (!root.hasAttribute('data-dice-landed') || arrivals.has(count)) return;
      const badge = ring?.querySelector('[data-badge-dot],text');
      const box = map.getBoundingClientRect();
      if (!ring || !badge || !visible(badge,box)) return;
      const ticks = dock.querySelectorAll('[data-slot]');
      const lit = dock.querySelectorAll('[data-slot][data-lit]').length;
      const active = dock.querySelectorAll('[data-slot][data-active]').length;
      const pipCount = face.querySelectorAll('[data-lit]').length;
      const goal = root.querySelector('.sg-meter')!.textContent!.includes('ゴール');
      if (!visible(dock, new DOMRect(0,0,innerWidth,innerHeight))) return;
      arrivals.set(count,[ring.dataset.stepPos, ring.dataset.step, dock.dataset.counted, lit, pipCount,
        active, ticks.length, goal, ring.hasAttribute('data-rail-ring')].join(':'));
    });
    observer.observe(root,{subtree:true,childList:true,attributes:true});
    return () => {
      observer.disconnect();
      return {frames,sides,top,rotation,announced,marks,sampled,arrivals:[...arrivals.values()],positions:[...positions]};
    };
  });
}

async function beginRoll(board: Locator, face:number, limit:number) {
  // Only the synchronous button handler sees this draw. A second tap while
  // locked must not create another move. Never freeze RNG during GL setup.
  return board.getByLabel('さいころを ふる').evaluate((button, {sample,key}) => {
    const random = Math.random;
    try {
      Math.random = () => sample;
      const el = button.querySelector('input') ?? button as HTMLElement;
      el.click(); el.click();
    } finally { Math.random = random; }
    return JSON.parse(localStorage.getItem(key)!).sugoroku;
  }, {sample:(face-.25)/limit,key:saveKey});
}

type Game = Awaited<ReturnType<typeof enter>>;
async function roll({board, gl, scene}: Game, face: number, target: number, fog = false) {
  const limit = fog ? 3 : 6;
  await expect(board).toHaveAttribute('data-dice-limit', String(limit));
  await expect(board.locator('.sg-die')).toBeInViewport({ratio:.98});
  const observation = await watch(board);
  const committed = await beginRoll(board,face,limit);
  expect(committed).toMatchObject({diceOrigin:target-face,board:{phase:'moving',roll:face,remaining:face}});
  await expect(board).toHaveAttribute('data-phase', /^(question|branch)$/, {timeout:35000});
  const log = await observation.evaluate(finish => finish());
  const group = [0,1,2,3,2,4,3][face];
  const a = '1'.repeat(group), b = '2'.repeat(face-group);
  const text = face+' が でた';
  expect(log.frames).toEqual(['rolling::::','spots::::','first:'+a+':::',
    ...(b ? ['second:'+b+':'+a+'::'] : []), 'number:::'+text+':'+text, 'moving:::'+text+':'+text]);
  expect(log.sides).toBe(fog ? '123321' : '123456');
  expect(log.rotation).toBe('0,-1,0');
  expect(log.top).toBe([face,face,face].join(':'));
  expect(log.announced).toBe(text);
  const steps = Array.from({length:face},(_,i)=>target-face+i+1);
  expect(log.marks).toEqual(steps);
  expect(log.arrivals).toEqual(steps.map((pos,i) =>
    [pos,i+1,i+1,i+1,i+1,face,6,pos===target && pos>=32,gl].join(':')));
  expect(log.positions.map(([n])=>n),'count / ring / train / fps: '+log.sampled.join(', ')).toEqual(steps.map((_,i)=>i+1));
  expect(new Set(log.positions.map(([,knot])=>knot)).size).toBe(face);
  await expect(board).toHaveAttribute('data-pos', String(target));
  await expect(scene).toBeVisible();
  if (gl) {
    await expect(scene.locator(canvas)).toHaveAttribute('data-rail-at',new RegExp('^'+target+'(?:[.]0+)?$'),{timeout:15000});
    await expect(board.page().locator(canvas)).toHaveCount(1);
  }
  expect((await read(board.page())).sugoroku).toMatchObject({
    diceOrigin:target-face, board:{v:2, pos:target, roll:face, remaining:0},
  });
}

async function answer(board: Locator, kind: QuestionKind, solved: number, index = 0, length = 1) {
  await expect(board).toHaveAttribute('data-question-kind', kind);
  await expect(board).toHaveAttribute('data-question-index', String(index));
  await expect(board).toHaveAttribute('data-question-length', String(length));
  await expect(board.locator('.battle-barriers')).toHaveAttribute('aria-label', 'バリア のこり '+(length-index)+'まい');
  const run = (await read(board.page())).sugoroku!;
  expect(run.board.solved).toBe(solved);
  const q = questionsForSugoroku(run)[solved];
  if(q.kind==='bridge'||q.kind==='camera') throw Error('Legacy v2 flight includes a new spatial question');
  const task = board.locator(q.kind==='compose'?'[data-compose]':'.mission-'+q.kind);
  await expect(task).toBeVisible();
  if (isBrain(q)) await solveBrain(task);
  else if(q.kind==='compose'){
    const index=q.choices.findIndex(choice=>isComposeAnswer(q,choice));
    expect(index).toBeGreaterThanOrEqual(0);
    await task.locator('[data-compose-option] .tap').nth(index).tap();
    if(q.level===3) await task.locator('[data-compose-continue] .tap').tap();
  } else if(q.kind==='mora'){
    const answers=q.task==='chain'?q.route.slice(1):[q.answer];
    if(await task.getAttribute('data-practice')!=='true')
      await expect(task).toHaveAttribute('data-audible','true',{timeout:18000});
    for(const answer of answers) await task.locator('.mora-pick[data-option="'+answer+'"]').tap();
  } else if (q.kind === 'load') {
    for (let n=1; n<=q.value; n++) await task.getByLabel('コア '+n,{exact:true}).click();
    await task.locator('.charge-launch').click();
  } else if (q.kind === 'pods') {
    await task.getByLabel('ポッド '+(q.options.indexOf(q.value)+1),{exact:true}).click();
  } else {
    for (const value of q.kind==='word' ? [...q.value] : [String(q.value)])
      await task.getByLabel(value,{exact:true}).click();
  }
  await expect(board.locator('.sg-meter')).toHaveAttribute('data-solved',String(solved+1),{timeout:12000});
  expect((await read(board.page())).sugoroku!.board.solved).toBe(solved+1);
}

async function choose(board: Locator, branch: Branch) {
  await expect(board).toHaveAttribute('data-phase','branch');
  for (const name of ['reward','thrill']) {
    await expect(board.locator('[data-route-choice="'+name+'"] .tap')).toBeInViewport({ratio:.98});
    await expect(board.locator('[data-rail-flag="'+name+'"]')).toBeVisible();
  }
  await expect.poll(()=>board.evaluate(el=>{
    const wide = matchMedia('(orientation:landscape)').matches;
    const delta = (attr:string,child:string) => {
      const [left,right] = ['reward','thrill'].map(name=>{
        const box=el.querySelector('[data-'+attr+'="'+name+'"] '+child)!.getBoundingClientRect();
        return wide ? box.y+box.height/2 : box.x+box.width/2;
      });
      return left-right;
    };
    return delta('rail-flag',el.querySelector('[data-rail-stage="3d"]')?'[data-badge-dot]':'circle') * delta('route-choice','.tap') > 0;
  })).toBe(true);
  await board.getByLabel(branch==='reward' ? 'ごほうびせん' : 'どきどきせん').click();
  await expect(board).toHaveAttribute('data-phase','question');
  expect((await read(board.page())).sugoroku!.board.branch).toBe(branch);
}

test.afterEach(async ({page}) => expect(await page.pageErrors()).toEqual([]));

test('v2 初出動：海で6を二群で読み、6歩のあとだけ出題・保存', async ({page}) => {
  test.slow();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const game = await open(page,{...fixture(),reducedFx:false});
  const {board} = game;
  await expect(board).toHaveAttribute('data-theme','1');
  await expect(board.locator('.sg-meter')).toContainText('0 / 32');
  await roll(game,6,6);
  await answer(board,'ordinary',0);
  const before = await read(page);
  expect(before.sugoroku!.board).toMatchObject({phase:'idle',pos:6,turn:1,energy:1,solved:1});
  await page.reload();
  const resumed = await enter(page);
  await expect(resumed.board.locator('.sg-meter')).toContainText('1もん');
  expect((await read(page)).sugoroku).toEqual(before.sugoroku);
});

test('v2 SVG：通常の1〜6を実投、4は2+2、5は四隅+中央、16と18を同時に越える', async ({page}) => {
  test.slow();
  const game = await open(page,fixture(),true);
  let pos = 0;
  for (let n=1; n<=6; n++) {
    pos += n;
    await roll(game,n,pos);
    if (n===4) await choose(game.board,'thrill');
    await answer(game.board,n===6 ? 'middle' : 'ordinary',n-1);
  }
  await expect(game.board).toHaveAttribute('data-dice-limit','3');
  expect((await read(page)).sugoroku!.board).toMatchObject({pos:21,middleDone:true,mistNext:true,turn:6});
});

test('v2 もやの出目3を転がし中に保存し、再読込でも一度だけ進む', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const {board} = await open(page,{...fixture(2,[6,6,6]),reducedFx:false},true);
  await expect(board).toHaveAttribute('data-dice-limit','3');
  expect(await beginRoll(board,3,3)).toMatchObject({
    diceOrigin:18, board:{v:2,turn:4,phase:'moving',pos:18,remaining:3,roll:3,mistNext:true},
  });
  await page.reload();
  const {board:resumed} = await enter(page,true);
  await expect(resumed).toHaveAttribute('data-pos','21');
  await answer(resumed,'ordinary',3);
  await expect(resumed).toHaveAttribute('data-dice-limit','6');
  expect((await read(page)).sugoroku!.board).toMatchObject({turn:4,pos:21,solved:4,mistNext:false});
});

test('v2 8越え分岐→16越え中ボス→18越え次投のみ霧→補充2問→最終と報酬', async ({page}) => {
  test.slow();
  const game = await open(page,fixture());
  const {board} = game;
  await roll(game,6,6);
  await answer(board,'ordinary',0);
  await roll(game,6,12);
  await choose(board,'reward');
  await answer(board,'ordinary',1);
  await roll(game,5,17);
  await answer(board,'middle',2);
  await roll(game,6,23);
  await answer(board,'ordinary',3);
  await expect(board.locator('.sg-controls')).toContainText('もや');
  await roll(game,3,26,true);
  await answer(board,'ordinary',4);
  await roll(game,6,32);
  await answer(board,'supplement',5,0,2);
  await answer(board,'supplement',6,1,2);
  await answer(board,'final',7);
  await expect(board).toHaveAttribute('data-phase','complete');
  expect((await read(page)).sugoroku!.board).toMatchObject({turn:6,solved:8,energy:2,shards:1,mistNext:false});
  await board.getByLabel('ごほうびを もらう').click();
  await expect(page.locator('[data-screen=theater]')).toBeVisible();
  const result = await read(page);
  expect(result.sugoroku).toBeUndefined();
  expect(result).toMatchObject({distance:1,plays:1,sugorokuReward:{phase:'theater',theme:1}});
  await page.reload();
  await page.locator('.launch').click();
  await page.locator('.patrol').click();
  // Theater treats pagehide as skip. Reload must resume the SAME reward at
  // the pilot, not replay the movie, reroll a drop or advance the route twice.
  await expect(page.locator('[data-screen=pilot]')).toBeVisible();
  expect(await read(page)).toMatchObject({
    distance:1,plays:1,sugorokuReward:{...result.sugorokuReward,phase:'pilot'},
  });
});

test.describe('v2 延長ホーム', () => {
  test.skip(({viewport})=>!viewport || !['390x844','844x320'].includes(viewport.width+'x'+viewport.height),
    '全5景は縦・短い横で確認');
  for (const deny of [true,false]) for (const [theme,label] of labels.entries()) {
    test(label+' '+(deny?'SVG':'WebGL')+'：31+6は37まで移動して補充1問', async ({page}) => {
      const save = fixture(theme,[6,6,6,3,6,4],theme%2 ? 'reward' : 'thrill');
      const game = await open(page,save,deny);
      test.skip(!deny && !game.gl, 'WebGL2非対応端末。SVGは別試験');
      const {board} = game;
      await expect(board).toHaveAttribute('data-theme', String(theme));
      await expect(board).toHaveAttribute('data-pos','31');
      await roll(game,6,37);
      await expect(board.locator('.sg-meter')).toContainText('ゴール！');
      expect((await read(page)).sugoroku!.board).toMatchObject({turn:7,solved:6,phase:'question'});
      if (game.gl) await expect(board.locator(canvas)).toHaveAttribute('data-rail-vehicle','robot');
      await answer(board,'supplement',6);
      await expect(board).toHaveAttribute('data-question-kind','final');
      await expect(board.locator('.battle-barriers')).toHaveAttribute('aria-label','バリア のこり 1まい');
    });
  }
});

// Simulate a visible tab whose GPU stops producing frames after the first
// successful board render. Do not count the HTML pips as train movement.
test('v2 WebGL描画停止：同じ出目をSVGで1歩目から救済し、一度だけ出題', async ({page},info) => {
  test.skip(info.project.name!=='chromium-390x844','可視タブでの描画停止は代表端末で再現');
  const {board,gl,scene} = await open(page,fixture());
  test.skip(!gl,'WebGL2非対応端末。SVG開始は別試験');
  await expect(scene.locator(canvas)).toHaveAttribute('data-rail-at','0.000');
  const trace = await board.evaluateHandle(async root => {
    if (document.hidden) throw new Error('this case needs a visible tab');
    const frame = window.requestAnimationFrame;
    const stops = new Set<number>();
    let intact = true;
    const observer = new MutationObserver(() => {
      const train = root.querySelector<SVGElement>('[data-rail-stage="fallback"] [data-train]');
      if (!train) return;
      window.requestAnimationFrame = frame;
      const signs = [...root.querySelectorAll('[data-rail-number] text')];
      intact &&= signs.length === 32 && signs.every((node,i)=>node.textContent===String(i+1));
      const pos = Number(train.dataset.railAt);
      const ring = root.querySelector<SVGElement>('[data-step-reached]');
      const dock = root.querySelector<HTMLElement>('.sg-dice-dock');
      if (root.hasAttribute('data-dice-landed') && Number(ring?.dataset.stepPos)===pos &&
          Number(dock?.dataset.counted)===pos) stops.add(pos);
    });
    observer.observe(root,{subtree:true,childList:true,attributes:true});
    // Drain the already queued WebGL tick; no timer, game state, visibility
    // flag or data-rail-at attribute is altered. Resume RAF on SVG mount.
    window.requestAnimationFrame = () => -1;
    await new Promise<void>(resolve=>frame.call(window,()=>frame.call(window,()=>resolve())));
    return () => {
      window.requestAnimationFrame = frame;
      observer.disconnect();
      return {stops:[...stops],intact};
    };
  });
  await beginRoll(board,6,6);
  await expect(board.locator('[data-rail-stage=fallback] [data-train]')).toBeVisible({timeout:20000});
  await expect(board).toHaveAttribute('data-phase','question');
  expect(await trace.evaluate(finish=>finish())).toEqual({stops:[1,2,3,4,5,6],intact:true});
  await answer(board,'ordinary',0);
  expect((await read(page)).sugoroku!.board).toMatchObject({pos:6,roll:6,turn:1,solved:1,phase:'idle'});
});
