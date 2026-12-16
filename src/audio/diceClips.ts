// These keys are deliberately separate from the full-length 「いち！」
// recordings used by number lessons and older boards. One word per beat.
export const diceClipTexts = ['いち。', 'に。', 'さん。', 'よん。', 'ご。', 'ろく。'] as const;

export const eventCalls: Readonly<Record<number, string>> = {
  3: 'ビューン！', 10: 'ラッキー！', 12: 'つるん！', 16: 'ぷくぷく！',
  23: 'くるくる！', 29: 'ゴーゴー！', 34: 'ぺこり！',
};

// Rounded-up, gapless decode lengths in ms. The player uses actual scheduled durations.
const lengths = [264, 263, 262, 264, 259, 263] as const;

export function diceClip(n: number): string {
  return Number.isInteger(n) ? diceClipTexts[n - 1] ?? '' : '';
}

export function diceClipMs(n: number): number {
  return Number.isInteger(n) ? lengths[n - 1] ?? 0 : 0;
}
