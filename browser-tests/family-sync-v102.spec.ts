import { test, expect } from '@playwright/test';
import { createPublicKey, verify, type KeyObject } from 'node:crypto';
import { join } from 'node:path';
import { isSnapshot, type Snapshot } from '../src/familyProjection';
import { recordParentAnalyticsCompletion } from '../src/game/parentAnalyticsV1';
import { empty, enter, home, parent, prepare, screen, stored, toHome } from './tier1';

// Build and run with VITE_FAMILY_SYNC_ORIGIN=https://family.test.
// No live service, user credentials or production family records are used.
test.use({serviceWorkers:'block',timezoneId:'Asia/Tokyo'});
test('parent → settings → pair → signed snapshot → resume → reset → unlink',async({page},info)=>{
  const origin='https://family.test';
  test.skip(process.env.VITE_FAMILY_SYNC_ORIGIN!==origin || !['chromium-390x844','webkit-844x390'].includes(info.project.name),
    'Use the synthetic build and one rotating viewport per browser engine.');
  test.setTimeout(120000);
  let pub:KeyObject|undefined, approved=false, revision=0, resetEpoch=0;
  const calls:string[]=[], bodies:string[]=[], bad:string[]=[];
  await page.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if (url.hostname==='127.0.0.1' || url.hostname==='localhost' || url.protocol==='blob:' || url.protocol==='data:')
      return route.continue();
    if (url.origin!==origin) {bad.push('other origin');return route.abort();}
    const headers={'Access-Control-Allow-Origin':req.headers().origin??'http://127.0.0.1:4173',
      'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type,x-sync-timestamp,x-sync-signature,x-sync-nonce'};
    if (req.method()==='OPTIONS') return route.fulfill({headers,status:204});
    const raw=req.postData()!, body=JSON.parse(raw), path=url.pathname;
    calls.push(path);
    if (req.method()!=='POST' || req.headers().referer || body.slot!=='ao' || req.headers().cookie)
      bad.push('routing');
    const reply=(json:unknown)=>route.fulfill({headers,json});
    if (path.endsWith('/start')) {
      if (Object.keys(body).sort().join()!=='publicKey,slot' || body.publicKey.d) bad.push('private start');
      pub=createPublicKey({key:body.publicKey,format:'jwk'});
      return reply({deviceId:'A'.repeat(24),code:'ABCD2345',expiresAt:Date.now()+300000});
    }
    const h=req.headers(), signed=['POST',path,h['x-sync-timestamp'],h['x-sync-nonce'],raw].join('\n');
    if (!pub || !verify('sha256',Buffer.from(signed),{key:pub,dsaEncoding:'ieee-p1363'},
        Buffer.from(h['x-sync-signature'],'base64url'))) bad.push('signature');
    if (path.endsWith('/status')) return reply({state:approved?'active':'pending',pairEpoch:approved?1:0,resetEpoch,revision});
    if (path.endsWith('/revoke')) return reply({ok:true});
    if (path.endsWith('/snapshots')) {
      if (!approved || !isSnapshot(body.snapshot) || body.pairEpoch!==1 || body.revision<=revision) bad.push('body');
      revision=body.revision;resetEpoch=body.resetEpoch;bodies.push(raw);
      return reply({accepted:true,revision,receivedAt:Date.now()});
    }
    bad.push('path');return route.abort();
  });
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
  const ao=recordParentAnalyticsCompletion({...empty('ao'),name:'ひみつ',parentPilotLabel:'秘密の別名'},'ao',today,'board');
  const errors=await prepare(page,ao,true,empty('riku'));
  const settings=await parent(page);
  const card=page.locator('[data-family-slot=ao]');
  await expect(card).toHaveAttribute('data-family-state','unlinked');
  await settings.locator('[data-progress-preset=first]').tap();
  await page.waitForTimeout(550);
  expect(calls).toEqual([]);
  if (info.project.name.startsWith('chromium') && process.platform==='win32') {
    const renderer=await page.evaluate(()=>{
      const gl=document.createElement('canvas').getContext('webgl');
      const debug=gl?.getExtension('WEBGL_debug_renderer_info');
      return debug && gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL) as string;
    });
    console.log('Chromium WebGL renderer:',renderer);
    expect(renderer).toMatch(/Direct3D11|D3D11/i);
    expect(renderer).not.toMatch(/SwiftShader|Microsoft Basic|WARP/i);
  }
  await page.context().setOffline(true);
  await toHome(page);
  await home(page).locator('.menu-grid .tap',{hasText:'かず'}).tap();
  await expect(screen(page,'numbers')).toBeVisible();
  expect(calls).toEqual([]);
  await toHome(page);
  await page.context().setOffline(false);
  await parent(page);
  await card.locator('[data-family-start]').tap();
  await expect(card.locator('[data-family-code]')).toHaveText('ABCD2345');
  await expect(card.locator('svg')).toBeVisible();
  expect(calls).toEqual(['/sync/v1/pair/start']);
  for (const [width,height] of [[375,667],[844,390],[1024,768],[390,844]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  if (process.env.MK_SHOTS && info.project.name==='chromium-390x844') {
    await card.screenshot({path:join(process.env.MK_SHOTS,'v102-parent-sync-pairing.png'),scale:'css'});
  }
  await settings.locator('[data-pilot-choice=riku]').tap();
  await expect(page.locator('[data-family-slot=riku]')).toHaveAttribute('data-family-state','unlinked');
  await expect(page.locator('[data-family-code]')).toHaveCount(0);
  expect(bodies).toHaveLength(0);
  // Approve after the original settings card is gone. No additional
  // question, save, or button on the child device may be required.
  approved=true;
  await expect.poll(()=>bodies.length,{timeout:12000}).toBe(1);
  await expect(page.locator('[data-family-slot=riku]')).toHaveAttribute('data-family-state','unlinked');
  await settings.locator('[data-pilot-choice=ao]').tap();
  await expect(card.locator('[data-family-receipt]')).toContainText('最終同期');
  expect(JSON.parse(bodies[0]).snapshot.boardToday).toBe(1);
  expect(JSON.parse(bodies[0]).snapshot.cumulative).toMatchObject({engine:[],history:[]});
  expect(bodies[0]).not.toMatch(/ひみつ|秘密の別名|parentPilotLabel|learningEngineV1|parentAnalyticsV1/);
  const key=await page.evaluate(()=>new Promise(resolve=>{
    const db=indexedDB.open('mojikazu-family-v1');
    db.onsuccess=()=>{
      const get=db.result.transaction('devices').objectStore('devices').get('ao');
      get.onsuccess=()=>{const k=get.result.key;resolve([k.type,k.extractable,k.algorithm.name]);db.result.close();};
    };
  }));
  expect(key).toEqual(['private',false,'ECDSA']);
  await page.reload({waitUntil:'domcontentloaded'});
  await enter(page);
  const panel=await parent(page);
  await expect(card).toHaveAttribute('data-family-state','active');
  await card.locator('[data-family-sync]').tap();
  await expect.poll(()=>revision).toBe(2);
  // Play one real exercise offline. No fixture editor or submit hook:
  // count the cars actually displayed, then press the matching number.
  await toHome(page);
  await home(page).locator('.menu-grid .tap',{hasText:'かず'}).tap();
  await screen(page,'numbers').locator('.tap',{hasText:'れんけつ・しゃこ'}).tap();
  const task=screen(page,'cognitive');
  await expect(task.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready');
  const total=await task.locator('.compose-scene .compose-car').count();
  expect(total).toBeGreaterThan(0);
  await page.context().setOffline(true);
  await expect.poll(()=>page.evaluate(()=>navigator.onLine)).toBe(false);
  await task.locator('[data-compose-value="'+total+'"] .tap').tap();
  await expect(task).toHaveAttribute('data-mode','answered');
  await expect.poll(()=>page.evaluate(()=>new Promise(resolve=>{
    const db=indexedDB.open('mojikazu-family-v1');
    db.onsuccess=()=>{
      const get=db.result.transaction('devices').objectStore('devices').get('ao');
      get.onsuccess=()=>{resolve(get.result.outbox?.revision);db.result.close();};
    };
  }))).toBe(3);
  expect(revision).toBe(2);
  await page.context().setOffline(false);
  await expect.poll(()=>revision).toBe(3);
  const actual:Snapshot=JSON.parse(bodies.at(-1)!).snapshot;
  expect(actual.views.find(v=>v.period===7 && v.lane==='fixed')?.totals.i).toBe(1);
  await page.locator('.topbar .back').tap();
  await toHome(page);
  await parent(page);
  await panel.locator('[data-parent-reset-open]').tap();
  await panel.locator('[data-parent-reset-for=ao] input[type=checkbox]').check();
  await panel.locator('[data-parent-reset-confirm]').tap();
  await expect.poll(()=>resetEpoch).toBe(1);
  expect(JSON.parse(bodies.at(-1)!).snapshot.boardToday).toBeNull();
  expect((await stored(page,'riku'))?.familyResetV102).toBeUndefined();
  if (!await card.isVisible()) {
    await panel.locator('[data-pilot-choice=ao]').tap();
    await panel.locator('[data-parent-tab=settings]').tap();
  }
  await card.locator('[data-family-unlink]').tap();
  await card.locator('[data-family-unlink-confirm]').tap();
  await expect(card).toHaveAttribute('data-family-state','unlinked');
  expect(calls.at(-1)).toBe('/sync/v1/pair/revoke');
  expect(errors).toEqual([]);expect(bad).toEqual([]);
});
