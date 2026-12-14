import { parseScore } from '../score';
import { arrBase } from '../arrangements';
export const base = parseScore({
  id: 'base',
  name: 'はっしん！カイザーベース',
  bpm: 124,
  loopStart: 0,
  secs: [
    ['A', 8],
    ['B', 8],
  ],
  chords: ['C', 'F', 'G', 'C', 'Am', 'F', 'D', 'G', 'F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C G'],
  mel: `G4:2 .:1 G4:1 C5:4 E5:3 D5:1 C5:4 | A4:2 .:1 A4:1 F5:6 E5:2 D5:2 C5:2 | B4:2 .:1 B4:1 D5:4 G5:4 F5:2 D5:2 | E5:8 .:4 G4:2 G4:2 |
         C5:2 .:1 C5:1 E5:4 A5:4 G5:2 E5:2 | F5:6 E5:2 D5:4 C5:4 | D5:2 .:1 D5:1 F#5:4 A5:4 F#5:2 D5:2 | G5:8 F5:2 E5:2 D5:4 |
         C5:2 .:2 A4:2 C5:2 F5:4 A5:4 | G5:3 F5:1 E5:2 D5:2 B4:4 D5:4 | E5:2 .:2 B4:2 E5:2 G5:4 B5:4 | A5:6 G5:2 E5:4 C5:4 |
         F5:4 A5:4 C6:4 A5:4 | G5:4 B5:4 D6:4 B5:2 G5:2 | C6:12 .:4 | .:8 G4:2 G4:2 B4:2 D5:2`,
  lines: [
    { part: 'brass', inst: 'brass', oct: 0, v: 0.85 },
    { part: 'deco', inst: 'bell', oct: 12, v: 0.3, bars: [8, 16] },
  ],
  arr: arrBase,
});
