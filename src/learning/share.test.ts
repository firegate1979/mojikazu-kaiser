import { describe,expect,it } from 'vitest';
import {
  SHARE_DEPOT,createShareQuestion,editShareProgress,isShare,newShareProgress,readShareProgress,
  shareAllAssigned,shareCarCapacity,shareClassification,shareComplete,shareDepotTarget,
  shareCopy,shareDestinationCounts,sharePairsReady,shareVoices,type ShareClassification,type ShareLevel,type ShareProgress,
  type ShareQuestion,
} from './share';

const levels=[1,2,3,4] as const;
const templatesAt=(level:ShareLevel,count:number)=>{
  const recent=new Set<string>();
  return Array.from({length:count},()=>{
    const q=createShareQuestion(level,()=>.37,recent);
    if(recent.has(q.id)) throw Error('Repeated a non-exhausted template '+q.id);
    recent.add(q.id);
    return q;
  });
};
const pair=(q:ShareQuestion,s:ShareProgress,passenger:number,seat:number)=>
  editShareProgress(q,s,{type:'pair',passenger,seat});
const assign=(q:ShareQuestion,s:ShareProgress,passenger:number,destination:number|null)=>
  editShareProgress(q,s,{type:'assign',passenger,destination});
const classify=(q:ShareQuestion,s:ShareProgress,value:ShareClassification)=>
  editShareProgress(q,s,{type:'classify',value});
const maximum=(q:ShareQuestion)=>{
  let s=newShareProgress(q);
  const length=Math.min(q.passengers,q.seats);
  // Deliberately reverse tap order and alternate physical crossing; this
  // solution must not depend on orderly counting or parallel lines.
  for(let p=length-1;p>=0;p--) s=pair(q,s,p,length-1-p);
  return s;
};

describe('share problem design',()=>{
  it('has deterministic variation at each level and avoids the latest templates where possible',()=>{
    const lengths=[4,9,10,8];
    for(const level of levels) {
      const all=templatesAt(level,lengths[level-1]);
      const ids=all.map(q=>q.id), allRecent=new Set(ids);
      expect(new Set(ids).size).toBe(lengths[level-1]);
      expect(createShareQuestion(level,()=>0,allRecent)).toEqual(all[0]);
      for(const r of [0,.101,.4,.88,.99998,1,-1,NaN,Infinity]) {
        const a=createShareQuestion(level,()=>r);
        expect(a).toEqual(createShareQuestion(level,()=>r));
        expect(a.id.startsWith('share:'+level+':')).toBe(true);
        expect(isShare(a)).toBe(true);
      }
    }
    expect(isShare({kind:'mora'})).toBe(false);
    expect(isShare(undefined)).toBe(false);
  });

  it('keeps display prompts short but speaks added action cues at levels two to four',()=>{
    const extra=['',shareCopy.compareSeats,shareCopy.compareRows,shareCopy.depotRule];
    for(const level of levels) {
      const q=createShareQuestion(level,()=>.4);
      expect(q.voice).toBe(extra[level-1] ? q.prompt+' '+extra[level-1] : q.prompt);
      expect(shareVoices()).toContain(q.prompt);
      if(extra[level-1]) expect(shareVoices()).toContain(extra[level-1]);
    }
  });

  it('uses 1–4 one-to-one places, exact and uneven rows, and an opposing spread at Lv3',()=>{
    for(const q of templatesAt(1,4)) {
      expect(q.passengers).toBe(q.seats);
      expect(q.seats).toBeGreaterThanOrEqual(1);
      expect(q.seats).toBeLessThanOrEqual(4);
      expect(q.wider).toBeUndefined();
    }
    for(const q of templatesAt(2,9)) {
      expect(Math.abs(q.passengers-q.seats)).toBeLessThanOrEqual(2);
      expect(Math.min(q.passengers,q.seats)).toBeGreaterThanOrEqual(3);
      expect(Math.max(q.passengers,q.seats)).toBeLessThanOrEqual(5);
      expect(q.wider).toBeUndefined();
    }
    for(const q of templatesAt(3,10)) {
      expect(Math.abs(q.passengers-q.seats)).toBeLessThanOrEqual(1);
      expect(Math.max(q.passengers,q.seats)).toBeLessThanOrEqual(6);
      expect(q.wider==='seats' || q.wider==='passengers').toBe(true);
      if(q.passengers>q.seats) expect(q.wider).toBe('seats');
      if(q.seats>q.passengers) expect(q.wider).toBe('passengers');
    }
    expect(shareClassification({passengers:4,seats:3})).toBe('shortage');
    expect(shareClassification({passengers:3,seats:4})).toBe('surplus');
    expect(shareClassification({passengers:4,seats:4})).toBe('exact');
  });

  it('balances the three classification answers independently of fixture count',()=>{
    for(const level of [2,3] as const) {
      const outcomes={shortage:0,exact:0,surplus:0};
      for(let n=0;n<60;n++) {
        const answer=shareClassification(createShareQuestion(level,()=> (n+.5)/60));
        outcomes[answer]++;
      }
      expect(outcomes).toEqual({shortage:20,exact:20,surplus:20});
    }
  });
});

describe('one-to-one assignment',()=>{
  it('checks endpoint matching at Lv1, then requires the seating classification at Lv2/3',()=>{
    for(const [level,n] of [[1,4],[2,9],[3,10]] as const) for(const q of templatesAt(level,n)) {
      const start=newShareProgress(q);
      const ready=maximum(q);
      expect(sharePairsReady(q,start)).toBe(false);
      expect(sharePairsReady(q,ready)).toBe(true);
      expect(shareComplete(q,start)).toBe(false);
      expect(shareComplete(q,ready)).toBe(level===1);
      const expected=shareClassification(q), answered=classify(q,ready,expected);
      expect(shareComplete(q,answered)).toBe(true);
      expect(readShareProgress(q,JSON.parse(JSON.stringify(answered)))).toEqual(answered);
      if(level>1) {
        const other=expected==='shortage'?'surplus':'shortage';
        expect(shareComplete(q,classify(q,ready,other))).toBe(false);
        expect(classify(q,start,expected)).toBe(start);
      }
    }
  });

  it('rejects duplicate endpoints and stale double taps; undo reopens and clears the classification',()=>{
    const q=templatesAt(2,9).find(q=>q.passengers===5&&q.seats===3)!;
    const start=newShareProgress(q), once=pair(q,start,1,2);
    expect(once).toEqual({kind:'pairs',pairs:[[1,2]]});
    expect(start).toEqual({kind:'pairs',pairs:[]});
    expect(pair(q,once,1,2)).toBe(once);
    expect(pair(q,once,1,1)).toBe(once);
    expect(pair(q,once,2,2)).toBe(once);
    expect(pair(q,once,5,1)).toBe(once);
    expect(pair(q,once,2,3)).toBe(once);
    expect(pair(q,once,-1,0)).toBe(once);
    expect(pair(q,once,.5,0)).toBe(once);
    const done=classify(q,maximum(q),'shortage');
    expect(shareComplete(q,done)).toBe(true);
    const undone=editShareProgress(q,done,{type:'unpair',passenger:1});
    expect(undone).toEqual({kind:'pairs',pairs:[[0,2],[2,0]]});
    expect(shareComplete(q,undone)).toBe(false);
    const stillUnanswered=pair(q,undone,4,1);
    expect(sharePairsReady(q,stillUnanswered)).toBe(true);
    expect(shareComplete(q,stillUnanswered)).toBe(false);
    expect(shareComplete(q,classify(q,stillUnanswered,'shortage'))).toBe(true);
  });

  it('rejects corrupted graphs and restores unordered valid partial pairs canonically',()=>{
    const q=templatesAt(3,10).find(q=>q.passengers===4&&q.seats===5)!;
    for(const raw of [
      undefined,NaN,{},[],{kind:'cars',destinations:[0,0,1,1]},
      {kind:'pairs',pairs:[[0,1],[0,2]]},{kind:'pairs',pairs:[[1,0],[2,0]]},
      {kind:'pairs',pairs:[[3,5]]},{kind:'pairs',pairs:[[4,0]]},{kind:'pairs',pairs:[[.5,0]]},
      {kind:'pairs',pairs:[[0,null]]},{kind:'pairs',pairs:[[0,1,2]]},
      {kind:'pairs',pairs:[[0,1]],classification:'surplus'},
    ]) expect(readShareProgress(q,raw)).toBeUndefined();
    expect(readShareProgress(q,{kind:'pairs',pairs:[[3,1],[0,0],[2,4]]}))
      .toEqual({kind:'pairs',pairs:[[0,0],[2,4],[3,1]]});
    expect(readShareProgress(createShareQuestion(1,()=>0),{kind:'pairs',pairs:[[0,0]],classification:'exact'}))
      .toBeUndefined();
  });
});

describe('maximum equal carriage allocation',()=>{
  it('moves any item, preserves legal interim imbalance and rejects excess leftovers or unassigned items',()=>{
    const q=templatesAt(4,8).find(q=>q.passengers===7&&q.carriages===3)!;
    const start=newShareProgress(q);
    expect(shareCarCapacity(q)).toBe(2);
    expect(shareDepotTarget(q)).toBe(1);
    let s=start;
    for(let i=0;i<7;i++) s=assign(q,s,i,i<3?i:SHARE_DEPOT);
    expect(shareAllAssigned(q,s)).toBe(true);
    expect(shareDestinationCounts(q,s)).toEqual({cars:[1,1,1],depot:4,unassigned:0});
    expect(shareComplete(q,s)).toBe(false); // Equal, but not maximal.
    for(let i=3;i<6;i++) s=assign(q,s,i,i-3);
    expect(shareDestinationCounts(q,s)).toEqual({cars:[2,2,2],depot:1,unassigned:0});
    expect(shareComplete(q,s)).toBe(true);
    expect(assign(q,s,6,SHARE_DEPOT)).toBe(s);
    expect(assign(q,s,6,3)).toBe(s);
    expect(assign(q,s,7,1)).toBe(s);
    const moved=assign(q,s,5,0);
    expect(shareAllAssigned(q,moved)).toBe(true);
    expect(shareComplete(q,moved)).toBe(false);
    const undone=assign(q,s,5,null);
    expect(shareAllAssigned(q,undone)).toBe(false);
    expect(shareComplete(q,undone)).toBe(false);
    expect(readShareProgress(q,JSON.parse(JSON.stringify(undone)))).toEqual(undone);
  });

  it('enumerates every placement in all eight fixtures and accepts exactly the maximal fair partitions',()=>{
    const fac=(n:number):number=>n>1?n*fac(n-1):1;
    for(const q of templatesAt(4,8)) {
      const {carriages,passengers}=q, cap=Math.floor(passengers/carriages), rem=passengers%carriages;
      expect(q.seats).toBe(cap*carriages);
      const destinations=Array<number>(passengers).fill(SHARE_DEPOT);
      let accepted=0;
      const enumerate=(i:number)=>{
        if(i<passengers) {
          for(let d=-1;d<carriages;d++) {destinations[i]=d;enumerate(i+1);}
          return;
        }
        const done=shareComplete(q,{kind:'cars',destinations});
        const exact=destinations.filter(d=>d===SHARE_DEPOT).length===rem &&
          Array.from({length:carriages},(_,d)=>destinations.filter(v=>v===d).length).every(n=>n===cap);
        if(done!==exact) throw Error('Incorrect maximal partition verdict: '+q.id+' '+destinations.join(','));
        if(done) accepted++;
      };
      enumerate(0);
      expect(accepted).toBe(fac(passengers)/(fac(cap)**carriages*fac(rem)));
    }
  });

  it('rejects bad destination counts, values and sparse payloads',()=>{
    const q=templatesAt(4,8).find(q=>q.passengers===4&&q.carriages===2)!;
    const sparse=Array<number|null>(4);
    sparse[0]=0;
    for(const d of [[0,0,1], [0,0,1,1,1], [0,0,1,'0'], [0,0,1,2], [0,0,1,-2],
      [0,0,1,NaN], [0,0,1,.5],sparse]) {
      expect(readShareProgress(q,{kind:'cars',destinations:d})).toBeUndefined();
    }
    expect(readShareProgress(q,{kind:'pairs',pairs:[]})).toBeUndefined();
    expect(readShareProgress(q,{kind:'cars',destinations:[0,0,null,1]}))
      .toEqual({kind:'cars',destinations:[0,0,null,1]});
  });
});
