import { describe, expect, it } from 'vitest';
import { boardReducer, type Branch } from './sugoroku';
import { commitSugorokuAnswer, completeSugoroku, makeSugorokuRun, newSave, questionsForSugoroku, readSave, visualSugorokuBoss, type SugorokuRun } from './save';
import { isBrain } from '../learning/curriculum';
import { stageForSugoroku } from './stages';

const fromJson = (v: unknown) => readSave({ getItem:()=>JSON.stringify(v) });
function drive(run: SugorokuRun, branch: Branch, answerFirst = true) {
  let save = { ...newSave(), sugoroku:run };
  for (let i=0; i<150 && save.sugoroku.board.phase!=='complete'; i++) {
    let {board} = save.sugoroku;
    switch (board.phase) {
      case 'idle': board=boardReducer(board,{type:'roll',value:3}); break;
      case 'moving': board=boardReducer(board,{type:'step'}); break;
      case 'branch': board=boardReducer(board,{type:'choose',branch}); break;
      case 'question': {
        const loaded = fromJson({ ...save, sugoroku:{ ...save.sugoroku,board,pending:{index:board.solved,first:answerFirst,charge:2}} });
        const next = commitSugorokuAnswer(loaded);
        expect(next.sugoroku?.board.solved).toBe(board.solved+1);
        expect(commitSugorokuAnswer(next)).toEqual(next);
        save={ ...next, sugoroku:next.sugoroku! };
        continue;
      }
      default: board=boardReducer(board,{type:'resume'});
    }
    save={ ...save, sugoroku:{ ...save.sugoroku,board } };
  }
  return save;
}
describe('Phase 7 saved board', () => {
  it('leaves old profiles intact and discards an invalid board independently', () => {
    const base = { ...newSave(), distance:17, collected:[0,1,2] };
    expect(fromJson(base)).toMatchObject({distance:17,collected:[0,1,2]});
    expect(fromJson({ ...base,sugoroku:{v:7,seed:55} }).sugoroku).toBeUndefined();
  });
  it('recreates a 3/3/4 deck after reload, without repeating kinds of long puzzles', () => {
    const found = new Set<string>();
    for(let k=0;k<80;k++){
      const start={...newSave(), distance:k, plays:k};
      const run=makeSugorokuRun(start,()=>k/101);
      const deck=questionsForSugoroku(run);
      expect(deck.filter(q=>typeof q.value==='number'&&!isBrain(q))).toHaveLength(3);
      expect(deck.filter(q=>q.kind==='word'||q.kind==='read')).toHaveLength(3);
      expect(deck.filter(isBrain)).toHaveLength(4);
      const slow = deck.filter(q=>['maze','memory','dots','tangram'].includes(q.kind));
      expect(slow.length).toBeLessThanOrEqual(2);
      for (const q of slow) found.add(q.kind);
      expect(questionsForSugoroku(fromJson({...start,sugoroku:run}).sugoroku!)).toEqual(deck);
    }
    expect(found).toEqual(new Set(['maze','memory','dots','tangram']));
  });
  it('persists puzzle progress once per solved figure and keeps the board profile stable', () => {
    const kinds = new Set<string>();
    for (let plays=0; plays<12; plays++) {
      const run = makeSugorokuRun({...newSave(), plays}, () => .6);
      const deck = questionsForSugoroku(run);
      if (!deck.some(q => q.kind === 'dots' || q.kind === 'tangram')) continue;
      const result = fromJson(drive(run, 'reward'));
      expect(questionsForSugoroku(result.sugoroku!)).toEqual(deck);
      for (const q of deck) {
        if (q.kind === 'dots') expect(result.dotsProgress[q.figure]?.plays).toBe(1);
        else if (q.kind === 'tangram') expect(result.tangramProgress[q.puzzle]?.plays).toBe(1);
        else continue;
        kinds.add(q.kind);
      }
    }
    expect(kinds).toEqual(new Set(['dots','tangram']));
  });
  for (const branch of ['reward','thrill'] as const) it('resumes answers and commits a single long-route reward: '+branch, () => {
    const save=drive(makeSugorokuRun(newSave(),()=>.8),branch);
    expect(save.sugoroku.board).toMatchObject({phase:'complete',solved:10,pos:18});
    expect(Object.values(save.brainStats).reduce((n,s)=>n+(s?.seen??0),0)).toBe(4);
    const next=completeSugoroku(save,()=>.55);
    expect(next).toMatchObject({distance:1,todayRuns:1,plays:1,sugorokuReward:{phase:'theater',capsuleIndex:0}});
    expect(next.sugoroku).toBeUndefined();
    expect(completeSugoroku(next)).toEqual(next);
    expect(visualSugorokuBoss(next.sugorokuReward!).boss).toBe(true);
    expect(fromJson(next).sugorokuReward).toEqual(next.sugorokuReward);
  });
  it('keeps special capsule rarity on reload, including the seventh-day bonus', () => {
    const save = drive(makeSugorokuRun(newSave()), 'reward');
    const next = completeSugoroku({ ...save, stampDays:6 }, () => .5);
    const reward = next.sugorokuReward!;
    expect(reward.drops.at(-1)).toMatchObject({kind:'legend', rarity:'rainbow'});
    expect(fromJson(next).sugorokuReward).toEqual(reward);
  });
  it('keeps all seven existing arenas and honors the daily limit at finish', () => {
    expect(new Set([0,1,2,3,4].flatMap(x=>[stageForSugoroku(x,0),stageForSugoroku(x,1)])).size).toBe(7);
    const save = drive(makeSugorokuRun(newSave()),'reward');
    const limited = {...save,limit:3 as const,stamps:3};
    expect(completeSugoroku(limited)).toBe(limited);
  });
});

it('初出動は海。既存の出動テーマは上書きしない', () => {
  for (const distance of [0, 2, 9, 20]) {
    const save = { ...newSave(), distance };
    const run = makeSugorokuRun(save, () => .4);
    expect(run.theme).toBe(1);
    expect(readSave({ getItem:() => JSON.stringify({ ...save, sugoroku:{ ...run, theme:3 } }) }).sugoroku?.theme).toBe(3);
  }
});
