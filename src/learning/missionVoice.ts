import { lines } from '../audio/lines';
import type { Question } from './curriculum';
import { bridgeIntroVoice } from './spatial';

export const rotateInstruction='みほんと おなじに まわそう！';

/** Keep immutable question/deck fixtures intact. The current visible
 * interaction, including repeat and prefetch, gets its own recorded prompt. */
export function missionVoice(q:Question):string {
  if(q.kind==='bridge') return bridgeIntroVoice;
  if(q.kind==='turntable') return q.level>=3?'どっちの でんしゃ？ まわして あわせよう！':rotateInstruction;
  if(q.kind==='shape'&&q.task==='rotate')
    return q.voice.startsWith(lines.bossScan(''))?lines.bossScan(rotateInstruction):rotateInstruction;
  return q.voice;
}
