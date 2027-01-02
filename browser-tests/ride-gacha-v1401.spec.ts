import { expect, test, type Page } from '@playwright/test';
import { startJourney, type Save } from '../src/game/save';
import { boot, claim, completeBoard, receipt } from './journey';
import { empty, home, screen, stored } from './tier1';

// v14.0.1: a ride ends in one battle and one capsule, also when the robot retreats.
test.beforeEach(({}, info) => {
  test.skip(!['chromium-390x844','chromium-1024x768'].includes(info.project.name), 'One phone and one tablet on D3D11');
  test.setTimeout(180000);
});
const finished = (more:Partial<Save> = {}) => completeBoard(startJourney({...empty('ao'),...more},'ao',()=>.37));
async function battle(page:Page, save:Save) {
  expect(save.sugoroku!.board.solved).toBeGreaterThanOrEqual(10);
  const errors=await boot(page,save,false);
  await home(page).locator('.patrol').tap();
  return {errors, pilot:await claim(screen(page,'sugoroku'))};
}

test('ordinary station: no boss rules after the wanted campaign, and an untouched battle still opens the gacha',async ({page})=>{
  const clear=(bossId:1|2|3)=>({bossId,hp:0 as const,defeated:true as const,scans:0,reflected:true,breached:true});
  const {errors,pilot}=await battle(page,finished({wanted:{...clear(3),mode:'normal',completed:[clear(1),clear(2)]}}));
  await expect(pilot).toHaveAttribute('data-limit','60');
  await expect(pilot).toHaveAttribute('data-v90-phase','escaped',{timeout:90000});
  await receipt(page);
  expect((await stored(page))?.autoGachaV100?.count).toBe(1);
  expect(errors).toEqual([]);
});

for (const used of [0,2]) test('retreat reaches the gacha without a tap, tickets used '+used,async ({page})=>{
  const {errors,pilot}=await battle(page,finished({giantEnergy:{charge:0,bonus:0,used}}));
  await expect(pilot).toHaveAttribute('data-v90-phase','lost',{timeout:90000});
  await expect(pilot.locator('[data-v90-exit]')).toContainText('🎁');
  await expect(pilot.locator('.strengthen')).toHaveCount(0);
  await receipt(page);
  const save=await stored(page);
  expect(save?.autoGachaV100?.count).toBe(1);
  expect(save?.distance).toBe(1);
  expect(errors).toEqual([]);
});

test('カイザーマン after a retreat leads to the same single gacha',async ({page})=>{
  const {errors,pilot}=await battle(page,finished());
  await expect(pilot).toHaveAttribute('data-v90-phase','lost',{timeout:90000});
  await pilot.locator('.giant-awaken').tap();
  const giant=screen(page,'giant');
  await expect(giant.locator('canvas.giant-3d')).toHaveAttribute('data-phase','fight',{timeout:20000});
  await giant.getByRole('button',{name:'もどる'}).tap();
  await giant.getByRole('button',{name:'おわる？'}).tap();
  await receipt(page);
  expect((await stored(page))?.autoGachaV100?.count).toBe(1);
  expect(errors).toEqual([]);
});
