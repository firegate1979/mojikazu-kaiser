import { expect, type Page } from '@playwright/test';
import { newPilotSave, pilotSaveKey, type PilotId } from '../src/game/pilotProfiles';
import { makeSugorokuRun } from '../src/game/save';
import { newBoard } from '../src/game/sugoroku';

export const legacyLabels = ['まち', 'うみ', 'かざん', 'ゆきやま', 'うちゅう'] as const;

export function legacyScene(id: PilotId, theme: number) {
  const save = { ...newPilotSave(id), journeyV1: undefined, sound: false, reducedFx: true };
  return { ...save, sugoroku: { ...makeSugorokuRun(save, () => .3, undefined, 2), board: newBoard(1), theme } };
}

// The tab switch disappeared in v9.4. Restore a different old patrol in the
// inactive slot and switch using the real pilot picker. Never remount the page
// or replace an active board: all five scenes still share one live GL context.
export async function resumeLegacy(page: Page, id: PilotId, theme: number) {
  await page.locator('.topbar .back').press('Enter');
  const target = page.locator('[data-screen=home] [data-pilot-choice="' + id + '"]');
  await expect(target).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)),
    { key: pilotSaveKey(id), save: legacyScene(id, theme) });
  await target.tap();
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-screen=home] .patrol').press('Enter');
  const board = page.locator('[data-screen=sugoroku]');
  await expect(board).toHaveAttribute('data-version', '1');
  await expect(board).toHaveAttribute('data-theme', String(theme));
  await expect(board.locator('.sg-tabs')).toHaveCount(0);
  await expect(board.getByLabel(legacyLabels[theme], { exact: true })).toHaveCount(0);
}
