import { mechLevel, progression, type QualityTier } from './progressionV91';
import type { Save } from './save';

/** A projection of a paid patrol only. No mutation and no reward call on
 * animation completion. An old, unspent voucher doesn't fill a new row. */
export function rewardVisual(save:Save, tier:QualityTier, stampBonus=false) {
  const {xp,stamps,patrols,vouchers}=progression(save);
  const issued=patrols>=2 && stamps===0 && vouchers>0 && !save.voucherRevealV91
    && save.sugorokuReward?.receipt!=='used';
  const accelerated=issued && stampBonus;
  const count=issued?3:stamps;
  return {
    tier, issued, accelerated, count,
    held:Math.max(0,count-(accelerated?2:1)),
    levelUp:mechLevel(xp)>mechLevel(xp-4),
  };
}
export type RewardVisual = ReturnType<typeof rewardVisual>;

// Seconds on a foreground presentation clock, never the game clock.
export const rewardCues = { chest:.76, weapon:1.25, stamp:1.78, extra:2.12, party:2.32, finish:3.5 } as const;
// The flight and the matching socket share their individual arrival times.
export const orbArrival=(index:number)=>index?rewardCues.weapon+(index-1)*.155:rewardCues.chest;
export function punchAt(visual:RewardVisual, seconds:number) {
  const added=Number(seconds>=rewardCues.stamp)+Number(visual.accelerated && seconds>=rewardCues.extra);
  return Math.min(visual.count,visual.held+added);
}
