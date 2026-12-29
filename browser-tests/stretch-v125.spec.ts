import {join} from 'node:path';
import {expect,test,type Locator,type Page,type TestInfo} from '@playwright/test';
import {voiceIds} from '../src/audio/voice';
import {voiceManifest} from '../src/audio/voiceManifest';
import {questionForCognitive,startCognitive} from '../src/game/save';
import {composeVoices,sameComposePair,type ComposePair} from '../src/learning/compose';
import {kotobaVoiceLines} from '../src/learning/kotoba';
import {readLearningEngine} from '../src/learning/learningEngine';
import {choosePilot,empty,home,prepare,screen,stored} from './tier1';

test.beforeEach(({},info)=>test.skip(info.project.name!=='chromium-390x844','D3D11 Chromium screenshot layout'));
const advanced=()=>({...empty('riku'),learningEngineV1:readLearningEngine({v:1,owner:'riku',skills:{
  word:{recommended:4,autoInitialized:true,independent:20},count:{recommended:3,autoInitialized:true,independent:12},
}})});

async function take(panel:Locator,name:string,info:TestInfo) {
  const file='mojikazu-v125-'+name+'.png';
  const dir=process.env.MOJIKAZU_V125_SCREENSHOTS;
  await panel.screenshot({path:dir?join(dir,file):info.outputPath(file),animations:'disabled'});
}

async function letters(page:Page) {
  await choosePilot(page,'riku');
  await home(page).locator('.menu-grid .tap').filter({hasText:/もじ$/u}).tap();
  return screen(page,'letters');
}

test('Lv4 に10個が出て、正解とダミーのコア数が描画と一致する',async({page},info)=>{
  const base={...advanced(),progressSettings:{preset:'auto' as const,perTheme:{compose:4 as const}}};
  const initial=Array.from({length:32},(_,i)=>startCognitive(base,'compose',()=>i/32))
    .find(save=>{
      const q=questionForCognitive(save.cognitiveRun);
      return q?.kind==='compose' && q.total===10;
    })!;
  expect(initial).toBeDefined();
  const errors=await prepare(page,empty('ao'),false,initial);
  await choosePilot(page,'riku');
  if(process.platform==='win32') {
    const renderer=await page.evaluate(()=>{
      const gl=document.createElement('canvas').getContext('webgl2')!;
      const extension=gl.getExtension('WEBGL_debug_renderer_info')!;
      return gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
    });
    expect(renderer).toMatch(/D3D11|Direct3D11/i);
  }
  await home(page).locator('.menu-grid .tap').filter({hasText:/かず$/u}).tap();
  await screen(page,'numbers').getByText(/れんけつ・しゃこ/u).tap();
  const panel=page.locator('[data-compose-level="4"]');
  await expect(panel.locator('.compose-scene')).toHaveAttribute('data-compose-total','10');
  const groups=(target:Locator)=>target.locator('[data-compose-count]').evaluateAll(els=>els.map(el=>el.querySelectorAll('.compose-pips>i').length));
  const shown=await groups(panel.locator('.compose-scene')) as [number,number];
  expect(shown[0]+shown[1]).toBe(10);
  let correct:Locator|undefined;
  for(const option of await panel.locator('[data-compose-value]').all()) {
    const numbers=(await option.getAttribute('data-compose-value'))!.split('+').map(Number) as [number,number];
    expect(await groups(option)).toEqual(numbers);
    expect(sameComposePair(shown,numbers as ComposePair)).toBe(false);
    if(numbers[0]+numbers[1]===10) {
      expect(correct).toBeUndefined();
      correct=option;
    }
  }
  await take(panel,'compose-lv4-10',info);
  await correct!.getByRole('button').tap();
  await expect.poll(async()=>(await stored(page,'riku'))?.cognitiveRun?.mode).toBe('answered');
  expect(errors).toEqual([]);
});

test('きそoffのりくにR2・L3が開き、短文の答えは絵だけで選ぶ',async({page,context},info)=>{
  const errors=await prepare(page,empty('ao'),false,advanced());
  const menu=await letters(page);
  await expect(menu.getByText(/カイザーつうしん/u)).toBeVisible();
  await menu.getByText(/ことばよみ/u).tap();
  const r2=page.locator('[data-kotoba-stage=R2]');
  await expect(r2.locator('[data-picture]')).toHaveCount(3);
  await expect(r2.locator('[data-picture="0"]')).toBeEnabled();
  await r2.locator('[data-picture="0"]').tap();
  await expect.poll(async()=>(await stored(page,'riku'))?.kotobaV1?.domains.reading?.stage).toBe(1);
  expect(errors).toEqual([]);

  await page.locator('.topbar .back').tap();
  await menu.getByText(/カイザーつうしん/u).tap();
  await expect(page.locator('[data-kotoba-stage=L3]')).toBeVisible();

  await page.evaluate(()=>localStorage.clear());
  const second=await context.newPage();
  const story={...advanced(),kotobaV1:{v:1 as const,domains:{reading:{stage:3,count:0,window:[]}}}};
  const storyErrors=await prepare(second,empty('ao'),false,story);
  await (await letters(second)).getByText(/ことばよみ/u).tap();
  const panel=second.locator('[data-kotoba-stage=R4]');
  await expect(panel).toContainText('あかい くるま');
  await expect(panel.locator('[data-letter-index]')).toHaveCount(0);
  await expect(panel.locator('[data-picture]')).toHaveCount(3);
  await take(panel,'reading-r4',info);
  await panel.locator('[data-picture="0"]').tap();
  await expect.poll(async()=>(await stored(second,'riku'))?.kotobaV1?.domains.reading?.window.at(-1)?.independent).toBe(true);
  expect(storyErrors).toEqual([]);
});

test('収録された全クリップをデコードし、無音がないことを確認する',async({page})=>{
  test.setTimeout(180000);
  for(const sentence of [...composeVoices(),...kotobaVoiceLines(),'10 と バラで いくつ？']) {
    expect(voiceIds(sentence),sentence).toBeTruthy();
  }
  await page.goto('/');
  const ids=[...new Set(Object.values(voiceManifest))];
  const silent=await page.evaluate(async ids=>{
    const decoder=new OfflineAudioContext(1,1,24000);
    const failures:string[]=[];
    for(let i=0;i<ids.length;i+=16) await Promise.all(ids.slice(i,i+16).map(async id=>{
      try {
        const response=await fetch(new URL('voices/'+id+'.mp3',document.baseURI));
        if(!response.ok)throw Error(String(response.status));
        const pcm=(await decoder.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
        if(!pcm.some(v=>Math.abs(v)>=.008))failures.push(id);
      } catch { failures.push(id); }
    }));
    return failures;
  },ids);
  console.log('Decoded recordings:',ids.length);
  expect(silent).toEqual([]);
});
