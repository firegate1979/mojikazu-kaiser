import { expect, test, type Locator } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { stage } from './direct-fight';
import { empty, home, prepare, screen } from './tier1';
import { voiceManifest } from '../src/audio/voiceManifest';

const evidence = process.env.MK_V111_SCREENSHOTS;
const hardware = process.env.MK_V111_RADEON === '1';

async function points(battle: Locator) {
  const rect = await stage(battle).boundingBox();
  if (!rect) throw Error('No battle stage');
  return (x: number,y: number) => ({x:rect.x+rect.width*x,y:rect.y+rect.height*y});
}

async function start(battle: Locator, weapon: number) {
  const page = battle.page();
  const seed = empty('ao');
  const errors = await prepare(page,{...seed,reducedFx:false,owned:[...seed.owned,'weapon:'+weapon],
    robot:{...seed.robot,weapon}},false);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  await page.locator('[data-wanted-notice]').getByLabel('こうてつアームに いく').tap();
  await expect(battle).toHaveAttribute('data-fight-style','hammer');
  const canvas = battle.locator('canvas[data-weapon-index]');
  await expect(canvas).toHaveAttribute('data-weapon-index',String(weapon));
  await expect(canvas).toHaveAttribute('data-weapon-visible','true');
  if (hardware) {
    const renderer = await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      return debug && gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    });
    expect(renderer).toMatch(/Radeon.*780M.*Direct3D11/i);
    console.log(renderer);
  }
  return {canvas,errors};
}

test.skip(({browserName}) => browserName !== 'chromium','Requires the Chromium WebGL2 renderer');

test('hammer contact has a ground shockwave; flick and hold upgrade on the stage',async ({page}) => {
  const battle = screen(page,'pilot');
  const {canvas,errors} = await start(battle,12);
  const at = await points(battle);
  const strike = at(.26,.68);
  await page.mouse.click(strike.x,strike.y);
  await expect(canvas).toHaveAttribute('data-contact-fx','shockwave');
  if (evidence) {
    await mkdir(evidence,{recursive:true});
    await page.screenshot({path:join(evidence,'mojikazu-v111-hammer-shockwave.png')});
  }
  const bottom = at(.5,.82);
  await page.mouse.move(bottom.x,bottom.y);
  await page.mouse.down();
  await page.mouse.move(bottom.x,bottom.y-70,{steps:4});
  await page.mouse.up();
  await expect(battle).toHaveAttribute('data-technique','rush');
  await expect(canvas).toHaveAttribute('data-action','ram');
  await expect(battle).not.toHaveAttribute('data-technique','rush');
  await page.mouse.move(strike.x,strike.y);
  await page.mouse.down();
  await expect(battle).toHaveAttribute('data-action','charge');
  await page.mouse.up();
  await expect(battle).toHaveAttribute('data-technique','shot');
  await expect(canvas).toHaveAttribute('data-action','beam');
  const clips = Object.entries(voiceManifest).filter(([text]) =>
    /カイザーハンマー|サンダーアックス|かわした|おしかち|ころんだ|^チャンス！$/.test(text)).map(([,id]) => id);
  expect(new Set(clips).size).toBeGreaterThanOrEqual(10);
  const peaks = await page.evaluate(async ids => {
    const audio = new OfflineAudioContext(1,24000,24000);
    return Promise.all([...new Set(ids)].map(async id => {
      const response = await fetch(new URL('voices/'+id+'.mp3',document.baseURI));
      if (!response.ok) throw Error('Missing speech clip '+id);
      const decoded = await audio.decodeAudioData(await response.arrayBuffer());
      return decoded.getChannelData(0).reduce((peak,sample)=>Math.max(peak,Math.abs(sample)),0);
    }));
  },clips);
  expect(Math.min(...peaks)).toBeGreaterThan(.008);
  expect(errors).toEqual([]);
});

test('battle axe dodges into a plate-breaking counter and wins a later clash',async ({page}) => {
  const battle = screen(page,'pilot');
  const {canvas,errors} = await start(battle,13);
  const at = await points(battle);
  const point = at(.23,.72);
  await expect(battle).toHaveAttribute('data-foe','tele',{timeout:10000});
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();
  await page.mouse.move(point.x,point.y+80,{steps:3});
  await page.mouse.up();
  await expect(battle).toHaveAttribute('data-counter-ready','true');
  await page.mouse.click(point.x,point.y);
  await expect(battle).toHaveAttribute('data-technique','counter');
  await expect(battle).toHaveAttribute('data-part-break-bits','4');
  await expect(battle).toHaveAttribute('data-foe','tele',{timeout:9000});
  await page.waitForTimeout(690);
  for (let i=0; i<9 && await battle.getAttribute('data-foe') !== 'down'; i++) {
    await page.mouse.click(point.x,point.y);
    await page.waitForTimeout(120);
    if (await battle.getAttribute('data-technique') === 'clashWin') break;
  }
  await expect(battle).toHaveAttribute('data-technique','clashWin');
  await expect(battle).toHaveAttribute('data-foe','down');
  await expect.poll(async () => Number(await battle.getAttribute('data-part-break-bits'))).toBeGreaterThan(4);
  await expect(canvas).toHaveAttribute('data-contact-fx','shockwave');
  if (evidence) {
    await mkdir(evidence,{recursive:true});
    await page.screenshot({path:join(evidence,'mojikazu-v111-clash-counter.png')});
  }
  expect(errors).toEqual([]);
});
