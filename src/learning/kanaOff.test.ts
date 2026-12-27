import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
import {newPilotSave} from '../game/pilotProfiles';
import {completeMission,makeSugorokuRun,offeredBoardQuestion,prepareBoardStudy,questionsForSugoroku} from '../game/save';
import {studyOffer} from '../game/studyV90';
import {seek} from '../../browser-tests/tier1';
import {missionVoice} from './missionVoice';
import {voiceIds} from '../audio/voice';

// Golden captures for 372724b, before the kana foundations. The full question
// objects include candidate order; separate projections cover voice IDs,
// recommendations, energy, and the deterministic reward draw.
it.each([
  [1,'44778cd76e46088717718b8e925b4370d23e074dceb5d0afff5b9497fb71ad01'],
  [4,'f54250243bda5d3b6c39f01fd82e1263595c2e31d2f2e2a8a7588ca9d71d06e2'],
  [4073,'3f8f30b6c33048653d4d459bd6a68d2bf1d5c42fce36a0943666a20657541bb9'],
])('retains all 13 Riku slot signatures and seeded rewards at seed %i', (seed,baseline)=>{
  const save={...newPilotSave('riku'),sound:true,voice:true,day:'2026-12-20'};
  const run={...makeSugorokuRun(save,()=>0,true,3,6),seed};
  const signatures = questionsForSugoroku(run).map(question=>({
    question, audio:voiceIds(missionVoice(question)), offer:studyOffer(save,question),
  }));
  const live= ['departure','power','switch','maze','middle-scan','middle-link','rescue','outfit','final-scan','final-charge'].map(slot=>{
    const presented=seek(run,slot as Parameters<typeof seek>[1]);
    const ready=prepareBoardStudy({...save,sugoroku:{...presented,learningVersion:1}});
    return {question:offeredBoardQuestion(ready,ready.sugoroku!),study:ready.sugoroku?.study,foundation:ready.foundationV1};
  });
  const reward = completeMission(save,4,()=>seed%99/99,'2026-12-20');
  expect(signatures).toHaveLength(13);
  expect(createHash('sha256').update(JSON.stringify({signatures,live,reward})).digest('hex')).toBe(baseline);
});
