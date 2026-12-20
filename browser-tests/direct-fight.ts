import { expect, type Locator } from '@playwright/test';

export const stage = (fight: Locator) => fight.locator('.pilot-stage');

export async function tapStage(fight: Locator, height: 'high'|'mid'|'low' = 'mid') {
  const field=stage(fight);
  const box=await field.boundingBox();
  if(!box) throw Error('Battle stage is unavailable');
  const fraction={high:.03,mid:.5,low:.97}[height];
  await field.tap({position:{x:Math.round(box.width*.27),y:Math.round(box.height*fraction)}});
}

export async function fightUntil(fight: Locator, complete: () => Promise<boolean>,
  advance: (ms:number)=>Promise<unknown> = ms=>fight.page().waitForTimeout(ms),
  heights: ('high'|'mid'|'low')[] = ['mid'], useSpecial = false) {
  for(let turn=0;turn<44;turn++) {
    if(await complete()) return;
    const emblem=fight.locator('.pilot-special');
    if(useSpecial && await emblem.count()) await emblem.tap();
    else await tapStage(fight,heights[turn%heights.length]);
    await advance(310);
  }
  expect(await complete(),'fight completion').toBe(true);
}

export const winFight = (fight: Locator, advance?: (ms:number)=>Promise<unknown>) =>
  fightUntil(fight,async()=>await fight.getAttribute('data-v90-phase')==='won',advance,['mid'],true);

export const breakPlate = async (fight: Locator, height: 'high'|'mid'|'low' = 'mid', advance?: (ms:number)=>Promise<unknown>) => {
  const bits=await fight.getAttribute('data-part-break-bits');
  await fightUntil(fight,async()=>await fight.getAttribute('data-part-break-bits')!==bits,advance,[height]);
};
