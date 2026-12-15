import { describe, expect, it } from 'vitest';
import { answerEnergy } from './fullCharge';
import type { Question } from './curriculum';

describe('イッパツ・フルチャージ', () => {
  it.each([['count', 1, 2500], ['pods', 4, 2500], ['count', 5, 3500], ['pods', 10, 3500], ['read', 'し', 3000]])(
    '%s（%s）は熟考でも同じ初回ボーナス、リトライには付けない', (kind, value, ms) => {
      const question = { kind, value } as Question;
      expect(answerEnergy(question, true, ms)).toBe(4);
      expect(answerEnergy(question, true, ms + 60000)).toBe(4);
      expect(answerEnergy(question, false, 0)).toBe(1);
    },
  );

  it('0個の正解は通常のイッパツになる', () => {
    expect(answerEnergy({ kind: 'count', value: 0 } as Question, true, 100)).toBe(2);
  });

  it('なぞりは経過時間を問わず、書き直し0回でフルチャージする', () => {
    const question = { kind: 'trace', value: 'し' } as Question;
    expect(answerEnergy(question, true, 60000)).toBe(4);
    expect(answerEnergy(question, true, 0, 1)).toBe(2);
  });

  it.each(['word', 'load'])('%s はミスなしの完走でフルチャージする', kind => {
    const question = { kind } as Question;
    expect(answerEnergy(question, true, 60000)).toBe(4);
    expect(answerEnergy(question, false, 20)).toBe(1);
  });
});
