import {existsSync, statSync} from 'node:fs';
import {expect, it} from 'vitest';
import {quantityLines} from '../audio/lines';
import {voiceIds} from '../audio/voice';
import {newPilotSave, pilotSaveKey, readPilotSave} from '../game/pilotProfiles';
import {boardFoundationId, frozenFoundation, rememberFoundationSupport} from '../game/foundationSlots';
import {makeSugorokuRun, prepareBoardStudy} from '../game/save';
import {seek} from '../../browser-tests/tier1';
import {commitFoundation, newFoundation, planLesson} from './foundation';
import {planQuantity, quantityStart, recordQuantity, type CueLevel, type QuantityPlan} from './quantity';

const makePlan = (value: number, dots: CueLevel = 2): QuantityPlan =>
  ({kind: 'quantity', task: 'count', value, choices: [1, 2, 3], dots});

it('fades across distinct successes, restores after two repairs, and keeps ON at full support', () => {
  let state = quantityStart;
  for (const [dots, result] of [[1, 'quantity-counted'], [0, 'quantity-match'], [1, 'quantity-repaired']] as const) {
    for (const n of [1, 2]) state = recordQuantity(state, 'auto', makePlan(n, state.dots), 'run', result);
    expect(state.dots).toBe(dots);
    const plan = planQuantity(state, 'auto', {kind: 'count'}, () => .51);
    expect(plan).toMatchObject({kind: 'quantity', dots, choices: expect.arrayContaining([plan?.value])});
  }
  expect(planQuantity(state, 'on', {kind: 'count'}, () => .51)?.dots).toBe(2);
});

it('keeps tap counting separate from unaided observation and omits a second probe in the session', () => {
  let state = newFoundation('ao');
  state = commitFoundation(state, {id:'practice:1', source:'count', plan:makePlan(2)}, 'earlier', 'quantity-counted');
  const session = 'run';
  const context = {session, voice: false};
  const plan = planLesson('ao', state, {kind:'count'}, 7, context);
  expect(plan).toMatchObject({kind:'quantity', probe:'objectToNumber', dots:0});
  state = commitFoundation(state, {id:'practice:2', source:'count', plan:plan!}, session, 'quantity-counted');
  expect(state.quantity?.coverage.objectToNumber).toEqual([]);
  expect(planLesson('ao', state, {kind:'count'}, 7, context)).not.toHaveProperty('probe');
  expect(planLesson('riku', undefined, {kind:'count'}, 7, context)).toBeUndefined();
});

it('opens 6–10 after visual coverage, and schedules audio probes only with sound available', () => {
  let state = {...quantityStart, dots: 0 as CueLevel};
  for (const probe of ['objectToNumber', 'numberToObject'] as const) {
    for (const value of [1, 2, 3, 4, 5]) {
      state = recordQuantity(state, 'auto', {...makePlan(value, 0), probe}, 'run:'+probe+':'+value, 'quantity-independent');
    }
  }
  expect(state.max).toBe(10);
  expect(planQuantity(state, 'auto', {kind:'count'}, () => .1)?.value).toBe(6);
  const sampled = recordQuantity(state, 'auto', makePlan(6, 0), 'later', 'quantity-match');
  const voiced = {...sampled, coverage:{...sampled.coverage, objectToNumber:[6,7,8,9,10], numberToObject:[6,7,8,9,10]}};
  expect(planQuantity(voiced, 'auto', {kind:'count'}, () => .1, {session:'new', voice:true})?.probe).toBe('wordToObject');
  expect(planQuantity(voiced, 'auto', {kind:'count'}, () => .1, {session:'new', voice:false})?.probe).toBeUndefined();
});

it('freezes a count lesson at the dots station and keeps its assistance across reloads', () => {
  const save = newPilotSave('ao');
  const run = seek({...makeSugorokuRun(save, () => 0), seed:4073, spatialVersion:undefined}, 'outfit');
  const id = boardFoundationId(run);
  const started = prepareBoardStudy({...save, sugoroku:run});
  const frozen = frozenFoundation(started, 'board', id);
  expect(frozen?.plan.kind).toBe('quantity');
  const touched = rememberFoundationSupport(started, 'board', id, 'counted');
  const restored = readPilotSave('ao', {getItem: key => key === pilotSaveKey('ao') ? JSON.stringify(touched) : null});
  expect(frozenFoundation(restored, 'board', id)).toMatchObject({...frozen, support:'counted'});
});

it('ships every cardinality, grouping and count line as a recorded asset', () => {
  for (let n = 1; n <= 20; n++) {
    for (const sentence of [quantityLines.name(n), quantityLines.count(n), quantityLines.total(n), quantityLines.group(n)]) {
      const clips = voiceIds(sentence);
      expect(clips, sentence).toBeDefined();
      for (const clip of clips!) {
        const file = new URL('../../public/voices/' + clip + '.mp3', import.meta.url);
        expect(existsSync(file) && statSync(file).size > 0, sentence).toBe(true);
      }
    }
  }
});
