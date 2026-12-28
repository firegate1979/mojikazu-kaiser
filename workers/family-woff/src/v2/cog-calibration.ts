import type {CogApp,CogRt} from '../../../../src/cog/protocol';
import {kakeErrorNotes,kakeResponseTimes} from './cog-kake';
import {ioErrorNotes} from './cog-io';
import {jstDay,probeDefinition,probeWindowMs,telemetryAnchor,type Phase2Evidence} from './cog-report';
import type {CogSlot,Evidence,ObservationSet} from './cog-estimator';

const patterns:Record<string,readonly [string,string]> = {
  ...kakeErrorNotes,
  ...ioErrorNotes,
  storyReversed:['お話の順序の入れ替わり','「さいしょ」「つぎ」の絵を並べてみましょう。'],
  conservationLengthBias:['間隔が広い方を多いと選ぶ場面','一対ずつ結んでから、間を広げても個数が同じか見てみましょう。'],
  mirrorConfusion:['回転と鏡うつしで迷う場面','同じ向きに回した形と、鏡に映した形を並べてみましょう。'],
  egocentricViewErr:['正面と横・上の見え方で迷う場面','同じ積み木を横と上から、順にのぞいてみましょう。'],
  kanaClusterSlip:['似たひらがなで迷う場面','似た二文字を並べ、曲がる向きや点を一緒に探しましょう。'],
  kotobaRoleReversal:['動作をする役と受ける役が入れ替わる場面','ぬいぐるみ遊びで「どっちが押した？」と聞き、交代してみましょう。'],
  carryOmitted:['繰り上がりを途中で見落とす場面','十のまとまりを一つ足して、声に出してみましょう。'],
  inverseOperation:['演算の向きで迷う場面','同じ三つの数を使い、かけ算とわり算を一つずつ作ってみましょう。'],
  remainderConfusion:['商と余りで迷う場面','分け終えた組と残った数を、別々に指さしてみましょう。'],
  quantityOverfill:['必要な数より多く取る場面','皿の空いた場所へ、一つずつ置いてみましょう。'],
  swapOriginalLocation:['入れ替えの前の場所を選ぶ場面','コップが動くときに、指でそっと追ってみましょう。'],
  singleAttribute:['色か形のどちらかで迷う場面','まず色、次に形を一緒に見てみましょう。'],
  positionOrder:['位置や順序の入れ替わり','「こっちが先」と指さしながら、一つずつ並べましょう。'],
};

export function calibrate(slot:CogSlot,obs:ObservationSet,reports:Phase2Evidence|undefined,now:number) {
  const app:CogApp=slot==='ao'||slot==='riku'?'kaiser':slot;
  const probes:Evidence[]=[], telemetry:Evidence[]=[], planning:number[]=[];
  const seen=new Set<string>(), errors=new Map<string,{n:number;opp:number;hasOpp:boolean}>();
  const replaced=new Set<string>();
  const responseTimes=new Map<string,CogRt>();
  const countByKey=new Map<string,{n:number;ind:number;scaffold:number;novelN:number;novelInd:number}>();
  let planN=0,planLogSum=0;
  const today=Date.parse(jstDay(now));
  for (const probe of reports?.probes ?? []) {
    for (const item of probe.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const age=today-Date.parse(probe.day);
      if (age<0||age>probeWindowMs) continue;
      const anchor=probeDefinition(app,probe.form,item.id);
      if (!anchor) continue;
      probes.push({domain:item.domain, label:anchor.label,level:'フォーム '+probe.form,
        months:item.anchorMonths,guess:item.guess,independent:item.ind,trials:1,weight:1});
      if (probe.motorMs!==null&&item.firstMs!==undefined) planning.push(Math.max(0,item.firstMs-probe.motorMs));
    }
  }
  for (const t of reports?.telemetry ?? []) {
    for (const [key,c] of Object.entries(t.cells??{})) {
      const row=countByKey.get(key)??{n:0,ind:0,scaffold:0,novelN:0,novelInd:0};
      row.n+=c.n;row.ind+=c.ind;row.scaffold+=c.scaffold??0;row.novelN+=c.novelN??0;row.novelInd+=c.novelInd??0;
      countByKey.set(key,row);
    }
    for (const [key,c] of Object.entries(t.errors??{})) {
      if (!Object.hasOwn(patterns,key)) continue;
      const row=errors.get(key)??{n:0,opp:0,hasOpp:true};
      row.n+=c.n;row.opp+=c.opp??0;row.hasOpp&&=c.opp!==undefined;
      errors.set(key,row);
    }
    for (const [key,r] of Object.entries(t.rt??{})) {
      planN+=r.planN??0;planLogSum+=r.planLogSum??0;
      if(app==='kake'){
        const group=responseTimes.get(key)??{n:0,logSum:0,logSqSum:0};
        group.n+=r.n;group.logSum+=r.logSum;group.logSqSum+=r.logSqSum;
        responseTimes.set(key,group);
      }
    }
  }
  const matchKey=(e:Pick<Evidence,'label'|'level'>)=>e.label+'|'+e.level;
  for (const [key,c] of countByKey) {
    const anchor=telemetryAnchor(app,key);
    if (!anchor) continue;
    replaced.add(matchKey(anchor));
    telemetry.push({...anchor,independent:c.ind,trials:c.n,supported:c.scaffold,exactLevel:app==='io'||undefined,
      weight:0.15+0.20*c.novelN/c.n,sampleCap:Math.max(12,c.novelN)});
  }
  const regular=obs.evidence.filter(e=>!replaced.has(matchKey(e)));
  const phase2=probes.length>0||telemetry.length>0;
  const areas=[...new Set([...obs.areas,...probes.map(e=>e.domain),...telemetry.map(e=>e.domain)])];
  const combined={...obs,areas,evidence:[...regular,...telemetry,...probes]};
  const notes=[...errors].flatMap(([key,c])=>c.n>=2?[{label:patterns[key][0],tip:patterns[key][1],
    count:c.n,opportunities:c.hasOpp?c.opp:null}]:[]).sort((a,b)=>b.count-a.count);
  const median=planning.sort((a,b)=>a-b)[Math.floor(planning.length/2)];
  const style=planning.length<3?null:median>=1200 ?
    '今回の初見課題では、触る前にじっくり見てから動き出す場面がありました。' :
    '今回の初見課題では、見たあとテンポよく触り始める場面がありました。';
  const playPlanningMs=planN>=3?Math.round(Math.exp(planLogSum/planN)):null;
  const precisionAreas=new Set(telemetry.map(e=>e.domain));
  const kakeTiming=app==='kake'?kakeResponseTimes(responseTimes):undefined;
  return {combined,probes,notes,style,playPlanningMs,phase2,precisionAreas,kakeTiming};
}
