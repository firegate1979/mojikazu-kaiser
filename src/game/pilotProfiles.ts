import { readLearningEngine } from '../learning/learningEngine';
import { consistentGacha } from './autoGachaV100';
import { partKey } from './parts';
import { consistentJourney, newJourney, readJourney } from './journeyV1';
import { newSave, readSave, saveKey, type Save } from './save';
import { readBoard } from './sugoroku';

export const pilotIds = ['ao', 'riku'] as const;
export type PilotId = typeof pilotIds[number];
export const pilotInfo = {
  ao: { alias: 'あお', initial: 'あ', color: 0 },
  riku: { alias: 'りく', initial: 'り', color: 2 },
} as const satisfies Record<PilotId, { alias: string; initial: string; color: number }>;

export const activePilotKey = 'mojikazu-kaiser:pilot:active';
const pilotKeyPrefix = 'mojikazu-kaiser:pilot:1:';
const firstPilot: PilotId = pilotIds[0];
type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

export function isPilotId(value: unknown): value is PilotId {
  return value === 'ao' || value === 'riku';
}

export function pilotSaveKey(id: PilotId): string {
  if (!isPilotId(id)) throw new RangeError('Invalid pilot slot');
  return pilotKeyPrefix + id;
}

export function readActivePilot(storage?: ReadStorage): PilotId {
  try {
    const value = (storage ?? globalThis.localStorage).getItem(activePilotKey);
    return isPilotId(value) ? value : firstPilot;
  } catch {
    return firstPilot; // unavailable storage does not stop play
  }
}

export function selectPilot(id: PilotId, storage?: WriteStorage): boolean {
  if (!isPilotId(id)) return false;
  try {
    (storage ?? globalThis.localStorage).setItem(activePilotKey, id);
    return true;
  } catch {
    return false;
  }
}

export function newPilotSave(id: PilotId): Save {
  const fresh = newSave();
  const owner = isPilotId(id) ? id : firstPilot;
  const { alias, initial, color } = pilotInfo[owner];
  const paint = partKey('color', color);
  return {
    ...fresh,
    journeyV1:newJourney(owner),
    name: alias,
    robot: { ...fresh.robot, color, emblem: initial },
    owned: fresh.owned.includes(paint) ? fresh.owned : [...fresh.owned, paint],
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The legacy reader leaves several top-level values as-is. Reject malformed
// pilot documents before invoking its normal nested board/reward validation.
// Missing fields may use the pilot defaults; a document must still look like a
// modern Save, not an arbitrary object or a literal array/number.
function suitable(value: unknown, defaults: Save): value is Record<string, unknown> {
  if (!record(value) || value.playSettingsVersion !== 2 ||
      typeof value.day !== 'string' || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(value.day)) return false;
  for (const [key, field] of Object.entries(defaults)) {
    if (key==='journeyV1') continue; // validate independently, never reset the whole pilot
    const candidate = value[key];
    if (candidate === undefined) continue;
    if (Array.isArray(field) ? !Array.isArray(candidate)
      : record(field) ? !record(candidate)
        : typeof candidate !== typeof field || (typeof candidate === 'number' && !Number.isFinite(candidate))) return false;
  }
  return true;
}

export function readPilotSave(id: PilotId, storage?: ReadStorage): Save {
  const defaults = newPilotSave(id);
  if (!isPilotId(id)) return defaults;
  try {
    const raw = (storage ?? globalThis.localStorage).getItem(pilotSaveKey(id));
    if (raw === null) return defaults;
    const value: unknown = JSON.parse(raw);
    if (!suitable(value, defaults)) return defaults;
    const encoded = JSON.stringify({ ...defaults, ...value, learningEngineV1:readLearningEngine(value.learningEngineV1,id) });
    // No actual disk access in this adapter: a missing/corrupt slot never
    // opens another slot or any of the historical keys readSave knows about.
    return readSave({ getItem: key => key === saveKey ? encoded : null }, () => defaults);
  } catch {
    return defaults;
  }
}

export function persistPilotSave(id: PilotId, save: Save, storage?: WriteStorage): boolean {
  if (!isPilotId(id) || !record(save) || save.journeyReadOnly ||
      (save.autoGachaV100 && save.autoGachaV100.owner!==id) || !consistentGacha(save) ||
      (save.journeyV1!==undefined && !readJourney(save.journeyV1,id)) || !consistentJourney(save) ||
      (save.sugoroku?.journeyRide?.eventVersion===1 && !readBoard(save.sugoroku.board))) return false;
  try {
    (storage ?? globalThis.localStorage).setItem(pilotSaveKey(id), JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** An explicit reset replaces just the named slot, or leaves it intact on write failure. */
export function resetPilotSave(id: PilotId, storage?: WriteStorage): Save | undefined {
  if (!isPilotId(id)) return;
  const fresh = newPilotSave(id);
  return persistPilotSave(id, fresh, storage) ? fresh : undefined;
}


/** UI only. A tab that missed another tab's grant, close, or profile reset
 * must reload, not write its old snapshot back over the newer inventory.
 * This is an optimistic stale-write guard, not a multi-device lock. */
export function pilotSlotSession() {
  const snapshots=new Map<string,string|null>();
  const store={
    getItem(key:string) {
      const value=localStorage.getItem(key);
      snapshots.set(key,value);
      return value;
    },
    setItem(key:string,value:string) {
      const latest=localStorage.getItem(key);
      if (snapshots.has(key) ? snapshots.get(key)!==latest : latest!==null) {
        throw Error('Changed pilot slot');
      }
      localStorage.setItem(key,value);
      snapshots.set(key,value);
    },
  };
  return {
    read:(id:PilotId)=>readPilotSave(id,store),
    write:(id:PilotId,save:Save)=>persistPilotSave(id,save,store),
    reset:(id:PilotId)=>resetPilotSave(id,store),
  };
}
