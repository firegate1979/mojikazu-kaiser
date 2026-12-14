// Shared shapes of question data, kept apart so curriculum.ts and the
// ひらめき generators can import each other's types without a runtime cycle.
export type Base = { prompt: string; voice: string };
export type Lv = 1 | 2 | 3;
export type LevelMap = Record<string, number>;

/** A tiny picture beside the badge that shows which end of a comparison is wanted. */
export type BadgeBar = 'long' | 'short' | 'tall' | 'big' | 'small' | 'heavy';
/**
 * The question badge (v6.6): a pictogram and a few kana, so the question can be read at a
 * glance even when the voice was missed. Rendered as `icon text <strong>n</strong> tail`.
 */
export type Badge = { icon: string; text: string; n?: number; tail?: string; bar?: BadgeBar };
