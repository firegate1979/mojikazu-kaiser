import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, test, type Page, type Route } from '@playwright/test';
import { projectFamily } from '../src/family/project';
import { recordParentAnalyticsCompletion, recordParentAnalyticsObservation } from '../src/game/parentAnalyticsV1';
import { newPilotSave, pilotSaveKey } from '../src/game/pilotProfiles';
import { api, game, origin, parents, today, withViewer } from './woff-lab';

// Real browser, actual Worker router and in-memory SQLite schema. Only the
// WOFF SDK and its identity provider are synthetic. Never contact live hosts.
test.use({serviceWorkers:'block', timezoneId:'Asia/Tokyo'});
test.beforeEach(({}, info) => {
  test.skip(!['chromium-390x844','webkit-844x390'].includes(info.project.name));
});
function grades(slot:'ao'|'riku') {
  const day = today();
  let save = recordParentAnalyticsCompletion(newPilotSave(slot), slot, day, 'mission');
  for (let i = 0; i < 5; i++) {
    save = recordParentAnalyticsObservation(save, slot, {
      day, kind:'count', source:'mission', mode:'count', lane:'auto', level:2, guide:0,
      session:'private-session', fact:'private-sample-'+i, outcome:'independent',
    });
  }
  return save;
}

test('WOFF preserves OAuth init across a second load, authorizes both parents and rejects a third',async({page},info)=>{
  await withViewer(page,async({db,requests,open})=>{
    for(const slot of ['ao','riku'] as const) {
      db.raw.prepare('INSERT INTO pair_devices (id, slot, public_key) VALUES (?, ?, ?)').run(slot,slot,'{}');
      db.raw.prepare('UPDATE family_slots SET device_id=?, pair_epoch=1, snapshot=?, received_at=? WHERE slot=?')
        .run(slot,JSON.stringify(projectFamily(grades(slot),slot,today())),Date.now(),slot);
    }
    for(const user of ['first','second','third']) {
      const exchange=page.waitForResponse(r=>r.url()===origin+api+'session');
      await open(user==='first'?'/parent/?woff.state=start':'/parent/',user,user==='second'?'both':'access');
      expect((await exchange).status()).toBe(user==='third'?403:200);
      if(user==='first'){
        expect(await page.evaluate(()=>Reflect.get(window,'initSawCallback'))).toBe(true);
        expect(page.url()).toBe(origin+'/parent');
        expect(requests.slice(0,3)).toEqual(['/parent/','/parent',api+'session']);
      }
      if(user==='third'){
        await expect(page.locator('#status')).toContainText('E_ALLOWLIST');
        await expect(page.locator('#app')).toBeEmpty();
        expect(requests).not.toContain(api+'dashboard');
      }else{
        await expect(page.locator('[data-twin]')).toHaveCount(2);
        await page.getByRole('button',{name:user==='first'?'あお':'りく',exact:true}).click();
        await expect(page.locator('[data-radar] [data-domain]')).toHaveCount(8);
        await expect(page.locator('[data-heatmap] [data-level]')).toHaveCount(112);
        await expect(page.locator('[data-timeline="14"] [data-day]')).toHaveCount(14);
        await page.getByRole('button',{name:'7日間',exact:true}).click();
        await expect(page.locator('[data-timeline="7"] [data-day]')).toHaveCount(7);
      }
      if(process.env.MK_SHOTS&&info.project.name==='chromium-390x844'&&user!=='first'){
        const name=user==='third'?'403-guard':'live-dashboard';
        await page.screenshot({path:join(process.env.MK_SHOTS,'v102-woff-'+name+'.png'),fullPage:true,scale:'css'});
      }
      if(user==='second'){
        // Revalidate before showing data on return; a server-side expiry
        // must wipe both the charts and the in-memory selection.
        await page.evaluate(()=>{
          Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('[data-radar]')).toBeHidden();
        db.raw.prepare('UPDATE auth_state SET expires_at=?').run(0);
        await page.evaluate(()=>{
          Reflect.deleteProperty(document,'hidden');
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('#status')).toContainText('E_SESSION');
        await expect(page.locator('#app')).toBeEmpty();
      }
    }
  });
});

test('WOFF web: missing tokens stop locally; ID alone requires server verification and the parent allowlist',async({page})=>{
  await withViewer(page,async({requests,open})=>{
    await open('/parent/','first','none');
    await expect(page.locator('#status')).toContainText('E_TOKEN');
    expect(requests).toEqual(['/parent/']);
    await open('/parent/','third','web-id');
    await expect(page.locator('#status')).toContainText('E_ALLOWLIST');
    await expect(page.locator('#app')).toBeEmpty();
    expect(requests).toEqual(['/parent/',api+'session']);
    await open('/parent/','second','web-id');
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    expect(requests).toEqual(['/parent/',api+'session',api+'dashboard']);
    await page.locator('[data-pair=ao]').click();
    await expect(page.locator('#code')).toBeVisible();
    await expect(page.getByRole('button',{name:'QRコードを読み取る'})).toHaveCount(0);
  });
});

test('WOFF web signs in once, exchanges the callback and accepts an opaque bearer',async({page})=>{
  await withViewer(page,async({requests,open})=>{
    await open('/parent/','first','web-oauth');
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    expect(requests).toEqual(['/parent/','/parent',api+'session',api+'dashboard']);
    expect(page.url()).toBe(origin+'/parent');
  });
});

test('unpaired onboarding → approval → existing PWA grades arrive without a new game or a refresh',async({page,browser})=>{
  await withViewer(page,async({open,db,routeWorker,requests})=>{
    await open('/parent/');
    await expect(page.locator('[data-onboarding] li')).toHaveCount(3);
    await expect(page.locator('[data-pair=ao]')).toBeVisible();
    await expect(page.locator('[data-radar]')).toHaveCount(0);
    // Separate origin, storage and P-256 device key. Exercise the real foreground
    // sync engine without any calls to confirm(), sync() or a game save callback.
    const child=await browser.newPage({timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
    try {
      await child.route('**/*',route=>route.request().url()===game+'/'
        ?route.fulfill({contentType:'text/html',body:'<!doctype html><title>Game</title>'})
        :routeWorker(route));
      await child.goto(game+'/');
      await child.evaluate(([key,raw])=>localStorage.setItem(key,raw),[pilotSaveKey('ao'),JSON.stringify(grades('ao'))]);
      const entry=fileURLToPath(new URL('../src/family/sync.ts',import.meta.url));
      const bundle=await build({entryPoints:[entry],bundle:true,format:'iife',globalName:'LocalPwa',
        define:{'import.meta.env':'{}'},write:false});
      await child.addScriptTag({content:bundle.outputFiles[0].text});
      const status=await child.evaluate(async host=>{
        const sync=new (Reflect.get(window,'LocalPwa').FamilySync)(host);
        sync.listen();
        await sync.start('ao');
        return sync.status('ao');
      },origin);
      expect(status.state).toBe('pending');
      expect(requests).not.toContain('/sync/v1/snapshots');
      await page.locator('[data-pair=ao]').click();
      await page.locator('#code').fill(status.code);
      await page.getByRole('button',{name:'連携内容を確認'}).click();
      await page.getByRole('button',{name:'確認して承認する'}).click();
      await expect(page.locator('[data-cumulative]')).toContainText('自力初回 5問',{timeout:15000});
      await expect(page.locator('[data-radar] [data-domain]')).toHaveCount(8);
      await expect(page.locator('[data-onboarding]')).toHaveCount(0);
      expect(db.raw.prepare('SELECT slot,revision FROM family_slots ORDER BY slot').all())
        .toEqual([{slot:'ao',revision:1},{slot:'riku',revision:0}]);
      expect(requests.filter(path=>path===api+'pair/approve')).toHaveLength(1);
      await page.getByRole('button',{name:'りく',exact:true}).click();
      await expect(page.locator('[data-onboarding]')).toBeVisible();
    }finally{await child.close();}
  });
});

test('expired session, malformed dashboard and unknown error code do not expose data',async({page})=>{
  await withViewer(page,async({open,requests})=>{
    await page.clock.install({time:Date.now()+3600000});
    await open('/parent/');
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    await page.clock.fastForward(301000);
    await expect(page.locator('#status')).toContainText('E_EXPIRED');
    await expect(page.locator('#app')).toBeEmpty();
    await page.route(origin+api+'dashboard',route=>route.fulfill({json:{ao:null,raw:'do-not-display'}}),{times:1});
    await open('/parent/');
    await expect(page.locator('#status')).toContainText('E_DASHBOARD');
    await expect(page.locator('[data-twin],[data-onboarding]')).toHaveCount(0);
    await page.getByRole('button',{name:'記録を再取得'}).click();
    await expect(page.locator('[data-onboarding]')).toBeVisible();
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await expect(page.locator('#app')).toBeEmpty();
    await expect(page.locator('#status')).toContainText('E_LEFT');
    await page.route(origin+api+'session',route=>route.fulfill({status:401,json:{code:'do-not-display'}}),{times:1});
    await open('/parent/');
    await expect(page.locator('#status')).toContainText('E_SESSION');
    await expect(page.locator('#status')).not.toContainText('do-not-display');
    expect(requests).not.toContain(api+'dashboard');
  });
});
