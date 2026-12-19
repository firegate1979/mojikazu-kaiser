import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { projectFamily } from '../src/family/project';
import { recordParentAnalyticsCompletion, recordParentAnalyticsObservation } from '../src/game/parentAnalyticsV1';
import { newPilotSave } from '../src/game/pilotProfiles';
import { OPS } from '../workers/family-woff/src/kakemon-schema';
import { game, today, withViewer } from './woff-lab';

// 『まなびの車窓』 v2 with the four children: real Worker router + SQLite with
// migrations 0001–0003, synthetic WOFF SDK / identity provider, fixture data.
test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' });
const SHOTS = process.env.CLOUD_SHOTS_DIR;

function pilot(slot: 'ao' | 'riku', n: number) {
  const day = today();
  let save = recordParentAnalyticsCompletion(newPilotSave(slot), slot, day, 'board');
  const kinds = slot === 'ao' ? ['count', 'compose', 'teens'] as const : ['read', 'word', 'count'] as const;
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % 3];
    save = recordParentAnalyticsObservation(save, slot, {
      day, kind, source: 'board', mode: kind === 'read' ? 'visual' : kind, lane: 'auto', level: 2, guide: 0,
      session: 'fixture-session', fact: 'fixture-' + i, outcome: i % 5 === 4 ? 'supported' : 'independent',
    });
  }
  return save;
}
const kakeView = () => ({
  version: 1, asOf: today(), currentDan: 7,
  islands: Array.from({ length: 19 }, (_, i) => ({ dan: i + 1, unlocked: i < 8, cleared: i < 6 })),
  heatmap: Array.from({ length: 171 }, (_, i) => ({ dan: 1 + Math.floor(i / 9), factor: i % 9 + 1, level: i < 54 ? 2 : i < 63 ? 1 : 0, firstTry: i < 63 ? 4 : 0, observed: i < 63 ? 5 : 0 })),
  ops: OPS.map(op => ({ op, level: op === 'mul' ? 2 : 1, strengths: [], gaps: [] })),
  days: Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() + (i - 13) * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
    return i % 3 === 1 ? { day: d, independent: null, supported: null, observed: null } : { day: d, independent: 10 + i, supported: 3, observed: 13 + i };
  }),
});
const ioView = () => ({
  version: 1, asOf: today(), opened: 7,
  words: { w_dog: 6, w_cat: 4, w_car: 3, w_bus: 2, w_apple: 5, w_banana: 1, w_red: 2, w_happy: 1 },
  feed: { 1: 9, 2: 6, 3: 2, 4: 0 }, levels: { word: 2, feed: 2, peek: 1 }, kinds: { word: 12, feed: 8, peek: 5 },
  days: Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() + (i - 13) * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
    return { day: d, sessions: i % 4 === 0 ? 0 : 1 + (i % 2), word: i % 3, feed: i % 2, peek: i % 4 === 1 ? 1 : 0, words: (i % 5) + 1, asleep: i % 4 !== 0 };
  }),
});

test('WOFF v2: ふたり／あお／りく／かけモン／いお, today’s report preview, devices and logins', async ({ page }, info) => {
  test.skip(!['chromium-390x844', 'chromium-1024x768'].includes(info.project.name));
  await withViewer(page, async ({ db, open }) => {
    const now = Date.now(), day = today();
    const put = (slot: string, snapshot: unknown) => db.raw.prepare(
      "INSERT INTO slot_views(slot,reset_epoch,save_revision,snapshot,etag,received_at) VALUES (?,0,3,?,'e',?)").run(slot, JSON.stringify(snapshot), now);
    put('ao', projectFamily(pilot('ao', 14), 'ao', day));
    put('riku', projectFamily(pilot('riku', 9), 'riku', day));
    put('kake', kakeView());
    put('io', ioView());
    const card = (slot: string, c: object) => db.raw.prepare(
      "INSERT INTO activity_days(slot,day,device_id,reset_epoch,events,notified_events,card,first_at,updated_at) VALUES (?,?,'merged',0,?,0,?,?,?)")
      .run(slot, day, (c as { events: number }).events, JSON.stringify(c), now, now);
    card('kake', { v: 1, day, events: 36, ind: 32, ops: { mul: [30, 27], div: [6, 5] }, dan: 7, clears: [6],
      strong: [['mul', 7, 8], ['mul', 7, 6], ['mul', 7, 9], ['mul', 7, 4]], weak: [['mul', 8, 7, 2], ['div', 56, 8, 1]] });
    card('ao', { v: 1, day, events: 14, plays: 2, i: 10, t: 1, s: 2, u: 1, p: 0, strong: ['count', 'compose'], weak: ['teens'], marks: ['stable'] });
    card('riku', { v: 1, day, events: 9, plays: 1, i: 6, t: 1, s: 2, u: 0, p: 0, strong: ['read'], weak: [], marks: ['independent'] });
    card('io', { v: 1, day, events: 8, sessions: 2, word: 4, feed: 3, peek: 1, words: 6, cats: { animal: 4, food: 2 }, feedMax: 3, feedSmooth: 2, prizes: 2, found: 1, repeats: 2 });
    const dev = db.raw.prepare("INSERT INTO sync_devices(id,app,public_key,label,origin_v1,created_at,last_seen_at) VALUES (?,?,'{}',?,?,?,?)");
    dev.run('D'.repeat(23) + '1', 'kaiser', 'ipad', 'ao', now - 9e8, now - 6e5);
    dev.run('D'.repeat(23) + '2', 'kaiser', 'ipad', null, now - 4e8, now - 3e6);
    dev.run('D'.repeat(23) + '3', 'kake', 'ipad', 'kake', now - 9e8, now - 1e6);
    dev.run('D'.repeat(23) + '4', 'io', 'ipad', null, now - 2e8, now - 2e6);
    db.raw.prepare("INSERT INTO device_login(id,app,public_key,label,code_hash,hint,state,created_at,expires_at) VALUES (?,?,'{}','ipad','h1','',?,?,?)")
      .run('L'.repeat(24), 'io', 'pending', now - 6e4, now + 5e5);

    await open('/parent/');
    for (const name of ['ふたり', 'あお', 'りく', 'かけモン', 'いお']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    const report = page.locator('[data-report]');
    await expect(report).toContainText('お姉ちゃん');
    await expect(report).toContainText('いおくん');
    await expect(page.locator('[data-devices]')).toContainText('16');
    await expect(page.locator('[data-approve]').first()).toBeVisible();
    await page.getByRole('button', { name: 'いお', exact: true }).click();
    await expect(page.locator('[data-touch]').first()).toBeVisible();
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `woff-io-${info.project.name}.png`), fullPage: true });
    await page.getByRole('button', { name: 'ふたり', exact: true }).click();
    await expect(page.locator('[data-twin]')).toHaveCount(2);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `woff-both-${info.project.name}.png`), fullPage: true });
    await page.getByRole('button', { name: 'かけモン', exact: true }).click();
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `woff-kake-${info.project.name}.png`), fullPage: true });
  }, { v2: true, env: { KAKE_PWA_ORIGIN: game, IO_PWA_ORIGIN: game } });
});
