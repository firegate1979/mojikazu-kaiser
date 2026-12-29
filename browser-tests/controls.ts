import type {Locator,Page} from '@playwright/test';

export async function enterGateDigits(gate:Locator,value:number|string) {
  for(const digit of String(value)) await gate.getByRole('button',{name:digit,exact:true}).tap();
}

export async function showHangarActions(page:Page) {
  if(!await page.locator('.hangar-actions-dialog').isVisible()) {
    await page.locator('[data-hangar-actions]').press('Enter');
  }
}
