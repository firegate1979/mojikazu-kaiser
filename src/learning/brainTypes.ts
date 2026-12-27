// Shared shapes of question data, kept apart so curriculum.ts and the
// ひらめき generators can import each other's types without a runtime cycle.
/** Older numbers and kana have no level field. Only a v9 redraw marks its pool. */
export type Base = { prompt: string; voice: string; adaptiveLevel?: Lv4 };
export type Lv = 1 | 2 | 3;
export type LevelMap = Record<string, number>;

/** A tiny picture beside the badge that shows which end of a comparison is wanted. */
export type BadgeBar = 'long' | 'short' | 'tall' | 'big' | 'small' | 'heavy';
/**
 * The question badge (v6.6): a pictogram and a few kana, so the question can be read at a
 * glance even when the voice was missed. Rendered as `icon text <strong>n</strong> tail`.
 */
export type Badge = { icon: string; text: string; n?: number; tail?: string; bar?: BadgeBar };

/** ⭐ てんつなぎ and 🧩 タングラム (v6.8–6.9) have a fourth level. */
export type Lv4 = 1 | 2 | 3 | 4;
/** What a ひらめき generator may read from the child's profile (known letters, per-figure progress). */
export type BrainContext = {
  /** Only when replaying a saved board with the pre-v9 generator policy. */
  legacy?: boolean;
  known?: readonly string[];
  numeralDots?: boolean;
  dotsProgress?: Readonly<Record<string, DotsRecord>>;
  tangramProgress?: Readonly<Record<string, TangramRecord>>;
};
/** ⭐ per figure: assist 0 (guide + arrow + pulse) → 1 (pulse only) → 2 (none, pulse after 3 s); rank 0..3. */
export type DotsRecord = { assist: 0 | 1 | 2; rank: 0 | 1 | 2 | 3; plays: number };
/** 🧩 per silhouette: stage 0 (new) → 1 (cleared with guide lines) → 2 (cleared as a black shadow) → 3 (and no 💡). */
export type TangramRecord = { stage: 0 | 1 | 2 | 3; plays: number };
