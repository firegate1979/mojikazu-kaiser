/** Read-only, one-pilot view. Never persists, changes a level or reads another slot. */
import type { Save } from '../game/save';
import type { PilotId } from '../game/pilotProfiles';
import { isNightUnlocked, journeyMap, migrateIdleJourney, readJourney, type JourneyTour } from '../game/journeyV1';
import { worlds } from '../game/worlds';
import { skillTheme } from '../game/studyV90';
import {
  analyticsReasonBits, analyticsStable, parentAnalyticsDayLabel, parentAnalyticsDayNumber,
  parentAnalyticsDayStatus, parentAnalyticsRhythm, parseAnalyticsCellKey, readParentAnalytics,
  type AnalyticsCounts, type AnalyticsEvidence, type ParentAnalyticsV1,
} from '../game/parentAnalyticsV1';
import { progressLevel, type ProgressTheme } from '../game/progressSettings';
import type { Lv4 } from './brainTypes';
import type { Question } from './curriculum';
import { learningOffer, readLearningEngine, type LearningEngineV1, type Guide, type LearningOutcome } from './learningEngine';

export type DashboardKind = Question['kind'];
export type DashboardPeriod = 7 | 14;
export type DashboardLane = 'auto' | 'fixed' | 'focus';

export const dashboardDomains = {
  quantities:'数と数量', language:'ことばと文字', discrimination:'見分ける', reasoning:'きまりと推理',
  geometry:'形と立体', position:'位置と道順', memory:'記憶と聞き取り', coordination:'手と目の協応',
} as const;
export type DomainId = keyof typeof dashboardDomains;
/** Rates are fractions [0,1], never inferred from mastery. Unknown is a subset
 * of total results, not a sixth outcome. n = i + t + s. */
export type DashboardCounts = {
  i:number; t:number; s:number; u:number; p:number; unknown:number; n:number; rate:number|null;
};
export type DashboardExample = {
  day:string; outcome:LearningOutcome; label:string; reasons:string[]; guide:Guide|null;
};
export type DashboardCell = {
  level:Lv4; status:'unseen'|'few'|'supported'|'transfer'|'stable'|'na'; previousStable:boolean; comparable:boolean;
  mode:string|null; counts:DashboardCounts; examples:DashboardExample[];
  evidence:DashboardCounts; observationDays:number; days:number; lastDay:string|null;
};
export type DashboardMilestone = {
  day:string; kind:'independent'|'transfer'|'stable'|'world'|'gate'|'guide'|'recommended';
  label:string; skill?:DashboardKind; level?:Lv4; from?:number; to?:number;
};
export type DashboardSkill = {
  kind:DashboardKind; label:string; theme:ProgressTheme; domain:DomainId; tip:string;
  highest:Lv4|null; recommended:Lv4|null; offered:Lv4|null; fixed:Lv4|null; guide:Guide|null;
  cells:DashboardCell[]; representative:DashboardCell|null; history:DashboardMilestone[];
  counts:DashboardCounts;
};
export type DashboardDomain = {
  id:DomainId; label:string; rate:number|null; level:Lv4|null; observed:number;
  n:number; i:number; skills:DashboardSkill[];
};
export type DashboardFinding = {skill:DashboardSkill; cell:DashboardCell; counts:DashboardCounts; days:number};
export type DashboardDay = {
  day:string; criteriaChanged:boolean; status:'unknown'|'covered'|'partial'; plays:number|null; practice:number|null; counts:DashboardCounts|null;
};
export type DashboardWorld = {
  tour:'day'|'night'; count:number; total:number; current:string|null; pending:boolean;
  stops:{kind:'cloud'|'frontier'|'cleared'; label:string; historic:boolean}[];
};
export type ParentDashboard = {
  owner:PilotId; period:DashboardPeriod; lane:DashboardLane;
  status:'ready'|'empty'|'unavailable'|'partial'; startedDay:string|null;
  recent:string; tip:string; focus:DashboardSkill;
  domains:DashboardDomain[]; skills:DashboardSkill[]; strengths:DashboardFinding[]; support:DashboardFinding[];
  days:DashboardDay[]; milestones:DashboardMilestone[]; worlds:DashboardWorld[];
  totals:DashboardCounts; plays:number|null; practice:number|null;
  rhythm:{activeDays:number; practiceDays:number; streak:number; throughYesterday:boolean; limited:boolean}|null;
};

// Keep a stable pedagogical display order; this also resolves ties without
// sorting by a child's profile, sibling, elapsed time or amount of help.
export const dashboardThemes = {
  count:      ['quantities','数える','積み木を二つと三つ置き、「合わせていくつ？」と数えてみましょう。'],
  pods:       ['quantities','数字と個数','紙に数字を書いて、その数だけ積み木を集めてみましょう。'],
  load:       ['quantities','ぴったりの数','箱におもちゃを三つ入れて、「ちょうどになった？」と確かめましょう。'],
  complement: ['quantities','十の組み合わせ','紙に十個の枠を描き、いくつか色を塗って空き枠を数えてみましょう。'],
  teens:      ['quantities','十といくつ','ストローを十本束ね、ばらの分も足して数えてみましょう。'],
  compose:    ['quantities','数を合わせる・分ける','同じ五個の積み木を二つのお皿に、いろいろな分け方で置いてみましょう。'],
  share:      ['quantities','同じ数ずつ','お人形にお皿を一枚ずつ。間隔を変えても数が同じか確かめましょう。'],
  cargo:      ['quantities','積んだ箱の数','積み木の下の段と上の段を、指で一緒に数えてみましょう。'],
  read:       ['language','ひらがなを読む','文字カードを並べ、自分の名前の最初の字を探してみましょう。'],
  word:       ['language','ことばを作る','絵を見ながら、文字カードを並べてその名前を作ってみましょう。'],
  mora:       ['language','音としりとり','「かめ」の最後の音を聞いて、「め」から始まるものを探しましょう。'],
  compare:    ['discrimination','比べる','長さが違うひもの端をそろえて、「どっちが長い？」と比べてみましょう。'],
  odd:        ['discrimination','仲間を見つける','絵を三枚並べ、「どれが仲間？ どうして？」と話してみましょう。'],
  pattern:    ['reasoning','並びのきまり','赤・青・赤・青の続きを並べたら、色を変えてもう一度。'],
  balance:    ['reasoning','天びんと重さ','ハンガーの両端に同じ袋をかけ、中身を一つずつ増やしてみましょう。'],
  shape:      ['geometry','形を見分ける','三角の紙を二枚合わせて四角にしたら、向きを変えて見てみましょう。'],
  tangram:    ['geometry','タングラム','紙の三角形を二枚使って、描いた輪郭にぴったり合わせてみましょう。'],
  bridge:     ['geometry','橋を組み立てる','積み木の台を左右に置き、間を渡れる橋を作ってみましょう。'],
  turntable:  ['geometry','立体の回転','おもちゃをくるりと回し、鏡に映したときとの違いを見てみましょう。'],
  fold:       ['geometry','折る・重ねる','紙を一度折って印をつけ、開くとどこにあるか一緒に見てみましょう。'],
  order:      ['position','何番目','おもちゃを並べ、手前を指しながら「前から何番目？」と聞いてみましょう。'],
  gridMap:    ['position','方眼と道順','紙にマス目を描き、矢印カードに合わせて駒を運んでみましょう。'],
  camera:     ['position','どこから見た形','積み木を前と後ろから撮り、「どこから見た写真かな？」と当てっこしましょう。'],
  maze:       ['position','迷路','地図に指で道を引き、分かれ道で止まって次の道を選んでみましょう。'],
  memory:     ['memory','場所と順番の記憶','コップの下におもちゃを隠し、どこに置いたか思い出してみましょう。'],
  story:      ['memory','お話を聞く','「りんごを箱に入れて」から始め、慣れたら次のお願いを一つ足してみましょう。'],
  trace:      ['coordination','なぞり書き','大きな線の始まりに印をつけ、そこから一緒に指でなぞってみましょう。'],
  dots:       ['coordination','点つなぎ','大きな点を三つ描いて、順番に指でつないでみましょう。'],
} as const satisfies Record<DashboardKind,readonly [DomainId,string,string]>;

const kinds = Object.keys(dashboardThemes) as DashboardKind[];
const levels = [1,2,3,4] as const;
const extended = new Set<DashboardKind>(['shape','pattern','compare','order','odd','memory','maze']);
const modeLabels:Record<string,string> = {
  visual:'文字の見本つき', auditory:'音声で選ぶ', first:'最初の音', last:'最後の音', chain:'しりとり',
  long:'長さ（長い）', short:'長さ（短い）', tall:'高さ', big:'大きさ（大きい）', small:'大きさ（小さい）', heavy:'重さ',
  front:'前から', top:'上から', next:'隣', right:'右から', color:'色', category:'種類', turn:'向き',
  AB:'ABの並び', AAB:'AABの並び', ABB:'ABBの並び', ABC:'ABCの並び', hole:'穴埋め', size:'大きさ',
  tilt:'傾き', unit:'おもりの数', transitive:'天びんを見比べる', equal:'つり合い',
  silhouette:'輪郭', compose:'形の組み合わせ', rotate:'回転', mirror:'鏡うつし', overlap:'重ねる', unfold:'開く',
  ordinal:'行と列', neighbor:'隣のマス', intersection:'交わる場所', predict:'進んだ先', reverse:'道順を逆にたどる',
  place:'位置', heard:'音を覚える', order:'順番', item:'ものを選ぶ', delivery:'届け先', who:'だれ', what:'何', where:'どこ', events:'出来事',
  pairs:'一つずつ', difference:'過不足', spacing:'間隔を変える', sharing:'等分と余り',
};
export function dashboardModeLabel(kind:DashboardKind, mode:string):string {
  if (mode===kind) return dashboardThemes[kind][1];
  return Object.hasOwn(modeLabels,mode) ? modeLabels[mode] : 'その他の出題';
}

const outcomes:Record<LearningOutcome,string> = {
  independent:'最初から自力', recoveredTransfer:'別の問題で自力', supported:'手がかりと一緒に',
  practiceOnly:'練習のみ', unresolved:'未解決',
};
const reasonLabels:Record<keyof typeof analyticsReasonBits,string> = {
  hint:'ヒント', retry:'もう一度', replay:'聞き直し', fallback:'別の方法で練習', slip:'操作のやり直し', unknown:'手がかり不明',
};
function example(row:AnalyticsEvidence):DashboardExample {
  const reasons=(Object.keys(reasonLabels) as (keyof typeof reasonLabels)[])
    .filter(k=>row.reasons & analyticsReasonBits[k]).map(k=>reasonLabels[k]);
  return {day:parentAnalyticsDayLabel(row.day),outcome:row.outcome,label:outcomes[row.outcome],guide:row.guide??null,reasons};
}

function counts():DashboardCounts {
  return {i:0,t:0,s:0,u:0,p:0,unknown:0,n:0,rate:null};
}
function add(into:DashboardCounts, source:AnalyticsCounts, unknown=false) {
  into.i+=source.independent;
  into.t+=source.recoveredTransfer;
  into.s+=source.supported;
  into.p+=source.practiceOnly;
  into.u+=source.unresolved;
  if (unknown) into.unknown+=source.independent+source.recoveredTransfer+source.supported+source.practiceOnly+source.unresolved;
  into.n=into.i+into.t+into.s;
  into.rate=into.n ? into.i/into.n : null;
}

function evidenceCounts(rows:AnalyticsEvidence[]) {
  const c=counts();
  for (const row of rows) {
    if (row.outcome==='independent') c.i++;
    if (row.outcome==='recoveredTransfer') c.t++;
    if (row.outcome==='supported') c.s++;
  }
  c.n=c.i+c.t+c.s;
  c.rate=c.n ? c.i/c.n : null;
  return c;
}

type Group = {
  key:string; kind:DashboardKind; level:Lv4; mode:string; counts:DashboardCounts;
  last:number; lastDay:number; days:number;
};

/** No invented zeros before instrumentation, on gaps or for clipped detail.
 * Play completions count separately, so a practice question is never a play. */
function collect(a:ParentAnalyticsV1|undefined,start:number,period:DashboardPeriod,lane:DashboardLane) {
  const groups=new Map<string,Group>();
  const byKind=new Map(kinds.map(kind=>[kind,counts()]));
  const totals=counts();
  let plays:number|null=null,practice:number|null=null,prior:string|undefined;
  const days=Array.from({length:start>0?period:0},(_,index):DashboardDay=>{
    const d=start+index;
    const day=parentAnalyticsDayLabel(d);
    const status=parentAnalyticsDayStatus(a,d);
    const row=a?.days[d];
    if (!row) return {day,status,plays:null,practice:null,counts:null,criteriaChanged:false};
    const completed=row.board+row.mission;
    plays=(plays??0)+completed;
    practice=(practice??0)+row.practice;
    const results=counts(),conditions:string[]=[];
    for (const [key,cell] of Object.entries(row.cells)) {
      const parsed=parseAnalyticsCellKey(key);
      if (!parsed || parsed.lane!==lane) continue;
      const {kind,level,mode}=parsed;
      for (const target of [results,totals,byKind.get(kind)!]) add(target,cell.counts,!level);
      if (!level || mode==='unknown') continue;
      const group:Group=groups.get(key)??{key,kind,level,mode,counts:counts(),last:0,lastDay:d,days:0};
      const assessed=cell.counts.independent+cell.counts.recoveredTransfer+cell.counts.supported>0;
      // A practice-only day must not break a tie between two measured levels.
      const firstAssessed=assessed && !group.counts.n;
      const newer=cell.last>group.last && (assessed || !group.counts.n);
      if (firstAssessed || newer) {
        group.last=cell.last;group.lastDay=d;
      }
      add(group.counts,cell.counts);
      if (assessed) {
        group.days++;
        conditions.push(key);
      }
      groups.set(key,group);
    }
    // The period can use verified cells even when the daily breakdown is incomplete.
    if (status==='partial') return {day,status,plays:completed,practice:row.practice,counts:null,criteriaChanged:false};
    const current=conditions.sort().join(';');
    const criteriaChanged=!!(current && prior && prior!==current);
    if (current) prior=current;
    return {day,status,plays:completed,practice:row.practice,counts:results,criteriaChanged};
  });
  return {groups:[...groups.values()],byKind,totals,days,plays,practice};
}

function worldSummary(save:Save,owner:PilotId):DashboardWorld[] {
  const j=readJourney(migrateIdleJourney(save).journeyV1,owner);
  if (save.journeyReadOnly || (save.journeyV1 && !j)) return [];
  const tours:JourneyTour[]=isNightUnlocked(save)?['day','night']:['day'];
  return tours.map(tour=>{
    const stops=journeyMap(save,tour).map(stop=>stop.kind==='cloud'
      ? {kind:stop.kind,label:'？',historic:false}
      : {kind:stop.kind,label:worlds[stop.worldId].name,
        historic:!!stop.historic || !!(tour==='day' && j?.historicalSeals?.includes(stop.worldId))});
    const count=stops.filter(stop=>stop.kind==='cleared'||stop.historic).length;
    const pending=!!j?.pendingGate && (j.pendingGate.tour??'day')===tour;
    const ticket=(save.sugorokuReward??save.sugoroku)?.journeyRide;
    const current=ticket?.owner===owner && (ticket.tour??'day')===tour ? worlds[ticket.worldId].name :
      pending ? worlds[j!.pendingGate!.from].name : stops.find(stop=>stop.kind==='frontier')?.label??null;
    return {tour,count,total:stops.length,current,pending,stops};
  });
}

const milestoneText = {independent:'初めての自力',transfer:'別の問題で自力',stable:'自力が安定'};
function timeline(a:ParentAnalyticsV1|undefined,lane:DashboardLane,start:number,end:number,tours:DashboardWorld[]):DashboardMilestone[] {
  return (a?.milestones??[]).filter(m=>m.day>=start&&m.day<=end).sort((x,y)=>x.day-y.day).flatMap<DashboardMilestone>(m=>{
    const day=parentAnalyticsDayLabel(m.day);
    if ('worldId' in m) {
      const label=worlds[m.worldId].name;
      // The public route, never telemetry, decides which destinations are visible.
      if (!tours.some(t=>t.tour===m.tour && t.stops.some(s=>s.label===label && s.kind==='cleared' && !s.historic))) return [];
      const event=m.kind==='world'?'印を獲得':'扉が開きました';
      return [{day,kind:m.kind,label:(m.tour==='day'?'昼':'夜')+'の「'+label+'」で'+event}];
    }
    const c=parseAnalyticsCellKey(m.cell);
    if (!c?.level || c.lane!==lane || c.mode==='unknown') return [];
    const name=dashboardThemes[c.kind][1];
    const common={day,kind:m.kind,skill:c.kind,level:c.level};
    if ('from' in m) {
      const change=m.kind==='guide'?'ガイド '+m.from+' → '+m.to:'自動の推奨 Lv'+m.from+' → Lv'+m.to;
      return [{...common,label:name+'：'+change,from:m.from,to:m.to}];
    }
    const mode=dashboardModeLabel(c.kind,c.mode);
    return [{...common,label:name+'（Lv'+c.level+(mode===name?'':'・'+mode)+'）：'+milestoneText[m.kind]}];
  });
}

function heatCell(level:Lv4,kind:DashboardKind,g:Group|undefined,a:ParentAnalyticsV1|undefined,
  start:number,end:number,seen:boolean,wasStable:boolean):DashboardCell {
  const rows=g ? (a?.evidence[g.key]??[]).filter(row=>row.day>=start && row.day<=end &&
    (parentAnalyticsDayStatus(a,row.day)==='covered'||!!a?.days[row.day]?.cells[g.key])).slice(-5) : [];
  const evidence=evidenceCounts(rows);
  const tally=g?.counts??counts();
  // The bounded evidence window is not another source of dated counts.
  // Even a plausible lifetime total cannot validate a forged second day.
  const credible=rows.every(row=>{
    const available=g && a?.days[row.day]?.cells[g.key]?.counts[row.outcome];
    return !!available && available>=rows.filter(x=>x.day===row.day && x.outcome===row.outcome).length;
  });
  const comparable=credible && rows.length===5 && !rows.some(row=>row.reasons & analyticsReasonBits.unknown);
  const stable=comparable && analyticsStable(rows,end);
  const status:DashboardCell['status']=!g ? (level===4 && extended.has(kind) && !seen ? 'na':'unseen') :
    stable ? 'stable' : tally.n<5 ? 'few' : tally.t ? 'transfer' : tally.s ? 'supported' : 'few';
  return {level,status,comparable,previousStable:wasStable&&!stable,mode:g?dashboardModeLabel(kind,g.mode):null,
    counts:tally,examples:credible?rows.slice(-2).reverse().map(example):[],evidence:credible?evidence:counts(),
    observationDays:g?.days??0,days:credible?new Set(rows.map(row=>row.day)).size:0,lastDay:g?parentAnalyticsDayLabel(g.lastDay):null};
}

/** Select level first, then one mode at that level. An unseen easier level is
 * never filled from a more difficult observation. Do not pool small modes. */
function skillRows(data:ReturnType<typeof collect>,a:ParentAnalyticsV1|undefined,engine:LearningEngineV1|undefined,
  settings:Save['progressSettings'],lane:DashboardLane,start:number,end:number,events:DashboardMilestone[]) {
  const lifetime=Object.entries(a?.lifetime??{}).flatMap(([key,cell])=>{
    const c=parseAnalyticsCellKey(key);
    const results=cell.counts;
    const stable=!!a?.stable[key] && results.independent>=4 &&
      results.independent+results.recoveredTransfer+results.supported>=5;
    return c?.lane===lane && c.level ? [{...c,stable}]:[];
  });
  return kinds.map((kind):DashboardSkill=>{
    const [domain,label,tip]=dashboardThemes[kind];
    const theme=skillTheme({kind});
    const track=engine?.skills[kind];
    const fixed=progressLevel(settings,theme)??null;
    const offer=track?.autoInitialized ? learningOffer(engine,kind,track.recommended):null;
    const groups=data.groups.filter(g=>g.kind===kind);
    const previous=lifetime.filter(g=>g.kind===kind);
    let highest:Lv4|null=null;
    let chosen:DashboardCell|null=null,bestN=0,last=0;
    const cells:DashboardCell[]=[];
    for (const level of levels) {
      const atLevel=groups.filter(g=>g.level===level).sort((x,y)=>y.counts.n-x.counts.n || y.last-x.last);
      const seen=previous.some(g=>g.level===level) || !!atLevel.length;
      if (seen) highest=level;
      const cell=heatCell(level,kind,atLevel[0],a,start,end,seen,previous.some(g=>g.level===level && g.stable));
      cells.push(cell);
      const n=atLevel.reduce((sum,g)=>sum+g.counts.n,0);
      const recent=Math.max(0,...atLevel.filter(g=>g.counts.n).map(g=>g.last));
      if (n>bestN || (n===bestN && recent>last)) {bestN=n;last=recent;chosen=cell;}
    }
    return {kind,label,theme,domain,tip,highest,cells,representative:chosen,counts:data.byKind.get(kind)!,
      recommended:offer?.recommended??null,offered:offer?.level??null,guide:offer?.guide??null,fixed,
      history:events.filter(m=>m.skill===kind && (m.kind==='guide'||m.kind==='recommended'))};
  });
}

function domainRows(skills:DashboardSkill[]):DashboardDomain[] {
  return (Object.keys(dashboardDomains) as DomainId[]).map(id=>{
    const members=skills.filter(s=>s.domain===id);
    const eligible=members.flatMap(s=>s.representative && s.representative.counts.n>=5 ? [s.representative]:[]);
    const observed=eligible.length;
    // A frequently played theme must not outweigh a different observed theme.
    const rate=observed ? eligible.reduce((sum,c)=>sum+c.counts.rate!,0)/observed : null;
    const n=eligible.reduce((sum,c)=>sum+c.counts.n,0);
    const i=eligible.reduce((sum,c)=>sum+c.counts.i,0);
    const common=levels.map(level=>({level,count:eligible.filter(c=>c.level===level).length}))
      .sort((x,y)=>y.count-x.count);
    return {id,label:dashboardDomains[id],skills:members,observed,rate,n,i,
      level:observed && common[0].count>common[1].count ? common[0].level:null};
  });
}

function findings(skills:DashboardSkill[],lane:DashboardLane) {
  const strengths:DashboardFinding[]=[], support:DashboardFinding[]=[];
  // Only the selected pilot and only comparable Auto observations qualify.
  if (lane!=='auto') return {strengths,support};
  for (const skill of skills) {
    const stable=[...skill.cells].reverse().find(cell=>cell.status==='stable');
    const cell=stable??skill.representative;
    if (!cell || !cell.comparable || cell.evidence.n!==5 || cell.days<2) continue;
    const result={skill,cell,counts:cell.evidence,days:cell.days};
    if (stable) strengths.push(result);
    else if (cell.evidence.t+cell.evidence.s>=3) support.push(result);
  }
  const newest=(x:DashboardFinding,y:DashboardFinding)=>(y.cell.lastDay??'').localeCompare(x.cell.lastDay??'');
  strengths.sort((x,y)=>y.cell.level-x.cell.level || y.cell.observationDays-x.cell.observationDays || newest(x,y));
  support.sort(newest);
  return {strengths:strengths.slice(0,3),support:support.slice(0,3)};
}

// Legacy counters are not comparable with each other or with dated results.
// Use only the fact that the task was tried, never an inferred date or level.
function priorExperience(save:Save,kind:DashboardKind) {
  switch (kind) {
    case 'compose':case 'mora': return !!save.cognitiveProgress?.[kind]?.exposed;
    case 'cargo':case 'bridge':case 'turntable':case 'camera': return (save.spatialScores?.[kind]?.seen??0)>0;
    case 'share':case 'gridMap':case 'story':case 'balance':case 'fold':
      return levels.some(level=>(save[`${kind}Progress`]?.[level]?.completed??0)>0);
    case 'shape':case 'pattern':case 'compare':case 'odd':case 'order':case 'memory':case 'maze':case 'dots':case 'tangram':
      return (save.brainStats?.[kind]?.seen??0)>0;
    default:return false;
  }
}

function highlights(owner:PilotId,skills:DashboardSkill[],data:ReturnType<typeof collect>,engine:LearningEngineV1|undefined,
  dated:boolean,previousSave:Save|undefined,ranked:ReturnType<typeof findings>,lane:DashboardLane) {
  const strength=ranked.strengths[0]?.skill;
  const last=data.groups.reduce<Group|undefined>((prev,g)=>!prev || g.last>prev.last ? g:prev,undefined);
  const observed=skills.find(s=>s.kind===last?.kind)??skills.find(s=>s.counts.n || s.counts.p);
  const legacy=!dated && lane==='auto' && previousSave
    ? skills.find(s=>engine?.skills[s.kind]?.lastOutcome)??skills.find(s=>priorExperience(previousSave,s.kind)):undefined;
  // Two different starting activities are just examples, not a judgment.
  const starter=skills.find(s=>s.kind===(owner==='riku'?'mora':'count'))!;
  const focus=ranked.support[0]?.skill??strength??observed??legacy??starter;
  let recent='これから、遊びの中でできたことを見つけましょう。';
  if (strength) recent='「'+strength.label+'」で、自分の力で解けることが続いています。';
  else if (observed) {
    const c=last?.counts??observed.counts;
    const action=c.t?'別の問題で自分の力を使えました。':c.i?'最初から自分の力で解けました。':
      c.s?'手がかりを使ってできました。':'練習に取り組みました。';
    recent='「'+observed.label+'」で、'+action;
  }
  else if (data.plays && lane==='auto') recent='遊びを最後まで終えました。';
  else if (legacy) {
    const previous=engine?.skills[legacy.kind]?.lastOutcome;
    recent='日付のない記録：「'+legacy.label+'」'+(previous==='independent'?'で、最初から自分で解けました。':
      previous==='recoveredTransfer'?'で、別の問題を自分で解けました。':
      previous==='supported'?'で、手がかりを使ってできました。':'に取り組みました。');
  }
  else if (!dated && previousSave && previousSave.plays>0 && lane==='auto') recent='日付のない記録：遊びを最後まで終えました。';
  else if (dated) recent='この期間・出題方法の詳しい記録はまだありません。';
  return {focus,recent,tip:focus.tip};
}

/** Pass the already-selected snapshot; no localStorage reads or data from
 * another child. Explicit date for reproducible local calendar boundaries. */
export function selectParentDashboard(save:Save,owner:PilotId,period:DashboardPeriod=14,
  lane:DashboardLane='auto',today?:string|Date):ParentDashboard {
  const validOwner=(owner==='ao'||owner==='riku') && (!save.parentAnalyticsV1 || save.parentAnalyticsV1.owner===owner) &&
    (!save.journeyV1 || save.journeyV1.owner===owner) &&
    (!save.learningEngineV1 || save.learningEngineV1.owner===owner);
  const day=parentAnalyticsDayNumber(today);
  const end=day??0, start=end-period+1;
  const a=validOwner && day!==undefined ? readParentAnalytics(save.parentAnalyticsV1,owner):undefined;
  const engine=validOwner?readLearningEngine(save.learningEngineV1,owner):undefined;
  const data=collect(a,start,period,lane);
  const tours=validOwner?worldSummary(save,owner):[];
  const milestones=timeline(a,lane,start,end,tours);
  const skills=skillRows(data,a,engine,validOwner?save.progressSettings:undefined,lane,start,end,milestones);
  const ranked=findings(skills,lane);
  const unavailable=!validOwner || day===undefined || (!!save.parentAnalyticsV1 && !a);
  const dated=!!a && (a.seq>0 || Object.values(a.days).some(row=>row.mission+row.board>0));
  const summary=highlights(owner,skills,data,engine,dated,unavailable?undefined:save,ranked,lane);
  const partial=save.parentAnalyticsLimitedV1 || a?.limited || data.days.some(d=>d.status==='partial');
  return {owner,period,lane,skills,domains:domainRows(skills),...ranked,...summary,
    status:unavailable?'unavailable':partial?'partial':!a?'empty':'ready',
    startedDay:a?parentAnalyticsDayLabel(a.startedDay):null,
    days:data.days,milestones,worlds:tours,totals:data.totals,plays:data.plays,practice:data.practice,
    rhythm:a?{...parentAnalyticsRhythm(a,end),limited:partial}:null};
}
