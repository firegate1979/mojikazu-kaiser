// Trim fresh Nanami recordings for the short dice beats. Rebuilding a
// missing derivative requires FFmpeg (atempo and libmp3lame), not playing it.
import { execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';

// Tempo (pitch unchanged), leading and trailing room in milliseconds.
// に and ご already fit at their original speed. Keep に's longer quiet tail.
const recipes = new Map([
  ['いち。', [1.61, 12, 21]], ['に。', [1, 20, 46]], ['さん。', [1.34, 12, 24]],
  ['よん。', [1.18, 12, 24]], ['ご。', [1, 12, 24]], ['ろく。', [1.59, 12, 24]],
]);

export function compactDice(sentence) {
  const recipe = recipes.get(sentence);
  return recipe && { source: sentence.slice(0, -1) + '！', recipe };
}

export function renderCount(source, destination, [tempo, lead, tail]) {
  const run = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { input });
  const pcm = ['-ar', '24000', '-ac', '1', '-f', 'f32le'];
  const samples = run(['-i', source, '-af', tempo === 1 ? 'anull' : 'atempo=' + tempo, ...pcm, 'pipe:1']);
  // Use the same level as voice.ts at both ends. Never cut a word to a timer.
  const quiet = i => Math.abs(samples.readFloatLE(i * 4)) < 0.008;
  let first = 0, last = samples.length / 4 - 1;
  while (first < last && quiet(first)) first++;
  while (last > first && quiet(last)) last--;
  const start = first - lead * 24, end = last + tail * 24;
  const ms = (end - start) / 24;
  if (start < 0 || end > samples.length / 4 || ms < 180 || ms > 275)
    throw new Error('Recheck dice voice and beat lengths: ' + source + ' (' + ms + ' ms)');
  // Feather silence only. Write to a seekable file for the gapless MP3 tag.
  const fade = 'afade=t=in:d=0.003,afade=t=out:st=' + (ms / 1000 - 0.006) + ':d=0.006';
  run(['-y', ...pcm, '-i', 'pipe:0', '-af', fade, '-c:a', 'libmp3lame', '-b:a', '80k',
    '-map_metadata', '-1', '-f', 'mp3', destination + '.part'], samples.subarray(start * 4, end * 4));
  renameSync(destination + '.part', destination);
}
