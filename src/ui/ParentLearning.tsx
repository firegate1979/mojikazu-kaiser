import { useId, useLayoutEffect, useRef, useState } from 'react';
import { canFocus, readFocus } from '../game/parentFocusV101';
import { pilotInfo } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import type {
  DashboardCell, DashboardDomain, DashboardFinding, DashboardSkill, ParentDashboard,
} from '../learning/parentDashboardV101';
import type { ParentPilotControls } from './Parent';
import { laneLabel, Results, shortDay } from './ParentCharts';

type Inspect=(skill:DashboardSkill,cell?:DashboardCell)=>void;
type Status=DashboardCell['status'];
const names:Record<Status,string>={
  unseen:'未出題・記録なし', few:'観察中', supported:'一緒にできた',
  transfer:'別題で自力', stable:'自力が安定', na:'対象外・提示前',
};

function Mark({status}:{status:Status}) {
  const paths:Record<Status,string>={
    unseen:'M11 12h2', few:'M5 13l8-8M6 18L18 6m-7 13l8-8', na:'M8 12h8',
    stable:'M12 2l3 6.4 7 .9-5.2 5 1.3 7L12 18l-6.1 3.3 1.3-7L2 9.3l7-.9Z',
    transfer:'M12 21v-6C5 15 3 11 3 7q9 0 9 8v-4q0-8 9-8 0 8-9 8',
    supported:'M8 11V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 10-9 10-13 5l-4-6q-1-4 2-3l3 3Z',
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor"
    strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={paths[status]}/></svg>;
}

function StableNote() {
  return <p className="pd-note">「自力が安定」は、同じ出題方法・種類・提示Lv・出し方で直近5問中4問以上でガイドなしの初回自力を確認でき、その中に3つ以上の題材、2日以上、2回以上の学習機会があるとき。アプリ内の目安です。</p>;
}

function Finding({finding,inspect}:{finding:DashboardFinding;inspect:Inspect}) {
  const {skill,cell,counts:c,days}=finding;
  return <article className="pd-finding">
    <h3>{skill.label} <span className="pd-tag">Lv{cell.level}</span></h3>
    <p className="pd-note">{days}日間の直近{c.n}問 · 自力初回 {c.i}/{c.n}、別題で自力 {c.t}、手がかりと {c.s}</p>
    <p>{skill.tip}</p>
    <button type="button" className="pd-button" aria-haspopup="dialog"
      onClick={()=>inspect(skill,cell)}>このテーマの記録を見る</button>
  </article>;
}

export function Findings({data,inspect}:{data:ParentDashboard;inspect:Inspect}) {
  if(data.lane!=='auto') return null;
  return <div className="pd-pair">
    {(['strengths','support'] as const).map(group=><section className="pd-panel" key={group} data-parent-findings={group}>
      <h2>{group==='strengths'?'とくいなこと':'次に一緒に試すこと'}</h2>
      {data[group].map(finding=><Finding key={finding.skill.kind} {...{finding,inspect}}/>)}
      {!data[group].length && <p className="pd-note">これから観察します。手がかりを使った経験も、別の問題を解く力につながります。</p>}
      <details>
        <summary>この欄に出る条件</summary>
        {group==='strengths' ? <StableNote/> :
          <p className="pd-note">自動の同じ出題条件で、2日以上の直近5問のうち、手がかりと一緒にできた、または別題で自力でできたことが3問以上あるテーマから選びます。</p>}
        <p className="pd-note">条件に合うものを最大3つまで紹介します。</p>
      </details>
    </section>)}
  </div>;
}

function DomainRows({domain,inspect}:{domain:DashboardDomain;inspect:Inspect}) {
  return <details data-parent-domain={domain.id} className="pd-domain">
    <summary>{domain.label}<small>{domain.skills.length}種類</small></summary>
    <div className="pd-heat-row pd-levels" aria-hidden="true">
      <span>提示されたLv</span>{[1,2,3,4].map(level=><span key={level}>Lv{level}</span>)}
    </div>
    {domain.skills.map(skill=>
      <div className="pd-heat-row" key={skill.kind} data-parent-skill={skill.kind}>
        <strong>{skill.label}</strong>
        {skill.cells.map(cell=>{
          const {level,status,counts:c,previousStable}=cell;
          const detail=c.n?'、自力初回 '+c.i+'/'+c.n+'、別題 '+c.t+'、手がかりと '+c.s:'';
          const label=skill.label+' Lv'+level+'、'+names[status]+detail+(previousStable?'、以前にできた':'');
          return <button type="button" key={level} className="pd-cell" data-level={level} data-status={status}
            data-parent-cell={skill.kind} aria-haspopup="dialog" onClick={()=>inspect(skill,cell)}
            aria-label={label} title={label}>
            <Mark status={status}/>
            {previousStable && <small aria-hidden="true">前</small>}
          </button>;
        })}
      </div>
    )}
  </details>;
}

export function ThemeHeatmap({data,inspect}:{data:ParentDashboard;inspect:Inspect}) {
  const list=useRef<HTMLDivElement>(null);
  const [all,setAll]=useState(false);
  const groups=()=>Array.from(list.current?.querySelectorAll<HTMLDetailsElement>('details')??[]);
  return <section className="pd-panel" data-parent-heatmap="">
    <div className="pd-row"><h2>テーマとレベル</h2>
      <button type="button" className="pd-button" data-parent-expand="" onClick={()=>{
        for (const item of groups()) item.open=!all;
        setAll(!all);
      }}>{all?'すべて閉じる':'すべて開く'}</button>
    </div>
    <p className="pd-note">マスを選ぶと、出題の内訳やおうちでの遊び方を確認できます。設定したレベルではなく実際に出た問題を表示します。</p>
    <div className="pd-key">{(Object.keys(names) as Status[]).map(status=>
      <span key={status}><i data-status={status}><Mark status={status}/></i>{names[status]}</span>)}</div>
    <p className="pd-note">「前」は以前に自力が安定した記録です。Lv4は実際に出題されてから記録する種類もあります。</p>
    <div ref={list} onToggle={()=>setAll(groups().every(g=>g.open))}>
      {data.domains.map(domain=><DomainRows key={domain.id} {...{domain,inspect}}/>)}
    </div>
    <details>
      <summary>観察の基準</summary>
      <StableNote/>
      <p className="pd-note">同じLvに複数の出し方がある場合は、対象の問題数が最も多いものを表示します。同数なら最近のものを使います。下のLvが空白でも、飛ばしたところを補ってはいません。</p>
    </details>
  </section>;
}

function History({skill}:{skill:DashboardSkill}) {
  const changes=skill.history.filter(m=>m.kind==='recommended' && m.from!=null && m.to!=null);
  const guides=skill.history.filter(m=>m.kind==='guide');
  if(!changes.length && !guides.length) return null;
  // Only draw steps at observed transitions, never a retrospective baseline.
  const x=(i:number)=>(i+.5)*260/changes.length+34;
  const y=(level:number)=>106-24*level;
  return <div className="pd-sub">
    {changes.length>0 && <>
      <h3>自動の推奨Lvが変わった日</h3>
      <svg viewBox="0 0 320 105" role="img" aria-label="実際に記録した順の推奨Lv。日付と変化は下の一覧。">
        {[1,2,3,4].map(level=><g key={level}>
          <text x="2" y={y(level)+5}>Lv{level}</text><path d={'M34 '+y(level)+'h260'} stroke="#415478"/>
        </g>)}
        {changes.map(({from,to},i)=><g key={i}>
          <path d={'M'+x(i)+' '+y(from!)+'V'+y(to!)+(changes[i+1]?.from===to?'H'+x(i+1):'')}
            fill="none" stroke="var(--pd-accent)" strokeWidth="2"/>
          <circle cx={x(i)} cy={y(to!)} r="3" fill="var(--pd-accent)"/>
        </g>)}
      </svg>
      {changes.map((m,i)=><p key={i}>{shortDay(m.day)}　Lv{m.from} → Lv{m.to}</p>)}
    </>}
    {guides.length>0 && <><h3>ガイドが変わった日</h3>
      {guides.map((m,i)=><p key={i}>{shortDay(m.day)}　ガイド {m.from} → {m.to}</p>)}
    </>}
  </div>;
}

type ActionProps={save:Save; pilot:ParentPilotControls; data:ParentDashboard};
export function ActiveFocus({save,pilot,data}:ActionProps) {
  const [failed,setFailed]=useState(false);
  const f=readFocus(save,data.owner);
  if(!f) return null;
  return <div className="pd-focus" data-parent-reserved={f.kind}>
    <p><b>{pilotInfo[data.owner].alias}の重点練習</b> · {data.skills.find(s=>s.kind===f.kind)?.label} Lv{f.level}</p>
    {f.attempt ? <p>重点練習中です。終わったら次の予約ができます。</p> :
      <><p className="pd-note">次にこの専用練習で新しく始める1問だけに使います。</p>
        <button type="button" className="pd-button" data-parent-reserve-cancel=""
          onClick={()=>setFailed(!pilot.onCancelFocus?.(data.owner))}>予約を取り消す</button>
        {failed && <p role="alert">取り消せませんでした。保存状態を確認してください。</p>}
      </>}
  </div>;
}

function Reserve({skill,cell,save,pilot,data,reserved}:ActionProps & {skill:DashboardSkill;cell:DashboardCell;reserved:()=>void}) {
  const {owner}=data;
  const [review,setReview]=useState(false);
  const [notice,setNotice]=useState('');
  const existing=readFocus(save,owner);
  const duplicate=existing?.kind===skill.kind && existing.level===cell.level;
  const busy=useRef(false);
  const confirm=()=>{
    if (busy.current || pilot.active!==owner || existing?.attempt || duplicate) return;
    busy.current=true;
    const stored=pilot.onFocus?.(owner,skill.kind,cell.level);
    setReview(false);
    if(stored) reserved();
    else {
      setNotice('予約できませんでした。保存状態を確認してください。');
      busy.current=false;
    }
  };
  return <>
    <ActiveFocus {...{save,pilot,data}}/>
    {!existing?.attempt && !duplicate && !review &&
      <button className="pd-button pd-primary" type="button" data-parent-reserve={skill.kind}
        onClick={()=>{setNotice('');setReview(true);}}>このテーマを練習する</button>}
    {review && <div className="pd-focus" data-parent-reserve-for={owner} role="group" aria-label="予約の確認">
      <strong>{pilotInfo[owner].alias} ・ {skill.label} ・ 重点練習 Lv{cell.level}</strong>
      <p>次にこの専用練習を開いたとき、新しい1問だけを指定します。途中の問題、すごろく、自動の推奨Lvは変えません。</p>
      {existing && <p>いまの予約と入れ替えます。</p>}
      <div className="pd-row">
        <button type="button" className="pd-button" onClick={()=>setReview(false)}>戻る</button>
        <button type="button" className="pd-button pd-primary" data-parent-reserve-confirm=""
          onClick={confirm}>次の1問を予約</button>
      </div>
    </div>}
    {notice && !review && <p role="alert">{notice}</p>}
  </>;
}

export function ThemeDetail({skill,cell,data,save,pilot,close,settings,reserved}:ActionProps & {
  skill:DashboardSkill;cell:DashboardCell;close:()=>void;settings:()=>void;reserved:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const title=useId();
  useLayoutEffect(()=>{
    const el=dialog.current!;
    const previous=document.activeElement;
    if(el.showModal) el.showModal();
    else el.setAttribute('open','');
    el.querySelector('h2')?.focus();
    return ()=>{
      if(el.open) el.close?.();
      if(previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  },[]);
  const c=cell.counts;
  const matching=data.skills.filter(s=>s.theme===skill.theme);
  const scope=matching.map(s=>s.label).join('、');
  return <dialog ref={dialog} className="pd-dialog" data-parent-detail={skill.kind} data-level={cell.level}
    aria-labelledby={title} onCancel={close}>
    <div className="pd-row pd-dialog-title">
      <h2 id={title} tabIndex={-1}>{skill.label} · Lv{cell.level}</h2>
      <button type="button" className="pd-button" data-parent-close-detail="" onClick={close}>閉じる</button>
    </div>
    <div className="pd-stack">
      <p className="pd-note">{pilotInfo[data.owner].alias} ・ {data.period}日間 ・ {laneLabel[data.lane]}{cell.mode && ' ・ '+cell.mode}</p>
      <div className="pd-row">
        <h3>{names[cell.status]}</h3>
        {cell.previousStable && <span className="pd-tag">以前にできた · 今は観察中</span>}
      </div>
      {c.n || c.p || c.u ? <Results counts={c}/> :
        <p>この出題条件の記録はまだありません。</p>}
      {cell.evidence.n>0 && <div className="pd-sub">
        <h3>直近の記録</h3>
        <p className="pd-note">{cell.days}日間 · 自力初回 {cell.evidence.i}/{cell.evidence.n}、別題で自力 {cell.evidence.t}、手がかりと {cell.evidence.s}</p>
        {cell.examples.map(({day,label,reasons,guide},i)=><div key={i}>
          <p>{shortDay(day)}　{label}</p>
          <p className="pd-note">提示時のガイド：{guide??'不明'}{reasons.length>0 && '　手がかり・経過：'+reasons.join('、')}</p>
        </div>)}
        {!cell.comparable && <p className="pd-note">同じ条件の記録がそろうまで、観察を続けます。</p>}
        <details><summary>「自力が安定」の条件</summary><StableNote/></details>
      </div>}
      <div className="pd-sub">
        <h3>おうちで一緒に</h3>
        <p>{skill.tip}</p>
      </div>
      <div>
        <h3>このテーマの出題</h3>
        <p>これまでの最高提示：{skill.highest?'Lv'+skill.highest:'未記録'}</p>
        <p>自動の推奨：{skill.recommended?'Lv'+skill.recommended:'これから'}{skill.guide!==null && ' ・ ガイド '+skill.guide}</p>
        {skill.offered && <p>自動での次の提案：Lv{skill.offered}</p>}
        <p>保護者の設定：{skill.fixed?'固定 Lv'+skill.fixed:'自動'}</p>
        {!!skill.counts.unknown && <p className="pd-note">提示Lv不明の{skill.counts.unknown}問は、マスに含めていません。</p>}
      </div>
      <History skill={skill}/>
      {canFocus(skill.kind) && pilot.onFocus ? <Reserve {...{skill,cell,data,save,pilot,reserved}}/> : <>
        <p className="pd-note">設定を変えると「{scope}」に適用されます。1問だけの予約ではありません。</p>
        <button type="button" className="pd-button" data-parent-open-theme={skill.theme}
          onClick={settings}>このテーマの設定を開く</button>
      </>}
    </div>
  </dialog>;
}
