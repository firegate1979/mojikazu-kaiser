import type { Question } from '../learning/curriculum';
import { learningAttempt, learningFact } from '../learning/learningEngine';
import { mazeStep, readMazeProgress } from '../learning/maze';
import { bridgeMatches } from '../learning/spatial';
import type { PilotId } from './pilotProfiles';
import type { Save, SugorokuRun } from './save';
import { currentBoardChallenge, type BoardSlotId } from './sugoroku';

/** These are opportunities, not the number of questions, taps or pips. The
 * two 3D cards can change places; the third flexible stop never pays. */
const slots = {
  compose:['departure'], maze:['maze'], memory:['middle-scan'], bridge:['middle-link'],
  camera:['final-scan'], complement:['final-charge'],
  turntable:['power','rescue','outfit'], cargo:['power','rescue','outfit'],
} as const satisfies Partial<Record<Question['kind'], readonly BoardSlotId[]>>;
type Kind = Question['kind'];
export type PatrolProof = {
  owner:PilotId; session:string; ordinal:number; slot:BoardSlotId; kind:Kind;
  outcome:'independent'|'recoveredTransfer';
};
export type PatrolQuality = {v:1; entries:PatrolProof[]};
export const newPatrolQuality=():PatrolQuality=>({v:1,entries:[]});
const sessionOf=(run:SugorokuRun)=>'board:'+run.seed.toString(36)+':'+run.atPlay;
const isKind=(k:unknown):k is Kind=>typeof k==='string';
/** On the rotating Board every required gate is an opportunity, whatever its
 * theme this time. Older Boards keep their fixed stations. */
const rotates=(run:SugorokuRun)=>(run.spatialVersion??0)>=7;
const accepts=(run:SugorokuRun,slot:BoardSlotId,k:Kind)=>rotates(run) ? !slot.startsWith('detour-') :
  Object.hasOwn(slots,k) && (slots[k as keyof typeof slots] as readonly BoardSlotId[]).includes(slot);
const eligible=(r:SugorokuRun)=>r.learningVersion===1 && r.board.v===3 && (r.spatialVersion??0)>=6;
const construction=(kind:Kind)=>kind==='maze'||kind==='bridge'||kind==='memory'||kind==='trace'||kind==='dots'||kind==='tangram'||kind==='word';

/** Validate the final position of the journey, not just the hit callback.
 * The maze checkpoints every step EXCEPT its goal. MemoryMission emits its
 * solve only after memoryTap accepted the whole distinct multi-panel set. */
function demonstrated(run:SugorokuRun,q:Question):boolean {
  switch(q.kind) {
    case 'maze': {
      const p=readMazeProgress(q,run.mazeProgress);
      return !!p && !p.assisted && !p.state.bumps && mazeStep(q,p.state,q.goal).state.won;
    }
    case 'bridge': {
      const p=run.spatialInput;
      return p?.id===q.id && !p.assisted && !p.wrong && !!p.house && bridgeMatches(q,p.house);
    }
    case 'memory': return q.task!=='heard' && q.flashMs>0 && new Set(q.lit).size>=2;
    case 'compose': return !run.cognitiveAssisted && !run.cognitiveUnassessed;
    case 'camera': case 'cargo': case 'turntable':
      return !run.spatialInput?.assisted && !run.spatialInput?.wrong;
    case 'share': return !run.shareInput?.assisted && !run.shareInput?.wrong;
    case 'gridMap': return !run.gridMapInput?.assisted && !run.gridMapInput?.wrong;
    case 'story': return !run.storyInput?.replayed && !run.storyInput?.wrong;
    case 'balance': case 'fold': return !run.tier2Input?.assisted && !run.tier2Input?.wrong;
    default: return true;
  }
}

/** Run immediately AFTER committing the learning event but BEFORE collapsing
 * the flag for the old medals. A retry of the old fact has no transfer value.
 * A stale event cannot borrow lastOutcome from a different exercise. */
export function patrolProof(before:Save,after:Save,run:SugorokuRun,q:Question,first:boolean,slips=0):PatrolProof|undefined {
  const slot=currentBoardChallenge(run.board)?.slotId, kind=q.kind;
  if(!first || slips!==0 || !slot || !eligible(run) || run.patrolQuality?.v!==1 || !run.study ||
    run.pending || run!==before.sugoroku || !accepts(run,slot,kind) || !demonstrated(run,q))return;
  const session=sessionOf(run), ordinal=run.board.solved, id=session+':'+ordinal;
  const old=before.learningEngineV1, engine=after.learningEngineV1;
  if(!engine || engine===old || old?.recent.includes(id) || engine.recent.at(-1)!==id ||
    old && old.owner!==engine.owner || old?.skills[kind]===engine.skills[kind])return;
  const a=learningAttempt(old,id), outcome=engine.skills[kind]?.lastOutcome;
  if(outcome==='recoveredTransfer') {
    if(!a?.fact || a.fact===learningFact(q) || !a.variant || a.variant!==run.study.revision ||
      a.hinting || a.practiceOnly || a.skill!==kind)return;
    // A single new choice following support is a genuine second chance.
    // Cycling through choices until one sticks must not farm the bonus.
    // Later constructed solutions still demonstrate the complete process.
    if(!construction(kind) && (a.variant>1 || a.misses>1))return;
  } else if(outcome!=='independent' || run.study.revision!==0 || a?.assisted || a?.misses)return;
  return {owner:engine.owner,session,ordinal,slot,kind,outcome};
}

function readEntry(value:unknown,run:SugorokuRun,slot:BoardSlotId,ordinal:number):PatrolProof|undefined {
  if(!value || typeof value!=='object' || !eligible(run))return;
  const p=value as Partial<PatrolProof>;
  if(p.session!==sessionOf(run) || p.ordinal!==ordinal || p.slot!==slot || !isKind(p.kind) || !accepts(run,slot,p.kind) ||
     (p.owner!=='ao' && p.owner!=='riku') || (p.outcome!=='independent' && p.outcome!=='recoveredTransfer'))return;
  return {owner:p.owner,session:p.session,ordinal,slot,kind:p.kind,outcome:p.outcome};
}

/** Scores are derived, never loaded. Recheck already-advanced ordinals against
 * the replayed route and the generated deck, including both flexible cards. */
export function readPatrolQuality(value:unknown,run:SugorokuRun,kindAt:(slot:BoardSlotId)=>Question['kind']):PatrolQuality|undefined {
  if(!value || typeof value!=='object' || run.board.v!==3 || (run.spatialVersion??0)<6)return;
  const raw=value as Partial<PatrolQuality>;
  if(raw.v!==1)return;
  const result=newPatrolQuality();
  // A damaged ledger should fall back to today's base reward, not the old
  // automatic capsule path. An absent marker still means a legacy Board.
  if(!Array.isArray(raw.entries))return result;
  for(const item of raw.entries.slice(0,10)) {
    if(!item || !Number.isInteger(item.ordinal) || item.ordinal<0 || item.ordinal>=run.board.solved)continue;
    const slot=run.board.completedSlots[item.ordinal];
    const p=readEntry(item,run,slot,item.ordinal);
    if(!p || kindAt(slot)!==p.kind || result.entries.some(e=>e.slot===p.slot || e.kind===p.kind || e.owner!==p.owner))continue;
    result.entries.push(p);
  }
  return result;
}

export function pendingPatrolProof(value:unknown,run:SugorokuRun,q:Question):PatrolProof|undefined {
  const a=run.pending, slot=currentBoardChallenge(run.board)?.slotId;
  if(!a || !slot || !run.study || !run.patrolQuality || a.eligible===false || a.slips || !demonstrated(run,q))return;
  const p=readEntry(value,run,slot,run.board.solved);
  if(!p || q.kind!==p.kind || (p.outcome==='independent')!==a.first ||
    (p.outcome==='independent')!==(run.study.revision===0) ||
    (!construction(p.kind) && run.study.revision>1))return;
  return p;
}

/** The proof follows the pending answer through a reload. Spend that latch
 * only on a successful solve transition, never on the animation callback. */
export function commitPatrolQuality(run:SugorokuRun,q:Question,owner:PilotId|undefined):PatrolQuality|undefined {
  const quality=run.patrolQuality;
  if(!quality || !owner || !run.pending?.proof)return quality;
  const p=pendingPatrolProof(run.pending.proof,run,q);
  if(!p || p.owner!==owner || quality.entries.some(e=>e.kind===p.kind || e.slot===p.slot))return quality;
  return {v:1,entries:[...quality.entries.filter(e=>e.owner===owner),p]};
}

export function patrolQualityCount(run:SugorokuRun,owner?:PilotId):number {
  if(!eligible(run) || run.board.v!==3 || run.patrolQuality?.v!==1)return 0;
  const entries=run.patrolQuality.entries;
  if(!Array.isArray(entries))return 0;
  const pilot=owner??entries[0]?.owner;
  const confirmed=new Map<Kind,PatrolProof>();
  const used=new Set<BoardSlotId>();
  for(const entry of entries.slice(0,10)) {
    if(!entry || !Number.isInteger(entry.ordinal) || used.has(entry.slot))continue;
    const p=readEntry(entry,run,run.board.completedSlots[entry.ordinal],entry.ordinal);
    if(p && p.owner===pilot) { confirmed.set(p.kind,p); used.add(p.slot); }
  }
  // A lone lucky pick is provisional. Require two genuine reconstructions;
  // corroborate one-tap answers with a second, different fact in the same
  // family. A fresh transfer has its own contrasting stimulus. There is no
  // clock, speech availability, question-count or difficulty multiplier.
  const anchors=[...confirmed.keys()].filter(construction).length;
  if(anchors<2)return anchors;
  let count=anchors;
  // The rotating Board brings different relatives every ride: any second
  // choice corroborates the first there.
  const families:readonly (readonly Kind[])[]=rotates(run) ? [[...confirmed.keys()].filter(kind=>!construction(kind))] :
    [['compose','cargo','complement'],['turntable','camera']];
  for(const family of families) {
    const matched=family.filter(kind=>confirmed.has(kind));
    count+=matched.length>=2 ? matched.length :
      matched.filter(kind=>confirmed.get(kind)?.outcome==='recoveredTransfer').length;
  }
  return count;
}
export function patrolQualityTier(run:SugorokuRun,owner?:PilotId):0|1|2 {
  const n=patrolQualityCount(run,owner);
  return n>=6?2:n>=4?1:0;
}
