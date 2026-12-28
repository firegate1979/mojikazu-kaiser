import {expect,test,type Locator,type Page} from '@playwright/test';
import {newPilotSave,pilotSaveKey,activePilotKey} from '../src/game/pilotProfiles';
import {heldOutTask} from '../src/cog/heldOut';
import type {KaiserProbeKey} from '../src/cog/protocol';

test.use({serviceWorkers:'block',timezoneId:'Asia/Tokyo'});
const date=(value:string)=>new Date('2028-04-15T'+value+'+09:00');
const pilotKey=pilotSaveKey('ao');
async function press(locator:Locator) {
  await locator.evaluate(el=>(el as HTMLElement).click());
}
async function boot(page:Page,at:string,experienced=true) {
  const time=date(at);
  const slots={ao:{...newPilotSave('ao'),sound:false,plays:experienced?1:0},riku:{...newPilotSave('riku'),sound:false,plays:1}};
  await page.addInitScript(({active,slots,keys})=>{
    if(localStorage.getItem(active))return;
    localStorage.setItem(active,'ao');
    localStorage.setItem(keys.ao,JSON.stringify(slots.ao));
    localStorage.setItem(keys.riku,JSON.stringify(slots.riku));
  },{active:activePilotKey,slots,keys:{ao:pilotKey,riku:pilotSaveKey('riku')}});
  await page.clock.install({time});
  await page.clock.pauseAt(new Date(+time+100));
  await page.goto('/');
  await expect(page.locator('.launch')).toBeVisible();
  await press(page.locator('.launch'));
  await expect(page.locator('.home-screen')).toBeVisible();
}
test('JST invitation and same-day skip are independent for the two pilots',async({page})=>{
  await boot(page,'19:29:00');
  const invite=page.locator('.energy-invite');
  await expect(invite).toBeVisible();
  await press(invite.getByRole('button',{name:'あとで'}));
  await expect(invite).toHaveCount(0);
  await expect(page.locator('.patrol')).toBeVisible();
  await press(page.getByRole('button',{name:'りく',exact:true}));
  await expect(invite).toBeVisible();
  await press(page.getByRole('button',{name:'あお',exact:true}));
  await expect(invite).toHaveCount(0);
  await page.reload();
  await press(page.locator('.launch'));
  await expect(invite).toHaveCount(0);
});
test('does not interrupt a brand new pilot or invite after 19:30 JST',async({page})=>{
  await boot(page,'19:30:00',false);
  await expect(page.locator('.energy-invite')).toHaveCount(0);
  await press(page.getByRole('button',{name:'りく',exact:true}));
  await expect(page.locator('.energy-invite')).toHaveCount(0);
  await page.clock.setSystemTime(date('09:00:00'));
  await press(page.getByRole('button',{name:'あお',exact:true}));
  await expect(page.locator('.energy-invite')).toHaveCount(0);
});
test('finishes a private check with spans 4–5, a guaranteed ticket, and untouched ZPD',async({page})=>{
  test.setTimeout(90000);
  await boot(page,'10:00:00');
  const getSave=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),pilotKey);
  const before=await getSave();
  await press(page.locator('.energy-invite .energy-primary'));
  const mission=page.locator('.energy-check');
  await expect(mission).toHaveAttribute('data-energy-check','motor');
  for(let i=0;i<5;i++){
    await page.clock.runFor(i===0?700:450);
    const core=mission.getByRole('button',{name:'ひかる コア'});
    await expect(core).toBeVisible();
    await core.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true});
  }
  await page.clock.runFor(400);
  for(const key of ['mem2','mem3','mem4','mem5'] as const){
    const task=heldOutTask('A',key);
    if(task.kind!=='memory')throw Error('memory fixture');
    await page.clock.runFor(task.sequence.length*610+430);
    for(const i of task.sequence)await press(mission.locator('[data-energy-pad="'+i+'"]'));
    await page.clock.runFor(530);
  }
  async function choice(key:KaiserProbeKey,correct:boolean){
    const task=heldOutTask('A',key);
    if(task.kind!=='choice')throw Error('choice fixture');
    await page.clock.runFor(920);
    await expect(mission.getByRole('heading',{name:task.prompt})).toBeVisible();
    await press(mission.locator('[data-energy-choice="'+(correct?task.answer:(task.answer+1)%task.choices.length)+'"]'));
    await page.clock.runFor(530);
  }
  await choice('rule1',true);
  await choice('rule2',false);
  await choice('space1',true);
  await choice('space2',false);
  await choice('number1',false);
  await choice('visual1',false);
  await expect(mission.getByText('🎟️ へんしんチケット ＋1まい！')).toBeVisible();
  await expect(mission.getByText(/正答率|スコア|年齢相当|偏差|テスト|検査/)).toHaveCount(0);
  const after=await getSave();
  expect(after.giantEnergy.bonus).toBe((before.giantEnergy?.bonus??0)+10);
  for(const field of ['learningEngineV1','parentAnalyticsV1','plays','totalTests','brainStats'])
    expect(after[field]).toEqual(before[field]);
  expect(after.energyCheckV1).toEqual({day:'2028-04-15',cycle:1});
  const queued=await page.evaluate(()=>JSON.parse(localStorage.getItem('kaiser-cog-report-v1:ao')!));
  expect(queued.probeQueue).toHaveLength(1);
  expect(queued.probeQueue[0].items.map((item:{id:string})=>item.id)).toEqual(expect.arrayContaining(['A.mem4','A.mem5']));
  await press(mission.getByRole('button',{name:'きちに もどる'}));
  await expect(page.locator('.energy-invite')).toHaveCount(0);
});
