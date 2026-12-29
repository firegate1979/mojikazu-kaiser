import { brainLines, lines, sugorokuLines } from '../audio/lines';
import { progressLevel } from '../game/progressSettings';
import { createBalanceQuestion } from './balance';
import { createForcedBrain, isBrain } from './brain';
import type { Lv4 } from './brainTypes';
import { createCompose } from './compose';
import { createMission, ranks, voiced, type Profile, type Question } from './curriculum';
import { createFoldQuestion } from './fold';
import { createGridMapQuestion } from './gridMap';
import { learningFact, learningMode } from './learningEngine';
import { createMora } from './mora';
import { createShareQuestion } from './share';
import { createBridgeQuestion, createCameraQuestion, createCargoQuestion, createTurntableQuestion } from './spatial';
import { createStoryQuestion } from './story';

// A redraw must never advance the deck, a sibling's seed, or another station.
// Keep a private, replayable stream instead of sampling during React render.
function stream(seed:number) {
  let x=seed>>>0;
  return ()=>{
    x=(x+0x6d2b79f5)|0;
    let t=Math.imul(x^(x>>>15),1|x);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/0x100000000;
  };
}

export function questionPoolLevel(q:Question,settings?:Profile['progressSettings']):Lv4 {
  if(q.adaptiveLevel) return q.adaptiveLevel;
  if('requestedLevel' in q && q.requestedLevel===4) return 4;
  if('level' in q) return q.level;
  const letters=q.kind==='read'||q.kind==='word'||q.kind==='trace';
  const fixed=progressLevel(settings,letters?'letters':'numbers');
  if(fixed) return fixed;
  // Legacy Auto prompts have no level. Preserve the visible challenge,
  // not a mutable mastery score that might differ when resuming.
  switch(q.kind) {
    case 'word': return q.value.length===4 ? 4 : q.value.length===3 ? 3 : q.options.length>2 ? 2 : 1;
    case 'read': return q.support ? (q.options.length>3 ? 2 : 1) : voiced.includes(q.value) ? 4 : 3;
    case 'trace': return (Math.max(0,ranks.findIndex(row=>row.includes(q.value)))+1) as Lv4;
    case 'teens': return q.value<=14 ? 1 : q.value<=16 ? 2 : q.value<=18 ? 3 : 4;
    default: return q.value===0 ? 3 : q.value<=4 ? 1 : q.value<=6 ? 2 : q.value<=9 ? 3 : 4;
  }
}

// Always use the original generators: IDs, speech, unique answers, geometry
// and tap protocols must agree. Only the question changes, not slot/owner.
function draw(q:Question,level:Lv4,rng:()=>number,avoid:Set<string>,profile?:Profile):Question {
  if(isBrain(q)) {
    const next=createForcedBrain(q.kind,level,rng,avoid,{
      known:profile?.known,dotsProgress:profile?.dotsProgress,tangramProgress:profile?.tangramProgress,
    },q.voice===sugorokuLines.turntable);  // the old final station's dial only has right angles
    if(next.kind==='maze' && q.kind==='maze') next.rings??=q.rings ?? 'bright';
    if(q.voice.startsWith(lines.bossScan(''))) next.voice=lines.bossScan(next.voice);
    if(q.voice===sugorokuLines.turntable && next.kind==='shape' && next.task==='rotate')
      next.voice=q.voice;
    return next;
  }
  switch(q.kind) {
    case 'cargo': return createCargoQuestion(level,Math.floor(rng()*0x100000000));
    case 'turntable': return createTurntableQuestion(level,Math.floor(rng()*0x100000000),profile?.smallStepV133);
    case 'bridge': return createBridgeQuestion(level,rng,avoid);
    case 'camera': return createCameraQuestion(level,rng,avoid);
    case 'compose': return createCompose(level,rng,avoid,profile?.legacyCompose);
    case 'mora': return createMora(level,rng,avoid);
    case 'share': return createShareQuestion(level,rng,avoid);
    case 'gridMap': return createGridMapQuestion(level,rng,avoid);
    case 'story': return createStoryQuestion(level,rng,avoid);
    case 'balance': return createBalanceQuestion(level,rng,avoid);
    case 'fold': return createFoldQuestion(level,rng,avoid,profile?.smallStepV133);
    default: {
      // A neutral profile avoids changing this offer after other results
      // are saved. Only the requested kind is drawn, never a new patrol.
      const neutral:Profile={name:'',focus:'patrol',known:[],numbers:{},read:{},trace:{},brain:{},
        smallStepV133:q.kind==='teens'&&q.smallStepV133,
        progressSettings:{preset:'auto',perTheme:{letters:level,numbers:level}}};
      const plays='skin' in q ? ['belt','bit','train'].indexOf(q.skin) : 0;
      const next=createMission('numbers',neutral,plays,rng,0,false,[q.kind])[0];
      // The mute substitute on Board v3 must remain playable without sound.
      if(q.kind==='read' && q.support && next.kind==='read' && !next.support)
        return {...next,adaptiveLevel:level,support:true,prompt:`「${next.value}」を つかまえよう！`};
      return {...next,adaptiveLevel:level};
    }
  }
}

function exclude(avoid:Set<string>,q:Question) {
  if('id' in q) avoid.add(q.id);
  if(q.kind==='dots') avoid.add('dots:'+q.figure);
  if(q.kind==='tangram') avoid.add('tangram:'+q.puzzle);
  if(q.kind==='maze') avoid.add('maze:'+q.level+':'+q.seed);
}

function redraw(q:Question,seed:number,level:Lv4,revision:number,profile?:Profile,opening=false) {
  const same=questionPoolLevel(q,profile?.progressSettings)===level;
  const rng=stream(seed);
  const mode=learningMode(q);
  const avoid=new Set<string>();
  // In particular, the Board memory slot must never silently become audio-only.
  if(q.kind==='memory') avoid.add(q.task==='heard' ? 'place' : 'heard');
  if(same) exclude(avoid,q);
  const facts=new Set([learningFact(q)]);
  const fresh:Question[]=[];
  // Rebuild only the requested prefix, bounded even for a damaged save.
  // Small catalogs cycle after exhaustion; a permutation alone never counts.
  const wanted=Math.min(revision,6);
  for(let attempt=0;attempt<48;attempt++) {
    const next=draw(q,level,rng,avoid,profile);
    if(next.kind!==q.kind || questionPoolLevel(next,profile?.progressSettings)!==level) continue;
    if(!same) return next;
    if(learningMode(next)!==mode) continue;
    // A hidden legacy base was never shown to the player. Forbidding its
    // old rightmost answer here would bias *all* new boards the other way.
    if(opening && q.kind==='order' && q.from==='right' && q.voice===brainLines.rightOf) return next;
    if(next.kind==='maze' && q.kind==='maze' && next.mission!==q.mission) continue;
    const fact=learningFact(next);
    if(facts.has(fact)) continue;
    if(fresh.length===wanted-1 && revision<=6) return next;
    facts.add(fact);
    exclude(avoid,next);
    fresh.push(next);
    if(fresh.length===wanted) break;
  }
  // A sole alternative (e.g. two anchor positions) must alternate with
  // the original. Recoveries compare facts to the *first* prompt, not taps.
  if(fresh.length===0 || (fresh.length===1 && revision%2===0)) return q;
  return fresh[(revision-1)%fresh.length];
}

export const OPENINGS=40;
/** Initial offer, including modernization of a private legacy Board seed. */
export function adaptQuestionLevel(q:Question,seed:number,level:Lv4,profile?:Profile):Question {
  return redraw(q,seed,level,1,profile,true);
}
/** The n-th other opening of the same theme and level, in any of its modes. */
export function anotherOpening(q:Question,seed:number,n:number,profile?:Profile):Question {
  const level=questionPoolLevel(q,profile?.progressSettings);
  const next=draw(q,level,stream(seed+Math.imul(n,0x9e3779b1)),new Set(q.kind==='memory' ? ['heard'] : []),profile);
  return next.kind===q.kind && questionPoolLevel(next,profile?.progressSettings)===level ? next : q;
}
/** 0 keeps the offer; otherwise the opening not asked for the longest time. */
export function freshestOpening(q:Question,seed:number,recent:readonly string[],profile?:Profile):number {
  let best=0, age=recent.lastIndexOf(learningFact(q));
  for(let n=1;n<=OPENINGS && age>=0;n++) {
    const at=recent.lastIndexOf(learningFact(anotherOpening(q,seed,n,profile)));
    if(at<age) { best=n; age=at; }
  }
  return best;
}
export function adaptiveQuestion(q:Question,seed:number,level?:Lv4,profile?:Profile):Question {
  return redraw(q,seed,level??questionPoolLevel(q,profile?.progressSettings),1,profile);
}

/** Always supply the original displayed prompt (after any level override).
 * Revision zero is the unmodified question; retries use their own stream. */
export function equivalentQuestion(q:Question,seed:number,revision:number,profile?:Profile):Question {
  if(!Number.isSafeInteger(revision) || revision<1) return q;
  return redraw(q,seed^0x27d4eb2d,questionPoolLevel(q,profile?.progressSettings),revision,profile);
}
