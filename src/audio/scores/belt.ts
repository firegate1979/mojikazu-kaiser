import { parseScore } from '../score';
import { arrBelt } from '../arrangements';
export const belt = parseScore({
  id: 'belt',
  name: 'チャージせよ！モジカズ・ベルト',
  bpm: 132,
  loopStart: 0,
  secs: [
    ['A', 8],
    ['B', 8],
  ],
  chords: ['Em', 'C', 'D', 'Em', 'Em', 'C', 'D', 'B', 'C', 'D', 'Bm', 'Em', 'C', 'D', 'B', 'Em'],
  mel: `E5:2 G5:2 B5:4 .:8 | .:8 A5:2 G5:2 E5:4 | F#5:2 A5:2 D6:4 .:8 | .:8 B5:2 A5:2 G5:2 F#5:2 |
         E5:2 G5:2 B5:4 .:4 E6:4 | .:4 C6:2 B5:2 G5:4 E5:4 | F#5:2 A5:2 D6:4 C6:2 B5:2 A5:4 | B5:8 .:4 D#5:4 |
         E5:4 G5:4 C6:4 .:4 | D6:4 C6:2 B5:2 A5:4 .:4 | B5:4 F#5:4 D5:4 .:4 | E5:6 .:2 G5:2 A5:2 B5:4 |
         C6:4 .:2 C6:2 B5:2 G5:2 E5:4 | D6:4 .:2 D6:2 C6:2 A5:2 F#5:4 | D#6:4 .:2 B5:2 F#5:4 A5:4 | E6:8 .:8`,
  lines: [{ part: 'lead', inst: 'lead', oct: -12, v: 0.8 }],
  arr: arrBelt,
});
