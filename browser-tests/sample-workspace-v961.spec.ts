import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeSugorokuRun, type Save } from '../src/game/save';
import { newSpatialExercise, spatialQuestionFor } from '../src/game/spatialPractice';
import { newTier2Exercise, tier2QuestionFor } from '../src/game/tier2Practice';
import { newStoryExercise, storyQuestionFor } from '../src/game/storyPractice';
import { bridgeHint, bridgeMatches, editBridge } from '../src/learning/spatial';
import { empty, home, launchBoard, prepare, screen, seek, stored } from './tier1';
import { placeTangramPiece } from './layout';
import { lineUpTrain, placeShape } from './turn-helpers';

// One live session crosses every aspect ratio. A fresh mount for every size
// would miss lost edits, stale hit regions and WebGL re-allocation on rotation.
const sizes = [[390,844], [844,390], [1024,768], [375,667], [667,375]] as const;
test.beforeEach(({}, info) => test.skip(!['chromium-390x844', 'webkit-844x390'].includes(info.project.name),
  'Both engines exercise all five sizes below'));

async function start(page:Page, save:Save) {
  const cpu = test.info().project.use.browserName === 'webkit';
  await page.addInitScript(() => {
    const contexts = new Set<WebGL2RenderingContext>();
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this:HTMLCanvasElement,id:string,...args:unknown[]) {
      const ctx = Reflect.apply(get,this,[id,...args]);
      if (id === 'webgl2' && ctx) contexts.add(ctx);
      return ctx;
    } as typeof get;
    Object.defineProperty(window,'__contexts961',{ get:() => contexts.size });
  });
  const errors = await prepare(page, save, cpu, empty('riku'));
  const other = await stored(page,'riku');
  return async () => {
    expect(errors).toEqual([]);
    expect(await stored(page,'riku')).toEqual(other);
    expect(await page.evaluate(() => Reflect.get(window,'__contexts961'))).toBe(cpu ? 0 : 1);
  };
}

async function matrix(m:Locator, id:string, model:string, play:string) {
  const page = m.page();
  const panels = m.locator('[data-sample-workspace]');
  await expect(panels).toHaveCount(1);
  const questionLabel=id==='mirror'||id==='fold-overlap'||id==='fold-mirror';
  await expect(panels.locator('[data-sample] h2')).toHaveText(questionLabel?'もんだい':'みほん');
  const choosing=id.startsWith('fold-')||['silhouette','compose','mirror','turn'].includes(id);
  await expect(panels.locator('[data-workspace] h2')).toHaveText(choosing?'えらぶ':'うごかす');
  await expect(panels.locator('[data-sample] button,[data-sample] input,[data-sample] [role=button]')).toHaveCount(0);
  await expect(panels.locator('[data-sample]').locator(model).first()).toBeVisible();
  await expect(panels.locator('[data-workspace]').locator(play).first()).toBeVisible();
  const engine = test.info().project.use.browserName;
  const original = await panels.elementHandle();
  const reports = [];
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h]) => innerWidth===w && innerHeight===h, [width,height]);
    const report = await m.evaluate(async (mission, {model,play}) => {
      // Let ResizeObserver (piece homes & the canvas drawing buffer) settle.
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const problems:string[] = [];
      const grid = mission.querySelector<HTMLElement>('[data-sample-workspace]')!;
      const sample = grid.querySelector<HTMLElement>('[data-sample]')!;
      const work = grid.querySelector<HTMLElement>('[data-workspace]')!;
      const main = mission.closest('main')!;
      const el = (e:Element) => e.getAttribute('aria-label') || e.getAttribute('class') || e.tagName;
      const rect = (e:Element) => e.getBoundingClientRect();
      const s = rect(sample), w = rect(work);
      const fraction = w.width*w.height/(s.width*s.height+w.width*w.height);
      const wide = innerWidth > innerHeight;
      if (wide ? s.right>w.left || Math.abs(s.top-w.top)>1 : s.bottom>w.top || Math.abs(s.left-w.left)>1)
        problems.push('model must come first on the long axis');
      if (fraction < .68 || fraction > (wide ? .76 : .78)) problems.push('workspace share: '+fraction);
      for (const root of [document.documentElement, main, mission, grid, sample, work]) {
        if (root.scrollWidth > root.clientWidth+2) problems.push('x overflow: '+el(root));
      }
      if (main.scrollHeight > main.clientHeight+2) problems.push('unexpected page scroll');
      const controls = [...mission.querySelectorAll<HTMLElement>('button,label.tap')];
      const visible = [...new Set([sample,work,...controls,...grid.querySelectorAll('h2'),
        ...sample.querySelectorAll(model),...work.querySelectorAll(play)])];
      for (const [container,selector] of [[sample,model],[work,play]] as const) {
        const slot = rect(container);
        for (const child of container.querySelectorAll(selector)) {
          const r = rect(child);
          if (r.left<slot.left-2 || r.top<slot.top-2 || r.right>slot.right+2 || r.bottom>slot.bottom+2)
            problems.push('outside its panel: '+el(child));
        }
      }
      const cover = await new Promise<IntersectionObserverEntry[]>(resolve => {
        const observer = new IntersectionObserver(entries => {
          observer.disconnect();
          resolve(entries);
        });
        visible.forEach(node => observer.observe(node));
      });
      if (cover.length!==visible.length) problems.push('not all targets measured');
      for (const {target,intersectionRatio} of cover) {
        if (intersectionRatio<.97 || !rect(target).width || !rect(target).height)
          problems.push('clipped: '+el(target)+' '+intersectionRatio.toFixed(2));
      }
      let smallest = Infinity;
      for (const button of controls) {
        const b = rect(button);
        smallest = Math.min(smallest,b.width,b.height);
        if (Math.min(b.width,b.height)<43.8) problems.push('small: '+el(button)+' '+b.width+'x'+b.height);
        if (!button.matches(':disabled,[aria-disabled=true]') &&
            !button.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))) problems.push('blocked: '+el(button));
      }
      return {size:innerWidth+'x'+innerHeight, sample:[s.width,s.height], workspace:[w.width,w.height],
        share:+fraction.toFixed(3), targets:controls.length, smallest, problems};
    }, {model,play});
    reports.push(report);
    expect.soft(report.problems, id+' '+report.size).toEqual([]);
    if (process.env.MK_SHOTS) await page.screenshot({scale:'css',
      path:process.env.MK_SHOTS+'/'+engine+'-'+id+'-'+report.size+'.png'});
  }
  expect(await original.evaluate(node => node.isConnected),'rotation must not remount the exercise').toBe(true);
  await original.dispose();
  if (process.env.MK_SHOTS) console.log('geometry961',JSON.stringify({engine,id,reports}));
}

async function drag(from:Locator,to?:Locator) {
  const page = from.page();
  const a = (await from.boundingBox())!;
  const b = to && (await to.boundingBox())!;
  const x = a.x+a.width/2, y = a.y+a.height/2;
  const dx = b ? b.x+b.width/2-x : Math.min(a.width,a.height)*.36;
  const dy = b ? b.y+b.height/2-y : 0;
  if (test.info().project.use.browserName === 'chromium') {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for (let n=1;n<=5;n++) await session.send('Input.dispatchTouchEvent',
        {type:'touchMove',touchPoints:[{x:x+dx*n/5,y:y+dy*n/5}]});
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } finally { await session.detach(); }
  } else {
    // Playwright WebKit has touchscreen.tap but no touchmove protocol.
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:5});
    await page.mouse.up();
  }
}

const gate = (page:Page) => expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready',{timeout:25000});
const damage = (page:Page) => expect(page.getByLabel('バリア のこり 3まい')).toBeVisible({timeout:18000});

for (const kind of ['read','word'] as const) {
  test('v9.6.1 もじ '+kind, async ({page}) => {
    const save = empty('ao');
    save.progressSettings = {preset:'auto',perTheme:{letters:kind==='word'?4:2}};
    const finish = await start(page,save);
    await home(page).locator('.tap',{hasText:'もじ'}).tap();
    await screen(page,'letters').locator('.tap',{hasText:kind==='word'?'ことば':'よむ'}).tap();
    const m = screen(page,kind);
    await gate(page);
    const glyphs = kind==='word' ? (await m.locator('.word-display').getAttribute('aria-label'))!
      : await m.locator('.letter-display strong').innerText();
    expect(glyphs).toHaveLength(kind==='word'?4:1);
    await expect(m.locator('.choice')).toHaveCount(kind==='word'?5:4);
    await matrix(m,kind,kind==='word'?'.word-display':'.letter-display strong','.choice');
    await m.locator('.replay').tap();
    for (const glyph of glyphs) await m.locator('.choice',{hasText:glyph}).tap();
    await damage(page);
    await finish();
  });
}

test('v9.6.1 おはなし：音声なしの絵練習は採点しない', async ({page}) => {
  const save = empty('ao');
  save.progressSettings = {preset:'auto',perTheme:{story:4}};
  for (let i=0;i<128;i++) {
    save.storyExercise = newStoryExercise(undefined,4,4,()=>i/128);
    if (storyQuestionFor(save.storyExercise).mode==='events') break;
  }
  const q = storyQuestionFor(save.storyExercise!);
  expect(q.mode).toBe('events');
  const finish = await start(page,save);
  await home(page).locator('.brain-link').tap();
  await page.locator('[data-story-launch]').tap();
  const m = screen(page,'story');
  await expect(m).toHaveAttribute('data-story-exposure','visual');
  await gate(page);
  await matrix(m,'story','[data-story-panels]','[data-story-choice]');
  for (const id of q.answer) await m.locator('[data-story-choice="'+id+'"]').tap();
  await expect.poll(async ()=>(await stored(page))?.storyProgress?.[4]).toMatchObject({visual:1,independent:0});
  await finish();
});

for (const level of [1,2,4] as const) {
  test('v9.6.1 かさね・かがみ・おりがみ Lv'+level, async ({page}) => {
    const save = empty('ao');
    save.progressSettings = {preset:'auto',perTheme:{fold:level}};
    save.foldExercise = newTier2Exercise('fold',undefined,level,level,()=>.18);
    const q = tier2QuestionFor('fold',save.foldExercise);
    if (q.kind!=='fold') throw Error('fold fixture');
    const finish = await start(page,save);
    await home(page).locator('.brain-link').tap();
    await screen(page,'brain').locator('details summary').tap();
    await page.locator('[data-fold-launch]').tap();
    const m = screen(page,'fold');
    await expect(m).toHaveAttribute('data-fold-mode',q.mode);
    await gate(page);
    await matrix(m,'fold-'+q.mode,'[data-fold-frame=before]','[data-fold-choice]');
    await m.locator('[data-fold-choice="'+q.answer+'"]').tap();
    await expect(m.locator('[data-fold-frame=after] [data-fold-proof]')).toBeVisible();
    await expect.poll(async ()=>(await stored(page))?.foldProgress?.[level]?.independent).toBe(1);
    await finish();
  });
}

for (const [task,level] of [['silhouette',1],['compose',2],['mirror',3],['turn',4],['rotate',4],['tangram',4]] as const) {
  test('v9.6.1 ひらめき '+task, async ({page}) => {
    const kind = task==='turn'?'pattern':task==='tangram'?'tangram':'shape';
    const save = empty('ao');
    save.sound = save.voice = true;
    save.progressSettings = {preset:'auto',perTheme:{[kind]:level}};
    const finish = await start(page,save);
    await home(page).locator('.brain-link').tap();
    const menu = screen(page,'brain').locator('.tap',{hasText:{shape:'かたち',pattern:'パターン',tangram:'タングラム'}[kind]});
    if (task==='mirror' || task==='turn') {
      // Select the mirror half and longest arrow train via the synchronous
      // launch draw. No puzzle, answer, pointer or timing hook is replaced.
      await menu.evaluate(node => {
        const rng = Math.random;
        try { Math.random = () => .83; (node.querySelector('input') ?? node as HTMLElement).click(); }
        finally { Math.random = rng; }
      });
    } else await menu.tap();
    const m = screen(page,kind);
    await gate(page);
    if (task==='tangram') {
      await expect(m.locator('[data-piece]')).toHaveCount(7);
      await matrix(m,task,'svg.tangram-model','svg.tangram-board');
      expect(await placeTangramPiece(m,'drag')).toBe(true);
      await page.setViewportSize({width:375,height:667});
      await expect(m.locator('[data-piece][data-placed]')).toHaveCount(1);
      expect(await placeTangramPiece(m,'tap')).toBe(true);
      await expect(m).toHaveAttribute('data-placed','2');
    } else if (task==='rotate') {
      await expect(m).toHaveAttribute('data-turntable-step','45');
      await drag(m.locator('[data-turntable-dial]'));
      await matrix(m,task,'[data-turntable-socket]','[data-turntable-dial]');
      await expect(m).toHaveAttribute('data-turntable-angle','45');
      await placeShape(m);
      await damage(page);
    } else {
      await expect(m).toHaveAttribute('data-task',task);
      if (task==='turn') await expect(m.locator('.brain-track .brain-car')).toHaveCount(10);
      await matrix(m,task,kind==='shape'?'.brain-socket,.compose-preview':'.brain-track .brain-car','.choice');
      await m.locator('.replay').tap();
      await m.locator('.choice:has([data-correct])').tap();
      if (task==='mirror') await expect(m.locator('.fold-ghost')).toBeVisible();
      await damage(page);
    }
    await finish();
  });
}

test('v9.6.1 旧すごろく終点：90度の向き合わせ', async ({page}) => {
  const save = empty('ao');
  save.progressSettings = {preset:'challenge',perTheme:{bridge:4,camera:4},route:16};
  save.sugoroku = seek(makeSugorokuRun(save,()=>.583,undefined,3,false),'final-scan');
  const finish = await start(page,save);
  const field = await launchBoard(page);
  const m = field.locator('[data-turntable]');
  await expect(m).toHaveAttribute('data-turntable-step','90');
  await m.locator('[data-turntable-right]').tap();
  await matrix(m,'legacy','[data-turntable-socket]','[data-turntable-dial]');
  await expect(m).toHaveAttribute('data-turntable-angle','90');
  expect((await stored(page))?.sugoroku?.turntableAngle).toBe(90);
  await placeShape(m);
  await expect.poll(async ()=>(await stored(page))?.sugoroku?.board.solved).toBe(9);
  await finish();
});

for (const kind of ['bridge','camera','turntable'] as const) {
  test('v9.6.1 立体 '+kind, async ({page,browserName}) => {
    test.setTimeout(120000);
    const save = empty('ao');
    save.sound = save.voice = true;
    save.progressSettings = {preset:'auto',perTheme:{[kind]:4}};
    const exercise = newSpatialExercise(kind,undefined,4,4,()=>(kind==='bridge'?1150:1)/2**32);
    const q = spatialQuestionFor(kind,exercise);
    save.spatialExercises = {[kind]:exercise};
    const finish = await start(page,save);
    await home(page).locator('.brain-link').tap();
    await page.locator('[data-spatial-launch="'+kind+'"]').tap();
    const m = screen(page,kind);
    const art = m.locator('[data-spatial-presentation]');
    await expect(art).toHaveAttribute('data-spatial-renderer',browserName==='webkit'?'fallback':'3d',{timeout:30000});
    await expect(page.locator('[data-shared-webgl]')).toHaveCount(browserName==='webkit'?0:1);
    await gate(page);
    // The short settled pose can be gone before a slow renderer answers
    // another protocol request. Observe the real reveal through score commit.
    const reveal = await m.evaluateHandle(root => {
      const result = {shown:false,watchdog:false};
      const observer = new MutationObserver(()=>{
        if (root.getAttribute('data-spatial-phase')==='reveal') result.shown=true;
        if (root.querySelector('[data-spatial-watchdog]')) result.watchdog=true;
      });
      observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['data-spatial-phase']});
      return () => { observer.disconnect(); return result; };
    });
    if (q.kind==='bridge') {
      const cell = (i:number)=>m.locator('[data-spatial-cell="'+i+'"]');
      await expect(m.locator('[data-spatial-cell]')).toHaveCount(6);
      let house = q.initial;
      for (let i=0;i<8 && !bridgeMatches(q,house);i++) {
        const next = bridgeHint(q,house)!;
        if (next.edit.type!=='place') throw Error('bridge fixture');
        const source = m.locator('[data-block-color="'+next.edit.color+'"]');
        if (i===0) {
          await drag(source,cell(next.cell));
          await expect(cell(next.cell)).toHaveAttribute('data-bridge-loose','true');
          await matrix(m,kind,'[data-bridge-reference] svg','[data-spatial-cell]');
        } else {
          await source.tap();
          await cell(next.cell).tap();
        }
        house = editBridge(q,house,next.cell,next.edit);
        await expect.poll(async ()=>(await stored(page))?.spatialExercises?.bridge?.progress?.house).toEqual(house);
      }
      expect(house).toEqual(q.target);
      await m.locator('[data-bridge-tool=check]').tap();
    } else if (q.kind==='turntable') {
      const dial = m.locator('[data-rotor-dial]');
      await drag(dial);
      await matrix(m,kind,'[data-rotor-reference] svg','[data-rotor-dial]');
      await expect(dial).toHaveAttribute('data-rotor-angle','90');
      await (await lineUpTrain(m,q)).tap();
    } else if (q.kind==='camera') {
      await matrix(m,kind,'[data-spatial-presentation]','[data-spatial-choice]');
      const inspect = q.planes.find(p=>p!==q.plane)!;
      await m.locator('[data-spatial-plane="'+inspect+'"]').tap();
      await expect(art).toHaveAttribute('data-spatial-inspect',inspect);
      await expect(m.locator('[data-spatial-asked]')).toHaveAttribute('data-spatial-asked',q.plane);
      await m.locator('[data-spatial-choice="'+q.answer+'"]').tap();
    } else throw Error('spatial fixture');
    await expect.poll(async ()=>(await stored(page))?.spatialScores?.[kind],{timeout:25000})
      .toMatchObject({seen:1,first:1});
    expect(await reveal.evaluate(stop=>stop())).toEqual({shown:true,watchdog:false});
    await reveal.dispose();
    await finish();
  });
}

test('v9.6.1 聞き取り中に正解を見せない。視覚練習では同じかなを表示', async ({page,browserName}) => {
  const audible = browserName==='chromium';
  const save = empty('ao');
  save.sound = save.voice = audible;
  save.progressSettings = {preset:'auto',perTheme:{letters:4}};
  const finish = await start(page,save);
  await home(page).locator('.tap',{hasText:'もじ'}).tap();
  await screen(page,'letters').locator('.tap',{hasText:'よむ'}).tap();
  const m = screen(page,'read');
  await gate(page);
  // The gate's initial delay alone is not enough. The button stays disabled
  // through actual recorded playback and is unlocked on end OR visual fallback.
  await expect(m.locator('.choice').first()).toBeEnabled({timeout:25000});
  await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-practice-only',String(!audible));
  await expect(m.locator('[data-sample-workspace]')).toHaveCount(audible?0:1);
  const letter = m.locator('.letter-display strong');
  if (audible) {
    await expect(letter).toHaveText('?');
    await m.locator('.replay').tap();
    await expect(m.locator('.choice').first()).toBeDisabled();
    await expect(m.locator('.choice').first()).toBeEnabled({timeout:25000});
    await expect(letter).toHaveText('?');
    await expect(m.locator('[data-sample]')).toHaveCount(0);
  } else {
    await expect(letter).toHaveText(/^[ぁ-ん]$/);
    await m.locator('.choice',{hasText:await letter.innerText()}).tap();
    await damage(page);
  }
  await finish();
});
