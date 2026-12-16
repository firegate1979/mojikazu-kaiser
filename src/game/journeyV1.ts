import type { PilotId } from './pilotProfiles';
import type { Save } from './save';
import { isWorld, legacyWorldOrder, worldOrder, type WorldId } from './worlds';

export type JourneyOverride = Readonly<{ kind:'once'|'fixed'; worldId:WorldId }>;
export type JourneyRide = Readonly<{
  v:1; owner:PilotId; serial:number; routeVersion:1|2; worldId:WorldId; mode:'frontier'|'revisit';
  /** Only routes issued before v9.4.2 can omit the event tag. */
  eventVersion?:1;
  source?:JourneyOverride['kind'];
}>;
export type PendingGate = Readonly<{
  owner:PilotId; serial:number; from:WorldId; to?:WorldId; kind:'next'|'finale';
}>;
export type JourneyV1 = {
  v:1; owner:PilotId; routeVersion:1|2; daySeals:WorldId[];
  serial:number; lastSettledSerial:number; pendingGate?:PendingGate;
  /** Valid older stamps beyond the first new gap: revisitable, not shortcuts. */
  historicalSeals?:WorldId[];
  override?:JourneyOverride;
  /** On route 2 a serial no longer determines the destination. Pin the
   * issued ticket separately from both the mutable board and its receipt. */
  ticket?:JourneyRide;
};
export const newJourney = (owner:PilotId):JourneyV1 => ({
  v:1, routeVersion:2, owner, daySeals:[], serial:0, lastSettledSerial:0,
});

const pilot = (value:unknown):value is PilotId => value==='ao' || value==='riku';
const counter = (v:unknown):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=0;
const route = (j:JourneyV1):readonly WorldId[] => j.routeVersion===1 ? legacyWorldOrder : worldOrder;
const isLegacy = (id:WorldId) => legacyWorldOrder.some(world=>world===id);
const firstInsertion=legacyWorldOrder.findIndex((id,i)=>id!==worldOrder[i]);
const frontier = (j:JourneyV1):WorldId|undefined => route(j)[j.daySeals.length];
const stamped = (j:JourneyV1,id:WorldId) => j.daySeals.includes(id) || !!j.historicalSeals?.includes(id);
const available = (j:JourneyV1,id:WorldId) => stamped(j,id) || (!j.pendingGate && frontier(j)===id);
const isSource = (s:unknown):s is JourneyOverride['kind'] => s==='once' || s==='fixed';
export function readRide(raw:unknown):JourneyRide|undefined {
  if (!raw || typeof raw!=='object') return;
  const r = raw as Partial<JourneyRide>;
  if (r.v!==1 || (r.routeVersion!==1 && r.routeVersion!==2) || !pilot(r.owner) || !isWorld(r.worldId) ||
      (r.eventVersion!==undefined && r.eventVersion!==1) || !counter(r.serial) || !r.serial ||
      (r.mode!=='frontier' && r.mode!=='revisit')) return;
  if (r.routeVersion===1 ? (!isLegacy(r.worldId) || r.source!==undefined)
      : (r.eventVersion!==1 || (r.source!==undefined && !isSource(r.source)))) return;
  return Object.freeze({ v:1, routeVersion:r.routeVersion, owner:r.owner, serial:r.serial, worldId:r.worldId, mode:r.mode,
    ...(r.eventVersion===1?{eventVersion:1 as const}:{}), ...(r.source?{source:r.source}:{}) });
}

export function sameRide(a?:JourneyRide, b?:JourneyRide):boolean {
  if (!a || !b) return a===b;
  return a.owner===b.owner && a.serial===b.serial && a.worldId===b.worldId && a.source===b.source &&
    a.mode===b.mode && a.v===b.v && a.routeVersion===b.routeVersion && a.eventVersion===b.eventVersion;
}

function gateFor(j:JourneyV1):PendingGate {
  const from = j.daySeals[j.daySeals.length-1], to = frontier(j);
  const base = { owner:j.owner, serial:j.lastSettledSerial, from };
  return to ? { ...base, kind:'next', to } : { ...base, kind:'finale' };
}
function sameGate(a:PendingGate,b:PendingGate) {
  return a.owner===b.owner && a.serial===b.serial && a.from===b.from && a.to===b.to && a.kind===b.kind;
}
function validOverride(setting:JourneyOverride,j:JourneyV1) {
  return !!setting && isSource(setting.kind) && isWorld(setting.worldId) && available(j,setting.worldId);
}

/** Validate against the *issued* timetable, before any migration. Never
 * repair a gap by granting unearned stamps, or discard an unknown suffix. */
export function readJourney(raw:unknown, owner?:PilotId):JourneyV1|undefined {
  if (!raw || typeof raw!=='object') return;
  const j = raw as Partial<JourneyV1>;
  if (j.v!==1 || (j.routeVersion!==1 && j.routeVersion!==2) || !pilot(j.owner) || (owner && owner!==j.owner) ||
      !Array.isArray(j.daySeals) || !counter(j.serial) || !counter(j.lastSettledSerial) ||
      j.serial<j.lastSettledSerial || j.serial-j.lastSettledSerial>1) return;
  const result:JourneyV1 = { ...newJourney(j.owner), routeVersion:j.routeVersion,
    serial:j.serial, lastSettledSerial:j.lastSettledSerial };
  const legacy = result.routeVersion===1, active = result.serial!==result.lastSettledSerial;
  const claimed=j.daySeals, daySeals=route(result).slice(0,legacy ? j.lastSettledSerial : claimed.length);
  // No one can revisit a route before collecting its first stamp.
  let minimumSettled=daySeals.length;
  if (claimed.length!==daySeals.length || j.lastSettledSerial<minimumSettled ||
      (j.lastSettledSerial>0 && !daySeals.length) || daySeals.some((id,i)=>claimed[i]!==id)) return;
  result.daySeals=daySeals;
  if (legacy && (j.ticket!==undefined || j.override!==undefined || j.historicalSeals!==undefined)) return;
  if (j.historicalSeals!==undefined) {
    // The only possible history is a previously completed v1 prefix, minus
    // stamps already earned again along the new line.
    const history=j.historicalSeals;
    if (!Array.isArray(history) || !history.length || daySeals.length<firstInsertion) return;
    const remaining=legacyWorldOrder.filter(id=>!daySeals.includes(id));
    // A historic stamp that has since rejoined the main line cost two
    // distinct rides (old + new), although only one stamp may be shown.
    const oldCount=legacyWorldOrder.length-remaining.length+history.length;
    minimumSettled=oldCount+daySeals.length-firstInsertion;
    if (history.length>remaining.length || minimumSettled>j.lastSettledSerial ||
        remaining.slice(0,history.length).some((id,i)=>history[i]!==id)) return;
    result.historicalSeals=[...history];
  }
  if (j.pendingGate!==undefined) {
    if (!j.pendingGate || !daySeals.length || active || (legacy && j.serial!==daySeals.length)) return;
    const gate=gateFor(result);
    if (!sameGate(j.pendingGate,gate)) return;
    result.pendingGate=gate;
  }
  if (j.ticket!==undefined) {
    const t=readRide(j.ticket);
    if (!t || t.routeVersion!==2 || t.owner!==result.owner || t.serial!==result.serial) return;
    if (t.mode==='frontier') {
      if (t.worldId!==(active ? frontier(result) : daySeals[daySeals.length-1])) return;
      if (!active && ((daySeals.length===1 && t.serial!==1) ||
          (result.historicalSeals && daySeals.length<=firstInsertion))) return;
    } else if (result.pendingGate || !stamped(result,t.worldId) || frontier(result)===t.worldId ||
        (!active && minimumSettled>=j.lastSettledSerial)) return;
    result.ticket=t;
  } else if (!legacy && (active || result.pendingGate)) return;
  if (j.override!==undefined) {
    if (!validOverride(j.override,result)) return;
    result.override={ kind:j.override.kind, worldId:j.override.worldId };
  }
  return result;
}

/** Preserve every v1 checkpoint until its receipt and original gate close.
 * Keep serials monotonic: revisits make them different from the stamp count. */
function upgraded(j:JourneyV1):JourneyV1 {
  if (j.routeVersion!==1 || j.pendingGate || j.serial!==j.lastSettledSerial) return j;
  const gap=j.daySeals.findIndex((id,i)=>worldOrder[i]!==id);
  const daySeals=gap<0 ? j.daySeals : j.daySeals.slice(0,gap);
  const history=j.daySeals.slice(daySeals.length);
  return { ...j, routeVersion:2, daySeals, ...(history.length ? { historicalSeals:history } : {}) };
}
export function migrateIdleJourney(save:Save):Save {
  const j=save.journeyV1;
  if (save.journeyReadOnly || save.sugoroku || save.sugorokuReward || j?.routeVersion!==1) return save;
  const checked=readJourney(j);
  if (!checked || checked.pendingGate || checked.serial!==checked.lastSettledSerial) return save;
  return {...save,journeyV1:upgraded(checked)};
}

function destination(j:JourneyV1):WorldId {
  const order=route(j);
  if (j.override) return j.override.worldId;
  const current=frontier(j);
  if (current) return current;
  // After the finale, continue cycling without another finale. Arbitrary
  // earlier revisits must not move the starting point of this tour.
  const index=j.ticket ? order.indexOf(j.ticket.worldId)+1 : j.lastSettledSerial;
  return order[index%order.length];
}
export function nextWorld(save:Pick<Save,'journeyV1'|'sugoroku'|'sugorokuReward'>):WorldId {
  const j=readJourney(save.journeyV1);
  return j ? destination(save.sugoroku || save.sugorokuReward ? j : upgraded(j)) : worldOrder[0];
}

export type JourneyStop = {kind:'cloud'} | {kind:'frontier'|'cleared';worldId:WorldId;historic?:true};
/** The presentation layer is never handed an ID, ARIA label or hint for
 * a closed world, even for the gate currently awaiting acknowledgement. */
export function journeyMap(save:Save):JourneyStop[] {
  const j=readJourney(save.journeyV1);
  if (save.journeyReadOnly) return worldOrder.map(()=>({kind:'cloud'}));
  if (!j) return worldOrder.map((worldId,i)=>save.journeyV1===undefined && i===0
    ? {kind:'frontier',worldId} : {kind:'cloud'});
  const view=save.sugoroku || save.sugorokuReward ? j : upgraded(j);
  return worldOrder.map(worldId=>{
    if (!view.pendingGate && frontier(view)===worldId) {
      return {kind:'frontier',worldId,...(stamped(view,worldId)?{historic:true as const}:{})};
    }
    return stamped(view,worldId) ? {kind:'cleared',worldId} : {kind:'cloud'};
  });
}

/** Pure replay. Serial zero is never issuable or acknowledgeable. A
 * historical stamp may replay its old transition only if it is still public. */
export function replayGate(save:Save,owner:PilotId,from:WorldId):PendingGate|undefined {
  const j=readJourney(save.journeyV1,owner);
  if (!pilot(owner) || save.journeyReadOnly || !j || j.pendingGate || save.sugoroku || save.sugorokuReward ||
      !isWorld(from) || !stamped(j,from)) return;
  const view=upgraded(j);
  const order:readonly WorldId[]=view.historicalSeals?.includes(from) ? legacyWorldOrder : route(view);
  const to=order[order.indexOf(from)+1];
  if (to && !available(view,to)) return;
  return to ? {owner,serial:0,from,to,kind:'next'} : {owner,serial:0,from,kind:'finale'};
}

function ownedJourney(save:Save, owner:PilotId) {
  if (!pilot(owner) || save.journeyReadOnly || (save.learningEngineV1 && save.learningEngineV1.owner!==owner)) return;
  const j=save.journeyV1===undefined ? newJourney(owner) : readJourney(save.journeyV1,owner);
  return j && !save.sugoroku && !save.sugorokuReward ? upgraded(j) : j;
}
export function setJourneyOverride(save:Save,owner:PilotId,setting?:JourneyOverride):Save {
  const j=ownedJourney(save,owner);
  if (!j || j.routeVersion!==2 || j.pendingGate || save.sugorokuReward ||
      !consistentJourney(save) || (setting!==undefined && !validOverride(setting,j))) return save;
  if (setting?.kind===j.override?.kind && setting?.worldId===j.override?.worldId) return save;
  const { override:_, ...base }=j;
  return { ...save, journeyV1:setting ? {...base,override:{kind:setting.kind,worldId:setting.worldId}} : base };
}

/** Map and home share one allocator. An invalid/stale map choice is a
 * no-op, never a silent substitution with a different destination. */
export function depart(save:Save, owner:PilotId, requested?:WorldId) {
  if (save.sugoroku || save.sugorokuReward) return;
  const current=ownedJourney(save,owner);
  if (!current || current.routeVersion!==2 || current.pendingGate || current.serial!==current.lastSettledSerial ||
      current.serial>=Number.MAX_SAFE_INTEGER) return;
  const { override,...base }=current;
  const worldId=requested===undefined ? destination(current) : requested;
  if (!isWorld(worldId) || !available(current,worldId) || (override && worldId!==override.worldId)) return;
  const serial=current.serial+1;
  const journeyRide:JourneyRide = Object.freeze({v:1,routeVersion:2,owner,serial,worldId,eventVersion:1,
    mode:worldId===frontier(current) ? 'frontier' : 'revisit', ...(override?{source:override.kind}:{})});
  const journeyV1:JourneyV1={ ...base,serial,ticket:journeyRide,...(override?.kind==='fixed'?{override}:{}) };
  return { journeyV1, journeyRide };
}

function currentRide(j:JourneyV1,ride:JourneyRide) {
  if (j.pendingGate || j.serial!==j.lastSettledSerial+1) return false;
  if (j.routeVersion===2) return sameRide(j.ticket,ride);
  return sameRide({v:1,routeVersion:1,owner:j.owner,serial:j.serial,worldId:destination(j),
    eventVersion:ride.eventVersion,mode:frontier(j)?'frontier':'revisit'},ride) && !!readRide(ride);
}

/** Only completeSugoroku calls this transition after history validation.
 * No reward is minted here. A genuine revisit pays the normal patrol only. */
export function settleJourney(save:Save, ride:JourneyRide):JourneyV1|undefined {
  const j = readJourney(save.journeyV1,ride.owner);
  if (!j || !currentRide(j,ride) || (save.learningEngineV1 && save.learningEngineV1.owner!==ride.owner)) return;
  const settled = { ...j, lastSettledSerial:ride.serial };
  if (ride.mode==='revisit') return settled;
  if (ride.worldId!==frontier(j)) return;
  const {historicalSeals,...base}=settled;
  const remaining=historicalSeals?.filter(id=>id!==ride.worldId);
  const opened = { ...base, daySeals:[...j.daySeals,ride.worldId],
    ...(remaining?.length?{historicalSeals:remaining}:{}) };
  return { ...opened, pendingGate:gateFor(opened) };
}

export function acknowledgeGate(save:Save,owner:PilotId,gate:PendingGate):Save {
  const j = readJourney(save.journeyV1,owner);
  if (save.journeyReadOnly || save.sugoroku || save.sugorokuReward || !j?.pendingGate ||
      !gate || !sameGate(j.pendingGate,gate)) return save;
  const { pendingGate:_, ...journeyV1 } = j;
  return { ...save, journeyV1:upgraded(journeyV1) };
}

/** Reject a corrupt ticket even when it was omitted by a nested reader.
 * Never reinterpret a damaged event board as an unticketed legacy payout. */
export function consistentJourney(save:Save):boolean {
  const j=readJourney(save.journeyV1), run=save.sugoroku, reward=save.sugorokuReward;
  if (save.journeyV1!==undefined && !j) return false;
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
  if (!r || r.owner!==j.owner || r.serial!==j.serial || r.routeVersion!==j.routeVersion) return false;
  if (j.routeVersion===2 && !sameRide(j.ticket,r)) return false;
  if (r.mode==='frontier') return j.pendingGate?.from===r.worldId;
  if (j.routeVersion===2) return !j.pendingGate && stamped(j,r.worldId);
  return !j.pendingGate && j.daySeals.length===legacyWorldOrder.length &&
    r.serial>legacyWorldOrder.length && r.worldId===legacyWorldOrder[(r.serial-1)%legacyWorldOrder.length];
}
