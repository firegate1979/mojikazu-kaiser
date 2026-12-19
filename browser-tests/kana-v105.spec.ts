import {expect, test, type Locator, type Page} from '@playwright/test';
import {join} from 'node:path';
import {kanaDictionary, kanaMoraVoice, kanaVoices} from '../src/learning/kanaDictionary';
import {vocabulary} from '../src/learning/curriculum';
import {voiceIds} from '../src/audio/voice';
import {makeSugorokuRun} from '../src/game/save';
import {boardFoundationId} from '../src/game/foundationSlots';
import {newFoundation} from '../src/learning/foundation';
import type {KanaPlan} from '../src/learning/kanaFoundation';
import {empty, launchBoard, prepare, seek, stored, tap} from './tier1';

async function fixture(page:Page,plan:KanaPlan,voice=true) {
  const save={...empty('ao'),sound:voice,voice,reducedFx:false};
  const run=seek({...makeSugorokuRun(save,()=>0),seed:4073},'switch');
  const foundation=newFoundation('ao');
  foundation.lessons.board={id:boardFoundationId(run),source:'switch',plan};
  const errors=await prepare(page,{...save,foundationV1:foundation,sugoroku:run},false);
  const panel=(await launchBoard(page)).locator('[data-kana-stage]');
  await expect(panel).toHaveAttribute('data-kana-stage',plan.stage);
  return {panel,run,errors};
}

async function bounds(page:Page,panel:Locator) {
  await expect(panel).toBeInViewport({ratio:.99});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const {width,height}=page.viewportSize()!;
  for(const control of await panel.locator('.tap').all()) {
    const box=(await control.boundingBox())!;
    expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(47.8);
    expect(box.x>=0 && box.y>=0 && box.x+box.width<=width+.1 && box.y+box.height<=height+.1).toBe(true);
  }
}

async function shot(page:Page,name:string) {
  if (process.env.MK_SHOTS && test.info().project.name==='chromium-390x844')
    await page.screenshot({path:join(process.env.MK_SHOTS,'mojikazu-v105-'+name+'.png'),animations:'disabled'});
}

test('K0 lights each mora then overlays its letter on the picture',async ({page})=>{
  const {panel, errors}=await fixture(page,{kind:'kana',stage:'K0',letter:'り',choices:[],level:0});
  const renderer=await page.evaluate(()=>{
    const gl=document.createElement('canvas').getContext('webgl2');
    const info=gl?.getExtension('WEBGL_debug_renderer_info');
    return info&&gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) as string;
  });
  if(process.platform==='win32'&&test.info().project.name.startsWith('chromium')) {
    expect(renderer).toMatch(/D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|WARP|Basic Render Driver/i);
    test.info().annotations.push({type:'GPU',description:renderer});
  }
  await bounds(page,panel);
  const lamps=panel.locator('[data-mora-lamp]');
  await expect(lamps).toHaveText(['り','ん','ご']);
  await tap(panel.locator('.kana-picture'));
  for(let i=0;i<3;i++)await expect(lamps.nth(i)).toHaveAttribute('data-lit','true');
  await expect(panel.locator('[data-kana-reveal]')).toHaveText('り');
  await bounds(page,panel);
  await shot(page,'kana-mora-k0');
  await tap(panel.getByText('つぎへ'));
  await expect.poll(async()=> (await stored(page))?.foundationV1?.lastKana?.result).toBe('kana-explored');
  expect(errors).toEqual([]);
});

test('K1 listens before committing and repairs the very same board with a picture and matching voice',async ({page})=>{
  const clip=voiceIds(kanaDictionary.ほ.voice.tile)![1];
  const heard=page.waitForResponse(response=>response.url().endsWith('/'+clip+'.mp3') && response.ok());
  const {panel,run,errors}=await fixture(page,{kind:'kana',stage:'K1',letter:'り',choices:['ほ','り'],level:1});
  const wrong=panel.locator('[data-kana-choice="ほ"]'), right=panel.locator('[data-kana-choice="り"]');
  await bounds(page,panel);
  await tap(wrong);
  await heard;
  await expect(wrong).toHaveAttribute('aria-pressed','true');
  await expect(panel.getByRole('status')).toHaveText('もういちど おすと きまるよ');
  expect((await stored(page))?.sugoroku?.board.solved).toBe(run.board.solved);
  expect((await stored(page))?.foundationV1?.lastKana).toBeUndefined();
  await tap(wrong);
  await expect(right).toHaveAttribute('data-kana-guide','true');
  await expect(panel.getByRole('status')).toContainText('ほしの「ほ」だね');
  await expect(panel.getByRole('status')).toContainText('「り」は こっち');
  await expect(panel).toHaveAttribute('data-kana-letter','り');
  await bounds(page,panel);
  await expect(right).toBeEnabled({timeout:12000});
  await shot(page,'kana-sound-tile-k1');
  await tap(right);
  await tap(right);
  await expect.poll(async()=> (await stored(page))?.foundationV1?.lastKana?.result).toBe('kana-supported');
  expect(errors).toEqual([]);
});

test('K2 compares only the relevant strokes before K3',async ({page})=>{
  const {panel,errors}=await fixture(page,{kind:'kana',stage:'K2',letter:'ぬ',choices:[],level:7,comparison:true},false);
  await bounds(page,panel);
  const highlights=panel.locator('[data-kana-highlight]');
  await expect(highlights).toHaveCount(2);
  await expect(highlights.nth(0)).toHaveAttribute('aria-label','ぬ');
  await expect(highlights.nth(1)).toHaveAttribute('aria-label','め');
  for(const glyph of await highlights.all()) {
    expect(await glyph.evaluate(canvas=>{
      const pixels=(canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0,0,200,200).data;
      let gold=0, gray=0;
      for(let i=0;i<pixels.length;i+=4) {
        if(pixels[i]>245&&pixels[i+2]<130&&pixels[i+3]>200)gold++;
        if(pixels[i]>200&&pixels[i+2]>245&&pixels[i+3]>200)gray++;
      }
      return gold>0&&gray>0;
    })).toBe(true);
  }
  await tap(panel.getByText('つぎへ'));
  await expect.poll(async()=> (await stored(page))?.foundationV1?.lastKana?.result).toBe('kana-compared');
  expect(errors).toEqual([]);
});

test('every kana clip decodes with audible samples',async ({page})=>{
  test.skip(test.info().project.name!=='chromium-390x844','Decode the shared pack once.');
  await page.goto('/');
  const lines=[...kanaVoices(),...vocabulary.flatMap(([word])=>[...word].map(kanaMoraVoice))];
  const ids=[...new Set(lines.flatMap(line=>voiceIds(line)!))];
  test.info().annotations.push({type:'Recorded clips',description:String(ids.length)});
  const failures=await page.evaluate(async clips=>{
    const context=new AudioContext();
    const failures:string[]=[];
    for(let i=0;i<clips.length;i+=8) await Promise.all(clips.slice(i,i+8).map(async id=>{
      try {
        const audio=await fetch(new URL('voices/'+id+'.mp3',location.href));
        if(!audio.ok) throw Error(String(audio.status));
        const decoded=await context.decodeAudioData(await audio.arrayBuffer());
        if(!decoded.getChannelData(0).some(sample=>Math.abs(sample)>=.008)) failures.push(id+': silence');
      } catch(error) {failures.push(id+': '+String(error));}
    }));
    await context.close();
    return failures;
  },ids);
  expect(failures).toEqual([]);
});
