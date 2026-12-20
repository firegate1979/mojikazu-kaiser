import { attacks } from '../anim/moves';

// Presentation in active milliseconds, shared by the hangar and patrol.
// A sequence of sparks is still ONE input and ONE damage transaction.
export type WeaponClass = 'sword' | 'lance' | 'drill' | 'cannon' | 'heavy';
type Action = {
  kind: WeaponClass;
  label: string;
  duration: number;
  hits: readonly number[];
  reach: number;
};
const actions: Record<typeof attacks[number]['sound'], Action> = {
  slash:  { kind:'sword',  label:'いあいぎり',     duration:460, hits:[120],             reach:1 },
  thrust: { kind:'lance',  label:'のびるランス',   duration:620, hits:[250],             reach:1.55 },
  drill:  { kind:'drill',  label:'れんぞくドリル', duration:760, hits:[160,310,460,610], reach:1.1 },
  heavy:  { kind:'heavy', label:'じゅうげき', duration:710, hits:[340], reach:1.3 },
  cannon: { kind:'cannon', label:'ためキャノン',   duration:920, hits:[600],             reach:1.9 },
};

export function weaponAction(index: number): Action {
  return actions[attacks[index]?.sound ?? 'slash'];
}
export const weaponClass = (index: number) => weaponAction(index).kind;

// Drive the caption, target and sparks off the same clock, not CSS animation
// events. With reduced motion, hold one complete, legible pose instead.
export function actionFrame(index: number, elapsed: number, reduced: boolean) {
  const a = weaponAction(index);
  const t = reduced ? a.hits[a.hits.length - 1] + 40 : Math.max(0,elapsed);
  const count = a.hits.filter(at => t >= at).length;
  return {
    ...a, count, time:t, windup: Math.min(1,t/a.hits[0]),
    flash: count ? Math.max(0,1 - (t-a.hits[count-1])/140) : 0,
    opacity: elapsed < 0 || elapsed >= a.duration ? 0 : reduced ? 1 : Math.min(1, (a.duration-t)/150),
  };
}
