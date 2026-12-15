import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { pilotIds } from '../game/pilotProfiles';
import { pilotLines } from './lines';
import { voiceIds } from './voice';
import { spokenTexts } from './voiceLines';

it('交代と出動は端末の表示名でなく、固定コールサインの収録だけを使う',()=>{
  const all=new Set(spokenTexts());
  for(const id of pilotIds) {
    for(const line of [pilotLines.switch(id),pilotLines.launch(id)]) {
      expect(all.has(line)).toBe(true);
      const ids=voiceIds(line);
      expect(ids).toBeDefined();
      for(const clip of ids!) expect(readFileSync('public/voices/'+clip+'.mp3').byteLength).toBeGreaterThan(1000);
    }
  }
});
