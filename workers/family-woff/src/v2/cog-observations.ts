import {parseAnalyticsCellKey} from '../../../../src/game/parentAnalyticsV1';
import {foundationStage, newFoundation, readFoundation} from '../../../../src/learning/foundation';
import {kanaLetters} from '../../../../src/learning/kanaDictionary';
import {numeralDigits} from '../../../../src/learning/numeralFoundation';
import {quantityStart} from '../../../../src/learning/quantity';
import {readKotoba} from '../../../../src/learning/kotoba';
import {
  arithmeticLabels, arithmeticMonths, divisionMonths, earlyMultiplication, inverseMonths, ioTasks, kaiserTasks,
  multiplicationMonths, type Domain, type IoGame, type Task,
} from './cog-catalog';
import type {CogSlot, Evidence, Milestone, ObservationSet} from './cog-estimator';
import {ioCatalog} from './io-catalog';

const record = (v:unknown): Record<string,unknown> =>
  v && typeof v==='object' && !Array.isArray(v) ? v as Record<string,unknown> : {};
const list = (v:unknown): unknown[] => Array.isArray(v) ? v : [];
const nat = (v:unknown) => typeof v==='number' && Number.isSafeInteger(v) && v>=0 ? Math.min(v,1e7) : 0;
const validDay = (v:unknown): v is string => typeof v==='string' && /^20\d\d-\d\d-\d\d$/.test(v);
const range = (from:number,to:number) => Array.from({length:to-from+1},(_,i)=>from+i);
const dayMs = 86400000;
const elapsedWeight = (ageDays:number,tau:number) => Math.exp(-Math.max(0,ageDays)/(tau*30.44));
const domains = {
  kaiser:['Gv','Gf','Gq','Gwm','Gc/Ga'],
  io:['Gc','Gq','Gwm','Gv/Gf'],
  kake:['Gf-RQ','Gwm-num','Gq','Gr/Gs-N'],
} as const satisfies Record<string,readonly Domain[]>;

function tally(id:string,label:string,levels:number[],cutoff:number): Milestone {
  return {id,label,total:levels.length,retained:levels.filter(l=>l>=cutoff).length,
    practicing:levels.filter(l=>l>0 && l<cutoff).length};
}
function guessAt(task:Task, index:number) {
  return typeof task.guess==='number' ? task.guess : task.guess[index];
}
function kaiser(core:Record<string,unknown>, slot:'ao'|'riku', today:number): ObservationSet {
  const emptyFoundation = newFoundation(slot);
  let foundation = emptyFoundation;
  try { foundation = readFoundation(core.foundationV1,slot) ?? emptyFoundation; } catch { /* Malformed legacy foundation. */ }
  const analytics = record(core.parentAnalyticsV1);
  const lifetime = analytics.owner===slot && analytics.v===1 ? record(analytics.lifetime) : {};
  const days = Object.entries(record(analytics.days)).filter(([day])=>/^\d{5}$/.test(day) && Number(day)<=today);
  const evidence:Evidence[] = [];
  for (const [key,cell] of Object.entries(lifetime)) {
    const id = parseAnalyticsCellKey(key);
    if (!id || id.mode==='unknown' || !id.level || !Object.hasOwn(kaiserTasks,id.kind)) continue;
    const task = kaiserTasks[id.kind], index = id.level-1;
    if (!task.months[index]) continue;
    const counts = record(record(cell).counts);
    const independent = nat(counts.independent), transfer = nat(counts.recoveredTransfer), supported = nat(counts.supported);
    const trials = independent+transfer+supported+nat(counts.unresolved);
    if (!trials) continue;
    const recent = days.flatMap(([day,d]) => {
      const c = record(record(record(record(d).cells)[key]).counts);
      const n = nat(c.independent)+nat(c.recoveredTransfer)+nat(c.supported)+nat(c.unresolved);
      return n ? [{age:today-Number(day),n}] : [];
    });
    const recentN = recent.reduce((n,d)=>n+d.n,0);
    const weighted = recent.reduce((n,d)=>n+d.n*elapsedWeight(d.age,4),0);
    // Older trials have unknown dates. Credit at most the oldest rolling-day weight.
    const time = recentN ? (weighted/Math.max(trials,recentN) +
      Math.max(0,trials-recentN)/trials*elapsedWeight(35,4)) : elapsedWeight(35,4);
    const proofs = list(record(analytics.evidence)[key]).map(record).filter(e=>e.outcome==='independent');
    const diversified = new Set(proofs.map(e=>e.fact).filter(f=>typeof f==='string')).size>=3 &&
      new Set(proofs.map(e=>e.session).filter(s=>typeof s==='string')).size>=2;
    evidence.push({domain:task.domain,label:task.label,level:'Lv'+id.level,months:task.months[index],
      guess:guessAt(task,index),independent,trials,transfer,supported,weight:0.5*0.3*time,
      days:recent.length,diversified,
      ceiling:id.kind==='memory' && id.level===3 && record(analytics.stable)[key]===true});
  }
  const coverage = foundation.quantity?.coverage ?? quantityStart.coverage;
  const quantity = range(1,10).map(n => {
    const checkpoints = [coverage.objectToNumber.includes(n) || foundation.coverage.objectToNumber.includes(n),
      coverage.numberToObject.includes(n) || foundation.coverage.numberToObject.includes(n),
      coverage.wordToObject.includes(n), coverage.wordToNumber.includes(n)];
    return checkpoints.every(Boolean) ? 2 : checkpoints.some(Boolean) ? 1 : 0;
  });
  const numerals = numeralDigits.map(n=>{
    const digit = foundation.numerals?.digits[n];
    return digit?.mastered ? 2 : digit ? 1 : 0;
  });
  const milestones = [
    tally('quantity','量・音・数字のつながり（1〜10）',quantity,2),
    tally('numerals','数字だけで確認する段階（対象8数字）',numerals,2),
    tally('kana','ひらがな清音（音のみで確認）',kanaLetters.map(k=>foundation.kanaProgress?.letters[k]?.level ?? 0),7),
    ...Object.entries(coverage).map(([key, values])=>tally(key,{
      objectToNumber:'量から数字',numberToObject:'数字から量',wordToObject:'音から量',wordToNumber:'音から数字',
    }[key] ?? '',range(1,10).map(n=>values.includes(n) ? 2 : 0),2)),
  ];
  const context:ObservationSet['context'] = foundation===emptyFoundation ? {} : {
    Gq:[foundationStage(foundation,'numbers'),
      '量・音・数字がつながった数 '+milestones[0].retained+'/10',
      '数字だけで確認できた数 '+milestones[1].retained+'/8'],
  };
  const kotoba=slot==='ao'?readKotoba(core.kotobaV1):undefined;
  const language=[
    ['文を聞いて選ぶ',kotoba?.domains.listen,1],
    ['場面に合わせて答える',kotoba?.domains.dialogue,1],
    ['かなをつなげて読む',kotoba?.domains.reading,1],
  ] as const;
  const languageContext=language.flatMap(([label,progress,start])=>progress ?
    [label+' '+(progress.stage+start)+'段階目・直近'+progress.window.length+'問中 自力'+progress.window.filter(a=>a.independent).length+'問'] : []);
  if(languageContext.length)context['Gc/Ga']=languageContext;
  return {areas:domains.kaiser,evidence,context,milestones,foundationModes:foundation.policy};
}

function io(core:Record<string,unknown>, today:number): ObservationSet {
  const evidence:Evidence[] = [];
  const stats = record(core.stats);
  const dayRows = new Map<string,Record<string,unknown>>();
  const addDay = (day:unknown,value:unknown) => { if (validDay(day)) dayRows.set(day,record(value)); };
  for (const [day,d] of Object.entries(record(core.days))) addDay(day,d);
  for (const d of list(core.history)) addDay(record(d).day,d);
  addDay(record(core.today).day,core.today);
  const context:ObservationSet['context'] = {};
  const feedTrials = range(1,4).map(level=>nat(record(stats.feed)[level]));
  const feedCounts = range(1,4).map(level=>[...dayRows.values()].reduce((sum,d)=>sum+nat(record(d.ff)[level]),0));
  const loggedFeed = [...dayRows.values()].reduce((sum,d)=>sum+nat(record(d.rounds).feed),0);
  const feedComplete = loggedFeed>0 && loggedFeed===feedTrials.reduce((a,b)=>a+b,0) &&
    feedCounts.every((i,k)=>i<=feedTrials[k]);
  const experience = (Object.keys(ioTasks) as IoGame[]).map(kind => {
    const task = ioTasks[kind], state = record(record(core.zpd)[kind]);
    const history = list(state.hist).slice(-8).map(record);
    const rawLevel = state.level;
    const marker = /^1901-01-0([1-7])$/.exec(typeof history[0]?.day==='string' ? history[0].day : '');
    const decoded = marker ? Number(marker[1])-1 : -1;
    const tagged = marker && typeof history[0].firstTry==='boolean' && decoded>=task.min && decoded<task.months.length &&
      rawLevel===Math.min(decoded,task.cloudMax);
    const level = tagged ? decoded : typeof rawLevel==='number' && Number.isInteger(rawLevel) &&
      rawLevel>=task.min && rawLevel<task.months.length ? rawLevel : null;
    const rounds = nat(record(stats.kinds)[kind]) || [...dayRows.values()].reduce((n,d)=>n+nat(record(d.rounds)[kind]),0);
    if (level!==null) {
      const samples = history.flatMap(h => {
        if (!validDay(h.day) || typeof h.firstTry!=='boolean') return [];
        if (kind==='feed' && level<=3 && feedComplete && dayRows.has(h.day)) return [];
        const d = Date.parse(h.day)/dayMs;
        return Number.isFinite(d) && d<=today ? [{day:d,first:h.firstTry}] : [];
      });
      if (samples.length) {
        const time = samples.reduce((n,s)=>n+elapsedWeight(today-s.day,3),0)/samples.length;
        evidence.push({domain:task.domain,label:task.label,level:'L'+level,months:task.months[level],
          guess:guessAt(task,level),independent:samples.filter(s=>s.first).length,trials:samples.length,
          weight:0.5*time,days:new Set(samples.map(s=>s.day)).size});
      }
    }
    const current = rounds || evidence.some(e=>e.label===task.label) ? level : null;
    if (current!==null) (context[task.domain] ??= []).push(task.label+' 現在 L'+current);
    return {label:task.label,rounds,level:current};
  });
  const touched = new Set<string>();
  const liked = record(stats.words);
  for (const [id] of ioCatalog) if (nat(liked[id])) touched.add(id);
  const known = new Set<string>(ioCatalog.map(([id])=>id));
  for (const d of dayRows.values()) for (const id of list(d.words)) {
    if (typeof id==='string' && known.has(id)) touched.add(id);
  }
  const milestones = [{id:'words',label:'ことばタッチ（触れた語）',total:ioCatalog.length,retained:0,practicing:touched.size}];
  const feedDays = [...dayRows.entries()].filter(([day,d])=>nat(record(d.rounds).feed) && Date.parse(day)/dayMs<=today);
  const feed = range(1,4).flatMap(level=>{
    const n = feedTrials[level-1], i = feedCounts[level-1];
    const label = level===4 ? 'L4〜L6' : 'L'+level;
    // The retained daily logs provide an exact denominator only when they
    // cover all lifetime rounds. L4–L6 share one bucket on the wire.
    if (feedComplete && n && level<=3) {
      const time = feedDays.reduce((sum,[day])=>sum+elapsedWeight(today-Date.parse(day)/dayMs,3),0)/Math.max(1,feedDays.length);
      const daysWithSuccess = feedDays.filter(([,d])=>nat(record(d.ff)[level])>0).length;
      evidence.push({domain:'Gq',label:ioTasks.feed.label,level:label,months:ioTasks.feed.months[level],
        guess:guessAt(ioTasks.feed,level),independent:i,trials:n,weight:0.5*0.3*time,days:daysWithSuccess});
    }
    return n || i ? [label+' 累計 '+n+'回・直近記録で初回自力 '+i+'回'] : [];
  });
  (context.Gq ??= []).push(...feed);
  return {areas:domains.io,evidence,context,milestones,experience};
}

const kakeTracks = ['add','sub','div',...range(1,19).map(d=>'mul:'+d)];
const divisionKeys = range(1,10);
const standardKeys = range(1,9);
const continentKeys = range(11,19);
const advancedKeys = {
  d3:range(2,9).flatMap(b=>standardKeys.flatMap(q=>range(1,b-1).map(r=>(b*q+r)*100+b))),
  m3:continentKeys.flatMap(a=>continentKeys.map(b=>a*100+b)),
};
function kake(core:Record<string,unknown>, today:number): ObservationSet {
  const tracks = record(record(core.zpd).tracks);
  const times = record(core.personalTimes);
  const opsByDay = Object.entries(record(record(core.zpd).days)).filter(([day])=>validDay(day))
    .flatMap(([day,d])=>{
      const age = today-Date.parse(day)/dayMs;
      return Number.isFinite(age) && age>=0 ? [{age,ops:record(record(d).ops)}] : [];
    });
  const evidence:Evidence[] = [];
  const context:ObservationSet['context'] = {};
  const add = (e:Evidence) => {if (e.trials) evidence.push(e);};
  const bandCounts = new Map<string,{trials:number; independent:number}>();
  for (const key of kakeTracks) {
    const track = record(tracks[key]), levels = record(track.byLevel);
    const op = key.split(':')[0], dan = Number(key.split(':')[1]);
    const arithmetic = op==='add'||op==='sub';
    const recent = opsByDay.filter(d=>nat(record(d.ops[op]).answered));
    const time = elapsedWeight(recent.length ? Math.min(...recent.map(d=>d.age)) : 28,6);
    const cap = Math.max(3,Object.keys(record(track.byFact)).length)*2;
    for (const level of range(0,arithmetic ? 5 : 3)) {
      const c = record(levels[level]);
      const trials = nat(c.answered), independent = Math.min(trials,nat(c.independent));
      const inverse = !arithmetic && level===3, cue = !arithmetic && level<2;
      if (!trials) continue;
      if (!cue) bandCounts.set(key+':'+level,{trials,independent});
      const months = arithmetic ? arithmeticMonths[level] : inverse ? inverseMonths : op==='mul' ? multiplicationMonths(dan) : divisionMonths;
      const label = arithmetic ? (op==='add' ? 'たし算 ' : 'ひき算 ')+arithmeticLabels[level] :
        (op==='mul' ? dan+'の段' : 'わり算')+(inverse ? 'の逆算' : cue ? '（手がかりつき）' : '');
      const domain = inverse || op==='sub' && level===5 ? 'Gf-RQ' : arithmetic && level>=4 ? 'Gwm-num' : 'Gq';
      const item:Evidence = {domain,label,level:(arithmetic ? 'S' : 'Lv')+level,months,guess:0.33,trials,independent,
        weight:cue ? 0 : 0.5*0.3*time*Math.min(1,cap/trials),sampleCap:cap};
      add(item);
      // Unguided retrieval provides the trial denominator. The time moving
      // average is descriptive because it has no per-attempt sample size.
      if (!arithmetic && level===2) {
        const ms = nat(times[op==='div' ? 'div' : dan>10 ? 'continent' : 'kuku']);
        if (ms>=250 && ms<=60000) add({...item,domain:'Gr/Gs-N'});
      }
    }
  }
  function mathFacts(field:string, rows:number[]) {
    const byDan = record(core[field]);
    return rows.flatMap(dan=>standardKeys.map(b=>nat(record(record(byDan[dan])[b]).level)).map(l=>l<=2 ? l : 0));
  }
  const milestones = [
    tally('kuku','九九（1〜9の段）',mathFacts('masteryByDan',standardKeys),2),
    tally('continent','大陸（11〜19の段）',mathFacts('masteryByDan',continentKeys),2),
    tally('division','わり算（除数1〜10）',mathFacts('divMasteryByDan',divisionKeys),2),
  ];
  // Mastery correct includes hinted first answers. Keep it out of T2's I/N.
  for (const topic of ['d3','m3'] as const) {
    const cells = record(record(core.advanced)[topic]);
    const stage = tally(topic,topic==='d3' ? '余りのあるわり算' : '19×19までのおみやげ算',
      advancedKeys[topic].map(k=>nat(record(cells[k]).level)).map(l=>l<=2 ? l : 0),2);
    milestones.push(stage);
    if (stage.retained+stage.practicing) {
      const domain = topic==='d3' ? 'Gf-RQ' : 'Gwm-num';
      (context[domain] ??= []).push(stage.label+' 定着 '+stage.retained+'/'+stage.total+'（別セッションで確認）');
    }
  }
  const review = record(core.reviewCare);
  const setbacks = standardKeys.reduce((n,d)=>n+new Set(list(record(review.setbacks)[d]).filter(v=>typeof v==='number' && standardKeys.includes(v))).size,0);
  const timeFacts = ([['kuku','九九'],['continent','大陸'],['div','わり算']] as const).flatMap(([key,label])=>{
    const ms = nat(times[key]);
    return ms>=250 && ms<=60000 ? [label+' 初回自力の時間目安 '+(ms/1000).toFixed(1)+'秒（移動平均）'] : [];
  });
  context['Gr/Gs-N'] = [...timeFacts,'復習の記録 '+nat(review.completed)+'回・九九で見直し中 '+setbacks+'事実'];
  const stable = (key:string) => {
    const c = bandCounts.get(key);
    return c && c.trials>=8 && c.independent/c.trials>=0.8 ? 2 : c?.trials ? 1 : 0;
  };
  const stages = (levels:number[]) => levels.flatMap(l=>['add:'+l,'sub:'+l].map(k=>stable(k)));
  const map = (id:string,label:string,values:number[])=>tally(id,label,values,2);
  const progress = (m:Milestone) => m.retained===m.total ? 2 : m.retained+m.practicing ? 1 : 0;
  // 10の段は九九81事実の集計と別。学年配当は各単元の目安。
  const grades = [
    map('grade1a','小1前期　10の補数と基本加減',stages([0])),
    map('grade1b','小1後半　繰り上がり・繰り下がり',stages([1])),
    map('grade2a','小2前期　2桁の加減・九九の入口',[...stages([2,3]),...earlyMultiplication.map(d=>stable('mul:'+d+':2'))]),
    map('grade2b','小2後半　九九と繰り上がりのある2桁',[...stages([4]),progress(milestones[0])]),
    map('grade3a','小3前期　わり算と逆算',[progress(milestones[2]),stable('div:3'),Math.max(...standardKeys.map(d=>stable('mul:'+d+':3')))]),
    map('grade3b','小3中期　余りのあるわり算',[progress(milestones[3])]),
    map('grade3c','小3後半・発展　100をまたぐ暗算・大陸・おみやげ算',[...stages([5]),progress(milestones[1]),progress(milestones[4])]),
  ];
  return {areas:domains.kake,evidence,context,milestones,grades};
}

export function readObservations(slot:CogSlot, raw:unknown, now:number): ObservationSet {
  const core = record(raw);
  const today = Math.floor((now+9*3600000)/dayMs);
  if (slot==='io') return io(core,today);
  if (slot==='kake') return kake(core,today);
  return kaiser(core,slot,today);
}
