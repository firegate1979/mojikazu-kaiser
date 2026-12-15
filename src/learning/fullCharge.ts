import type { Question } from './curriculum';

export function answerEnergy(question: Question, first: boolean, _elapsedMs: number, rewrites = 0): 1 | 2 | 4 {
  // Do not grade thinking time. Keep the third argument for v8 callers.
  // Share awards the same train energy with or without guidance.
  if (question.kind==='share'||question.kind==='gridMap'||question.kind==='story') return 2;
  if (!first) return 1;
  switch (question.kind) {
    case 'count':
    case 'pods':
      return question.value >= 1 && question.value <= 10 ? 4 : 2;
    case 'compose':
    case 'mora':
    case 'bridge':
    case 'camera':
    case 'turntable':
    case 'cargo':
    case 'teens':
    case 'complement': return 2;
    case 'read':
      return 4;
    case 'trace':
      return rewrites === 0 ? 4 : 2;
    case 'memory':
      // `rewrites` counts 🔊 replays here: only a one-look clear is a full charge.
      return rewrites === 0 ? 4 : 2;
    case 'maze':
      // `rewrites` counts dead-end bumps and hints: イッパツ・ルート! (no bump or hint) is a full charge.
      return rewrites === 0 ? 4 : 2;
    case 'dots':
      // `rewrites` counts wrong dots: ⚡ イッパツ・レーザー (no guide, no slip) is a full charge.
      return rewrites === 0 && question.assist === 2 ? 4 : 2;
    case 'tangram':
      // `rewrites` counts 💡 hints: a clear without hints is a full charge.
      return rewrites === 0 ? 4 : 2;
    default:
      return 4;
  }
}
