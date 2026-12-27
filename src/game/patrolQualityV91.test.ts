import { describe, expect, it } from 'vitest';
import { learningFact } from '../learning/learningEngine';
import { mazeStart, mazeStep } from '../learning/maze';
import { memoryTap } from '../learning/memory';
import { SHARE_DEPOT, shareCarCapacity, shareClassification } from '../learning/share';
import { editBridge } from '../learning/spatial';
import { newPilotSave, readPilotSave, type PilotId } from './pilotProfiles';
import { patrolProof, patrolQualityCount, patrolQualityTier } from './patrolQualityV91';
import { progression } from './progressionV91';
import {
  commitSugorokuAnswer, completeSugoroku, currentSugorokuQuestion, makeSugorokuRun, prepareBoardStudy,
  readSugorokuRun, storeSugorokuMaze, storeSugorokuSpatial, type Save, type SugorokuRun,
} from './save';
import { commitStudy, updateStudyAttempt } from './studyV90';
import { boardReducer, currentBoardChallenge } from './sugoroku';

function start(owner:PilotId='ao',seed=.4,voice=false,version:6|7=6,turn=0) {
  const save=newPilotSave(owner);
  return prepareBoardStudy({...save,sugoroku:{...makeSugorokuRun(save,()=>seed,voice,3,version),atPlay:turn,learningVersion:1}});
}

const session=(r:SugorokuRun)=>'board:'+r.seed.toString(36)+':'+r.atPlay;
const key=(r:SugorokuRun)=>session(r)+':'+r.board.solved;
const reload=(s:Save,owner:PilotId='ao')=>readPilotSave(owner,{getItem:()=>JSON.stringify(s)});

function solve(s:Save,owner:PilotId='ao',first=true,eligible=true) {
  const r=s.sugoroku!, q=currentSugorokuQuestion(r)!;
  const c=commitStudy(s,owner,key(r),session(r),q,first,eligible,r.study!.level,r.study!.fixed);
  const proof=patrolProof(s,c,r,q,first);
  return {...c,sugoroku:{...r,pending:{first:first && !r.study!.revision,charge:2 as const,
    index:r.board.solved,slotId:currentBoardChallenge(r.board)!.slotId,proof}}};
}

// Exercise the actual Board path without feeding an answer count to the
// economy. Only the spare, switched or detour slots skip the lesson renderer.
function tour(face:1|6,seed:number,voice:boolean,owner:PilotId='ao',hands=true,version:6|7=6,turn=0) {
  let s=start(owner,seed,voice,version,turn);
  while(s.sugoroku!.board.phase!=='complete') {
    let run=s.sugoroku!;
    const b=run.board;
    if(b.v!==3)throw Error('Expected Board v3');
    const slotId=currentBoardChallenge(b)?.slotId, q=currentSugorokuQuestion(run);
    if(q && (version===7 ? !slotId?.startsWith('detour-') : slotId==='power'||slotId==='rescue'||slotId==='outfit'?q.kind==='turntable'||q.kind==='cargo':
      slotId!=='switch'&&!slotId?.startsWith('detour-'))) {
      if(hands && q.kind==='bridge') {
        let house=q.initial;
        q.target.stacks.forEach((stack,i)=>{
          for(const color of stack.slice(house.stacks[i].length)) {
            house=editBridge(q,house,i,{type:'place',color});
            run=storeSugorokuSpatial(run,{id:q.id,house});
          }
        });
      }
      if(hands && q.kind==='maze') {
        let state=mazeStart(q);
        for(const cell of q.path.slice(1,-1)) {
          state=mazeStep(q,state,cell).state;
          run=storeSugorokuMaze(run,{v:1,seed:q.seed,level:q.level,state,assisted:false});
        }
        expect(mazeStep(q,state,q.goal).state.won).toBe(true);
      }
      if(q.kind==='memory') {
        expect(q.task).not.toBe('heard');
        const found:number[]=[];
        for(const panel of q.lit) {
          expect(memoryTap(q,found,panel)).toBe(true);
          found.push(panel);
        }
        expect(found.length).toBeGreaterThanOrEqual(2);
      }
      if(q.kind==='share')run={...run,shareInput:{id:q.id,state:q.level===4 ? {kind:'cars',destinations:
        Array.from({length:q.passengers},(_,i)=>i<shareCarCapacity(q)*q.carriages ? i%q.carriages : SHARE_DEPOT)} :
        {kind:'pairs',pairs:Array.from({length:Math.min(q.passengers,q.seats)},(_,i)=>[i,i] as const),
          ...(q.level>1 ? {classification:shareClassification(q)} : {})}}};
      if(q.kind==='balance'||q.kind==='fold')run={...run,tier2Input:{id:q.id,choice:q.answer}};
      if(q.kind==='story')run={...run,storyInput:{id:q.id,exposure:'visual',answers:[...q.answer]}};
      if(q.kind==='gridMap')run={...run,gridMapInput:{id:q.id,choice:q.answer}};
      const accepted=solve({...s,sugoroku:run},owner);
      const next=commitSugorokuAnswer(reload(accepted,owner));
      expect(commitSugorokuAnswer(next)).toBe(next);
      expect(next.sugoroku?.board.solved).toBe(b.solved+1);
      s=prepareBoardStudy(next);
    } else {
      if(q)expect(solve(s,owner).sugoroku.pending.proof).toBeUndefined();
      const board=boardReducer(b,b.phase==='idle'?{type:'roll',value:face}:
        b.phase==='moving'?{type:'step',turn:b.turn,pos:b.pos}:
        b.phase==='branch'?{type:'choose',branch:'reward'}:
        {type:'solve',index:b.solved,slotId});
      expect(board).not.toBe(b);
      s=prepareBoardStudy({...s,sugoroku:{...run,board,study:undefined}});
    }
  }
  return s;
}

describe('rotating Board proofs',()=>{
  it('どの順番の旅でも、全駅を初回自力で解けば最高ランクに届く。当てずっぽうの一択だけでは上がらない',()=>{
    for(const owner of ['ao','riku'] as const)for(let turn=0;turn<20;turn++) {
      const s=tour(6,.42,turn%2===0,owner,true,7,turn);
      expect(patrolQualityCount(s.sugoroku!,owner),owner+turn).toBeGreaterThanOrEqual(6);
      expect(completeSugoroku(s).sugorokuReward).toMatchObject({qualityTier:2,drops:[]});
    }
    const s=tour(6,.42,false,'riku',true,7), r=s.sugoroku!;
    const choices=r.patrolQuality!.entries.filter(e=>!['maze','memory','bridge','trace','dots','tangram'].includes(e.kind));
    expect(choices.length).toBeGreaterThan(3);
    expect(patrolQualityTier({...r,patrolQuality:{v:1,entries:choices}})).toBe(0);
  });
});

describe('v9.1 real Board proofs',()=>{
  it.each([[6,.42,false,'ao'],[1,.9,true,'riku'],[6,.19,true,'riku'],[1,.13,false,'ao']] as const)(
    'keeps eight confirmations on face %i, seed %f, audio %s and pilot %s after every pending reload',
    (face,seed,voice,owner)=>{
      const s=tour(face,seed,voice,owner), r=s.sugoroku!;
      expect(r.board.solved).toBe(face===1?13:10);
      expect(patrolQualityCount(r,owner)).toBe(8);
      expect(patrolQualityCount(r,owner==='ao'?'riku':'ao')).toBe(0);
      const paid=completeSugoroku(s);
      expect(progression(paid)).toMatchObject({patrols:1,stamps:0,xp:4,cores:0,boost:2,vouchers:0});
      expect(paid.sugorokuReward).toMatchObject({qualityTier:2,drops:[]});
      expect(completeSugoroku(paid)).toBe(paid);
    });
  it('does not turn even perfect lucky one-taps plus one memory round into rewards without real actions',()=>{
    const s=tour(6,.7,true,'ao',false);
    expect(patrolQualityCount(s.sugoroku!)).toBe(1);
    expect(progression(completeSugoroku(s))).toMatchObject({patrols:1,xp:4,cores:0,boost:0,stamps:0,vouchers:0});
  });
  it('holds isolated choices, confirms linked pairs, and covers both sides of both thresholds',()=>{
    const s=tour(6,.19,false),r=s.sugoroku!, entries=r.patrolQuality!.entries;
    const without=(...exclude:string[])=>({...r,patrolQuality:{v:1 as const,entries:entries.filter(e=>!exclude.includes(e.kind))}});
    const cases=[
      without('cargo','complement','camera','turntable'),
      without('bridge','camera','turntable','complement'),
      without('camera','turntable','complement'),
      without('camera','turntable'), without('cargo'), without(),
    ];
    expect(cases.map(r=>patrolQualityCount(r))).toEqual([3,4,5,6,7,8]);
    expect(cases.map(r=>patrolQualityTier(r))).toEqual([0,1,1,2,2,2]);
    const t1=completeSugoroku({...s,sugoroku:cases[1]});
    expect(progression(t1)).toMatchObject({cores:0,boost:1});
  });
  it('keeps a genuine recovery on a new fact separate from first-try medals and rejects cycling or practice',()=>{
    const s=start(), r=s.sugoroku!, q=currentSugorokuQuestion(r)!;
    const change=(revision:number)=>{
      const state=updateStudyAttempt(s,'ao',key(r),q,{revision,misses:revision,assisted:true,hinting:false});
      return {...state,sugoroku:{...r,study:{...r.study!,revision}}};
    };
    const next=change(1);
    expect(learningFact(currentSugorokuQuestion(next.sugoroku)!)).not.toBe(learningFact(q));
    const pending=solve(next);
    expect(pending.sugoroku.pending).toMatchObject({first:false,proof:{kind:'compose',outcome:'recoveredTransfer'}});
    const settled=commitSugorokuAnswer(reload(pending));
    expect(settled.sugoroku?.patrolQuality?.entries).toHaveLength(1);
    expect(settled.learningEngineV1?.skills.compose).toMatchObject({independent:0,recoveredTransfer:1});
    expect(solve(change(2)).sugoroku.pending.proof).toBeUndefined();
    expect(solve(next,'ao',true,false).sugoroku.pending.proof).toBeUndefined();
    expect(solve(s,'ao',false).sugoroku.pending.proof).toBeUndefined();
    const stale=commitStudy(pending,'ao',key(r),session(r),q,true,true);
    expect(patrolProof(pending,stale,pending.sugoroku,q,true)).toBeUndefined();
  });
  it('does not promote old Boards, forged totals, duplicates, future slots, unrelated runs or cross-owner entries',()=>{
    const s=tour(6,.2,true), r=s.sugoroku!, p=r.patrolQuality!.entries[0];
    const restored=readSugorokuRun({...r,patrolQuality:{v:1,count:8,entries:[p,p,
      {...p,ordinal:8,kind:'camera'}, {...p,session:'stale'}, {...p,ordinal:13,kind:'maze'}, null]}});
    expect(restored?.patrolQuality?.entries).toEqual([p]);
    expect(patrolQualityCount(restored!)).toBe(0);
    const broken=readSugorokuRun({...r,patrolQuality:{v:1,entries:'damaged'}});
    expect(completeSugoroku({...s,sugoroku:broken}).sugorokuReward).toMatchObject({qualityTier:0,drops:[]});
    expect(readSugorokuRun({...r,patrolQuality:undefined})?.patrolQuality).toBeUndefined();
    expect(readSugorokuRun({...r,spatialVersion:5})?.patrolQuality).toBeUndefined();
    expect(patrolQualityCount({...r,learningVersion:undefined})).toBe(0);
    expect(patrolQualityCount({...r,atPlay:r.atPlay+1})).toBe(0);
    expect(patrolQualityCount(reload(s,'riku').sugoroku!,'riku')).toBe(0);
  });
});
