import {expect, test, type Page} from '@playwright/test';
import {join} from 'node:path';
import {voiceManifest} from '../src/audio/voiceManifest';
import {dotFigures} from '../src/learning/dots';
import {newFoundation} from '../src/learning/foundation';
import {setProgressTheme} from '../src/game/progressSettings';
import {dotPoints} from './layout';
import {empty, home, prepare, screen, stored, tap} from './tier1';

const audioSave = () => ({...empty('ao'), sound:true, voice:true});
async function open(page: Page, level: 1 | 3) {
  const save = audioSave();
  const errors = await prepare(page,{...save,foundationV1:{...newFoundation('ao'),numerals:{digits:{6:{level}}}}},false);
  await tap(home(page).locator('.menu-grid .tap').filter({hasText:'かず'}));
  await tap(screen(page,'numbers').getByText('すうじ コール'));
  const panel = page.locator('[data-numeral-level="'+level+'"]');
  await expect(panel).toBeInViewport({ratio:0.99});
  return {panel, errors};
}

async function shot(page: Page, name: string) {
  if (process.env.MK_SHOTS) await page.screenshot({path:join(process.env.MK_SHOTS,'mojikazu-v122-'+name+'.png'),scale:'css'});
}

test('N1 hears the digit, keeps the rail on screen and accepts a second tap', async ({page}) => {
  const {panel,errors} = await open(page,1);
  if (process.platform==='win32' && !process.env.CI && page.context().browser()?.browserType().name()==='chromium') {
    const renderer = await page.evaluate(()=>{
      const gl = document.createElement('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext && gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
    });
    expect(renderer).toMatch(/D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|Basic Render Driver|WARP/i);
    test.info().annotations.push({type:'GPU',description:renderer});
  }
  const six = panel.locator('[data-numeral-choice="6"]');
  await expect(panel.locator('.numeral-rail span')).toHaveCount(10);
  await expect(panel.locator('.mini-five-frame i')).toHaveCount(0);
  await tap(six);
  await expect.poll(async()=> (await six.getAttribute('aria-pressed')) ?? (await six.getAttribute('data-selected'))).toBe('true');
  await shot(page,'n1-rail');
  await tap(six);
  await expect(panel.locator('[data-dot]')).toHaveCount(6);
  await expect.poll(async()=> (await stored(page))?.foundationV1?.numerals?.digits[6]?.level).toBe(2);
  expect(errors).toEqual([]);
});

test('N3 highlights the same cards during spoken correction', async ({page}) => {
  const {panel,errors} = await open(page,3);
  const nine = panel.locator('[data-numeral-choice="9"]');
  const six = panel.locator('[data-numeral-choice="6"]');
  const before = await six.boundingBox();
  await tap(nine);
  await expect(nine).toHaveAttribute('data-numeral-wrong','true');
  await expect(six).toHaveAttribute('data-numeral-guide','true');
  expect(await six.boundingBox()).toEqual(before);
  await expect(panel.locator('.numeral-rail span')).toHaveCount(10);
  await shot(page,'n3-repair');
  await tap(six);
  await expect.poll(async()=> (await stored(page))?.foundationV1?.lastNumeral?.result).toBe('numeral-supported');
  expect(errors).toEqual([]);
});

test('dots can trace the six labels from 5 through 10', async ({page}) => {
  const errors = await prepare(page,{...audioSave(),
    progressSettings:setProgressTheme(undefined,'dots',2),
    dotsProgress:Object.fromEntries(dotFigures.filter(f=>f.start!==5).map(f=>[f.id,{plays:50,rank:3,assist:2}])),
  },false);
  await tap(home(page).locator('.menu-grid .tap').filter({hasText:'ひらめき'}));
  await tap(screen(page,'brain').getByText('てんつなぎ'));
  const dots = screen(page,'dots');
  await expect(dots.locator('svg.dots-board')).toBeInViewport({ratio:0.99});
  await expect(dots.locator('.dot-label')).toHaveText(['5','6','7','8','9','10']);
  await shot(page,'dots-5-to-10');
  for (const point of await dotPoints(dots)) await page.touchscreen.tap(point.x,point.y);
  await expect(dots).toHaveAttribute('data-won','true');
  expect(errors).toEqual([]);
});

test('all manifest recordings decode and contain an audible signal', async ({page}) => {
  test.skip(test.info().project.name !== 'chromium-1024x768', 'Audio assets are shared by all layouts.');
  test.setTimeout(120000);
  await page.goto('/');
  const failures = await page.evaluate(async ids => {
    const context = new AudioContext();
    const failed: string[] = [];
    try {
      for (let i=0;i<ids.length;i+=12) await Promise.all(ids.slice(i,i+12).map(async id=>{
        try {
          const response = await fetch(new URL('voices/'+id+'.mp3',document.baseURI));
          if (!response.ok) throw Error(String(response.status));
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          if (!buffer.getChannelData(0).some(sample=>Math.abs(sample)>0.003)) failed.push(id);
        } catch { failed.push(id); }
      }));
    } finally { await context.close(); }
    return failed;
  },[...new Set(Object.values(voiceManifest))]);
  expect(failures).toEqual([]);
});
