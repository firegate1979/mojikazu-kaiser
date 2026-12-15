import type { Question } from './curriculum';

export function answerEnergy(question: Question, first: boolean, elapsedMs: number, rewrites = 0): 1 | 2 | 4 {
  // Share awards the same train energy with or without guidance.
  if (question.kind==='share'||question.kind==='gridMap'||question.kind==='story') return 2;
  if (!first) return 1;
  switch (question.kind) {
    case 'count':
    case 'pods':
      return question.value >= 1 && question.value <= 10 && elapsedMs <= (question.value < 5 ? 2500 : 3500) ? 4 : 2;
    case 'compose':
    case 'mora':
    case 'bridge':
    case 'camera':
    case 'turntable':
    case 'cargo':
    case 'teens':
    case 'complement': return 2;
    case 'read':
      return elapsedMs <= 3000 ? 4 : 2;
    case 'trace':
      return rewrites === 0 ? 4 : 2;
    case 'memory':
      // `rewrites` counts 🔊 replays here: only a one-look clear is a full charge.
      return rewrites === 0 ? 4 : 2;
    case 'maze':
      // `rewrites` counts dead-end bumps and tap help: イッパツ・ルート! (traced, no bump) is a full charge.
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
