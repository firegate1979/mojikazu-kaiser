import { describe, expect, it, vi } from 'vitest';
import {
  activePilotKey, isPilotId, newPilotSave, persistPilotSave, pilotIds, pilotInfo, pilotSaveKey,
  readActivePilot, readPilotSave, resetPilotSave, selectPilot, type PilotId,
} from './pilotProfiles';
import {
  dayKey, legacySaveKey, makeSugorokuRun, newSave, phase2SaveKey, phase3SaveKey, readSave,
  sanitizePilotLabel, saveKey, startCognitive,
} from './save';

const historical = [saveKey, 'mojikazu-kaiser:5', phase3SaveKey, phase2SaveKey, legacySaveKey];
function memory(initial?: Iterable<readonly [string, string]>) {
  const values = new Map(initial);
  return { values, getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, next: string) => { values.set(key, next); }) };
}

describe('independent pilot slots', () => {
  it('uses only the active and named slot keys; initialization never moves or changes historical data', () => {
    const past = JSON.stringify({ ...newSave(), energy: 123, plays: 21, distance: 30, sound: false });
    const disk = memory(historical.map(key => [key, past] as const));
    expect(readActivePilot(disk)).toBe('ao');
    expect(readPilotSave('ao', disk)).toEqual(newPilotSave('ao'));
    expect(readPilotSave('riku', disk)).toEqual(newPilotSave('riku'));
    expect(disk.getItem.mock.calls.map(([key]) => key)).toEqual([activePilotKey, pilotSaveKey('ao'), pilotSaveKey('riku')]);
    expect(disk.setItem).not.toHaveBeenCalled();
    const expected = new Map(historical.map(key => [key, past]));
    expect(disk.values).toEqual(expected);
    expect(readSave(disk).energy).toBe(123); // the legacy API itself still works
  });

  it('starts with public aliases and glyphs, and no rewards except the required default paint', () => {
    const old = newSave();
    const ao = newPilotSave('ao');
    const riku = newPilotSave('riku');
    expect(pilotIds).toEqual(['ao', 'riku']);
    expect(ao).toMatchObject({ name: pilotInfo.ao.alias, robot: { color: 0, emblem: 'あ' }, owned: old.owned });
    expect(riku).toMatchObject({ name: pilotInfo.riku.alias, robot: { color: 2, emblem: 'り' },
      owned: [...old.owned, 'color:2'] });
    for (const save of [ao, riku]) {
      expect(save).toMatchObject({
        distance: 0, collected: [0], tests: 0, totalTests: 0, sound: true, voice: true,
        reducedFx: false, limit: 0, stamps: 0, todayRuns: 0, plays: 0, energy: 0,
        stampDays: 0, capsuleGauge: 0, duplicateStreak: 0, cognitiveProgress: {}, cognitiveDaily: 0,
        numbers: {}, read: {}, trace: {}, brain: {}, dotsProgress: {}, tangramProgress: {}, stars: {},
      });
      expect(save.sugoroku).toBeUndefined();
      expect(save.sugorokuReward).toBeUndefined();
      expect(save.cognitiveRun).toBeUndefined();
      expect(save.cognitiveResume).toBeUndefined();
      expect(save.parentPilotLabel).toBeUndefined();
    }
    ao.numbers['3'] = 2;
    ao.owned.push('head:2');
    expect(riku.numbers).toEqual({});
    expect(riku.owned).not.toContain('head:2');
    expect(newPilotSave('ao').numbers).toEqual({});
  });

  it('persists selection independently; switching retains settings, learning, board, daily counts and inventory', () => {
    const disk = memory();
    const ao = startCognitive({
      ...newPilotSave('ao'), sound: false, bgm: .17, limit: 5, stamps: 3, energy: 8, capsuleGauge: 6,
      cognitiveDaily: 2, known: ['あ'], numbers: { 4: 2 }, setPity: {}, owned: [...newPilotSave('ao').owned, 'head:2'],
      robot: { ...newPilotSave('ao').robot, head: 2 }, stars: { 'head:2': 3 }, parentPilotLabel: '🚂 ひだり',
    }, 'compose', () => .17);
    ao.sugoroku = makeSugorokuRun(ao, () => .27);
    const riku = newPilotSave('riku');
    expect(persistPilotSave('ao', ao, disk)).toBe(true);
    expect(selectPilot('riku', disk)).toBe(true);
    expect(readActivePilot(disk)).toBe('riku');
    expect(disk.values.size).toBe(2);
    expect(readPilotSave('riku', disk)).toEqual(riku);
    expect(persistPilotSave('riku', { ...riku, voice: false, plays: 4, read: { り: 1 } }, disk)).toBe(true);
    expect(selectPilot('ao', disk)).toBe(true);
    expect(readActivePilot(disk)).toBe('ao');
    const back = readPilotSave('ao', disk);
    expect(back).toMatchObject({ sound: false, bgm: .17, limit: 5, stamps: 3, energy: 8, capsuleGauge: 6,
      numbers: { 4: 2 }, cognitiveDaily: 2, robot: { color: 0, head: 2, emblem: 'あ' },
      stars: { 'head:2': 3 }, parentPilotLabel: '🚂 ひだり', cognitiveRun: { kind: 'compose' } });
    expect(back.sugoroku?.board).toEqual(ao.sugoroku.board);
    expect(readPilotSave('riku', disk)).toMatchObject({ voice: false, plays: 4, read: { り: 1 },
      sound: true, bgm: riku.bgm, robot: { color: 2, head: 0, emblem: 'り' } });
    expect(readPilotSave('riku', disk).cognitiveRun).toBeUndefined();
  });

  it('resetting a slot off-screen only changes that slot and still gives it the right default gear', () => {
    const disk = memory(historical.map(key => [key, 'old-data'] as const));
    selectPilot('riku', disk);
    persistPilotSave('riku', { ...newPilotSave('riku'), distance: 37, limit: 10, parentPilotLabel: 'みぎ' }, disk);
    persistPilotSave('ao', { ...newPilotSave('ao'), bgm: .05, plays: 16, limit: 3, parentPilotLabel: 'ひだり' }, disk);
    const riku = disk.values.get(pilotSaveKey('riku'));
    disk.setItem.mockClear();
    const reset = resetPilotSave('ao', disk);
    expect(reset).toEqual(newPilotSave('ao'));
    expect(disk.setItem).toHaveBeenCalledExactlyOnceWith(pilotSaveKey('ao'), JSON.stringify(reset));
    expect(disk.values.get(pilotSaveKey('riku'))).toBe(riku);
    expect(historical.map(key => disk.values.get(key))).toEqual(historical.map(() => 'old-data'));
    expect(readActivePilot(disk)).toBe('riku');
    expect(readPilotSave('ao', disk)).toMatchObject({ bgm: .6, plays: 0, limit: 0, robot: { color: 0, emblem: 'あ' } });
    expect(readPilotSave('ao', disk).parentPilotLabel).toBeUndefined();
    resetPilotSave('riku', disk);
    expect(readPilotSave('riku', disk)).toMatchObject({ limit: 0, robot: { color: 2, emblem: 'り' } });
    expect(readPilotSave('riku', disk).owned).toContain('color:2');
  });

  it('does not repair corrupt keys by writing, rejects invalid IDs, and remains playable without storage', () => {
    const disk = memory([[activePilotKey, '"riku"'], [saveKey, 'old-data']]);
    expect(readActivePilot(disk)).toBe('ao');
    for (const broken of ['null', '{', '[]', '34', '"a"', '{}', JSON.stringify({ ...newPilotSave('riku'), stars: [] }),
      JSON.stringify({ ...newPilotSave('riku'), sound: 'false' })]) {
      disk.values.set(pilotSaveKey('riku'), broken);
      expect(readPilotSave('riku', disk)).toEqual(newPilotSave('riku'));
      expect(disk.values.get(pilotSaveKey('riku'))).toBe(broken);
    }
    const forged = saveKey as PilotId;
    expect(isPilotId(forged)).toBe(false);
    expect(() => pilotSaveKey(forged)).toThrow(RangeError);
    expect(selectPilot(forged, disk)).toBe(false);
    expect(persistPilotSave(forged, newPilotSave('ao'), disk)).toBe(false);
    expect(resetPilotSave(forged, disk)).toBeUndefined();
    disk.getItem.mockClear();
    expect(readPilotSave(forged, disk)).toEqual(newPilotSave('ao'));
    expect(disk.getItem).not.toHaveBeenCalled();
    expect(disk.setItem).not.toHaveBeenCalled();
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(readActivePilot(blocked)).toBe('ao');
    expect(readPilotSave('riku', blocked)).toEqual(newPilotSave('riku'));
    expect(selectPilot('riku', blocked)).toBe(false);
    expect(persistPilotSave('riku', newPilotSave('riku'), blocked)).toBe(false);
    expect(resetPilotSave('riku', blocked)).toBeUndefined();
  });

  it('uses an injected or ordinary local store without ever persisting reads', () => {
    const disk = memory([[activePilotKey, 'riku']]);
    vi.stubGlobal('localStorage', disk);
    try {
      expect(readActivePilot()).toBe('riku');
      expect(readPilotSave('riku')).toEqual(newPilotSave('riku'));
      expect(disk.setItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('applies normal day rollover to the chosen slot only, with the stored snapshot left intact', () => {
    const disk = memory();
    const old = { ...newPilotSave('riku'), day: '2000-1-1', stamps: 3, tests: 2, todayRuns: 33, cognitiveDaily: 3, plays: 7 };
    persistPilotSave('riku', old, disk);
    const prior = disk.values.get(pilotSaveKey('riku'));
    disk.setItem.mockClear();
    expect(readPilotSave('riku', disk)).toMatchObject({ day: dayKey(), stamps: 0, tests: 0, todayRuns: 0,
      cognitiveDaily: 0, plays: 7, robot: { color: 2, emblem: 'り' } });
    expect(disk.setItem).not.toHaveBeenCalled();
    expect(disk.values.get(pilotSaveKey('riku'))).toBe(prior);
  });

  it('keeps optional parent labels local, separate from the kana name, trimmed and bounded', () => {
    const disk = memory();
    const save = { ...newPilotSave('riku'), parentPilotLabel: ' \t🚃\n   2ばん  \u202e \u0000' };
    persistPilotSave('riku', save, disk);
    expect(readPilotSave('riku', disk)).toMatchObject({ parentPilotLabel: '🚃 2ばん', name: 'りく', robot: { emblem: 'り' } });
    expect(readPilotSave('ao', disk).parentPilotLabel).toBeUndefined();
    expect(sanitizePilotLabel('あ'.repeat(28))).toBe('あ'.repeat(24));
    expect(sanitizePilotLabel(undefined)).toBe('');
    expect(sanitizePilotLabel('   \u202e ')).toBe('');
  });
});
