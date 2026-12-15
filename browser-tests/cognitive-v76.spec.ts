import { expect, test, type Page, type Locator, type TestInfo } from '@playwright/test';
import { newSave, questionForCognitive, startCognitive, type Save } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import type { CognitiveKind } from '../src/learning/cognitive';
import { moraSoundVoice, moraWordVoice } from '../src/learning/mora';
import { voiceManifest } from '../src/audio/voiceManifest';
import { verifyLayout } from './layout';

const menu = { numbers:'かず', letters:'もじ', brain:'ひらめき' };
const labels = { compose:'れんけつ・しゃこ', mora:'えきめい・しりとり' };
type Level = 1 | 2 | 3 | 4;
const screen = (page:Page, name:string) => page.locator('[data-screen="'+name+'"]');
const read = (page:Page):Promise<Save> => page.evaluate(key => JSON.parse(localStorage.getItem(key)!),saveKey);
const shot = (page:Page, info:TestInfo, name:string) => page.screenshot({path:info.outputPath(name+'.png'),scale:'css'});
const button = (container:Locator, text:string) => container.locator('.tap',{hasText:text});

// Never overwrite an existing save on reload. Only the first frame receives a fixture.
// Later levels deliberately include a real persisted run, not a patched puzzle/answer.
async function launch(page:Page, level:Level=1, audible=false) {
  const errors:string[] = [];
  page.on('pageerror',e=>errors.push(e.message));
  const initial:Save = {...newSave(),sound:audible,voice:audible,bgmOn:false,seOn:false,reducedFx:true};
  if (level>1) {
    const record = {level,seen:(level-1)*5,first:(level-1)*4,window:[],mastered:false,exposed:true};
    initial.cognitiveProgress = {compose:{...record},mora:{...record}};
  }
  const save = level===1 ? initial : startCognitive(initial,audible?'mora':'compose',()=>.137);
  await page.addInitScript(({key,save})=>{
    if (localStorage.getItem(key)===null) localStorage.setItem(key,JSON.stringify(save));
  },{key:saveKey,save});
  await page.goto('/');
  await enter(page);
  return errors;
}

async function enter(page:Page) {
  await page.locator('.launch').tap();
  await expect(screen(page,'home')).toBeVisible();
}

async function child(page:Page, name:string) {
  await verifyLayout(page,name);
  const text = await screen(page,name).evaluate(root=>[
    (root as HTMLElement).innerText,
    ...Array.from(root.querySelectorAll('[aria-label]'),el=>el.getAttribute('aria-label')),
  ].join(' '));
  expect(text,name).not.toMatch(/\p{Script=Han}/u);
}

async function openMenu(page:Page, name:keyof typeof menu) {
  await button(page.locator('.home-actions .menu-grid'),menu[name]).tap();
  await child(page,name);
  await expect(button(screen(page,name),'おまかせ')).toBeVisible();
  return screen(page,name);
}

async function openPuzzle(page:Page, source:Locator, kind:CognitiveKind, level:Level, mode='practice') {
  await button(source,labels[kind]).tap();
  const session=screen(page,'cognitive');
  await expect(session).toHaveAttribute('data-theme',kind);
  await expect(session).toHaveAttribute('data-level',String(level));
  await expect(session).toHaveAttribute('data-mode',mode);
  await child(page,'cognitive');
  return session;
}

async function back(page:Page,screenName:string) {
  await page.locator('.back').tap();
  await expect(screen(page,screenName)).toBeVisible();
}

async function answered(page:Page) {
  await expect(screen(page,'cognitive')).toHaveAttribute('data-mode','answered');
  await child(page,'cognitive');
  const save = await read(page);
  expect(save.cognitiveRun?.mode).toBe('answered');
  // A practice answer must not advance the campaign or distribute a capsule.
  expect([save.stamps,save.plays,save.distance,save.energy,save.capsuleGauge]).toEqual([0,0,0,0,0]);
  expect(save.sugorokuReward).toBeUndefined();
  return save;
}

// Solve what is actually drawn; don't read an answer marker or ask the generator
// which answer to choose. For Lv3 the garage must not expose the hidden count.
async function compose(page:Page, level:Level) {
  const panel=page.locator('[data-compose]');
  await expect(panel).toHaveAttribute('data-compose-level',String(level));
  const scene=panel.locator('.compose-scene');
  const counts=await scene.locator('[data-compose-count]').evaluateAll(els=>els.map(el=>
    el.querySelectorAll('.compose-car, .compose-pips > i').length));
  expect(counts).toHaveLength(level===3?1:2);
  const sum=counts.reduce((a,b)=>a+b,0);
  const total=level<3?sum:Number(await scene.getAttribute('data-compose-total'));
  const options=panel.locator('[data-compose-value]');
  const values=await options.evaluateAll(els=>els.map(el=>el.getAttribute('data-compose-value')!.split('+').map(Number)));
  expect(values).toHaveLength(3);
  const valid=values.map(([a,b])=>level===4 ? a+b===total && !counts.includes(a) : a===(level===3?total-sum:total));
  expect(valid.filter(Boolean)).toHaveLength(1);
  if (level===3) {
    await expect(panel.locator('[data-compose-garage=closed]')).toBeVisible();
    await expect(panel.locator('[data-compose-garage] [data-compose-count]')).toHaveCount(0);
  }
  if (level===4) {
    // Exchanging the groups does not give a new partition.
    const swapped=values.findIndex(([a,b])=>a===counts[1] && b===counts[0]);
    expect(swapped).toBeGreaterThanOrEqual(0);
    await options.nth(swapped).locator('.tap').tap();
    await expect(panel.locator('.compose-feedback')).toContainText('いれかえ');
    expect((await read(page)).cognitiveRun?.assisted).toBe(true);
    await child(page,'cognitive');
  }
  await options.nth(valid.indexOf(true)).locator('.tap').tap();
  if (level===3) {
    await expect(panel.locator('[data-compose-garage=open]')).toBeVisible();
    await expect(scene.locator('[data-compose-count]')).toHaveCount(2);
    await expect(scene.locator('.compose-result')).toContainText('= '+total);
    await child(page,'cognitive');
    await panel.locator('[data-compose-continue] .tap').tap();
  }
  return answered(page);
}

async function silentMora(page:Page,level:Level) {
  const q=screen(page,'mora');
  await expect(q).toHaveAttribute('data-practice','true');
  await expect(q).toContainText('おと なし');
  await expect(q.locator('.mora-replay,.mora-sample')).toHaveCount(0);
  const run=questionForCognitive((await read(page)).cognitiveRun);
  if (run?.kind!=='mora') throw Error('Expected saved mora question');
  expect(run.level).toBe(level);
  if (run.task==='count') {
    await expect(q.locator('.mora-model .mora-parts b')).toHaveCount(run.answer);
    for(let i=0;i<run.answer;i++) await q.locator('.mora-lamps').tap();
    await expect(q.locator('[data-lit]')).toHaveCount(run.answer);
    await q.locator('.mora-confirm').tap();
  } else {
    for(let step=0;step<(level===4?2:1);step++) {
      await expect(q).toHaveAttribute('data-step',String(step+1));
      await child(page,'cognitive');
      const target=run.task==='first'?run.answer:run.route[step+1];
      const card=q.locator('.mora-card[data-guide=true] .mora-pick');
      await expect(card.locator('.mora-parts')).toHaveText(target);
      await card.tap();
    }
  }
  const save=await answered(page);
  // Exposure is not an assessed attempt, a success, or a failure.
  expect(save.cognitiveProgress?.mora).toMatchObject({
    exposed:true,level,seen:(level-1)*5,first:(level-1)*4,window:[],mastered:false,
  });
}

async function parent(page:Page,info:TestInfo) {
  const gear=(await page.locator('.gear').boundingBox())!;
  await page.mouse.move(gear.x+gear.width/2,gear.y+gear.height/2);
  await page.mouse.down();
  await expect(screen(page,'gate')).toBeVisible();
  await page.mouse.up();
  const [a,b]=(await page.locator('.gate label').innerText()).match(/\d+/g)!.map(Number);
  await page.locator('#gate-answer').fill(String(a*b));
  await page.locator('.gate button').tap();
  await verifyLayout(page,'settings',true);
  const radar=page.locator('[data-balance] svg.balance-radar');
  await expect(radar.locator('.radar-shape')).toHaveAttribute('points',/^(\S+ ){4}\S+$/);
  await expect(radar).toHaveAttribute('aria-label','5分野のバランス：かず 0%、もじ 0%、かたち・めいろ 0%、きそく 0%、スキャン・きおく 0%');
  await expect(page.locator('[data-balance] .balance-bar')).toHaveCount(14);
  const panel=page.locator('[data-proficiency]');
  await expect(panel.locator('[data-proficiency-kind]')).toHaveCount(2);
  for (const kind of ['compose','mora']) {
    const card=panel.locator('[data-proficiency-kind="'+kind+'"]');
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeInViewport();
    await expect(card).toHaveAttribute('data-proficiency-state','practicing');
    await expect(card.locator('.proficiency-tag b')).toHaveText('Lv1');
    await expect(card.locator('dd')).toHaveText(kind==='compose'?['1回','1 / 1問']:['なし','判定なし']);
    expect(await card.evaluate(el=>[el,...Array.from(el.querySelectorAll('h3,p,dt,dd'))].every(item=>
      item.scrollWidth<=item.clientWidth+2 && item.scrollHeight<=item.clientHeight+2))).toBe(true);
  }
  await shot(page,info,'parent-cards');
}

test('v7.6 かず・もじ：再起動と再挑戦で二重加点なし、無音は体験のみ、親カードと5軸', async ({page},info)=>{
  test.setTimeout(180000);
  const errors=await launch(page);
  const numbers=await openMenu(page,'numbers');
  await button(numbers,'おまかせ').tap();
  await expect(screen(page,'count')).toBeVisible();
  await back(page,'home');
  const session=await openPuzzle(page,await openMenu(page,'numbers'),'compose',1);
  await shot(page,info,'compose-L1');
  const first=await compose(page,1);
  expect(first.cognitiveProgress?.compose).toMatchObject({level:1,seen:1,first:1,window:[true]});
  await page.reload();
  await enter(page);
  await openPuzzle(page,await openMenu(page,'numbers'),'compose',1,'answered');
  expect((await read(page)).cognitiveRun).toEqual(first.cognitiveRun);
  await button(session,'おなじ もんだい').tap();
  await expect(session).toHaveAttribute('data-mode','redo');
  await child(page,'cognitive');
  const again=await compose(page,1);
  expect(questionForCognitive(again.cognitiveRun)).toEqual(questionForCognitive(first.cognitiveRun));
  expect(again.cognitiveProgress).toEqual(first.cognitiveProgress);
  expect(again.cognitiveDaily).toBe(first.cognitiveDaily);
  await button(session,'つぎの もんだい').tap();
  await expect(session).toHaveAttribute('data-mode','practice');
  await session.locator('.compose-hint').tap();
  const next=(await read(page)).cognitiveRun;
  expect(next?.id).not.toBe(again.cognitiveRun?.id);
  expect(next?.assisted).toBe(true);
  await child(page,'cognitive');
  await back(page,'numbers');
  await back(page,'home');
  await openPuzzle(page,await openMenu(page,'letters'),'mora',1);
  await shot(page,info,'mora-L1');
  await silentMora(page,1);
  expect((await read(page)).cognitiveResume).toEqual(next);
  await back(page,'letters');
  await back(page,'home');
  await parent(page,info);
  expect(errors).toEqual([]);
});

for(const level of [2,3,4] as const) test('v7.6 ひらめき：合成・分解と無音のことば Lv'+level, async ({page},info)=>{
  test.setTimeout(90000);
  const errors=await launch(page,level);
  const brain=await openMenu(page,'brain');
  await openPuzzle(page,brain,'compose',level);
  await shot(page,info,'compose-L'+level);
  const finished=await compose(page,level);
  expect(finished.cognitiveProgress?.compose).toMatchObject({
    level,seen:(level-1)*5+1,first:(level-1)*4+Number(level!==4),window:[level!==4],
  });
  await back(page,'brain');
  await openPuzzle(page,brain,'mora',level);
  await shot(page,info,'mora-L'+level);
  await silentMora(page,level);
  await back(page,'brain');
  expect(errors).toEqual([]);
});

test('v7.6 ことば Lv2：録音の再生と選択の順序、実音声のみ集計',async ({page},info)=>{
  test.setTimeout(90000);
  const voices=new Set<string>();
  page.on('response',response=>{
    const id=response.url().match(/\/voices\/([a-f0-9]{12})\.mp3$/)?.[1];
    if (id && response.ok()) voices.add(id);
  });
  // Observe calls to the original Web Audio implementation without replacing
  // the fetch, decode, context, or playback result. BGM and SE are disabled.
  await page.addInitScript(()=>{
    if(typeof AudioBufferSourceNode==='undefined') return;
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(this:AudioBufferSourceNode,...args:number[]){
      const out=Reflect.apply(start,this,args);
      if (this.context.state==='running' && this.buffer && this.buffer.duration>0 && args.length===3) {
        const doc=document.documentElement;
        doc.dataset.realStarts=String(Number(doc.dataset.realStarts??0)+1);
      }
      return out;
    };
  });
  const starts=()=>page.evaluate(()=>Number(document.documentElement.dataset.realStarts??0));
  const errors=await launch(page,2,true);
  await openPuzzle(page,await openMenu(page,'letters'),'mora',2);
  const q=screen(page,'mora');
  const run=questionForCognitive((await read(page)).cognitiveRun);
  if (run?.kind!=='mora' || run.task!=='first') throw Error('Expected a mora Lv2 question');
  const target=q.locator('.mora-card').nth(run.choices.indexOf(run.answer));
  const pick=target.locator('.mora-pick');
  await expect(pick.locator('input').or(target.locator('button.mora-pick'))).toBeDisabled();
  await expect(q.locator('.mora-parts')).toHaveCount(0);
  const initial=await starts();
  await q.locator('.mora-replay').tap();
  if (!await page.evaluate(()=>'AudioContext' in window || 'webkitAudioContext' in window)) {
    info.annotations.push({type:'no-web-audio',description:'Testing silent fallback, not recorded playback'});
    await silentMora(page,2);
  } else {
    await expect(q).toHaveAttribute('data-audible','true');
    expect(await starts()).toBeGreaterThan(initial);
    await expect(pick.locator('input').or(target.locator('button.mora-pick'))).toBeDisabled();
    const once=await starts();
    await q.locator('.mora-replay').tap();
    await expect.poll(starts).toBeGreaterThan(once);
    const afterCue=await starts();
    await target.locator('.mora-sample').tap();
    await expect(target).toHaveAttribute('data-heard','true');
    expect(await starts()).toBeGreaterThan(afterCue);
    for (const clip of [moraSoundVoice(run.sound),moraWordVoice(run.answer)])
      expect(voices.has(voiceManifest[clip]),clip).toBe(true);
    await child(page,'cognitive');
    await shot(page,info,'mora-L2-audio');
    await pick.tap();
    const save=await answered(page);
    expect(save.cognitiveProgress?.mora).toMatchObject({level:2,seen:6,first:5,window:[true]});
  }
  expect(errors).toEqual([]);
});

