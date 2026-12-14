import { expect, type Locator, type Page } from '@playwright/test';

const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);

// Every control of a screen fits the viewport: no clipping, overlap, scrolling or short tap targets.
export async function verifyLayout(page: Page, name: string, allowScroll = false) {
  await expect(page.locator('svg.robot,svg.robot-svg,[data-joint]')).toHaveCount(0);
  const view = screen(page, name);
  await expect(view).toBeVisible();
  const defects = await view.evaluate((section, allowScroll) => {
    const main = section.closest('main')!;
    const mainBox = main.getBoundingClientRect();
    const landscape = matchMedia('(orientation: landscape)').matches;
    const shortLandscape = landscape && innerHeight <= 500;
    const problems: string[] = [];
    if (main.scrollWidth > main.clientWidth + 1) problems.push('horizontal scrolling');
    if (!allowScroll && main.scrollHeight > main.clientHeight + 1) {
      problems.push(`unexpected vertical scrolling: ${main.scrollHeight} > ${main.clientHeight}`);
    }
    const hud = section.closest('.battle-mission')?.querySelector<HTMLElement>('.battle-hud');
    const controls = Array.from(section.querySelectorAll<HTMLElement>('.tap, .trace-pad canvas, h1, .stamps, .mission-feedback, .rewards, .belt, .number-display, .letter-display, .word-display, .set-progress, .daily-card, .dock-preview, .brain-stage'))
      .filter(control => control.getClientRects().length);
    if (hud) controls.push(hud);
    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      const scroller = control.closest('.part-grid');
      if (rect.left < mainBox.left - 1 || rect.right > mainBox.right + 1) {
        problems.push(`outside viewport: ${control.textContent}`);
      }
      if (!allowScroll && !scroller && (rect.top < mainBox.top - 1 || rect.bottom > mainBox.bottom + 1)) {
        problems.push(`vertically outside viewport: ${control.textContent}`);
      }
      if (control.scrollWidth > control.clientWidth + 2 || control.scrollHeight > control.clientHeight + 2) {
        problems.push(`clipped content: ${control.textContent}`);
      }
      if (control.classList.contains('tap') && rect.height < 47) problems.push('short tap target');
      if (control instanceof HTMLCanvasElement && (rect.width < (shortLandscape ? 225 : 240) ||
        Math.abs(rect.width - rect.height) > .1)) problems.push(`small or distorted trace pad: ${rect.width} × ${rect.height}`);
    }
    if (landscape) {
      const columns = [
        ['.title-head', '.launch'], ['.home-hero', '.home-actions'], ['.question-bar', '.choices'],
        ['.trace-pad', '.question-bar'], ['.finish-stage', '.finish-actions'], ['.hangar-preview', '.hangar-controls'],
      ];
      for (const [target, action] of columns) {
        const left = section.querySelector(target)?.getBoundingClientRect();
        const right = section.querySelector(action)?.getBoundingClientRect();
        if (left && right && left.right > right.left) problems.push(`columns overlap: ${target} / ${action}`);
      }
    }
    for (let i = 0; i < controls.length; i++) {
      const a = controls[i].getBoundingClientRect();
      for (const other of controls.slice(i + 1)) {
        if (controls[i].contains(other) || other.contains(controls[i])) continue;
        if (other.closest('.part-grid') !== controls[i].closest('.part-grid')) continue;
        const b = other.getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) problems.push('overlapping controls');
      }
    }
    return problems;
  }, allowScroll);
  expect(defects, name).toEqual([]);
}

export const brainKinds = ['shape', 'pattern', 'compare', 'order', 'odd', 'memory'];
export const isBrainKind = (kind: string | null) => !!kind && brainKinds.includes(kind);

// Answers the ひらめき question in `mission` correctly: the marked choice, or for ⚡ メモリー
// the lit panels in their flash order once the panels can be tapped.
export async function solveBrain(mission: Locator) {
  if (await mission.getAttribute('data-screen') === 'memory') {
    await expect(mission).toHaveAttribute('data-phase', 'input', { timeout: 15000 });
    const panels = mission.locator('.memory-panel:has([data-correct])');
    const order = await panels.evaluateAll(els => els.map(el => Number(el.querySelector('[data-order]')!.getAttribute('data-order'))));
    for (const n of [...order].sort((a, b) => a - b)) {
      await mission.locator(`.memory-panel:has([data-order="${n}"])`).evaluate(el => (el.querySelector('input') ?? (el as HTMLElement)).click());
    }
    return;
  }
  const choice = mission.locator('.choice:has([data-correct])');
  await expect(choice).toBeEnabled({ timeout: 8000 });
  await choice.evaluate(el => (el.querySelector('input') ?? (el as HTMLElement)).click());
}
