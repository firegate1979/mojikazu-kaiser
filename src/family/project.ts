import { FAMILY_SKILL_IDS, FAMILY_SNAPSHOT_MAX_BYTES, isSnapshot, type Counts, type Cumulative, type Snapshot, type View, type World } from '../familyProjection';
import { parentAnalyticsDayLabel, parentAnalyticsDayNumber, parseAnalyticsCellKey, readParentAnalytics,
  type AnalyticsCounts, type ParentAnalyticsV1 } from '../game/parentAnalyticsV1';
import { readLearningEngine } from '../learning/learningEngine';
import type { PilotId } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import {
  selectParentDashboard, type DashboardCounts, type DashboardFinding, type ParentDashboard,
} from '../learning/parentDashboardV101';

const counts=({i,t,s,u,p,unknown}:DashboardCounts):Counts=>({i,t,s,u,p,unknown});
const finding=({skill,cell}:DashboardFinding)=>({kind:skill.kind,level:cell.level});

/** Do NOT spread selectors or Saves into this object. In particular, exclude
 * names, tips, history labels, example answers, reasons, sessions and facts.
 * Translation and explanatory copy belong to the authenticated viewer. */
function view(d:ParentDashboard):View {
  if (d.status==='unavailable') throw Error('Unsupported analytics');
  return {
    period:d.period,lane:d.lane,status:d.status,totals:counts(d.totals),
    plays:d.plays,practice:d.practice,focus:d.focus.kind,
    domains:d.domains.map(({id,rate,level,observed,n,i})=>({id,rate,level,observed,n,i})),
    skills:d.skills.map(({kind,cells})=>({
      kind,cells:cells.map(({status,counts:{i,t,s},previousStable})=>({status,i,t,s,previousStable})),
    })),
    days:d.days.map(({day,status,counts:c,plays,practice,criteriaChanged})=>
      ({day,status,counts:c?counts(c):null,plays,practice,criteriaChanged})),
    strengths:d.strengths.map(finding),support:d.support.map(finding),
    milestones:d.milestones.slice(-12).map(({day,kind,skill,level})=>
      skill && level ? {day,kind,skill,level} : {day,kind}),
  };
}

/** Only lifetime counts survive old calendar window pruning. Do not
 * combine the two overlapping series, backfill a date or infer mastery. */
function cumulative(save:Save,slot:PilotId,analytics?:ParentAnalyticsV1):Cumulative {
  const tracks=readLearningEngine(save.learningEngineV1,slot);
  if (save.learningEngineV1 && !tracks) throw Error('Unavailable learning history');
  const totals=({independent:i,recoveredTransfer:t,supported:s,unresolved:u,practiceOnly:p}:AnalyticsCounts)=>({i,t,s,u,p});
  const engine=FAMILY_SKILL_IDS.flatMap(kind=>{
    const track=tracks?.skills[kind];
    if (!track) return [];
    const values=totals(track);
    return Object.values(values).some(Boolean) ? [{kind,...values}] : [];
  });
  const rows=new Map<string,Cumulative['history'][number]>();
  for (const [key,cell] of Object.entries(analytics?.lifetime??{})) {
    const id=parseAnalyticsCellKey(key);
    if (!id) continue;
    const {kind,level,lane}=id;
    const index=[kind,level,lane].join(':');
    const prior=rows.get(index);
    const {i,t,s,u,p}=totals(cell.counts);
    if (prior) {
      prior.i+=i;prior.t+=t;prior.s+=s;prior.u+=u;prior.p+=p;
    } else if (i+t+s+u+p>0) rows.set(index,{kind,level,lane,i,t,s,u,p});
  }
  return {plays:save.plays??null,engine,history:[...rows.values()]};
}

/** Use the child's local calendar, exactly like the built-in dashboard.
 * Null means unknown, including days without a measured board count. */
export function projectFamily(save:Save,slot:PilotId,today:Date|string=new Date()):Snapshot {
  const end=parentAnalyticsDayNumber(today);
  if (end===undefined || save.journeyReadOnly || (save.journeyV1 && save.journeyV1.owner!==slot))
    throw Error('Unavailable pilot');
  const asOf=parentAnalyticsDayLabel(end);
  const analytics=readParentAnalytics(save.parentAnalyticsV1,slot);
  const views:View[]=[];
  let worlds:World[]=[];
  for (const period of [7,14] as const) for (const lane of ['auto','fixed','focus'] as const) {
    const d=selectParentDashboard(save,slot,period,lane,asOf);
    if (!views.length) worlds=d.worlds.map(({tour,stops})=>({
      tour,stops:stops.map(s=>s.historic?'historic':s.kind),
    }));
    views.push(view(d));
  }
  const snapshot:Snapshot={version:1,asOf,views,worlds,boardToday:analytics?.days[end]?.board??null,
    cumulative:cumulative(save,slot,analytics)};
  if (!isSnapshot(snapshot) || new TextEncoder().encode(JSON.stringify(snapshot)).length>FAMILY_SNAPSHOT_MAX_BYTES)
    throw Error('Unsupported family projection');
  return snapshot;
}
