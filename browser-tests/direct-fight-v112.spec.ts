import { showHangarActions } from './controls';
import { expect, test, type Locator } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { empty, home, prepare, screen, stored } from './tier1';
import { voiceManifest } from '../src/audio/voiceManifest';
import type { Save } from '../src/game/save';

const evidence = process.env.MK_V112_SCREENSHOTS;

async function fits(locator: Locator) {
  await expect(locator).toBeInViewport({ratio:.98});
  expect(await locator.evaluate(node => {
    const doc = document.documentElement;
    const rect = node.getBoundingClientRect();
    return [
      Math.max(0,doc.scrollWidth-innerWidth,node.scrollWidth-node.clientWidth,rect.right-innerWidth,-rect.left),
      Math.max(0,doc.scrollHeight-innerHeight,node.scrollHeight-node.clientHeight,rect.bottom-innerHeight,-rect.top),
    ];
  })).toEqual([0,0]);
}

async function screenshot(locator: Locator, filename: string) {
  if (!evidence || !test.info().project.name.startsWith('chromium-390')) return;
  await mkdir(evidence,{recursive:true});
  await locator.page().screenshot({path:join(evidence,filename)});
}

test('rainbow and star are ready at launch, then a single super pauses battle through contact',async ({page,browserName})=>{
  const save = {...empty('ao'),reducedFx:false};
  const reward: Save['sugorokuReward'] = {
    v:1,phase:'pilot',qualityTier:2,drops:[],theme:1,atDistance:1,tripDistance:1,fullMovie:false,
    ownedBefore:[],card:null,capsuleIndex:0,wantedBossId:1,boost:{charge:2,weakBonus:true},rideStar:true,
    journeyRide:{v:1,routeVersion:1,eventVersion:1,mode:'frontier',worldId:'ocean',owner:'ao',serial:1},
  };
  const errors = await prepare(page,{...save,distance:1,plays:1,sugorokuReward:reward,
    journeyV1:{...save.journeyV1!,routeVersion:1,daySeals:['ocean'],serial:1,lastSettledSerial:1,
      pendingGate:{owner:'ao',serial:1,from:'ocean',to:'dino',kind:'next'}},
  },false);
  await home(page).locator('.patrol').tap();
  const battle = screen(page,'pilot');
  const canvas = battle.locator('canvas.pilot-3d');
  await expect(canvas).toHaveAttribute('data-weapon-style','saber');
  if (browserName === 'chromium') {
    const renderer = await canvas.evaluate((element:HTMLCanvasElement)=>{
      const gl = element.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      return debug && gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    });
    expect(renderer).toMatch(/Radeon.*780M.*Direct3D11/i);
    console.log(renderer);
  }
  await fits(battle);
  await expect(battle).toHaveAttribute('data-charge','5');
  await expect(battle).toHaveAttribute('data-energy-stars','true');
  await expect(battle).toHaveAttribute('data-energy-tempo','1.12');
  const emblem = battle.getByLabel('ひっさつわざ');
  await expect(emblem).toBeInViewport();
  if (browserName === 'chromium') {
    const rect = await battle.locator('.pilot-stage').boundingBox();
    if (!rect) throw Error('Missing stage');
    const cdp = await page.context().newCDPSession(page);
    const x = rect.x+rect.width*.30, y = rect.y+rect.height*.64;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1},{x:x+44,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else await emblem.tap();
  await expect(battle).toHaveAttribute('data-super-phase','cutin');
  await expect(canvas).toHaveAttribute('data-super-camera','orbit');
  await expect(battle.getByRole('status')).toHaveText('カイザー・クロスこうせん！');
  const time = await battle.getAttribute('data-battle-elapsed');
  await page.waitForTimeout(590);
  await screenshot(battle,'mojikazu-v112-super-finisher-cutin.png');
  await expect(battle).toHaveAttribute('data-super-phase','impact');
  await expect(battle).toHaveAttribute('data-battle-elapsed',time!);
  await expect(battle).toHaveAttribute('data-part-break-bits','4');
  await expect(battle).toHaveAttribute('data-super-count','1');
  await expect(battle).not.toHaveAttribute('data-super-phase','impact');
  await expect.poll(async()=>Number(await battle.getAttribute('data-battle-elapsed'))).toBeGreaterThan(Number(time));
  expect((await stored(page))?.sugorokuReward?.rideStar).toBeUndefined();
  expect(errors).toEqual([]);
});

test('hangar preview switches to both heavy weapons and uses direct strikes and hold',async ({page})=>{
  const errors = await prepare(page,{...empty('ao'),reducedFx:false},false);
  await home(page).locator('.menu-grid .tap',{hasText:'ロボ'}).tap();
  const before = await stored(page);
  await showHangarActions(page);
  await screen(page,'hangar').locator('[data-dummy-open]').tap();
  const dialog = screen(page,'target-dummy');
  const practice = dialog.locator('[data-practice=true]');
  const selector = dialog.getByRole('combobox');
  await selector.selectOption('12');
  await expect(practice.locator('canvas')).toHaveAttribute('data-weapon-index','12');
  await selector.selectOption('13');
  await expect(practice.locator('canvas')).toHaveAttribute('data-weapon-index','13');
  await fits(dialog);
  const rect = await practice.locator('.pilot-stage').boundingBox();
  if (!rect) throw Error('Missing practice stage');
  const x = rect.x+rect.width*.23, y = rect.y+rect.height*.72;
  await page.mouse.click(x,y);
  await expect(practice).toHaveAttribute('data-impact','1');
  await expect(practice.locator('canvas')).toHaveAttribute('data-contact-fx','shockwave');
  await screenshot(dialog,'mojikazu-v112-hangar-testslash.png');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await expect(practice).toHaveAttribute('data-action','charge');
  await page.mouse.up();
  await expect(practice).toHaveAttribute('data-technique','shot');
  await dialog.locator('[data-dummy-close]').tap();
  await expect(dialog).toHaveCount(0);
  expect(await stored(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('every shipped voice decodes and contains audible samples', async ({page},info)=>{
  test.skip(info.project.name !== 'chromium-390x844');
  test.setTimeout(180000);
  await page.goto(process.env.MK_URL || '/', {waitUntil:'domcontentloaded'});
  const ids = [...new Set(Object.values(voiceManifest))];
  const failures = await page.evaluate(async clips=>{
    const audio = new OfflineAudioContext(1,24000,24000);
    const invalid: string[] = [];
    for (let i=0;i<clips.length;i+=8) {
      await Promise.all(clips.slice(i,i+8).map(async clip=>{
        try {
          const response = await fetch(new URL('voices/'+clip+'.mp3',document.baseURI));
          if (!response.ok) throw Error(String(response.status));
          const decoded = await audio.decodeAudioData(await response.arrayBuffer());
          if (!decoded.getChannelData(0).some(value=>Math.abs(value)>.008)) throw Error('silent');
        } catch (error) {
          invalid.push(clip+': '+error);
        }
      }));
    }
    return invalid;
  },ids);
  expect(failures).toEqual([]);
  console.log(`${ids.length} recorded clips decoded with audible samples`);
});
