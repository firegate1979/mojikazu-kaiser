import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? files(path) : [path];
  });
}
it('ships no external audio files and keeps Web Audio and speech in src/audio', () => {
  const assets = [...files('src'), ...files('public')];
  expect(assets.filter((path) => /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i.test(path))).toEqual([]);
  for (const path of assets.filter((p) => /\.[jt]sx?$/.test(p) && !p.startsWith(join('src', 'audio')))) {
    expect(readFileSync(path, 'utf8'), path).not.toMatch(/AudioContext|speechSynthesis|new Audio\(|<audio\b/);
  }
});
