import type { PilotId } from './pilotProfiles';
import type { Save } from './save';
import { isWorld, legacyWorldOrder, v95WorldOrder, worldOrder, type WorldId } from './worlds';

export type JourneyTour = 'day'|'night';
type RouteVersion = 1|2|3;
export type JourneyOverride = Readonly<{ kind:'once'|'fixed'; worldId:WorldId }>;
export type JourneyRide = Readonly<{
  v:1; owner:PilotId; serial:number; routeVersion:RouteVersion; worldId:WorldId; mode:'frontier'|'revisit';
  /** Only routes issued before v9.4.2 can omit the event tag. */
  eventVersion?:1;
  source?:JourneyOverride['kind'];
  /** Omitted is always day. Never infer this from a setting or clock. */
  tour?:'night';
}>;
export type PendingGate = Readonly<{
  owner:PilotId; serial:number; from:WorldId; to?:WorldId; kind:'next'|'finale'; tour?:'night';
}>;
export type JourneyV1 = {
  v:1; owner:PilotId; routeVersion:RouteVersion; daySeals:WorldId[];
  serial:number; lastSettledSerial:number; pendingGate?:PendingGate;
  /** Valid older stamps beyond the first new gap: revisitable, not shortcuts. */
  historicalSeals?:WorldId[];
  override?:JourneyOverride;
  /** On routes 2 and 3 a serial no longer determines the destination. Pin the
   * issued ticket separately from both the mutable board and its receipt. */
  ticket?:JourneyRide;
  /** Earned by acknowledging the real day moon gate, never by preview. */
  nightUnlocked?:true;
  nightSeals?:WorldId[];
  nightOverride?:JourneyOverride;
  /** Optional cycle cursors after finishing a tour; not unlocked stops. */
  dayNext?:WorldId;
  nightNext?:WorldId;
};
export const newJourney = (owner:PilotId):JourneyV1 => ({
  v:1, routeVersion:3, owner, daySeals:[], serial:0, lastSettledSerial:0,
});

const pilot = (value:unknown):value is PilotId => value==='ao' || value==='riku';
const counter = (v:unknown):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=0;
const version = (v:unknown):v is RouteVersion => v===1 || v===2 || v===3;
const timetable = (v:RouteVersion):readonly WorldId[] => v===1 ? legacyWorldOrder : v===2 ? v95WorldOrder : worldOrder;
const route = (j:JourneyV1) => timetable(j.routeVersion);
const enabled = (j:JourneyV1,tour:JourneyTour) => tour==='day' || (tour==='night' && j.nightUnlocked===true);
const seals = (j:JourneyV1,tour:JourneyTour) => tour==='night' ? j.nightSeals??[] : j.daySeals;
const selection = (j:JourneyV1,tour:JourneyTour) => tour==='night' ? j.nightOverride : j.override;
const frontier = (j:JourneyV1,tour:JourneyTour):WorldId|undefined => route(j)[seals(j,tour).length];
const stamped = (j:JourneyV1,id:WorldId,tour:JourneyTour) =>
  seals(j,tour).includes(id) || (tour==='day' && !!j.historicalSeals?.includes(id));
const available = (j:JourneyV1,id:WorldId,tour:JourneyTour) => enabled(j,tour) &&
  (stamped(j,id,tour) || (!j.pendingGate && frontier(j,tour)===id));
const isSource = (s:unknown):s is JourneyOverride['kind'] => s==='once' || s==='fixed';
const tag = (tour:JourneyTour) => tour==='night' ? {tour:'night' as const} : {};

export function readRide(raw:unknown):JourneyRide|undefined {
  if (!raw || typeof raw!=='object') return;
  const r = raw as Partial<JourneyRide>;
  if (r.v!==1 || !version(r.routeVersion) || !pilot(r.owner) || !isWorld(r.worldId) ||
      !timetable(r.routeVersion).includes(r.worldId) ||
      (r.tour!==undefined && (r.tour!=='night' || r.routeVersion!==3)) ||
      (r.eventVersion!==undefined && r.eventVersion!==1) || !counter(r.serial) || !r.serial ||
      (r.mode!=='frontier' && r.mode!=='revisit')) return;
  if (r.routeVersion===1 ? r.source!==undefined
      : (r.eventVersion!==1 || (r.source!==undefined && !isSource(r.source)))) return;
  return Object.freeze({ v:1, routeVersion:r.routeVersion, owner:r.owner, serial:r.serial, worldId:r.worldId, mode:r.mode,
    ...tag(r.tour??'day'), ...(r.eventVersion===1?{eventVersion:1 as const}:{}), ...(r.source?{source:r.source}:{}) });
}

export function sameRide(a?:JourneyRide, b?:JourneyRide):boolean {
  if (!a || !b) return a===b;
  return a.owner===b.owner && a.serial===b.serial && a.worldId===b.worldId && a.source===b.source && a.tour===b.tour &&
    a.mode===b.mode && a.v===b.v && a.routeVersion===b.routeVersion && a.eventVersion===b.eventVersion;
}

function gateFor(j:JourneyV1,tour:JourneyTour):PendingGate {
  const done=seals(j,tour), from=done[done.length-1], to=frontier(j,tour);
  const base = { owner:j.owner, serial:j.lastSettledSerial, from, ...tag(tour) };
  return to ? { ...base, kind:'next', to } : { ...base, kind:'finale' };
}
function sameGate(a:PendingGate,b:PendingGate) {
  return a.owner===b.owner && a.serial===b.serial && a.from===b.from && a.to===b.to && a.kind===b.kind && a.tour===b.tour;
}
function validOverride(setting:JourneyOverride,j:JourneyV1,tour:JourneyTour) {
  return !!setting && isSource(setting.kind) && isWorld(setting.worldId) && available(j,setting.worldId,tour);
}

// A historical suffix can come from the original six-stop train (even
// through version 2), or from version 2's ninth stop, now after skyrail.
// At least one old prefix must account for every stamp and cost no more
// than the real number of settled rides. An old stamp earned again after
// its gap cost two separate rides, even though we display just one seal.
function historicalCost(j:JourneyV1,history:WorldId[],settledFrontier:boolean):number {
  let cost=Infinity;
  for(const previous of j.routeVersion===3 ? [legacyWorldOrder,v95WorldOrder] : [legacyWorldOrder]) {
    const gap=previous.findIndex((id,i)=>id!==route(j)[i]);
    const n=j.daySeals.length;
    if (gap<0 || n<gap || (n===gap && settledFrontier)) continue;
    const remaining=previous.filter(id=>!j.daySeals.includes(id));
    if (history.length>remaining.length || remaining.slice(0,history.length).some((id,i)=>id!==history[i])) continue;
    cost=Math.min(cost,previous.length-remaining.length+history.length+n-gap);
  }
  return cost;
}

/** Validate against the *issued* timetable, before any migration. Never
 * repair a gap by granting unearned stamps, or discard an unknown suffix. */
export function readJourney(raw:unknown, owner?:PilotId):JourneyV1|undefined {
  if (!raw || typeof raw!=='object') return;
  const j = raw as Partial<JourneyV1>;
  if (j.v!==1 || !version(j.routeVersion) || !pilot(j.owner) || (owner && owner!==j.owner) ||
      !Array.isArray(j.daySeals) || !counter(j.serial) || !counter(j.lastSettledSerial) ||
      j.serial<j.lastSettledSerial || j.serial-j.lastSettledSerial>1) return;
  const result:JourneyV1 = { ...newJourney(j.owner), routeVersion:j.routeVersion,
    serial:j.serial, lastSettledSerial:j.lastSettledSerial };
  const legacy = result.routeVersion===1, active = result.serial!==result.lastSettledSerial;
  const claimed=j.daySeals, daySeals=route(result).slice(0,legacy ? j.lastSettledSerial : claimed.length);
  if (claimed.length!==daySeals.length || (j.lastSettledSerial>0 && !daySeals.length) ||
      daySeals.some((id,i)=>claimed[i]!==id)) return;
  result.daySeals=daySeals;
  if (legacy && (j.ticket!==undefined || j.override!==undefined || j.historicalSeals!==undefined)) return;
  let minimumSettled=daySeals.length;
  if (j.historicalSeals!==undefined) {
    const history=j.historicalSeals;
    if (!Array.isArray(history) || !history.length) return;
    minimumSettled=historicalCost(result,history,!active && j.ticket?.mode==='frontier');
    result.historicalSeals=[...history];
  }
  // A night flag cannot be manufactured by a legacy finale, an outstanding
  // daytime finale or an incomplete day prefix. Before redemption every
  // night field must be absent, even an empty array or a disabled override.
  const allDay=j.routeVersion===3 && daySeals.length===worldOrder.length;
  const pendingDay=j.pendingGate!==undefined && j.pendingGate?.tour===undefined;
  if (allDay && !pendingDay) {
    if (j.nightUnlocked!==true) return;
    const night=j.nightSeals;
    if (!Array.isArray(night) || night.length>worldOrder.length ||
        worldOrder.slice(0,night.length).some((id,i)=>id!==night[i])) return;
    result.nightUnlocked=true;
    result.nightSeals=[...night];
    minimumSettled+=night.length;
    if (j.dayNext!==undefined) {
      if (!isWorld(j.dayNext)) return;
      result.dayNext=j.dayNext;
    }
    if (j.nightNext!==undefined) {
      if (!isWorld(j.nightNext) || night.length!==worldOrder.length) return;
      result.nightNext=j.nightNext;
    }
  } else if (j.nightUnlocked!==undefined || j.nightSeals!==undefined || j.nightOverride!==undefined ||
      j.dayNext!==undefined || j.nightNext!==undefined) return;
  if (minimumSettled>j.lastSettledSerial) return;

  if (j.pendingGate!==undefined) {
    if (!j.pendingGate || active) return;
    const tour=j.pendingGate.tour??'day';
    if (!enabled(result,tour) || !seals(result,tour).length ||
        (legacy && j.serial!==daySeals.length)) return;
    const gate=gateFor(result,tour);
    if (!sameGate(j.pendingGate,gate)) return;
    result.pendingGate=gate;
  }
  if (j.ticket!==undefined) {
    const t=readRide(j.ticket);
    if (!t || t.routeVersion!==result.routeVersion || t.owner!==result.owner || t.serial!==result.serial) return;
    const tour=t.tour??'day', done=seals(result,tour);
    if (!enabled(result,tour) || (result.pendingGate && t.tour!==result.pendingGate.tour)) return;
    if (t.mode==='frontier') {
      if (t.worldId!==(active ? frontier(result,tour) : done[done.length-1])) return;
      if (!active && (tour==='day' && ((done.length===1 && t.serial!==1) || result.nightSeals?.length))) return;
    } else if (result.pendingGate || !stamped(result,t.worldId,tour) || frontier(result,tour)===t.worldId ||
        (!active && minimumSettled>=j.lastSettledSerial)) return;
    result.ticket=t;
  } else if (!legacy && (active || result.pendingGate)) return;
  for (const tour of ['day','night'] as const) {
    const key=tour==='night'?'nightOverride':'override';
    const value=j[key];
    if (value!==undefined) {
      if (!validOverride(value,result,tour)) return;
      result[key]={kind:value.kind,worldId:value.worldId};
    }
  }
  return result;
}

/** Keep the issued version until its ride, receipt and original gate close.
 * Prior v1 stamps and v2 stamps are merged by ID, never by stage index.
 * A plan for a no-longer-open unplayed frontier is retired, not leaked. */
function upgraded(j:JourneyV1):JourneyV1 {
  if (j.routeVersion===3 || j.pendingGate || j.serial!==j.lastSettledSerial) return j;
  const gap=j.daySeals.findIndex((id,i)=>worldOrder[i]!==id);
  const daySeals=gap<0 ? j.daySeals : j.daySeals.slice(0,gap);
  const history=worldOrder.filter(id=>stamped(j,id,'day') && !daySeals.includes(id));
  const next:JourneyV1={...newJourney(j.owner),serial:j.serial,lastSettledSerial:j.lastSettledSerial,daySeals,
    ...(history.length?{historicalSeals:history}:{})};
  if (j.override && validOverride(j.override,next,'day')) next.override=j.override;
  return next;
}
export function migrateIdleJourney(save:Save):Save {
  const j=save.journeyV1;
  if (save.journeyReadOnly || save.sugoroku || save.sugorokuReward || !j || j.routeVersion===3) return save;
  const checked=readJourney(j);
  if (!checked || checked.pendingGate || checked.serial!==checked.lastSettledSerial) return save;
  return {...save,journeyV1:upgraded(checked)};
}

type View = Pick<Save,'journeyV1'|'sugoroku'|'sugorokuReward'|'journeyReadOnly'>;
export function isNightUnlocked(save:Pick<Save,'journeyV1'|'journeyReadOnly'>):boolean {
  return !save.journeyReadOnly && readJourney(save.journeyV1)?.nightUnlocked===true;
}
function destination(j:JourneyV1,tour:JourneyTour):WorldId {
  const order=route(j);
  const plan=selection(j,tour);
  if (plan) return plan.worldId;
  const current=frontier(j,tour);
  if (current) return current;
  if (j.routeVersion===3) return (tour==='night'?j.nightNext:j.dayNext)??worldOrder[0];
  // Preserve old cyclic destinations until an in-flight ride has settled.
  const index=j.ticket ? order.indexOf(j.ticket.worldId)+1 : j.lastSettledSerial;
  return order[index%order.length];
}
export function nextWorld(save:View,tour:JourneyTour='day'):WorldId {
  const j=readJourney(save.journeyV1);
  return j && enabled(j,tour) ? destination(save.sugoroku || save.sugorokuReward ? j : upgraded(j),tour) : worldOrder[0];
}

export type JourneyStop = {kind:'cloud'} | {kind:'frontier'|'cleared';worldId:WorldId;historic?:true};
/** The presentation layer is never handed an ID, ARIA label or hint for
 * a closed world, even for the gate currently awaiting acknowledgement. */
export function journeyMap(save:Save,tour:JourneyTour='day'):JourneyStop[] {
  const j=readJourney(save.journeyV1);
  if (save.journeyReadOnly || (!j ? tour!=='day' : !enabled(j,tour))) return worldOrder.map(()=>({kind:'cloud'}));
  if (!j) return worldOrder.map((worldId,i)=>save.journeyV1===undefined && i===0
    ? {kind:'frontier',worldId} : {kind:'cloud'});
  const view=save.sugoroku || save.sugorokuReward ? j : upgraded(j);
  return worldOrder.map(worldId=>{
    if (!view.pendingGate && frontier(view,tour)===worldId) {
      return {kind:'frontier',worldId,...(stamped(view,worldId,tour)?{historic:true as const}:{})};
    }
    return stamped(view,worldId,tour) ? {kind:'cleared',worldId} : {kind:'cloud'};
  });
}

/** Pure replay. Serial zero is never issuable or acknowledgeable. A
 * historical stamp may replay its old transition only if it is still public. */
export function replayGate(save:Save,owner:PilotId,from:WorldId,tour:JourneyTour='day'):PendingGate|undefined {
  const j=readJourney(save.journeyV1,owner);
  if (!pilot(owner) || save.journeyReadOnly || !j || !enabled(j,tour) || j.pendingGate ||
      save.sugoroku || save.sugorokuReward || !isWorld(from) || !stamped(j,from,tour)) return;
  const view=upgraded(j);
  const order:readonly WorldId[]=tour==='day' && view.historicalSeals?.includes(from) ? legacyWorldOrder : route(view);
  const to=order[order.indexOf(from)+1];
  if (to && !available(view,to,tour)) return;
  const base={owner,serial:0,from,...tag(tour)};
  return to ? {...base,to,kind:'next'} : {...base,kind:'finale'};
}

function ownedJourney(save:Save, owner:PilotId) {
  if (!pilot(owner) || save.journeyReadOnly || (save.learningEngineV1 && save.learningEngineV1.owner!==owner)) return;
  const j=save.journeyV1===undefined ? newJourney(owner) : readJourney(save.journeyV1,owner);
  return j && !save.sugoroku && !save.sugorokuReward ? upgraded(j) : j;
}
export function setJourneyOverride(save:Save,owner:PilotId,setting?:JourneyOverride,tour:JourneyTour='day'):Save {
  const j=ownedJourney(save,owner);
  if (!j || j.routeVersion!==3 || !enabled(j,tour) || j.pendingGate || save.sugorokuReward ||
      !consistentJourney(save) || (setting!==undefined && !validOverride(setting,j,tour))) return save;
  const previous=selection(j,tour);
  if (setting?.kind===previous?.kind && setting?.worldId===previous?.worldId) return save;
  const key=tour==='night'?'nightOverride':'override';
  const updated={...j};
  if (setting) updated[key]={kind:setting.kind,worldId:setting.worldId};
  else delete updated[key];
  return { ...save, journeyV1:updated };
}

/** An explicit tour is required to start a night ride; a parent plan only
 * reserves its own tour. A stale day/night choice cannot consume a ticket. */
export function depart(save:Save, owner:PilotId, requested?:WorldId,tour:JourneyTour='day') {
  if (save.sugoroku || save.sugorokuReward) return;
  const current=ownedJourney(save,owner);
  if (!current || current.routeVersion!==3 || !enabled(current,tour) || current.pendingGate ||
      current.serial!==current.lastSettledSerial || current.serial>=Number.MAX_SAFE_INTEGER) return;
  const plan=selection(current,tour);
  const worldId=requested===undefined ? destination(current,tour) : requested;
  if (!isWorld(worldId) || !available(current,worldId,tour) || (plan && worldId!==plan.worldId)) return;
  const serial=current.serial+1;
  const journeyRide:JourneyRide = Object.freeze({v:1,routeVersion:3,owner,serial,worldId,eventVersion:1,...tag(tour),
    mode:worldId===frontier(current,tour) ? 'frontier' : 'revisit', ...(plan?{source:plan.kind}:{})});
  const journeyV1:JourneyV1={ ...current,serial,ticket:journeyRide };
  if (plan?.kind==='once') delete journeyV1[tour==='night'?'nightOverride':'override'];
  return { journeyV1, journeyRide };
}

function currentRide(j:JourneyV1,ride:JourneyRide) {
  if (j.pendingGate || j.serial!==j.lastSettledSerial+1) return false;
  if (j.routeVersion!==1) return sameRide(j.ticket,ride);
  return sameRide({v:1,routeVersion:1,owner:j.owner,serial:j.serial,worldId:destination(j,'day'),
    eventVersion:ride.eventVersion,mode:frontier(j,'day')?'frontier':'revisit'},ride) && !!readRide(ride);
}

/** Only completeSugoroku calls this transition after history validation.
 * No reward is minted here. A genuine revisit pays the normal patrol only. */
export function settleJourney(save:Save, ride:JourneyRide):JourneyV1|undefined {
  const j = readJourney(save.journeyV1,ride.owner);
  if (!j || !currentRide(j,ride) || (save.learningEngineV1 && save.learningEngineV1.owner!==ride.owner)) return;
  const tour=ride.tour??'day';
  const settled = { ...j, lastSettledSerial:ride.serial };
  if (ride.mode==='revisit') {
    // v9.5 cycled from the latest ticket once all stamps were in. Now
    // remember its successor per completed tour, not across both tours.
    if (j.routeVersion===3 && !frontier(j,tour))
      settled[tour==='night'?'nightNext':'dayNext']=worldOrder[(worldOrder.indexOf(ride.worldId)+1)%worldOrder.length];
    return settled;
  }
  if (ride.worldId!==frontier(j,tour)) return;
  if (tour==='night') {
    const opened={...settled,nightSeals:[...seals(j,tour),ride.worldId]};
    return {...opened,pendingGate:gateFor(opened,tour)};
  }
  const {historicalSeals,...base}=settled;
  const remaining=historicalSeals?.filter(id=>id!==ride.worldId);
  const opened = { ...base, daySeals:[...j.daySeals,ride.worldId],
    ...(remaining?.length?{historicalSeals:remaining}:{}) };
  return { ...opened, pendingGate:gateFor(opened,tour) };
}

export function acknowledgeGate(save:Save,owner:PilotId,gate:PendingGate):Save {
  const j = readJourney(save.journeyV1,owner);
  if (save.journeyReadOnly || save.sugoroku || save.sugorokuReward || !j?.pendingGate ||
      !gate || !sameGate(j.pendingGate,gate) ||
      (save.learningEngineV1 && save.learningEngineV1.owner!==owner)) return save;
  const { pendingGate:_, ...journeyV1 } = j;
  if (j.routeVersion===3 && gate.from==='moon' && gate.kind==='finale' && !gate.tour) {
    journeyV1.nightUnlocked=true;
    journeyV1.nightSeals=[];
  }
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
  if (j.routeVersion!==1 && !sameRide(j.ticket,r)) return false;
  if (r.mode==='frontier') return j.pendingGate?.from===r.worldId;
  if (j.routeVersion!==1) return !j.pendingGate && stamped(j,r.worldId,r.tour??'day');
  return !j.pendingGate && j.daySeals.length===legacyWorldOrder.length &&
    r.serial>legacyWorldOrder.length && r.worldId===legacyWorldOrder[(r.serial-1)%legacyWorldOrder.length];
}
