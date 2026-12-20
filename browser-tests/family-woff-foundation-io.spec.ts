import {join} from 'node:path';
import {expect,test} from '@playwright/test';
import {newPilotSave} from '../src/game/pilotProfiles';
import {newFoundation} from '../src/learning/foundation';
import {game,today,withViewer} from './woff-lab';

test.use({serviceWorkers:'block',timezoneId:'Asia/Tokyo'});

test('車窓で いおのごっこ遊びと あおのきそモードを確認する', async ({page},info) => {
  await withViewer(page,async ({db,open,requests}) => {
    const day = today();
    const now = Date.now();
    const dom = {word:4,feed:2,peek:0,match:3,wash:2,bake:2,ride:3};
    const view = {version:2, asOf:day, opened:36, words:{w_dog:2,w_excavator:4,w_carrot:2},
      feed:{1:0,2:3,3:0,4:0},levels:{word:2,feed:2,peek:1,match:2,wash:2,bake:1,ride:2},kinds:dom,
      days:[{day,sessions:5,dom,words:3,asleep:false,visits:{plaza:4,forest:3,harbor:2,camp:1},minutes:18}]};
    db.raw.prepare("INSERT INTO slot_views(slot,snapshot,received_at) VALUES ('io',?,?)").run(JSON.stringify(view),now);
    const card = {v:2,day,events:16,dom,words:3,cats:{animal:1,work:1,produce:1},
      trips:{forest:2,harbor:0,camp:0},share:4,prizes:2,top:[50,65],minutes:18};
    db.raw.prepare("INSERT INTO activity_days(slot,day,reset_epoch,events,card,first_at,updated_at) VALUES ('io',?,0,?,?,?,?)")
      .run(day,card.events,JSON.stringify(card),now,now);
    const foundationV1 = {...newFoundation('ao'),stage:'B-number',total:5,
      kanaProgress:{letters:{あ:{level:7},お:{level:2},り:{level:1}},priority:[],recent:[],turn:0}};
    db.raw.prepare("INSERT INTO save_parts(slot,part,doc,etag,bytes,revision) VALUES ('ao','core',?,'e',0,1)")
      .run(JSON.stringify({...newPilotSave('ao'),foundationV1}));
    await open('/parent/');

    await page.getByRole('button',{name:'いお',exact:true}).click();
    await expect(page.getByText('きょうの あそび時間：約 18 ふん',{exact:true})).toBeVisible();
    await expect(page.getByText('🥐 パンを焼いて → 🚂 森のえきへ届けて → ぴったんこ・ことばタッチ・ごしごし・パンどうぞで遊びました',{exact:true})).toBeVisible();
    await expect(page.getByText('ほしぞらキャンプ 1かい',{exact:true})).toBeVisible();
    await expect(page.getByText('はたらくくるま').first()).toBeVisible();
    const dir = info.project.name === 'chromium-390x844' ? process.env.V106_SHOTS_DIR : undefined;
    if (dir) await page.screenshot({path:join(dir,'woff-v2-io-story-minutes.png'),fullPage:true});

    await page.getByRole('button',{name:'あお',exact:true}).click();
    await expect(page.getByRole('heading',{name:'きそサポート状況'})).toBeVisible();
    await expect(page.getByText('とくいな ひらがな：あ',{exact:true})).toBeVisible();
    await expect(page.getByText('れんしゅう中の ひらがな：お・り',{exact:true})).toBeVisible();
    const numbers = page.getByRole('group',{name:'かず の きそモード',exact:true});
    await numbers.getByRole('button',{name:'ON',exact:true}).click();
    await expect(page.getByText('配信待ち',{exact:true})).toBeVisible();
    expect(requests).toContain('/parent-api/v2/kaiser/foundation');
    await expect(numbers.getByRole('button',{name:'ON',exact:true})).toHaveAttribute('aria-pressed','true');
    if (dir) await page.screenshot({path:join(dir,'woff-v2-ao-foundation-control.png'),fullPage:true});
  },{v2:true,env:{IO_PWA_ORIGIN:game}});
});
