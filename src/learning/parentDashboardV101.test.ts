import { describe, expect, it } from 'vitest';
import { newPilotSave } from '../game/pilotProfiles';
import { PROGRESS_THEMES } from '../game/progressSettings';
import type { Save } from '../game/save';
import {
  analyticsCellKey, analyticsReasonBits, noteParentAnalyticsDay, readParentAnalytics, recordParentAnalyticsCompletion,
  recordParentAnalyticsJourney, recordParentAnalyticsObservation, shrinkParentAnalyticsOnQuota,
  type AnalyticsObservation,
} from '../game/parentAnalyticsV1';
import { worldOrder, worlds } from '../game/worlds';
import { recordLearning } from './learningEngine';
import {
  dashboardThemes, selectParentDashboard, type DashboardKind, type DashboardLane,
  type DashboardPeriod, type ParentDashboard,
} from './parentDashboardV101';

const today='2028-03-01', yesterday='2028-02-29';
const view=(save:Save,lane:DashboardLane='auto',period:DashboardPeriod=14,day=today)=>
  selectParentDashboard(save,'ao',period,lane,day);
const skill=(d:ParentDashboard,kind:DashboardKind='count')=>d.skills.find(s=>s.kind===kind)!;
const sample={I:'independent',T:'recoveredTransfer',S:'supported',U:'unresolved',P:'practiceOnly'} as const;
function observations(save:Save,pattern:string,options:Partial<AnalyticsObservation>={}):Save {
  return [...pattern].reduce((s:Save,letter,index)=>{
    const day=index<2?yesterday:today;
    return recordParentAnalyticsObservation(s,'ao',{
      source:'mission',kind:'count',level:2,lane:'auto',mode:options.kind??'count',
      day,fact:'sample-'+index,session:'private-session-'+day,guide:0,
      outcome:sample[letter as keyof typeof sample],...options,
    });
  },save);
}

describe('parent dashboard: selected snapshot only',()=>{
  it('covers exactly 28 skills once in eight domains, mapped independently to 20 choices',()=>{
    const d=view(newPilotSave('ao'));
    expect(d.domains.map(axis=>axis.skills.length)).toEqual([8,3,2,2,5,4,2,2]);
    expect(d.skills).toHaveLength(28);
    expect(new Set(d.domains.flatMap(x=>x.skills.map(s=>s.kind)))).toEqual(new Set(Object.keys(dashboardThemes)));
    expect(new Set(d.skills.map(s=>s.tip)).size).toBe(28);
    expect(new Set(d.skills.map(s=>s.theme))).toEqual(new Set(PROGRESS_THEMES));
    expect(d.skills.filter(s=>s.theme==='scan').map(s=>s.kind)).toEqual(['compare','odd','order']);
    expect(d.skills.flatMap(s=>s.cells)).toHaveLength(112);
    expect(d.skills.every(s=>!s.representative && !s.highest && !s.recommended)).toBe(true);
    expect(skill(d,'maze').cells[3].status).toBe('na');
    expect(d.domains.every(x=>x.rate===null && x.observed===0 && x.n===0)).toBe(true);
    expect(d.days.every(x=>x.status==='unknown' && x.plays===null && x.counts===null)).toBe(true);
    expect(d).toMatchObject({status:'empty',strengths:[],support:[],plays:null,rhythm:null,startedDay:null});
  });

  it('does not rank siblings, open storage or emit identifiers, answers or scores in shared text',()=>{
    const save=observations({...newPilotSave('ao'),name:'private-name'},'IIIIS');
    const before=JSON.stringify(save);
    const d=view(save);
    expect(JSON.stringify(save)).toBe(before);
    expect(JSON.stringify(d)).not.toMatch(/private-name|private-session|sample-|riku|sibling|ranking/);
    expect(d.recent+d.tip).not.toMatch(/\d|%|Lv|順位|点数|あお|りく/);
    const other=selectParentDashboard(save,'riku',14,'auto',today);
    expect(other).toMatchObject({status:'unavailable',totals:{n:0},strengths:[],support:[],worlds:[],milestones:[]});
    const tampered={...newPilotSave('riku'),parentAnalyticsV1:save.parentAnalyticsV1};
    expect(selectParentDashboard(tampered,'riku',14,'auto',today)).toMatchObject({status:'unavailable',totals:{n:0}});
    const future={...save,parentAnalyticsV1:{v:2,owner:'ao' as const}};
    expect(view(future)).toMatchObject({status:'unavailable',strengths:[],startedDay:null});
  });

  it('offers different ungraded starting games without any sibling context',()=>{
    const ao=view(newPilotSave('ao'));
    const riku=selectParentDashboard(newPilotSave('riku'),'riku',14,'auto',today);
    expect(ao.recent).toBe(riku.recent);
    expect(ao.tip).not.toBe(riku.tip);
    expect(riku.focus.kind).toBe('mora');
    expect(riku.strengths).toHaveLength(0);
    expect(riku.support).toHaveLength(0);
    expect(riku.recent+riku.tip).not.toMatch(/\d|%|Lv|あお|りく/);
  });

  it('does not equate a legacy visual story or a first-try brain counter with current independent evidence',()=>{
    const story=view({...newPilotSave('ao'),storyProgress:{
      1:{independent:0,supported:0,visual:6,completed:6,recent:[]},
    }});
    expect(story.focus.kind).toBe('story');
    expect(story.recent).toContain('日付のない記録');
    expect(story.recent).not.toContain('自分で');
    expect(story.totals.n).toBe(0);
    const brain=view({...newPilotSave('ao'),brainStats:{maze:{first:40,seen:40}}});
    expect(brain.focus.kind).toBe('maze');
    expect(brain.strengths).toHaveLength(0);
    expect(brain.domains.every(x=>x.rate===null)).toBe(true);
  });

  it('uses an undated legacy observation without adding its counts, mastery or dates to new analytics',()=>{
    const engine=recordLearning(undefined,{owner:'ao',id:'legacy',skill:'count',mode:'count',fact:'c',
      level:3,session:'a',outcome:'independent'});
    const save:Save={...newPilotSave('ao'),plays:27,stampDays:19,numbers:{3:2},learningEngineV1:engine,
      progressSettings:{preset:'auto',perTheme:{numbers:4}}};
    const d=view(save);
    expect(d.recent).toContain('日付のない記録');
    expect(d).toMatchObject({plays:null,rhythm:null,totals:{n:0},milestones:[]});
    expect(skill(d)).toMatchObject({highest:null,offered:3,recommended:3,fixed:4,history:[]});
    expect(view(noteParentAnalyticsDay(save,'ao',today)).recent).toBe(d.recent);
    const first=view(observations(save,'S',{day:today,guideChange:[0,1],recommendedChange:[3,2]}));
    expect(first.totals).toMatchObject({n:1,i:0,s:1});
    expect(skill(first).history).toMatchObject([{day:today,kind:'guide',from:0,to:1},{day:today,kind:'recommended',from:3,to:2}]);
    expect(first.recent).not.toContain('日付のない');
  });
});

describe('parent dashboard: evidence and thresholds',()=>{
  it('keeps practice and unresolved outside I/(I+T+S) and never converts T to the ZPD window grade',()=>{
    const d=view(observations(newPilotSave('ao'),'PPPIIIITTSU'));
    expect(d.totals).toMatchObject({i:4,t:2,s:1,n:7,p:3,u:1,rate:4/7});
    expect(skill(d).representative?.counts).toEqual(d.totals);
    expect(skill(d).representative?.evidence).toMatchObject({i:2,t:2,s:1,n:5});
    expect(d.support).toHaveLength(0); // last five all on one date
    expect(d.domains[0]).toMatchObject({observed:1,n:7,i:4,rate:4/7});
    expect(view(observations(newPilotSave('ao'),'PPPU')).totals).toMatchObject({n:0,rate:null});
  });

  it('never fills a lower or unknown level; records an actual extended Lv4, not merely its setting',()=>{
    const s=observations(newPilotSave('ao'),'IIIII',{kind:'maze',level:0});
    const d=view(s);
    expect(d.totals).toMatchObject({unknown:5,n:5,i:5});
    expect(skill(d,'maze')).toMatchObject({highest:null,representative:null});
    expect(d.domains[5].rate).toBeNull();
    const measured=skill(view(observations(s,'I',{kind:'maze',level:4})),'maze');
    expect(measured.highest).toBe(4);
    expect(measured.cells.map(c=>c.status)).toEqual(['unseen','unseen','unseen','few']);
  });

  it('requires n≥5 at one mode and level, not mixed or repeated small samples',()=>{
    const s=observations(newPilotSave('ao'),'IIII',{kind:'read',mode:'visual'});
    const split=observations(s,'III',{kind:'read',mode:'auditory'});
    const d=view(split);
    expect(skill(d,'read').counts.n).toBe(7);
    expect(skill(d,'read').representative).toMatchObject({mode:'文字の見本つき',status:'few',counts:{n:4}});
    expect(d.domains[1]).toMatchObject({rate:null,observed:0});
    expect(d.strengths).toEqual([]);
    const enough=view(observations(split,'S',{kind:'read',mode:'visual',day:today}));
    expect(enough.domains[1]).toMatchObject({observed:1,rate:.8,n:5});
  });

  it('resolves equally common levels and modes by last actual observation, not by easier level',()=>{
    let save=observations(newPilotSave('ao'),'IIIII',{kind:'read',mode:'visual',level:3});
    save=observations(save,'SSSSS',{kind:'read',mode:'auditory',level:1});
    expect(skill(view(save),'read').representative).toMatchObject({level:1,mode:'音声で選ぶ',counts:{n:5,i:0}});
    save=observations(save,'TTTTT',{kind:'read',mode:'visual',level:1});
    expect(skill(view(save),'read').representative).toMatchObject({mode:'文字の見本つき',counts:{n:5,t:5}});
    expect(view(save).domains[1].rate).toBe(0);
  });

  it('does not let a practice-only or unresolved last touch move a measured axis',()=>{
    const options={kind:'read',mode:'visual',day:yesterday} as const;
    let save=observations(newPilotSave('ao'),'IIIII',options);
    save=observations(save,'SSSSS',{...options,mode:'auditory'});
    expect(view(save).domains[1].rate).toBe(0);
    save=observations(save,'P',options);
    expect(view(save).domains[1].rate).toBe(0);
    save=observations(save,'PU',{...options,day:today});
    expect(view(save).domains[1].rate).toBe(0);
    expect(view(save).totals).toMatchObject({n:10,p:2,u:1});
  });

  it('does not infer independent listening from a picture-only story',()=>{
    const s=observations(newPilotSave('ao'),'PPPPP',{kind:'story',mode:'delivery',reasons:analyticsReasonBits.fallback});
    const d=view(s);
    expect(d.totals).toMatchObject({n:0,rate:null,p:5});
    expect(d.domains[6]).toMatchObject({observed:0,rate:null});
    expect(d.recent).not.toContain('自分の力');
    expect(skill(d,'story').cells[1]).toMatchObject({status:'few',counts:{n:0,p:5}});
    expect(d.strengths).toHaveLength(0);
    expect(d.support).toHaveLength(0);
  });

  it('averages the observed skills equally rather than pooling their denominators',()=>{
    const s=observations(observations(newPilotSave('ao'),'IIIIIIIIII'),'SSSSS',{kind:'load'});
    expect(view(s).domains[0]).toMatchObject({n:15,i:10,rate:.5,observed:2,level:2});
    expect(view(s).totals.rate).toBe(10/15);
  });

  it.each([
    {day:today},{fact:'same'},{session:'same'},{reasons:analyticsReasonBits.unknown},
    {guide:2 as const},{guide:undefined},
  ])('does not call a sparse or unverified window stable: %o',patch=>{
    const d=view(observations(newPilotSave('ao'),'IIIIS',patch));
    expect(skill(d).representative?.status).not.toBe('stable');
    expect(d.strengths).toEqual([]);
    expect(d.milestones.some(m=>m.kind==='stable')).toBe(false);
  });

  it('cannot manufacture a second observed date by changing only the bounded evidence window',()=>{
    const s=noteParentAnalyticsDay(observations(newPilotSave('ao'),'IIIII',{day:today}), 'ao',yesterday);
    const a=structuredClone(readParentAnalytics(s.parentAnalyticsV1,'ao')!);
    const row=a.evidence[analyticsCellKey('count',2,'auto')][0];
    row.day=a.startedDay;
    row.session='a';
    const d=view({...s,parentAnalyticsV1:a});
    expect(d.days.at(-2)?.counts?.n).toBe(0);
    expect(d.totals.n).toBe(5);
    expect(skill(d).representative?.comparable).toBe(false);
    expect(d.strengths).toEqual([]);
  });

  it('shows the current evidence separately from a previously observed stable level',()=>{
    const s=observations(newPilotSave('ao'),'IIIIT',{level:3});
    const d=view(s);
    expect(d.strengths[0]).toMatchObject({days:2,cell:{level:3,status:'stable'},counts:{i:4,n:5,t:1}});
    const past=view(s,'auto',7,'2028-03-12');
    expect(skill(past).cells[2]).toMatchObject({status:'unseen',previousStable:true});
    expect(past.strengths).toEqual([]);
    expect(past.milestones).toEqual([]);
    const changed=view(observations(s,'S',{day:today,level:3}));
    expect(skill(changed).cells[2].previousStable).toBe(true);
    expect(changed.strengths).toEqual([]);
  });

  it('keeps at most three Auto candidates, in higher stable level then fixed tie order',()=>{
    let s=newPilotSave('ao');
    for (const kind of ['load','count','pods','teens'] as const)
      s=observations(s,'IIIII',{kind,level:kind==='teens'?4:2});
    const d=view(s);
    expect(d.strengths.map(r=>r.skill.kind)).toEqual(['teens','count','pods']);
    expect(d.strengths).toHaveLength(3);
  });

  it('offers support only on comparable recent windows, with guide and reasons, not from one day alone',()=>{
    const s=observations(newPilotSave('ao'),'ITI',{kind:'gridMap',mode:'predict',day:yesterday});
    const d=view(observations(s,'SS',{kind:'gridMap',mode:'predict',day:today,
      guide:2,reasons:analyticsReasonBits.retry|analyticsReasonBits.hint}));
    expect(d.support[0]).toMatchObject({skill:{kind:'gridMap'},days:2,counts:{i:2,t:1,s:2,n:5}});
    expect(d.focus.kind).toBe('gridMap');
    expect(d.tip).toBe(skill(d,'gridMap').tip);
    expect(d.support[0].cell.examples).toHaveLength(2);
    expect(d.support[0].cell.examples[0]).toMatchObject({day:today,guide:2,reasons:['ヒント','もう一度']});
    expect(d.strengths).toHaveLength(0);
  });

  it('separates fixed, focus and auto, and disables selections outside Auto',()=>{
    let s=observations(newPilotSave('ao'),'I',{kind:'compose'});
    s=observations(s,'IIIII',{kind:'compose',lane:'fixed'});
    s=observations(s,'SSSTT',{kind:'compose',lane:'focus',source:'practice'});
    const d=view(s);
    expect(d).toMatchObject({totals:{n:1,i:1},practice:5,strengths:[],support:[]});
    expect(d.domains[0].observed).toBe(0);
    expect(view(s,'fixed')).toMatchObject({totals:{n:5,i:5},strengths:[],support:[]});
    expect(view(s,'focus')).toMatchObject({totals:{n:5,i:0,s:3,t:2},strengths:[],support:[]});
  });
});

describe('parent dashboard: time and journey',()=>{
  it('separates no record, observed zero and practice-only, including leap-day and inclusive windows',()=>{
    let s=observations(newPilotSave('ao'),'IIIII',{day:'2028-02-17'});
    s=noteParentAnalyticsDay(s,'ao','2028-02-24');
    s=observations(s,'P',{day:'2028-2-29',source:'practice'});
    s=recordParentAnalyticsCompletion(s,'ao',today,'board');
    const d=view(s);
    expect(d.days).toHaveLength(14);
    expect(d.days[0]).toMatchObject({day:'2028-02-17',status:'covered',counts:{n:5}});
    expect(d.days[1]).toMatchObject({status:'unknown',plays:null,practice:null,counts:null});
    expect(d.days[7]).toMatchObject({status:'covered',plays:0,practice:0,counts:{n:0,rate:null}});
    expect(d.days.at(-2)).toMatchObject({day:yesterday,practice:1,counts:{p:1,n:0,rate:null}});
    expect(d.days.at(-1)).toMatchObject({day:today,plays:1,practice:0});
    expect(d).toMatchObject({plays:1,practice:1,rhythm:{activeDays:1,practiceDays:1},totals:{n:5}});
    expect(view(s,'auto',7)).toMatchObject({totals:{n:0,p:1},plays:1,practice:1});
  });

  it('does not backfill an invalid date or generate a stale graph for an out-of-range day',()=>{
    const s=observations(newPilotSave('ao'),'IIIII');
    const d=view(s,'auto',7,'2028-02-30');
    expect(d).toMatchObject({status:'unavailable',totals:{n:0},strengths:[],milestones:[],days:[]});
  });

  it('does not invent a new world at a pending gate or count the latest paid ticket as the new frontier',()=>{
    const s=newPilotSave('ao');
    const pending:Save={...s,journeyV1:{...s.journeyV1!,daySeals:['ocean'],serial:1,lastSettledSerial:1,
      ticket:{owner:'ao',serial:1,v:1,eventVersion:1,routeVersion:3,worldId:'ocean',mode:'frontier'},
      pendingGate:{owner:'ao',serial:1,from:'ocean',to:'dino',kind:'next'}}};
    const locked=view(recordParentAnalyticsJourney(pending,'ao',today,'world','dino','day'));
    expect(locked.worlds[0]).toMatchObject({pending:true,current:worlds.ocean.name,count:1});
    expect(locked.worlds[0].stops[1]).toMatchObject({kind:'cloud',label:'？'});
    expect(locked.milestones).toEqual([]);
    const open=view({...pending,journeyV1:{...pending.journeyV1!,pendingGate:undefined}});
    expect(open.worlds[0]).toMatchObject({pending:false,current:worlds.dino.name,count:1});
    expect(open.worlds[0].stops[1].kind).toBe('frontier');
  });

  it('flags changes to criteria and keeps incomplete day detail out of period rates',()=>{
    let s=observations(newPilotSave('ao'),'I',{day:yesterday});
    s=observations(s,'IIIII',{level:3,day:today});
    expect(view(s).days.at(-1)?.criteriaChanged).toBe(true);
    const limited=view(shrinkParentAnalyticsOnQuota(s));
    expect(limited.status).toBe('partial');
    expect(limited.days.at(-1)).toMatchObject({status:'partial',counts:null});
    expect(limited.totals).toMatchObject({n:0,rate:null});
    expect(limited.strengths).toEqual([]);
    expect(view({...newPilotSave('ao'),parentAnalyticsLimitedV1:true}).status).toBe('partial');
  });

  it('maps migrated day stamps and night separately, not from 40-station progress or proposed overrides',()=>{
    const s=newPilotSave('ao');
    const first=view({...s,distance:39});
    expect(first.worlds).toHaveLength(1);
    expect(first.worlds[0]).toMatchObject({count:0,total:11,current:worlds.ocean.name});
    expect(first.worlds[0].stops[1]).toEqual({kind:'cloud',label:'？',historic:false});
    const legacy=view({...s,journeyV1:{...s.journeyV1!,serial:4,lastSettledSerial:4,routeVersion:1,
      daySeals:['ocean','dino','volcano','city']}});
    expect(legacy.worlds[0].stops[5]).toMatchObject({historic:true,label:worlds.city.name});
    expect(legacy.worlds[0].count).toBe(4);
    expect(legacy.milestones).toHaveLength(0);
    const night:Save={...s,journeyV1:{...s.journeyV1!,serial:12,lastSettledSerial:12,daySeals:[...worldOrder],
      nightUnlocked:true,nightSeals:['ocean']}};
    const nudged=recordParentAnalyticsJourney(night,'ao',today,'world','ocean','night');
    const d=view(nudged);
    expect(d.worlds.map(w=>[w.tour,w.count,w.total])).toEqual([['day',11,11],['night',1,11]]);
    expect(d.milestones).toMatchObject([{day:today,kind:'world'}]);
    expect(d.milestones[0].label).toContain('夜');
  });
});
