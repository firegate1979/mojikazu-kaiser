import { parseScore } from '../score';
import { arrBoss } from '../arrangements';
export const boss = parseScore({
  id: 'boss',
  name: 'げきとつ！きょだいボスのテーマ',
  bpm: 154,
  loopStart: 2,
  secs: [
    ['Intro', 2],
    ['A', 8],
    ['サビ', 8],
  ],
  chords: [
    'Cm',
    'G',
    'Cm',
    'Ab',
    'Bb',
    'Cm',
    'Cm',
    'Ab',
    'Fm',
    'G',
    'Eb',
    'Bb',
    'Cm',
    'Ab',
    'Fm',
    'Bb',
    'Ab Bb',
    'G',
  ],
  mel: `C5:2 C5:2 .:2 C5:2 Eb5:2 .:2 D5:2 .:2 | B4:4 D5:4 G5:8 |
         C5:2 .:1 C5:1 G4:2 C5:2 Eb5:4 D5:2 C5:2 | Ab4:2 .:1 Ab4:1 Eb4:2 Ab4:2 C5:4 Bb4:2 Ab4:2 | Bb4:2 .:1 Bb4:1 F4:2 Bb4:2 D5:4 C5:2 Bb4:2 | C5:4 G5:4 Eb5:4 C5:4 |
         G5:2 .:1 G5:1 Eb5:2 G5:2 C6:4 Bb5:2 G5:2 | Ab5:2 .:1 Ab5:1 Eb5:2 Ab5:2 C6:4 Bb5:2 Ab5:2 | F5:4 Ab5:4 C6:4 Ab5:4 | G5:4 B5:4 D6:8 |
         Bb5:4 G5:2 Bb5:2 Eb6:6 D6:2 | D6:4 C6:2 Bb5:2 F5:6 .:2 | Eb6:4 D6:2 C6:2 G5:6 Bb5:2 | C6:4 Bb5:2 Ab5:2 Eb5:4 Ab5:4 |
         F5:2 Ab5:2 C6:4 F6:4 Eb6:2 C6:2 | D6:4 Bb5:4 F5:4 Bb5:4 | C6:4 Eb6:4 D6:4 F6:4 | D6:6 B5:2 G5:8`,
  lines: [
    { part: 'brass', inst: 'brass', oct: 0, v: 0.9, bars: [0, 10] },
    { part: 'brass', inst: 'brass', oct: -12, v: 0.6, bars: [0, 10] },
    { part: 'lead', inst: 'lead', oct: 0, v: 0.35, bars: [2, 10] },
    { part: 'lead', inst: 'lead', oct: 0, v: 0.85, bars: [10, 18] },
    { part: 'brass', inst: 'brass', oct: -12, v: 0.85, bars: [10, 18] },
  ],
  arr: arrBoss,
});
