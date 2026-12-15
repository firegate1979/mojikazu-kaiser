// v6.6 お題バッジ: every question shows a pictogram and a few kana, so the task is clear
// at a glance even when the voice was missed. ひらめき generators carry their own badge;
// the かず / もじ questions get theirs here.
import type { Badge } from './brainTypes';
import { isBrain, type Question } from './curriculum';
import { isSpatial } from './spatial';

export function badgeOf(q: Question): Badge {
  if (isBrain(q) || isSpatial(q) || q.kind==='share' || q.kind==='gridMap'||q.kind==='story'||q.kind==='balance'||q.kind==='fold') return q.badge;
  switch (q.kind) {
    case 'compose': return { icon: '🚃', text: q.prompt };
    case 'mora': return { icon: '🔤', text: q.prompt };
    case 'count': return { icon: '✦', text: 'いくつ？' };
    case 'pods': return { icon: '🔢', text: '', n: q.value, tail: 'は どれ？' };
    case 'load': return { icon: '⚡', text: '×', n: q.value };
    case 'complement': return { icon: '🔟', text: 'あと いくつで 10？' };
    case 'teens': return { icon: '🧮', text: 'ぜんぶで いくつ？' };
    // With the picture and the letter shown, it is a matching task; without them, a listening one.
    case 'read': return q.support ? { icon: '🔎', text: 'おなじ もじ' } : { icon: '👂', text: 'きこえた もじ' };
    case 'word': return { icon: '🚄', text: q.value };
    case 'trace': return { icon: '✏️', text: q.value };
  }
}
/** The badge as plain text (for labels and tests). */
export const badgeText = (b: Badge) => [b.icon, b.text, b.n, b.tail].filter(part => part !== undefined && part !== '').join(' ');
