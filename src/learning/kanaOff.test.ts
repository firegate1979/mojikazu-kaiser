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
  [1,'f3ef8cd3fe53a25280a1933ed64ac394050d8c63a09fcea3a36b5a837a7becec'],
  [4,'71868f9e253710b6033ccd634ab36a226b86de4238bd1b22cda4acc30b2d3e3f'],
  [4073,'f378572f18b90eb80c2430c491502492885e8266859bc8fc095a9233e3757e74'],
])('retains all 13 Riku slot signatures and seeded rewards at seed %i', (seed,baseline)=>{
  const save={...newPilotSave('riku'),sound:true,voice:true,day:'2026-12-20'};
  const run={...makeSugorokuRun(save,()=>0,true),seed};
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
