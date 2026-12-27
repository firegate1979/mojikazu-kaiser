import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { newPilotSave, pilotSaveKey, readPilotSave } from '../game/pilotProfiles';
import { commitSugorokuAnswer, completeMission, currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy, questionsForSugoroku, type Save } from '../game/save';
import { currentBoardChallenge, boardReducer } from '../game/sugoroku';
import { commitStudy } from '../game/studyV90';
import { missionVoice } from './missionVoice';
import { voiceManifest } from '../audio/voiceManifest';
import { splitSpeech } from '../audio/voiceText';

const random = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);

it('matches the 20f585e OFF deck, ordered choices, voice IDs, adaptation, rewards and save round trip', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-20T03:00:00Z'));
  try {
    const digest = createHash('sha256');
    const add = (value: unknown) => digest.update(JSON.stringify(value, (key, x) => (key === 'seen' && Array.isArray(x)) || key === 'giantEnergy' ? undefined : x)); // v12 history / v12.1 giantEnergy, not in 20f585e
    for (const seed of [1, 4, 4073, 7399]) {
      let save: Save = newPilotSave('riku');
      const run = {...makeSugorokuRun(save, random(seed), undefined, 3, 6), seed};
      save = {...save, sugoroku: run};
      const deck = questionsForSugoroku(run);
      add(deck);
      add(deck.map(q => splitSpeech(missionVoice(q)).map(s => voiceManifest[s])));
      for (let i = 0; i < 18; i++) {
        save = commitStudy(save, 'riku', 'id:' + i, 'session:' + Math.floor(i / 4),
          deck[9], i % 5 < 2, true, i < 4 ? 3 : 2, false);
      }
      for (let i = 0; i < 120 && save.sugoroku!.board.phase !== 'complete'; i++) {
        const r = save.sugoroku!;
        const board = r.board;
        if (board.v !== 3) throw Error('Expected a modern board');
        if (board.phase === 'question') {
          save = prepareBoardStudy(save);
          add(currentSugorokuQuestion(save.sugoroku!));
          const first = i % 3 === 0;
          save = commitSugorokuAnswer({...save, sugoroku: {...save.sugoroku!,
            pending: {index: board.solved, slotId: currentBoardChallenge(board)?.slotId, first, charge: first ? 4 : 1}}});
        } else {
          const next = boardReducer(board, board.phase === 'moving'
            ? {type: 'step', turn: board.turn, pos: board.pos}
            : board.phase === 'branch' ? {type: 'choose', branch: 'reward'} : {type: 'roll', value: 6});
          if (next === board) break;
          save = {...save, sugoroku: {...r, board: next}};
        }
      }
      const settled = completeMission(save, 22, random(seed), save.day);
      add(settled);
      add(readPilotSave('riku', {getItem: k => k === pilotSaveKey('riku') ? JSON.stringify(settled.save) : null}));
    }
    expect(digest.digest('hex')).toBe('31d9063f0da9d4c2d1c48be746b540cd4332b7414ae8aab8029730ea33655180');
  } finally {
    vi.useRealTimers();
  }
});
