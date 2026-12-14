import { parseScore } from '../score';
import { arrCapsule } from '../arrangements';
export const capsule = parseScore({
  id: 'capsule',
  name: 'ドキドキ！メカカプセル・ラボ',
  bpm: 136,
  loopStart: 0,
  secs: [
    ['A', 8],
    ['B', 8],
  ],
  chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C', 'F', 'F C'],
  mel: `A5:2 C6:2 A5:2 F5:2 G5:2 A5:2 C6:4 | G5:2 E5:2 C5:2 E5:2 G5:4 .:4 | F5:2 A5:2 D6:2 A5:2 C6:2 A5:2 F5:4 | D5:2 F5:2 Bb5:4 A5:2 G5:2 F5:4 |
         A5:2 C6:2 A5:2 F5:2 G5:2 A5:2 F6:4 | E6:2 D6:2 C6:2 G5:2 E5:4 G5:4 | F5:2 Bb5:2 D6:4 C6:2 Bb5:2 A5:4 | G5:8 .:4 C6:4 |
         D6:4 C6:2 A5:2 F5:4 A5:4 | Bb5:4 A5:2 F5:2 D5:4 F5:4 | C6:4 A5:2 C6:2 F6:4 E6:2 C6:2 | D6:4 C6:2 G5:2 E5:8 |
         D6:4 F6:4 D6:2 Bb5:2 F5:4 | E6:4 G6:4 E6:2 C6:2 G5:4 | F6:12 .:4 | .:8 C6:2 A5:2 G5:2 E5:2`,
  lines: [
    { part: 'lead', inst: 'pluck', oct: -12, v: 0.85 },
    { part: 'deco', inst: 'bell', oct: 0, v: 0.3, need: 3 },
  ],
  arr: arrCapsule,
});
