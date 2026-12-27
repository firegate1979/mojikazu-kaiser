import {expect, it} from 'vitest';
import {commitFoundation, newFoundation, planLesson, readFoundation} from './foundation';
import {numeralDigits, numeralStart, numeralsMastered, planNumeral, recordNumeral, type NumeralDigit} from './numeralFoundation';
import {createDots} from './dots';
import {merge3} from '../cloud/merge3';
import {kaiserRules} from '../cloud/kaiserCloud';

const next = () => 0.4;
it('introduces 8 digits in order with no more than two in play', () => {
  let progress = numeralStart;
  const seen: NumeralDigit[] = [];
  for (let turn = 0; turn < 40; turn++) {
    const session = String(turn);
    const plan = planNumeral(progress, next, session);
    if (plan.level === 0) seen.push(plan.digit);
    const gate = ({9: 6, 2: 5, 0: 10} as const)[plan.digit as 9 | 2 | 0];
    if (gate !== undefined) expect(progress.digits[gate]?.level).toBeGreaterThanOrEqual(2);
    progress = recordNumeral(progress, plan, session, plan.level === 0 ? 'numeral-explored' : 'numeral-independent');
    expect(Object.values(progress.digits).filter(record => !record.mastered).length).toBeLessThanOrEqual(2);
  }
  expect(seen).toEqual(numeralDigits);
  expect(numeralsMastered(progress)).toBe(true);
});

it('gates lookalike targets and offers the 10, 0, 1 contrast', () => {
  const progress = {digits: {6:{level:1},7:{level:3,mastered:true},8:{level:3,mastered:true}}, recent:6} as const;
  expect(planNumeral(progress,next).digit).toBe(6);
  expect(planNumeral({digits:{...progress.digits,6:{level:2}},recent:6},next).digit).toBe(9);
  expect(planNumeral({digits:{10:{level:3}}},next).choices.sort((a,b)=>a-b)).toEqual([0,1,10]);
});

it('requires two distinct sessions and steps back after two consecutive supported answers', () => {
  const start = {digits:{6:{level:3}}} as const;
  const plan = planNumeral(start,next);
  expect(plan.choices).toContain(9);
  const win = recordNumeral(start,plan,'first','numeral-independent');
  expect(recordNumeral(win,plan,'first','numeral-independent').digits[6]?.mastered).toBeUndefined();
  expect(recordNumeral(win,plan,'second','numeral-independent').digits[6]?.mastered).toBe(true);
  const slip = recordNumeral(win,plan,'second','numeral-supported');
  expect(recordNumeral(slip,plan,'second','numeral-unavailable')).toBe(slip);
  const demoted = recordNumeral(slip,plan,'second','numeral-supported');
  expect(demoted.digits[6]).toEqual({level:2});
  const lower = {...plan, level:2} as const;
  expect(recordNumeral(recordNumeral(demoted,lower,'s','numeral-supported'),lower,'s','numeral-supported').digits[6])
    .toEqual({level:1});
});

it('unlocks quantity through 10 in auto and on, including after a two-device merge', () => {
  const state = newFoundation('ao');
  const shadow = {foundationV1:{...state,numerals:{digits:{6:{level:2},7:{level:2}}}}};
  const local = {foundationV1:{...state,numerals:{digits:{6:{level:2},7:{level:2},8:{level:2}}}}};
  const remote = {foundationV1:{...state,numerals:{digits:{6:{level:2},7:{level:2},9:{level:2}}}}};
  const merged = merge3(shadow,local,remote,{rules:kaiserRules,preferLocal:true});
  expect(Object.keys(merged.foundationV1.numerals.digits)).toEqual(['6','7','8','9']);
  expect(readFoundation(merged.foundationV1,'ao')?.quantity?.max).toBe(10);
  const lesson = {id:'lesson',source:'practice',plan:{kind:'numeral',level:1,digit:9,choices:[9,1,4]}} as const;
  const frozen = {...lesson,plan:{...lesson.plan,choices:[...lesson.plan.choices]}};
  const updated = commitFoundation({...state,policy:{...state.policy,numbers:'on'},
    numerals:{digits:{6:{level:2},7:{level:2},8:{level:2},9:{level:1}}}},frozen,'s','numeral-independent');
  expect(updated.quantity?.max).toBe(10);
});

it('merges distinct successful N3 sessions and preserves whole records on conflicts', () => {
  const state = newFoundation('ao');
  const document = (digits: unknown) => ({foundationV1:{...state,numerals:{digits}}});
  const base = document({6:{level:3},7:{level:2}});
  const left = document({6:{level:3,session:'left'},7:{level:3,session:'left'}});
  const right = document({6:{level:3,session:'right'},7:{level:2,slip:true}});
  const merged = merge3(base,left,right,{rules:kaiserRules,preferLocal:false});
  expect(merged.foundationV1.numerals.digits).toEqual({
    6:{level:3,session:'right',mastered:true},7:{level:2,slip:true},
  });
});

it('substitutes only eligible voiced board slots and leaves the default riku path alone', () => {
  const context = {board:true, voice:true};
  for (const kind of ['count','pods','complement','compose','load','teens'] as const) {
    expect(planLesson('riku',newFoundation('riku'),{kind},12,context)).toBeUndefined();
  }
  expect(createDots(2,next)).toEqual(createDots(2,next,new Set(),{numeralDots:false}));
  expect([createDots(2,next,new Set(),{numeralDots:true,dotsProgress:{'rocket-five':{plays:100,rank:3,assist:2}}}),
    createDots(2,next,new Set(),{numeralDots:true,dotsProgress:{'gem-five':{plays:100,rank:3,assist:2}}})]
    .every(q=>q.total===createDots(2,next).total+2)).toBe(true);
  const state = {...newFoundation('ao'),stage:'legacy' as const};
  expect(planLesson('ao',state,{kind:'count'},1,context)?.kind).toBe('numeral');
  expect(planLesson('ao',state,{kind:'pods'},1,{...context,voice:false})).toBeUndefined();
  const questions = Array.from({length:100},(_,i)=>planLesson('ao',state,{kind:'compose'},Math.imul(i,2654435761),context));
  expect(questions.filter(q=>q?.kind==='numeral').length).toBeCloseTo(50,-1);
});
