import type { PilotId } from './pilotProfiles';
import type { Save } from './save';
import { isWorld, worldOrder, type WorldId } from './worlds';

export type JourneyRide = Readonly<{
  v:1; owner:PilotId; serial:number; routeVersion:1; worldId:WorldId; mode:'frontier'|'revisit';
  /** Absent on already-issued v9.4 tickets: finish those under the original rules. */
  eventVersion?:1;
}>;
export type PendingGate = Readonly<{
  owner:PilotId; serial:number; from:WorldId; to?:WorldId; kind:'next'|'finale';
}>;
export type JourneyV1 = {
  v:1; owner:PilotId; routeVersion:1; daySeals:WorldId[];
  serial:number; lastSettledSerial:number; pendingGate?:PendingGate;
};
export const newJourney = (owner:PilotId):JourneyV1 => ({
  v:1, routeVersion:1, owner, daySeals:[], serial:0, lastSettledSerial:0,
});

const pilot = (value:unknown):value is PilotId => value==='ao' || value==='riku';
const counter = (v:unknown):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=0;
export function readRide(raw:unknown):JourneyRide|undefined {
  if (!raw || typeof raw!=='object') return;
  const r = raw as Partial<JourneyRide>;
  if (r.v!==1 || r.routeVersion!==1 || !pilot(r.owner) || !isWorld(r.worldId) ||
      (r.eventVersion!==undefined && r.eventVersion!==1) || !counter(r.serial) || !r.serial || (r.mode!=='frontier' && r.mode!=='revisit')) return;
  return Object.freeze({ v:1, routeVersion:1, owner:r.owner, serial:r.serial, worldId:r.worldId, mode:r.mode,
    ...(r.eventVersion===1?{eventVersion:1 as const}:{}) });
}

export function sameRide(a?:JourneyRide, b?:JourneyRide):boolean {
  if (!a || !b) return a===b;
  return a.owner===b.owner && a.serial===b.serial && a.worldId===b.worldId &&
    a.mode===b.mode && a.v===b.v && a.routeVersion===b.routeVersion && a.eventVersion===b.eventVersion;
}

function gateFor(j:JourneyV1):PendingGate {
  const from = j.daySeals[j.daySeals.length-1], to = worldOrder[j.daySeals.length];
  const base = { owner:j.owner, serial:j.lastSettledSerial, from };
  return to ? { ...base, kind:'next', to } : { ...base, kind:'finale' };
}
function sameGate(a:PendingGate,b:PendingGate) {
  return a.owner===b.owner && a.serial===b.serial && a.from===b.from && a.to===b.to && a.kind===b.kind;
}

/** The frontier is derived from a verified, contiguous earned prefix. A
 * malformed extra seal, visited arena, old trip counter or level override
 * can never open a new stop. No pending gate is synthesized on read. */
export function readJourney(raw:unknown, owner?:PilotId):JourneyV1|undefined {
  if (!raw || typeof raw!=='object') return;
  const j = raw as Partial<JourneyV1>;
  if (j.v!==1 || j.routeVersion!==1 || !pilot(j.owner) || (owner && owner!==j.owner) ||
      !Array.isArray(j.daySeals) || !counter(j.serial) || !counter(j.lastSettledSerial) ||
      j.serial<j.lastSettledSerial || j.serial-j.lastSettledSerial>1) return;
  // In route version 1 only the full six-world tour permits revisits.
  // Never trim an unknown suffix and then overwrite the original document.
  const claimed=j.daySeals, daySeals=worldOrder.slice(0,j.lastSettledSerial);
  if (claimed.length!==daySeals.length || daySeals.some((id,i)=>claimed[i]!==id)) return;
  const result = { ...newJourney(j.owner), daySeals, serial:j.serial, lastSettledSerial:j.lastSettledSerial };
  if (j.pendingGate===undefined) return result;
  if (!j.pendingGate || !daySeals.length || j.serial!==j.lastSettledSerial || j.serial!==daySeals.length) return;
  const gate = gateFor(result);
  if (sameGate(j.pendingGate,gate)) return { ...result, pendingGate:gate };
}

// Phase 1 ends with a single finale. Further patrols revisit the six
// existing worlds in order, not a teaser for an unbuilt seventh world.
function destination(j:JourneyV1):WorldId {
  return worldOrder[j.daySeals.length] ?? worldOrder[j.lastSettledSerial % worldOrder.length];
}
export function nextWorld(save:Pick<Save,'journeyV1'>):WorldId {
  return save.journeyV1 ? destination(save.journeyV1) : worldOrder[0];
}
function ticket(j:JourneyV1,eventVersion?:1):JourneyRide {
  return Object.freeze({v:1, routeVersion:1, owner:j.owner, serial:j.serial, worldId:destination(j), ...(eventVersion?{eventVersion}:{}),
    mode:j.daySeals.length<worldOrder.length ? 'frontier' : 'revisit'});
}
export function depart(save:Save, owner:PilotId) {
  if (!pilot(owner) || save.journeyReadOnly || save.sugoroku || save.sugorokuReward ||
      (save.learningEngineV1 && save.learningEngineV1.owner!==owner)) return;
  const current = save.journeyV1===undefined ? newJourney(owner) : readJourney(save.journeyV1,owner);
  if (!current || current.pendingGate || current.serial!==current.lastSettledSerial ||
      current.serial>=Number.MAX_SAFE_INTEGER) return;
  const journeyV1 = { ...current, serial:current.serial+1 };
  return { journeyV1, journeyRide:ticket(journeyV1,1) };
}
function currentRide(j:JourneyV1,ride:JourneyRide) {
  return !j.pendingGate && j.serial===j.lastSettledSerial+1 && sameRide(ticket(j,ride.eventVersion),ride);
}

/** Called only by completeSugoroku, after the board history checks. This
 * transition emits no economic rewards. Its one Save write also contains
 * the existing station award and paid receipt, pinned to the departed world. */
export function settleJourney(save:Save, ride:JourneyRide):JourneyV1|undefined {
  const j = readJourney(save.journeyV1,ride.owner);
  if (!j || !currentRide(j,ride) || (save.learningEngineV1 && save.learningEngineV1.owner!==ride.owner)) return;
  const settled = { ...j, lastSettledSerial:ride.serial };
  if (ride.mode==='revisit') return settled;
  const opened = { ...settled, daySeals:[...j.daySeals,ride.worldId] };
  return { ...opened, pendingGate:gateFor(opened) };
}

export function acknowledgeGate(save:Save,owner:PilotId,gate:PendingGate):Save {
  const j = readJourney(save.journeyV1,owner);
  if (save.journeyReadOnly || save.sugoroku || save.sugorokuReward || !j?.pendingGate ||
      !gate || !sameGate(j.pendingGate,gate)) return save;
  const { pendingGate:_, ...journeyV1 } = j;
  return { ...save, journeyV1 };
}

/** Validate a round trip as a whole, including the case where a corrupt
 * ticket was omitted by a nested reader. Unknown in-flight formats must
 * not be reinterpreted as pre-journey tickets and paid a second time. */
export function consistentJourney(save:Save):boolean {
  const j = save.journeyV1, run=save.sugoroku, reward=save.sugorokuReward;
  if (run) {
    if (!run.board) return false;
    const events=run.board.v===3 ? run.board.events : undefined;
    if (events!==undefined && events?.v!==1) return false;
    if (events?.v!==run.journeyRide?.eventVersion) return false;
  }
  if (reward?.rideStar!==undefined && (reward.rideStar!==true || reward.journeyRide?.eventVersion!==1 ||
      (reward.phase!=='theater' && reward.phase!=='pilot'))) return false;
  if (!j || !j.serial) return run?.journeyRide===undefined && reward?.journeyRide===undefined;
  if (run) return !reward && !!run.journeyRide && currentRide(j,run.journeyRide);
  if (j.serial!==j.lastSettledSerial) return false;
  if (!reward) return true;
  const r = readRide(reward.journeyRide);
  if (!r || r.owner!==j.owner || r.serial!==j.serial) return false;
  if (r.mode==='frontier') return j.pendingGate?.from===r.worldId;
  return !j.pendingGate && j.daySeals.length===worldOrder.length &&
    r.serial>worldOrder.length && r.worldId===worldOrder[(r.serial-1)%worldOrder.length];
}
