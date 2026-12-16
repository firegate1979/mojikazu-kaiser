import { expect, type Locator, type Page } from '@playwright/test';
import { newSave } from '../src/game/save';
import { grantPatrol, redeemVoucher, voucherDrop } from '../src/game/progressionV91';

/** A real v9 receipt, not an unspent voucher. The current child UI can
 * reveal it once without offering a workshop or rolling another item. */
export function legacyAudioGift() {
  const prior=grantPatrol(grantPatrol(grantPatrol(newSave(),0),0),0);
  const choice={kind:'part' as const,key:'weapon:2',serial:1};
  const drop=voucherDrop(prior,choice);
  if (!drop) throw Error('Expected a v9 earned item');
  return {...redeemVoucher(prior,choice),voucherRevealV91:{serial:1,drop}};
}

/** Exercise the same, phase-visible controls a child gets; no injected game actions. */
export async function openGacha(page: Page, press: (locator:Locator) => Promise<void> = async button=>{await button.click();}) {
  const panel=page.locator('.capsule-screen');
  await expect(panel).toBeVisible({timeout:25000});
  for(let i=0;i<3;i++){
    await expect(panel).toHaveAttribute('data-phase',/^(ready|unopened|reveal|equipping|equipped)$/,{timeout:20000});
    const phase=await panel.getAttribute('data-phase');
    if(phase!=='ready' && phase!=='unopened') break;
    await press(panel.locator('.capsule-knock'));
  }
  await expect(panel).toHaveAttribute('data-open','true',{timeout:20000});
}
