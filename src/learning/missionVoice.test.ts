import { describe, expect, it } from 'vitest';
import { voiceManifest } from '../audio/voiceManifest';
import { splitSpeech } from '../audio/voiceText';
import { lines, brainLines } from '../audio/lines';
import { createBridgeQuestion, createTurntableQuestion } from './spatial';
import { createShape } from './shapes';
import { missionVoice } from './missionVoice';

describe('v9.3 presentation voices', () => {
  const recorded=(voice:string)=>{
    const phrases=splitSpeech(voice);
    expect(phrases.length).toBeGreaterThan(0);
    for(const phrase of phrases) expect(voiceManifest[phrase],phrase).toBeDefined();
  };

  it('uses direct manipulation instructions without changing the saved question', () => {
    const bridge=createBridgeQuestion(2,()=>.23);
    const turntable=createTurntableQuestion(4,12);
    for(const q of [bridge,turntable]){
      const before=JSON.stringify(q);
      expect(missionVoice(q)).not.toBe(q.voice);
      recorded(missionVoice(q));
      expect(JSON.stringify(q)).toBe(before);
    }
  });

  it('preserves the final scan opening and gives it the new turn instruction', () => {
    const candidate=createShape(3,()=>.23);
    expect(candidate.task).toBe('rotate');
    const boss={...candidate,voice:lines.bossScan(brainLines.rotate)};
    const newText=missionVoice(boss);
    expect(newText.startsWith(lines.bossScan(''))).toBe(true);
    expect(newText).not.toBe(boss.voice);
    recorded(newText);
  });
});
