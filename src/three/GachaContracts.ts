import type { CapsuleDrop } from '../game/gacha';
import type { Robot } from '../game/parts';

export type GachaPhase = 'coin' | 'ready' | 'turning' | 'dispense' | 'unopened' | 'opening' | 'reveal' | 'equipping' | 'equipped';
export type GachaFrame = {
  phase: GachaPhase;
  /** Forward-only angle in radians, 0 through one turn. */
  rotation: number;
  /** Immutable, already awarded. The scene must never draw or grant a drop. */
  drop: CapsuleDrop;
  index: number;
  /** Current drop plus unopened drops. */
  remaining: number;
  total: number;
  reduced: boolean;
  /** Already on this pilot: show a passive polish, never dispatch equip. */
  polish?: boolean;
};
export type GachaMode = 'loading'|'3d'|'fallback';
export type GachaHandle = { x:number; y:number; r:number };
export type GachaStageProps = {
  frame:GachaFrame; robot:Robot; stars:number; fittedStars?:number;
  weaponLevel?:number; fittedWeaponLevel?:number;
  onMode:(mode:GachaMode)=>void;
  /** x and y normalized to the surface; radius is in CSS pixels. */
  onHandle:(handle:GachaHandle)=>void;
};
