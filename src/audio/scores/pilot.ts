import { parseScore } from '../score';
import { arrPilot } from '../arrangements';
export const pilot = parseScore({
  id: 'pilot',
  name: 'たたかえ！ぼくらのモジカズ・カイザー',
  bpm: 146,
  loopStart: 2,
  secs: [
    ['Intro', 2],
    ['A', 8],
    ['B', 8],
    ['サビ', 8],
  ],
  chords: [
    'D',
    'A',
    'Bm',
    'G',
    'D',
    'A',
    'Bm',
    'G',
    'A',
    'A',
    'G',
    'A',
    'F#m',
    'Bm',
    'Em',
    'F#m',
    'G',
    'A',
    'D',
    'A',
    'Bm',
    'F#m',
    'G',
    'Em A',
    'D',
    'D',
  ],
  mel: `D5:2 D5:1 D5:1 D5:2 A4:2 D5:2 F#5:2 A5:4 | A5:8 .:8 |
         B4:2 B4:2 D5:2 F#5:2 E5:4 D5:4 | D5:2 B4:2 G4:2 B4:2 D5:8 | F#5:2 F#5:2 A5:2 F#5:2 E5:4 D5:4 | C#5:4 E5:4 A4:8 |
         B4:2 B4:2 D5:2 F#5:2 B5:4 A5:4 | G5:2 F#5:2 E5:2 D5:2 B4:8 | C#5:2 E5:2 A5:4 G5:2 F#5:2 E5:4 | E5:8 .:4 A4:2 C#5:2 |
         D5:4 D5:2 E5:2 G5:4 F#5:2 E5:2 | E5:4 E5:2 F#5:2 A5:4 G5:2 F#5:2 | F#5:4 F#5:2 G5:2 A5:4 C#6:4 | B5:8 A5:4 F#5:4 |
         G5:4 E5:2 G5:2 B5:4 A5:2 G5:2 | A5:4 F#5:2 A5:2 C#6:4 B5:2 A5:2 | B5:4 B5:2 B5:2 D6:4 C#6:2 B5:2 | C#6:4 E6:4 A5:2 B5:2 C#6:2 E6:2 |
         A5:4 F#5:2 A5:2 D6:6 C#6:2 | C#6:4 B5:2 A5:2 E5:6 .:2 | D6:4 C#6:2 B5:2 F#5:6 A5:2 | A5:4 F#5:2 E5:2 C#5:6 .:2 |
         B5:4 B5:2 A5:2 G5:4 B5:4 | E6:4 D6:4 C#6:4 E6:4 | D6:12 .:4 | .:8 F#5:2 E5:2 D5:2 C#5:2`,
  lines: [
    { part: 'brass', inst: 'brass', oct: 0, v: 0.9, bars: [0, 2] },
    { part: 'brass', inst: 'brass', oct: -12, v: 0.7, bars: [0, 2] },
    { part: 'lead', inst: 'lead', oct: 0, v: 0.8, bars: [2, 26] },
    { part: 'brass', inst: 'brass', oct: -12, v: 0.85, bars: [18, 26] },
  ],
  arr: arrPilot,
});
