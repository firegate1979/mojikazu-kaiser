import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { it, expect } from 'vitest';
import { voiceManifest } from './voiceManifest';
import { voiceIds } from './voice';
import { voiceSentences } from './voiceLines';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? files(path) : [path];
  });
}
const voiceDir = join('public', 'voices');

it('ships only the generated neural voice pack and keeps Web Audio and speech in src/audio', () => {
  const assets = [...files('src'), ...files('public')];
  for (const path of assets.filter(p => /\.[jt]sx?$/.test(p) && !p.includes('.test.'))) {
    expect(readFileSync(path, 'utf8'), path).not.toMatch(/speechSynthesis/i);
  }
  const audio = assets.filter((path) => /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i.test(path));
  const stray = audio.filter((path) => !(path.startsWith(voiceDir + sep) && /[\\/][0-9a-f]{12}\.mp3$/.test(path)));
  expect(stray).toEqual([]);
  for (const path of assets.filter((p) => /\.[jt]sx?$/.test(p) && !p.startsWith(join('src', 'audio')))) {
    expect(readFileSync(path, 'utf8'), path).not.toMatch(/AudioContext|speechSynthesis|new Audio\(|<audio\b/);
  }
});

it('has exactly one non-empty MP3 per manifest entry', () => {
  const ids = new Set(Object.values(voiceManifest));
  const shipped = readdirSync(voiceDir).map((name) => name.replace(/\.mp3$/, ''));
  expect(new Set(shipped)).toEqual(ids);
  for (const id of ids) {
    const path = join(voiceDir, id + '.mp3');
    expect(statSync(path).size, path).toBeGreaterThan(2000);
    const head = readFileSync(path).subarray(0, 3);
    // MPEG frame sync or an ID3 tag.
    expect(head[0] === 0xff && (head[1] & 0xe0) === 0xe0 || head.toString('latin1') === 'ID3', path).toBe(true);
  }
}, 30000);

it('records every sentence the app can say', () => {
  const sentences = voiceSentences();
  expect(sentences.length).toBeGreaterThan(800);
  expect(sentences.filter((sentence) => !voiceManifest[sentence])).toEqual([]);
  expect(Object.keys(voiceManifest).sort()).toEqual(sentences);
});

// Literal strings handed to say/speak/go/retry anywhere in the app must have recordings,
// so a newly added line cannot silently fall back to the robotic browser voice.
it('covers every literal line passed to the voice from source code', () => {
  const sources = files('src').filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p) && !p.includes('voiceManifest'));
  const missing: string[] = [];
  let checked = 0;
  for (const path of sources) {
    const code = readFileSync(path, 'utf8');
    const regions: string[] = [];
    for (const match of code.matchAll(/\b(?:say|speak|retry|go)\(/g)) {
      let depth = 0, end = match.index + match[0].length - 1;
      for (; end < code.length; end++) {
        if (code[end] === '(') depth++;
        else if (code[end] === ')' && --depth === 0) break;
      }
      regions.push(code.slice(match.index, end));
    }
    for (const match of code.matchAll(/const message = ([^;]*);/g)) regions.push(match[1]);
    for (const region of regions)
      for (const [, , literal] of region.matchAll(/(['"])([^'"`]*[぀-ヿ][^'"`]*)\1/g)) {
        checked++;
        if (!voiceIds(literal)) missing.push(`${path}: ${literal}`);
      }
  }
  expect(checked).toBeGreaterThan(25);
  expect(missing).toEqual([]);
});
