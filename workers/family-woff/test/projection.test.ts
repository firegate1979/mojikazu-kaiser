import { describe,it,expect } from 'vitest';
import { createTestDb } from './sqlite';
import {
  FAMILY_DOMAIN_IDS,FAMILY_SKILL_IDS,isSnapshot,type Snapshot,
} from '../../../src/familyProjection';

const empty=()=>({i:0,t:0,s:0,u:0,p:0,unknown:0});
function fixture():Snapshot {
  const asOf='2026-03-01';
  return {
    version:1,asOf,boardToday:null,worlds:[],
    views:([7,14] as const).flatMap(period=>(['auto','fixed','focus'] as const).map(lane=>({
      period,lane,status:'empty' as const,totals:empty(),plays:null,practice:null,focus:'count' as const,
      domains:FAMILY_DOMAIN_IDS.map(id=>({id,rate:null,level:null,observed:0,n:0,i:0})),
      skills:FAMILY_SKILL_IDS.map(kind=>({kind,cells:Array.from({length:4},()=>({status:'unseen' as const,i:0,t:0,s:0,previousStable:false}))})),
      days:Array.from({length:period},(_,j)=>({
        day:new Date(Date.parse(asOf)-(period-1-j)*86400000).toISOString().slice(0,10),
        status:'unknown' as const,counts:null,plays:null,practice:null,criteriaChanged:false,
      })),
      strengths:[],support:[],milestones:[],
    }))),
  };
}
describe('minimal family projection',()=>{
  it('accepts the exact six-view matrix with explicit unknown dates and no answer data',()=>{
    expect(isSnapshot(fixture())).toBe(true);
    expect(isSnapshot(JSON.parse(JSON.stringify(fixture())))).toBe(true);
  });
  it.each([
    (s:Snapshot)=>Object.assign(s,{name:'unapproved label'}),
    (s:Snapshot)=>Object.assign(s.views[1].skills[1].cells[2],{fact:'unapproved detail'}),
    (s:Snapshot)=>{s.views[1].lane=s.views[0].lane;},
    (s:Snapshot)=>{s.views[0].domains[1].id=s.views[0].domains[0].id;},
    (s:Snapshot)=>{s.views[0].skills[0].cells.pop();},
    (s:Snapshot)=>{s.views[0].skills[0].cells[0].i=1;},
    (s:Snapshot)=>{s.views[0].days[0].day='2026-02-30';},
    (s:Snapshot)=>{s.views[0].days[0].counts=empty();},
    (s:Snapshot)=>{s.views[0].totals.unknown=1;},
    (s:Snapshot)=>{s.views[0].domains[0].rate=1.02;},
    (s:Snapshot)=>{s.views[0].milestones.push({day:s.asOf,kind:'gate',skill:'mora'});},
    (s:Snapshot)=>{s.worlds=[{tour:'night',stops:[]}];},
  ])('rejects unexpected data, spoofed dates, or contradictions (%#)',change=>{
    const input=fixture();
    change(input);
    expect(isSnapshot(input)).toBe(false);
  });
  it('applies schema and rolls back earlier statements if a D1 batch fails',async()=>{
    const db=createTestDb();
    try {
      const slots=await db.prepare('SELECT slot FROM family_slots ORDER BY slot').all<{slot:string}>();
      expect(slots.results).toEqual([{slot:'ao'},{slot:'riku'}]);
      await expect(db.batch([
        db.prepare('UPDATE family_slots SET pair_epoch=1 WHERE slot=?').bind('ao'),
        db.prepare('INSERT INTO family_slots(slot) VALUES (?)').bind('forbidden'),
      ])).rejects.toThrow();
      expect(await db.prepare('SELECT pair_epoch FROM family_slots WHERE slot=?').bind('ao').first()).toEqual({pair_epoch:0});
    } finally { db.close(); }
  });
});
