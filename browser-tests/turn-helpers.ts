import {expect, type Locator} from '@playwright/test';
import type {TurntableQuestion} from '../src/learning/spatialTurntable';

/** Real, visible operations. The display deliberately supplies no
 * pre-graded answer index, success glow or hidden solved orientation. */
export async function lineUpTrain(mission:Locator,q:TurntableQuestion,mirror=false) {
  const dial=mission.locator('[data-rotor-dial]');
  await expect(dial).toBeVisible();
  const firstIsMirror=!!(Number.parseInt(q.id.split(':').at(-1)!,36)&1);
  const bay=Number(await dial.getAttribute('data-rotor-bay'));
  if(q.level>=3 && (firstIsMirror!==!!bay)!==mirror) await mission.locator('[data-rotor-swap]').tap();
  const current=Number(await dial.getAttribute('data-rotor-angle'));
  const clicks=(4+q.quarters-current/90)%4;
  for(let i=0;i<clicks;i++) await dial.tap();
  await expect(dial).toHaveAttribute('data-rotor-angle',String(q.quarters*90));
  const fit=mission.locator('[data-rotor-fit]');
  await expect(fit).toBeEnabled();
  return fit;
}

export async function placeShape(mission:Locator) {
  const dial=mission.locator('[data-turntable-dial]');
  const icon=dial.locator('svg g');
  if((await icon.getAttribute('transform'))?.includes('scale(-1 1)'))
    await mission.locator('[data-turntable-swap]').tap();
  const transform=await mission.locator('[data-turntable-socket] svg g').first().getAttribute('transform');
  const target=Number(transform?.match(/rotate\((\d+)/)?.[1]);
  const current=Number(await mission.getAttribute('data-turntable-angle'));
  const step=Number(await mission.getAttribute('data-turntable-step'));
  expect([45,90]).toContain(step);
  expect([90,180,270]).toContain(target);
  for(let i=0;i<((target-current+360)%360)/step;i++) await dial.tap();
  await expect(mission).toHaveAttribute('data-turntable-angle',String(target));
  const fit=mission.locator('[data-turntable-fit]');
  await expect(fit).toBeEnabled();
  await fit.tap();
}
