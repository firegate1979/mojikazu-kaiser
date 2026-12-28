// @vitest-environment node
import {describe,expect,it} from 'vitest';
import {analyticsCellKey,recordParentAnalyticsObservation} from '../../../src/game/parentAnalyticsV1';
import {newPilotSave} from '../../../src/game/pilotProfiles';
import {newFoundation} from '../../../src/learning/foundation';
import {ioCatalog} from '../src/v2/io-catalog';
import {chronologicalMonths,estimateProfile,jstPeriod,posterior,responseProbability,validBirthYm,type Evidence} from '../src/v2/cog-estimator';
import {updateCogSnapshots} from '../src/v2/cog';
import type {Env} from '../src/types';
import {createTestDb,migration} from './sqlite';
import {probeAnchor,type CogForm,type CogProbe} from '../../../src/cog/protocol';

const now = Date.parse('2026-05-01T00:00:00+09:00');
const day = '2026-04-30';
const pair = (answered:number,independent:number)=>({answered,independent});
const task:Evidence = {domain:'Gv',label:'fixture',level:'Lv1',months:52,guess:0.33,independent:35,trials:50,weight:0.5};

describe('compass estimator',()=>{
  it('evaluates the chance floor and bounds, and fits distinct independent and supported ranges',()=>{
    for(const floor of [0.10,0.25,0.33,0.50]) {
      expect(responseProbability(-100,52,floor)).toBeCloseTo(floor);
      expect(responseProbability(Math.log(52),52,floor)).toBeCloseTo((1+floor)/2);
      expect(responseProbability(100,52,floor)).toBeCloseTo(1);
    }
    const band = posterior([task],null);
    expect(band.lowMonths).toBeLessThan(band.midMonths);
    expect(band.highMonths).toBeGreaterThan(band.midMonths);
    expect(band.midMonths).toBeGreaterThanOrEqual(50);
    expect(band.midMonths).toBeLessThan(60);
    expect(posterior([{...task,guess:0}],null).midMonths).toBeGreaterThan(band.midMonths);
    expect(posterior([{...task,transfer:10}],null,true).highMonths).toBeGreaterThan(band.highMonths);
    expect(posterior([task],32).midMonths).toBeLessThan(band.midMonths);
  });

  it('validates only a bounded birth year-month and uses the JST month boundary',()=>{
    for(const value of ['2015-01','2030-12']) expect(validBirthYm(value)).toBe(true);
    for(const value of ['2014-12','2031-01','2020-00','2020-13','2020-1','2020-01-01','2020-01\n',' 2020-01',null,42])
      expect(validBirthYm(value)).toBe(false);
    expect(jstPeriod(now-1)).toBe('2026-04');
    expect(jstPeriod(now)).toBe('2026-05');
    expect(chronologicalMonths('2020-04',jstPeriod(now))).toBe(73);
    expect(chronologicalMonths('2030-01',jstPeriod(now))).toBeNull();
  });

  it('reads real Kaiser analytics cells and separates foundation milestones from trials for both slots',()=>{
    for(const slot of ['ao','riku'] as const) {
      let save = newPilotSave(slot);
      for(let i=0;i<15;i++) {
        save = recordParentAnalyticsObservation(save,slot,{
          source:'mission',day,kind:'memory',mode:'order',lane:'auto',level:3,guide:0,
          session:'run-'+i,fact:'stimulus-'+i,outcome:'independent',
        });
      }
      const a = save.parentAnalyticsV1!;
      const memory = analyticsCellKey('memory',3,'auto','order');
      const pattern = analyticsCellKey('pattern',2,'auto','AB');
      const output = estimateProfile(slot,{
        ...save,
        parentAnalyticsV1:{...a,stable:{[memory]:true},lifetime:{
          ...('lifetime' in a ? a.lifetime : {}),
          [pattern]:{counts:{independent:6,recoveredTransfer:4,supported:3,unresolved:3,practiceOnly:200}},
        }},
        foundationV1:{...newFoundation(slot),stage:'B-number',total:5,
          quantity:{coverage:{objectToNumber:[1,2],numberToObject:[1],wordToNumber:[1],wordToObject:[1]}},
          kanaProgress:{letters:{あ:{level:7},い:{level:6}}}},
      },null,now);
      const memoryResult = output.areas.find(a=>a.domain==='Gwm')!;
      expect(memoryResult.trials).toBe(15);
      expect(memoryResult.band?.ceilingMonths).toBeGreaterThan(0);
      const patternResult = output.areas.find(a=>a.domain==='Gf')!;
      expect(patternResult).toMatchObject({independent:6,trials:16,tier:'B-'});
      expect(patternResult.band?.zpdHighMonths).toBeGreaterThan(patternResult.band!.highMonths);
      expect(output.areas.find(a=>a.domain==='Gq')).toMatchObject({trials:0,band:null,
        context:expect.arrayContaining([expect.stringContaining(slot==='ao'?'5枠':'通常の出題')])});
      expect(output.milestones).toContainEqual(expect.objectContaining({id:'kana',retained:1,practicing:1,total:46}));
      expect(output.milestones).toContainEqual(expect.objectContaining({id:'quantity',retained:1,practicing:1,total:10}));
      expect(output.foundationModes?.numbers).toBe(slot==='ao'?'auto':'off');
    }
  });

  it('suppresses Tier C ages and anchor months on short or malformed records',()=>{
    for(const [slot,count] of [['ao',5],['riku',5],['kake',4],['io',4]] as const) {
      const profile = estimateProfile(slot,{zpd:['bad'],foundationV1:'bad'},null,now);
      expect(profile.areas).toHaveLength(count);
      expect(profile.areas.every(a=>a.band===null&&a.tier==='C'&&a.trials===0)).toBe(true);
    }
    const core = {parentAnalyticsV1:{v:1,owner:'ao',lifetime:{'memory|3|auto|order':{counts:{independent:9}}},stable:{'memory|3|auto|order':true}}};
    const [area] = estimateProfile('ao',core,'2020-04',now).areas.filter(a=>a.domain==='Gwm');
    expect(area).toMatchObject({tier:'C',band:null,independent:9,trials:9,level:'Lv3'});
    expect(area.facts[0]).not.toHaveProperty('months');
  });

  it('decodes Io upper bands without counting the marker or its migration flag as a trial',()=>{
    const [word] = ioCatalog[0];
    const core = {v:2,zpd:{
      feed:{level:4,hist:[{day:'1901-01-07',firstTry:true},{day,firstTry:true},{day,firstTry:false}]},
      match:{level:4,hist:[{day:'1901-01-06',firstTry:true},{day,firstTry:true}]},
      peek:{level:2,hist:[{day:'1901-01-07',firstTry:true},{day,firstTry:true}]},
    },stats:{words:{[word]:12,bad:99},feed:{4:20},kinds:{feed:20}},
    days:{[day]:{rounds:{feed:2},ff:{4:1}}}};
    const profile = estimateProfile('io',core,null,now);
    expect(profile.areas.find(a=>a.domain==='Gq')).toMatchObject({
      band:null,tier:'C',independent:1,trials:2,level:'L6',context:expect.arrayContaining([expect.stringContaining('累計 20回')]),
    });
    expect(profile.areas.find(a=>a.domain==='Gv/Gf')).toMatchObject({independent:1,trials:1,level:'L5'});
    expect(profile.areas.find(a=>a.domain==='Gwm')).toMatchObject({independent:1,trials:1,level:'L2'});
    expect(profile.milestones[0]).toMatchObject({practicing:1,total:120});
    expect(profile.experience).toHaveLength(7);
  });

  it('uses complete Io day totals without recounting current feed history',()=>{
    const days=Object.fromEntries(['2026-04-28','2026-04-29','2026-04-30'].map(day=>[day,{rounds:{feed:4},ff:{2:3}}]));
    const result = estimateProfile('io',{days,stats:{feed:{2:12}},zpd:{feed:{level:2,hist:[{day,firstTry:true}]}}},null,now);
    expect(result.areas.find(a=>a.domain==='Gq')).toMatchObject({trials:12,independent:9,tier:'B-'});
  });

  it('reads Kake level-specific evidence, grades, advanced progress and retrieval context',()=>{
    const byFact = Object.fromEntries(Array.from({length:8},(_,i)=>['5:'+(i+1),pair(3,2)]));
    const result = estimateProfile('kake',{
      zpd:{tracks:{add:{byLevel:{0:pair(5,4),4:pair(15,11)},byFact},sub:{byLevel:{5:pair(12,8)},byFact},
        div:{byLevel:{2:pair(14,12),3:pair(10,8)},byFact},
        'mul:5':{byLevel:{1:pair(9,6),2:pair(20,17),3:pair(12,10)},byFact}},
        days:{[day]:{ops:{add:pair(2,2),mul:pair(5,5),div:pair(8,7)}}}},
      masteryByDan:{1:{1:{level:2},2:{level:1}},11:{1:{level:2}}},
      divMasteryByDan:{10:{1:{level:2}}},
      advanced:{d3:{302:{level:2}},m3:{1111:{level:2}}},
      personalTimes:{kuku:1600},reviewCare:{completed:7,setbacks:{1:[2]}},
    },null,now);
    expect(result.areas.find(a=>a.domain==='Gf-RQ')).toMatchObject({trials:34,independent:26});
    expect(result.areas.find(a=>a.domain==='Gwm-num')).toMatchObject({trials:15,independent:11});
    expect(result.areas.find(a=>a.domain==='Gr/Gs-N')).toMatchObject({trials:20,independent:17,
      context:expect.arrayContaining([expect.stringContaining('1.6秒'),expect.stringContaining('7回')])});
    expect(result.milestones.map(m=>[m.total,m.retained,m.practicing])).toEqual([
      [81,1,1],[81,1,0],[90,1,0],[324,1,0],[81,1,0],
    ]);
    expect(result.grades).toHaveLength(7);
    expect(result.planned).toHaveLength(2);
  });
});

it('applies 0004 additively and updates the same month without touching legacy save data',async()=>{
  const db=createTestDb({v2:true});
  try{
    db.raw.prepare("UPDATE save_slots SET reset_epoch=3,revision=10 WHERE slot='ao'").run();
    db.raw.prepare("INSERT INTO save_parts VALUES ('ao','core','malformed','fixture',9,10)").run();
    const schema = ()=>db.raw.prepare("SELECT name,sql FROM sqlite_schema WHERE name NOT LIKE 'cog_%' AND tbl_name NOT LIKE 'cog_%' ORDER BY name").all();
    const before = schema();
    const save = db.raw.prepare('SELECT * FROM save_parts');
    const rows = save.all();
    db.raw.exec(migration('0004_cognitive_profile'));
    db.raw.exec(migration('0004_cognitive_profile'));
    expect(schema()).toEqual(before);
    const env = {DB:db} as Env;
    await updateCogSnapshots(env,now);
    await updateCogSnapshots(env,now+2000);
    await updateCogSnapshots(env,now+1000);
    await updateCogSnapshots({...env,COG_PROFILE_ENABLED:'false'},now+3000);
    expect(save.all()).toEqual(rows);
    const snapshots = db.raw.prepare('SELECT slot,period,source,reset_epoch,computed_at FROM cog_snapshots').all();
    expect(snapshots).toHaveLength(4);
    expect(snapshots).toContainEqual({slot:'ao',period:'2026-05',source:'passive',reset_epoch:3,computed_at:now+2000});
  }finally{db.close()}
});

it('uses novel holdout evidence to open the passive memory ceiling and combines only fixed notes',()=>{
  const probe=(form:CogForm,day:string,answers:[string,0|1][]):CogProbe=>({
    form,day,sessionId:'test-session',motorMs:400,items:answers.map(([name,ind])=>{
      const id=form+'.'+name;
      const {label,...anchor}=probeAnchor('kaiser',form,id)!;
      return {id,...anchor,ind,firstMs:2000,solveMs:3500};
    }),
  });
  const core={parentAnalyticsV1:{v:1,owner:'ao',stable:{'memory|3|auto|order':true},
    lifetime:{'memory|3|auto|order':{counts:{independent:25,unresolved:1}}}}};
  const observations=[
    probe('A','2026-03-10',[['mem4',1],['mem5',0]]),probe('B','2026-04-10',[['mem4',1]]),
    probe('A','2026-04-20',[['mem4',0]]),probe('C','2026-04-30',[['mem3',1]]),
  ];
  const profile=estimateProfile('ao',core,null,now,{probes:observations,telemetry:[
    {seq:1,errors:{mirrorConfusion:{n:1,opp:3}}},
    {seq:1,errors:{mirrorConfusion:{n:1,opp:4},storyReversed:{n:1,opp:3}}},
  ]});
  expect(profile.areas.find(a=>a.domain==='Gwm')).toMatchObject({
    tier:'A',novelN:4,band:{ceilingMonths:null},
  });
  expect(profile.style).toContain('じっくり');
  expect(profile.source).toBe('combined');
  expect(profile.notes).toEqual([expect.objectContaining({count:2,opportunities:7})]);
  const expired=estimateProfile('ao',core,null,now+91*86400000,{probes:observations,telemetry:[]});
  expect(expired.areas.find(a=>a.domain==='Gwm')).toMatchObject({novelN:0});
  expect(expired.source).toBe('passive');
});
