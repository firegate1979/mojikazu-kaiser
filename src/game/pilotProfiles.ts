import { readLearningEngine } from '../learning/learningEngine';
import { consistentGacha } from './autoGachaV100';
import { partKey } from './parts';
import { consistentJourney, newJourney, readJourney } from './journeyV1';
import { newSave, readSave, saveKey, type Save } from './save';
import { readBoard } from './sugoroku';
import { readParentAnalytics, shrinkParentAnalyticsOnQuota, stopParentAnalyticsOnQuota } from './parentAnalyticsV1';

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

function validPilotData(id:PilotId,save:Save):boolean {
  if (!isPilotId(id) || !record(save) || save.journeyReadOnly ||
      (save.learningEngineV1 && save.learningEngineV1.owner!==id) ||
      (save.parentAnalyticsV1 && save.parentAnalyticsV1.owner!==id) ||
      (save.parentFocusV101 && save.parentFocusV101.owner!==id) ||
      (save.autoGachaV100 && save.autoGachaV100.owner!==id) || !consistentGacha(save) ||
      (save.journeyV1!==undefined && !readJourney(save.journeyV1,id)) || !consistentJourney(save) ||
      (save.sugoroku?.journeyRide?.eventVersion===1 && !readBoard(save.sugoroku.board))) return false;
  return true;
}

/** Never use the gameplay reader's silent "new game" fallback to replace
 * a family snapshot. This is a read-only check, NOT another session/CAS. */
export function committedPilot(id:PilotId, raw:string):Save {
  const candidate:unknown=JSON.parse(raw);
  if (!suitable(candidate,newPilotSave(id)) ||
      !Array.isArray(candidate.owned) || !record(candidate.robot) ||
      !validPilotData(id,candidate as Save)) throw Error('Unreadable pilot');
  const save=candidate as Save;
  const analytics=readParentAnalytics(save.parentAnalyticsV1,id);
  return analytics ? {...save,parentAnalyticsV1:analytics} : save;
}

export function persistPilotSave(id: PilotId, save: Save, storage?: WriteStorage): boolean {
  if (!validPilotData(id,save)) return false;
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


export type PilotCommit =
  | { saved: Save; analytics?: 'trimmed' | 'paused' }
  | { error: 'stale' | 'quota' | 'unavailable' | 'invalid' };

/** UI only. A tab that missed another tab's grant, close, or profile reset
 * must reload, not write its old snapshot back over the newer inventory.
 * This is an optimistic stale-write guard, not a multi-device lock. */
export function pilotSlotSession(afterCommit?:(id:PilotId)=>void) {
  const snapshots=new Map<string,string|null>();
  function read(id:PilotId) {
    return readPilotSave(id,{getItem(key) {
      // A failed read must not give a default Save permission to replace
      // a slot just because this tab once knew its contents.
      snapshots.delete(key);
      const value=localStorage.getItem(key);
      snapshots.set(key,value);
      return value;
    }});
  }
  function commit(id:PilotId, save:Save):PilotCommit {
    if (!isPilotId(id)) return {error:'invalid'};
    const key=pilotSaveKey(id);
    const expected=snapshots.get(key);
    // Even a never-created slot requires a real read. A read-only peek
    // must neither authorize a write nor refresh a stale writer's CAS.
    if (expected===undefined) return {error:'unavailable'};
    let failedLength=Infinity;
    function attempt(candidate:Save):PilotCommit {
      let failure:PilotCommit={error:'invalid'};
      const ok=persistPilotSave(id,candidate,{setItem(k,value) {
        failure={error:'unavailable'};
        if (k!==key || snapshots.get(key)!==expected || localStorage.getItem(key)!==expected) {
          failure={error:'stale'};
          throw Error('Changed pilot slot');
        }
        // Only an actually smaller analytics payload can address capacity.
        if (value.length>=failedLength) {
          failure={error:'quota'};
          throw Error('No smaller pilot payload');
        }
        try {
          localStorage.setItem(key,value);
        } catch (error) {
          if (record(error) && error.name==='QuotaExceededError') {
            failedLength=value.length;
            failure={error:'quota'};
          }
          throw error;
        }
        snapshots.set(key,value);
      }});
      // No peek, stale tab, failed quota attempt or in-memory-only state
      // reaches the observer. It only gets the slot, never a Save object.
      if (ok && afterCommit) queueMicrotask(()=>afterCommit(id));
      return ok ? {saved:candidate} : failure;
    }
    const result=attempt(save);
    if ('saved' in result || result.error!=='quota') return result;
    // Quota alone permits bounded retries, each under the original CAS.
    // Never rerun the transaction (new dice, new exercise or a second grant).
    const compact=shrinkParentAnalyticsOnQuota(save,id);
    if (compact!==save) {
      const retried=attempt(compact);
      if ('saved' in retried) return {...retried,analytics:'trimmed'};
      if (retried.error!=='quota') return retried;
    }
    const prior=readPilotSave(id,{getItem:()=>expected});
    const paused=stopParentAnalyticsOnQuota(save,id,prior);
    if (paused!==save && paused!==compact) {
      const retried=attempt(paused);
      return 'saved' in retried ? {...retried,analytics:'paused'} : retried;
    }
    return result;
  }
  function resetCommit(id:PilotId):PilotCommit {
    if (!isPilotId(id)) return {error:'invalid'};
    const previous=snapshots.get(pilotSaveKey(id));
    let epoch=0;
    if (previous) {
      // Reset remains available for an otherwise damaged local slot.
      try { epoch=JSON.parse(previous)?.familyResetV102??0; } catch { /* legacy */ }
    }
    if (!Number.isSafeInteger(epoch) || epoch<0 || epoch===Number.MAX_SAFE_INTEGER) epoch=0;
    return commit(id,{...newPilotSave(id),familyResetV102:epoch+1});
  }
  return {
    read,
    peek:(id:PilotId)=>readPilotSave(id),
    commit,
    write:(id:PilotId,save:Save)=>'saved' in commit(id,save),
    resetCommit,
    reset(id:PilotId) {
      const result=resetCommit(id);
      if ('saved' in result) return result.saved;
    },
  };
}
