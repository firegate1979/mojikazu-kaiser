// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import {
  GIANT_CHARGE_GOAL,
  GIANT_WELCOME_TICKETS,
  chargeGiantQuestion,
  chargeGiantSugorokuComplete,
  giantTicketState,
  grantGiantTicket,
  readGiantEnergy,
  spendGiantTicket,
} from './giantTicket';
import { newPilotSave, pilotSaveKey, readPilotSave, type PilotId } from './pilotProfiles';
import type { Save } from './save';
import { CloudSave } from '../cloud/client';
import { fakeCloud } from '../cloud/fakeServer';
import { kaiserAdapter, kaiserRules } from '../cloud/kaiserCloud';
import { merge3 } from '../cloud/merge3';

describe('giantTicket', () => {
  it('starts new and migrated legacy saves with exactly 1 welcome ticket (no bulk grant for past plays)', () => {
    const legacy: Save = {
      ...newPilotSave('ao'),
      plays: 48,
      distance: 360,
      totalTests: 120,
      energy: 99,
      giantEnergy: undefined,
    };
    const state = giantTicketState(legacy);
    expect(state.tickets).toBe(GIANT_WELCOME_TICKETS);
    expect(state.tickets).toBe(1);
    expect(state.gauge).toBe(0);
    expect(state.remaining).toBe(GIANT_CHARGE_GOAL);
  });

  it('earns +1 ticket per 10 questions cleared and updates the gauge cleanly', () => {
    let save = newPilotSave('ao');
    for (let i = 1; i <= 9; i++) {
      save = chargeGiantQuestion(save);
      const st = giantTicketState(save);
      expect(st.tickets).toBe(1);
      expect(st.gauge).toBe(i);
      expect(st.remaining).toBe(10 - i);
    }
    save = chargeGiantQuestion(save);
    expect(giantTicketState(save)).toMatchObject({ tickets: 2, gauge: 0, remaining: 10 });
  });

  it('guarantees +1 ticket on sugoroku completion without double-granting past 10 questions', () => {
    let shortRun = newPilotSave('ao');
    for (let i = 0; i < 7; i++) shortRun = chargeGiantQuestion(shortRun);
    shortRun = chargeGiantSugorokuComplete(shortRun, 7);
    expect(giantTicketState(shortRun)).toMatchObject({ tickets: 2, gauge: 0 });

    let longRun = newPilotSave('riku');
    for (let i = 0; i < 11; i++) longRun = chargeGiantQuestion(longRun);
    longRun = chargeGiantSugorokuComplete(longRun, 11);
    expect(giantTicketState(longRun)).toMatchObject({ tickets: 2, gauge: 1 });
  });

  it('spends 1 ticket on win, stops at 0, and supports parent +1 grant without disturbing gauge', () => {
    let save = chargeGiantQuestion(chargeGiantQuestion(chargeGiantQuestion(newPilotSave('ao'))));
    expect(giantTicketState(save)).toMatchObject({ tickets: 1, gauge: 3 });

    save = spendGiantTicket(save);
    expect(giantTicketState(save)).toMatchObject({ tickets: 0, gauge: 3, remaining: 7 });

    // Spending at 0 is a no-op.
    const unchanged = spendGiantTicket(save);
    expect(unchanged).toBe(save);
    expect(giantTicketState(unchanged).tickets).toBe(0);

    // Parent grant adds +1 ticket while preserving gauge.
    save = grantGiantTicket(save);
    expect(giantTicketState(save)).toMatchObject({ tickets: 1, gauge: 3, remaining: 7 });
  });

  it('keeps ao and riku completely isolated through readPilotSave', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null };

    let ao = spendGiantTicket(newPilotSave('ao'));
    for (let i = 0; i < 4; i++) ao = chargeGiantQuestion(ao);
    const riku = grantGiantTicket(newPilotSave('riku'));

    store.set(pilotSaveKey('ao'), JSON.stringify(ao));
    store.set(pilotSaveKey('riku'), JSON.stringify(riku));

    expect(giantTicketState(readPilotSave('ao', storage))).toMatchObject({ tickets: 0, gauge: 4 });
    expect(giantTicketState(readPilotSave('riku', storage))).toMatchObject({ tickets: 2, gauge: 0 });
  });

  it('sanitizes invalid giantEnergy values safely', () => {
    expect(readGiantEnergy(undefined)).toBeUndefined();
    expect(readGiantEnergy(null)).toBeUndefined();
    expect(readGiantEnergy([])).toBeUndefined();
    expect(readGiantEnergy({ charge: 0, bonus: 0, used: 0 })).toBeUndefined();
    expect(readGiantEnergy({ charge: -5, bonus: 3.5, used: NaN })).toBeUndefined();
    expect(readGiantEnergy({ charge: 5, bonus: -1, used: 1 })).toEqual({ charge: 5, bonus: 0, used: 1 });
  });

  it('converges correctly across two iPads via kaiserRules merge3 and Worker v2 push/pull', async () => {
    const ORIGIN = 'https://family.test';
    const cloud = fakeCloud(ORIGIN);
    function ipad() {
      const rows = new Map<string, string>();
      const storage = { getItem: (k: string) => rows.get(k) ?? null };
      const adapter = kaiserAdapter(
        {
          safe: () => true,
          apply: (id, s) => {
            rows.set(pilotSaveKey(id), JSON.stringify(s));
            return true;
          },
        },
        storage,
        ORIGIN,
      );
      const client = new CloudSave(adapter, cloud.origin, { indexedDB: new IDBFactory(), fetch: cloud.fetch });
      return {
        client,
        save(id: PilotId) {
          const raw = rows.get(pilotSaveKey(id));
          return raw ? (JSON.parse(raw) as Save) : newPilotSave(id);
        },
        play(id: PilotId, fn: (s: Save) => Save) {
          rows.set(pilotSaveKey(id), JSON.stringify(fn(this.save(id))));
          client.committed(id);
        },
        async login() {
          await client.login();
          cloud.approveAll();
          expect(await client.checkLogin()).toBe(true);
        },
      };
    }

    const a = ipad();
    const b = ipad();
    await a.login();
    await b.login();

    // Baseline sync with legacy save (no giantEnergy yet).
    a.play('ao', s => ({ ...s, plays: 2 }));
    expect((await a.client.sync('ao')).state).toBe('synced');
    expect((await b.client.sync('ao')).state).toBe('synced');
    expect(giantTicketState(a.save('ao')).tickets).toBe(1);
    expect(giantTicketState(b.save('ao')).tickets).toBe(1);

    // Offline divergence: iPad A solves 6 questions & spends the welcome ticket;
    // iPad B solves 5 questions.
    cloud.setMode('offline');
    a.play('ao', s => {
      let next = spendGiantTicket(s);
      for (let i = 0; i < 6; i++) next = chargeGiantQuestion(next);
      return next;
    });
    b.play('ao', s => {
      let next = s;
      for (let i = 0; i < 5; i++) next = chargeGiantQuestion(next);
      return next;
    });

    cloud.setMode('v2');
    expect((await a.client.sync('ao')).state).toBe('synced');
    expect((await b.client.sync('ao')).state).toBe('synced');
    expect((await a.client.sync('ao')).state).toBe('synced');

    for (const d of [a, b]) {
      const merged = giantTicketState(d.save('ao'));
      // 1 welcome + floor((6 + 5) / 10) - 1 spent = 1 ticket, gauge 1/10!
      expect(merged).toMatchObject({ tickets: 1, gauge: 1, remaining: 9, used: 1 });
    }

    // Verify direct merge3 with undefined shadow (first migration on both devices) never doubles welcome ticket.
    const joined = merge3(undefined, newPilotSave('ao'), newPilotSave('ao'), { rules: kaiserRules, preferLocal: false });
    expect(giantTicketState(joined)).toMatchObject({ tickets: 1, gauge: 0, used: 0 });
  });
});
