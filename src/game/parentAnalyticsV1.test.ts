import { describe, expect, it } from 'vitest';
import { newPilotSave, pilotSaveKey, readPilotSave } from './pilotProfiles';
import { completeMission, acknowledgeParentAnalyticsGate } from './save';
import { commitStudy, updateStudyAttempt } from './studyV90';
import { learningFact } from '../learning/learningEngine';
import type { Question } from '../learning/curriculum';
import { FAMILY_SKILL_IDS } from '../familyProjection';
import {
  analyticsCellKey, analyticsReasonBits, analyticsStable, hasParentAnalyticsDay,
  noteParentAnalyticsDay, parentAnalyticsDayLabel, parentAnalyticsDayNumber,
  parentAnalyticsDayStatus,parentAnalyticsRhythm,readParentAnalytics,
  recordParentAnalyticsCompletion,recordParentAnalyticsObservation,shrinkParentAnalyticsOnQuota,
  stopParentAnalyticsOnQuota,type AnalyticsObservation,
} from './parentAnalyticsV1';

const today='2026-12-16',yesterday='2026-12-15', day=parentAnalyticsDayNumber(today)!;
const row=(x:Partial<AnalyticsObservation>={}):AnalyticsObservation=>({
  kind:'compose',outcome:'independent',day:today,source:'practice',level:2,lane:'auto',
  mode:'compose',fact:'sample1',session:'session1',guide:0,...x,
});
const a=(s:ReturnType<typeof newPilotSave>)=>readParentAnalytics(s.parentAnalyticsV1,'ao')!;
const storage=(s:ReturnType<typeof newPilotSave>,id:'ao'|'riku'='ao')=>({
  getItem:(key:string)=>key===pilotSaveKey(id)?JSON.stringify(s):null,
});
const key=analyticsCellKey('compose',2,'auto','compose');

describe('parent observations',()=>{
  it('round-trips only the known owner and never exports raw facts, session IDs, name, or invented dates',()=>{
    const fresh=newPilotSave('ao');
    expect(a(fresh)).toBeUndefined();
    const where={fact:'secret-fact-do-not-persist',session:'secret-session-do-not-persist'};
    const save=recordParentAnalyticsObservation(fresh,'ao',row(where));
    const read=readPilotSave('ao',storage(save));
    expect(a(read)).toEqual(a(save));
    expect(JSON.stringify(a(read))).not.toContain('secret');
    expect(a(read).startedDay).toBe(day);
    const shifted=readPilotSave('riku',storage({...newPilotSave('riku'),parentAnalyticsV1:save.parentAnalyticsV1},'riku'));
    expect(shifted.parentAnalyticsV1).toBeUndefined();
    expect(recordParentAnalyticsObservation(fresh,'riku',row())).toBe(fresh);
  });

  it('keeps a known owner’s unknown bounded branch but does not render, mutate or analyze it',()=>{
    const future={v:2,owner:'ao' as const,data:['opaque']};
    const save=readPilotSave('ao',storage({...newPilotSave('ao'),parentAnalyticsV1:future}));
    expect(save.parentAnalyticsV1).toEqual(future);
    expect(a(save)).toBeUndefined();
    expect(noteParentAnalyticsDay(save,'ao',today)).toBe(save);
    expect(recordParentAnalyticsObservation(save,'ao',row())).toBe(save);
    expect(shrinkParentAnalyticsOnQuota(save,'ao')).toBe(save);
    expect(stopParentAnalyticsOnQuota(save,'ao')).toBe(save);
  });

  it('records only accepted logical answers, uses actual unknown grade, and keeps guided I separate',()=>{
    const input=newPilotSave('ao');
    const q:Question={kind:'count',value:2,options:[1,2],skin:'belt',prompt:'prompt',voice:'voice'};
    const ctx={day:today,source:'mission' as const,level:0 as const,guide:2 as const};
    const completed=commitStudy(input,'ao','id','s',q,true,true,4,true,false,undefined,ctx);
    const k=analyticsCellKey('count',0,'fixed');
    expect(a(completed).days[day].counts.independent).toBe(1);
    expect(a(completed).lifetime[k].counts.independent).toBe(1);
    expect(a(completed).evidence[k]).toBeUndefined();
    expect(commitStudy(completed,'ao','id','s',q,true,true,4,true,false,undefined,ctx)).toBe(completed);
    const guided=commitStudy(completed,'ao','id2','s',q,true,true,1,false,false,undefined,{
      ...ctx,level:1,
    });
    expect(a(guided).evidence[analyticsCellKey('count',1,'auto')][0]).toMatchObject({guide:2,outcome:'independent'});
  });

  it('a saturated engine counter still accepts exactly one new dated observation',()=>{
    const input=newPilotSave('ao');
    const q:Question={kind:'count',value:2,options:[1,2],skin:'belt',prompt:'prompt',voice:'voice'};
    const ctx={day:today,source:'mission' as const,level:1 as const,guide:0 as const};
    const first=commitStudy(input,'ao','id','s',q,true,true,1,false,false,undefined,ctx);
    const engine=first.learningEngineV1!;
    const saturated={...first,learningEngineV1:{...engine,skills:{...engine.skills,count:{...engine.skills.count,independent:99999}}}};
    const second=commitStudy(saturated,'ao','id2','s',q,true,true,1,false,false,undefined,ctx);
    expect(second.learningEngineV1?.skills.count.independent).toBe(99999);
    expect(a(second).days[day].counts.independent).toBe(2);
    expect(commitStudy(second,'ao','id2','s',q,true,true,1,false,false,undefined,ctx)).toBe(second);
  });

  it('same-stimulus retry is supported, not transfer; a genuinely different item can recover',()=>{
    const q:Question={kind:'count',value:2,options:[1,2],skin:'belt',prompt:'p',voice:'v',adaptiveLevel:2};
    const q2={...q,value:3,options:[1,3]};
    const init=newPilotSave('ao'), ctx={day:today,source:'board' as const,level:2 as const,guide:0 as const};
    const struggling=updateStudyAttempt(init,'ao','board:a:1',q,
      {revision:1,misses:2,assisted:true},{fact:learningFact(q),level:2});
    const retry=commitStudy(struggling,'ao','board:a:1','s',q,true,true,2,false,false,undefined,ctx);
    const transfer=commitStudy(struggling,'ao','board:a:1','s',q2,true,true,2,false,false,undefined,ctx);
    expect(a(retry).days[day].counts).toMatchObject({supported:1,recoveredTransfer:0});
    expect(a(transfer).days[day].counts).toMatchObject({supported:0,recoveredTransfer:1});
    expect(transfer.learningEngineV1?.skills.count.window[0].outcome).toBe('supported');
    expect(a(transfer).evidence[analyticsCellKey('count',2,'auto')][0].reasons).toBe(analyticsReasonBits.retry);
  });

  it('uncertain assist is not fabricated; practice-only never enters a stability window',()=>{
    let s=newPilotSave('ao');
    for(const e of [row({outcome:'practiceOnly',kind:'story',mode:'where'}), row({outcome:'independent'}),
      row({outcome:'independent',fact:'b'}),row({day:yesterday,outcome:'independent',session:'2',fact:'c'}),
      row({day:yesterday,outcome:'supported',session:'2',fact:'d',reasons:analyticsReasonBits.unknown}),
      row({day:yesterday,outcome:'independent',session:'2',fact:'e'})])
      s=recordParentAnalyticsObservation(s,'ao',e);
    expect(a(s).evidence[analyticsCellKey('story',2,'auto','where')]).toBeUndefined();
    expect(a(s).evidence[key]).toHaveLength(5);
    expect(analyticsStable(a(s).evidence[key],day)).toBe(false);
    expect(a(s).milestones.some(m=>m.kind==='stable')).toBe(false);
  });

  it('allows stable exactly after 5 matching samples, two days, two sessions, three winning facts',()=>{
    let s=newPilotSave('ao');
    for(const e of [row({day:yesterday}),row({day:yesterday,fact:'b'}),row({day:yesterday,outcome:'supported',reasons:1}),
      row({session:'2',fact:'b'}),row({session:'2',fact:'c',lane:'fixed'})])s=recordParentAnalyticsObservation(s,'ao',e);
    expect(a(s).evidence[key]).toHaveLength(4);
    expect(analyticsStable(a(s).evidence[key],day)).toBe(false);
    s=recordParentAnalyticsObservation(s,'ao',row({session:'2',fact:'c'}));
    const recent=a(s).evidence[key];
    expect(analyticsStable(recent,day)).toBe(true);
    expect(analyticsStable(recent,day+14)).toBe(false);
    expect(analyticsStable(recent.map((e,i)=>i===0?{...e,guide:2}:e),day)).toBe(false);
    expect(analyticsStable(recent.map((e,i)=>i===0?{...e,guide:undefined}:e),day)).toBe(false);
    const withPractice=recordParentAnalyticsObservation(s,'ao',row({outcome:'practiceOnly'}));
    expect(a(withPractice).lifetime[key].last).toBe(a(s).lifetime[key].last);
    expect(a(s).milestones.filter(m=>m.kind==='stable')).toEqual([{kind:'stable',day,cell:key}]);
    const next=recordParentAnalyticsObservation(s,'ao',row({session:'3',fact:'d'}));
    expect(a(next).milestones.filter(m=>m.kind==='stable')).toHaveLength(1);
  });

  it('uses a calendar-day window and carries old active/practice bits without inventing covered zeros',()=>{
    const input=newPilotSave('ao');
    let s=recordParentAnalyticsObservation(input,'ao',row({day:'2026-11-1'}));
    s=recordParentAnalyticsObservation(s,'ao',row({day:'2026-12-14'}));
    s=recordParentAnalyticsObservation(s,'ao',row({day:yesterday}));
    s=recordParentAnalyticsObservation(s,'ao',row({outcome:'practiceOnly'}));
    s=noteParentAnalyticsDay(s,'ao','2026-12-18');
    expect(parentAnalyticsRhythm(a(s),day)).toMatchObject({activeDays:3,practiceDays:1,last7:2,streak:2,throughYesterday:true});
    expect(parentAnalyticsDayStatus(a(s),day-45)).toBe('unknown');
    expect(parentAnalyticsDayStatus(a(s),day+1)).toBe('unknown');
    expect(parentAnalyticsDayStatus(a(s),day+2)).toBe('covered');
    expect(hasParentAnalyticsDay(a(s),day)).toBe(true);
    expect(hasParentAnalyticsDay(a(s),day,'active')).toBe(false);
    expect(Object.keys(a(s).days).map(x=>Number(x)).every(d=>d>=day+2-34)).toBe(true);
  });

  it('does not double count board completion or blend play sources and dedicated questions',()=>{
    const input=recordParentAnalyticsObservation(newPilotSave('ao'),'ao',row({day:yesterday}));
    const completed=completeMission(input,1,()=>0,today,undefined,'no-capsules','ao','board').save;
    expect(a(completed).days[day]).toMatchObject({board:1,mission:0,practice:0});
    expect(a(completed).days[day-1]).toMatchObject({board:0,mission:0,practice:1});
    const after=recordParentAnalyticsCompletion(completed,'ao',today,'mission');
    expect(a(after).days[day]).toMatchObject({board:1,mission:1});
    expect(parentAnalyticsRhythm(a(after),day).activeDays).toBe(1);
  });

  it('records the legitimate pending gate once and keeps the journey and analytics in one Save',()=>{
    const fresh=newPilotSave('ao');
    const gate={serial:1,owner:'ao',from:'ocean',to:'dino',kind:'next'} as const;
    const ticket={owner:'ao',v:1,routeVersion:3,serial:1,worldId:'ocean',mode:'frontier',eventVersion:1} as const;
    const save={...fresh,journeyV1:{...fresh.journeyV1!,serial:1,lastSettledSerial:1,daySeals:['ocean' as const],ticket,pendingGate:gate}};
    expect(acknowledgeParentAnalyticsGate(save,'riku',gate,today)).toBe(save);
    const ack=acknowledgeParentAnalyticsGate(save,'ao',gate,today);
    expect(ack.journeyV1?.pendingGate).toBeUndefined();
    expect(a(ack).milestones).toEqual([{kind:'gate',day,worldId:'ocean',tour:'day'}]);
    expect(acknowledgeParentAnalyticsGate(ack,'ao',gate,today)).toBe(ack);
  });

  it('retains prior durable evidence on quota, and rejects impossible days and prototype keys',()=>{
    const prior=recordParentAnalyticsObservation(newPilotSave('ao'),'ao',row());
    const next=recordParentAnalyticsObservation(prior,'ao',row({fact:'b'}));
    const compact=shrinkParentAnalyticsOnQuota(next,'ao');
    expect(a(compact).days[day].counts.independent).toBe(2);
    expect(parentAnalyticsDayStatus(a(compact),day)).toBe('partial');
    expect(a(compact).lifetime[key].counts.independent).toBe(2);
    expect(shrinkParentAnalyticsOnQuota(next,'riku')).toBe(next);
    const stopped=stopParentAnalyticsOnQuota(next,'ao',prior);
    expect(stopped.parentAnalyticsLimitedV1).toBe(true);
    expect(stopped.parentAnalyticsV1).toBe(prior.parentAnalyticsV1);
    const bad=JSON.parse(JSON.stringify(a(prior)));
    bad.lifetime['constructor|2|auto|constructor']=bad.lifetime[key];
    bad.days[day].counts.independent=0;
    const sanitized=readParentAnalytics(bad,'ao')!;
    expect(Object.keys(sanitized.lifetime)).toEqual([key]);
    expect(sanitized.days[day]).toMatchObject({partial:true,cells:{}});
    expect(parentAnalyticsDayNumber('2026-2-29')).toBeUndefined();
    expect(parentAnalyticsDayLabel(parentAnalyticsDayNumber('2028-2-29')!)).toBe('2028-02-29');
  });

  it('rejects conflicting or invalid aliases before counting their cells',()=>{
    const save=recordParentAnalyticsObservation(newPilotSave('ao'),'ao',row());
    for(const counts of [
      {i:1,independent:2,t:0,s:0,u:0,p:0}, {i:1,t:-1,s:0,u:0,p:0},
      {i:1,t:0,s:0,u:0}, {i:1,t:0,s:0,u:0,p:1000000},
    ]){
      const raw=structuredClone(a(save));
      const cell={counts,last:1};
      const input={...raw,lifetime:{[key]:cell},days:{[day]:{...raw.days[day],cells:{[key]:cell}}}};
      const read=readParentAnalytics(input,'ao')!;
      expect(read.lifetime).toEqual({});
      expect(read.days[day]).toMatchObject({partial:true,cells:{}});
    }
  });

  it('keeps the full recent fortnight when less recent detail would exceed 128 KiB',()=>{
    const save=recordParentAnalyticsObservation(newPilotSave('ao'),'ao',row());
    const raw=structuredClone(a(save));
    const cell=raw.lifetime[key];
    const cells=Object.fromEntries(FAMILY_SKILL_IDS.map(kind=>[analyticsCellKey(kind,2,'auto'),cell]));
    const dayCounts={...cell.counts,independent:FAMILY_SKILL_IDS.length};
    const totals={...raw.days[day],counts:dayCounts,cells};
    raw.startedDay=day-34;
    raw.days=Object.fromEntries(Array.from({length:35},(_,i)=>[day-i,totals]));
    raw.lifetime=Object.fromEntries(FAMILY_SKILL_IDS.flatMap(kind=>
      ([1,2,3,4] as const).flatMap(level=>(['auto','fixed','focus'] as const).map(lane=>[analyticsCellKey(kind,level,lane),cell]))));
    expect(JSON.stringify(raw).length*2).toBeGreaterThan(128*1024);
    const read=readParentAnalytics(raw,'ao')!;
    expect(JSON.stringify(read).length*2).toBeLessThanOrEqual(128*1024);
    expect(read.limited).toBe(true);
    for(let i=0;i<14;i++)expect(read.days[day-i].cells).toEqual(cells);
    expect(read.days[day-14]).toMatchObject({partial:true,cells:{},counts:dayCounts});
  });
});
