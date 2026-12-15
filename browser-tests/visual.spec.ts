import { test, expect } from '@playwright/test';
import { newSave } from '../src/game/save';
import { saveKey } from './pilot-fixture';
import { partCatalog } from '../src/game/parts';
import { cards } from '../src/game/routes';

test('collection, all equipment, rival, complement and teens fit', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  const save = {
    ...newSave(), voice: false, distance: 40, collected: cards.map((_,i)=>i),
    owned: partCatalog.map(part=>part.key),
  };
  await page.addInitScript(({key,save}) => localStorage.setItem(key,JSON.stringify(save)), {key:saveKey, save});
  await page.goto(process.env.KAISER_URL ?? '/');
  const click = (selector:string, i=0) => page.locator(selector).nth(i).evaluate(el => (el.querySelector('input') ?? el as HTMLElement).click());
  const inspect = async (selector:string) => {
    const elements = page.locator(selector);
    await expect(elements.first()).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(/[一-龯]/);
    const issues = await elements.evaluateAll(nodes => nodes.flatMap(el => {
      const b = el.getBoundingClientRect();
      const scrollable = el.closest('.book-grid,.part-grid,.letter-grid');
      if (b.width<44 || b.height<44 || el.scrollWidth>el.clientWidth+2 || el.scrollHeight>el.clientHeight+2 ||
          b.x < -1 || b.right>innerWidth+1 || (!scrollable && (b.top < -1 || b.bottom>innerHeight+1))) {
        return [[el.textContent,b.x,b.y,b.width,b.height,el.scrollWidth,el.scrollHeight]];
      }
      return [];
    }));
    expect.soft(issues,selector).toEqual([]);
  };
  await click('.launch');
  await click('.menu-grid .tap',5);
  await inspect('.book-card');
  await click('.book-card',5);
  await expect(page.locator('.zukan-3d')).toHaveAttribute('data-emblem','◆');
  await inspect('.zukan button');
  await click('.zukan-close');
  await click('.back');
  await click('.menu-grid .tap',4);
  for (let i=0;i<6;i++) {
    await click('.category-grid .tap',i);
    await inspect('.part-grid .tap');
  }
  await click('.back');
  await click('.menu-grid .tap',1);
  await click('.menu-grid .tap',3);
  await inspect('.letter-grid .tap');
  await click('.back');
  await click('.back');
  await click('.map-link');
  await inspect('.route-tabs .tap');
  await click('.rival');
  await inspect('.mission-complement .choice,.replay');
  const answer = 10 - await page.locator('.ten-panel .filled').count();
  await expect(page.locator('.choice').first()).toBeEnabled();
  await click(`.choice[aria-label="${answer}"],.choice:has(input[aria-label="${answer}"])`);
  await expect(page.locator('.mission-teens')).toBeVisible();
  await inspect('.mission-teens .choice,.replay');
  expect(errors).toEqual([]);
});
