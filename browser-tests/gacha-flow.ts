import { expect, type Locator, type Page } from '@playwright/test';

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
