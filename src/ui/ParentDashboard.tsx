import {PilotMark} from './PilotSwitch';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pilotIds, pilotInfo, type PilotId } from '../game/pilotProfiles';
import type { ProgressTheme } from '../game/progressSettings';
import { dayKey, type Save } from '../game/save';
import { todayPlayMinutes } from '../game/playClock';
import {
  selectParentDashboard, type DashboardCell, type DashboardLane, type DashboardPeriod,
  type DashboardSkill, type ParentDashboard as Snapshot,
} from '../learning/parentDashboardV101';
import type { ParentPilotControls } from './Parent';
import { DomainRadar, Growth, JourneySummary, laneLabel, Milestones, Rhythm } from './ParentCharts';
import { ActiveFocus, Findings, ThemeDetail, ThemeHeatmap } from './ParentLearning';
import { FamilySyncCard } from './FamilySyncCard';
import { CloudBadge, CloudPanel } from '../cloud/ui';
import { kaiserCloud } from '../cloud/kaiserCloud';
import './ParentDashboard.css';

const tabs={overview:'見守り',learn:'学び',records:'きろく',settings:'設定'} as const;
type Tab=keyof typeof tabs;
export type SettingsTarget={theme:ProgressTheme; scope:string; journey?:never}|{theme?:never; journey:true};
type Props={
  save:Save; pilot:ParentPilotControls; peek:(id:PilotId)=>Save;
  commonSettings?:ReactNode;
  settings:(target?:SettingsTarget)=>ReactNode;
  foundation?:ReactNode;
};

function PilotName({id,save}:{id:PilotId;save:Save}) {
  return <>{pilotInfo[id].alias}{save.parentPilotLabel && <span>（{save.parentPilotLabel}）</span>}</>;
}

function Summary({save,data,more,action}:{save:Save;data:Snapshot;more:string;action:()=>void}) {
  const id=data.owner;
  return <article className="pd-summary" data-pd-owner={id} data-parent-summary={id}>
    <div className="pd-row">
      <h2><PilotName id={id} save={save}/></h2>
      <div className="pd-today">きょうの出動 {save.day===dayKey()?save.todayRuns:0}回
        <small>この端末で 約{todayPlayMinutes(id)}分</small>
      </div>
      <div className="pd-pilot-art"><PilotMark id={id}/></div>
    </div>
    <div>
      <h3>最近できたこと</h3>
      <p>{data.status==='unavailable'?'この端末で学びの記録を読み込めませんでした。':!data.totals.n?'出動やミッションで遊ぶと、ここに記録がたまります。':data.recent}</p>
    </div>
    <div>
      <h3>おうちで次に試すこと{!data.totals.n&&<small>（はじめの遊び例）</small>}</h3>
      <p className="pd-play-tip">{data.tip.split(/(?<=[、。])/u).map((part,i)=><span key={i}>{part}</span>)}</p>
    </div>
    <button type="button" className="pd-button pd-primary" onClick={action}
      aria-label={pilotInfo[id].alias+'の'+more}>{more}<span aria-hidden="true"> →</span></button>
  </article>;
}

function Coverage({data}:{data:Snapshot}) {
  const {status,startedDay}=data;
  if(status==='unavailable') return <p className="pd-focus" role="alert">日付つきの記録を読み込めません。以前の記録や遊びの設定は「設定」から確認できます。</p>;
  if(status==='partial') return <p className="pd-focus">一部の詳しい記録が残っていません。領域別の集計には、内訳が確認できる問題を含めています。</p>;
  if(!startedDay) return <p className="pd-note">日付つきの記録はこれからです。以前の記録は「設定」から確認できます。</p>;
  return <p className="pd-note">記録開始：{startedDay}。端末の時計に基づくため、時刻の変更やデータの削除で空白ができることがあります。</p>;
}

function Individual({save,pilot,period,tab,go}:Pick<Props,'save'|'pilot'> & {
  tab:Exclude<Tab,'settings'>; period:DashboardPeriod; go:(tab:Tab,target?:SettingsTarget)=>void;
}) {
  const [lane,setLane]=useState<DashboardLane>('auto');
  const [selected,setSelected]=useState<{kind:DashboardSkill['kind'];level:DashboardCell['level']}>();
  const [confirmed,setConfirmed]=useState(false);
  const owner=pilot.active, today=dayKey();
  const data=useMemo(()=>selectParentDashboard(save,owner,period,lane,today),[save,owner,period,lane,today]);
  const inspect=(skill:DashboardSkill,cell?:DashboardCell)=>setSelected({
    kind:skill.kind,level:cell?.level ?? skill.representative?.level ?? skill.offered ?? 1,
  });
  const skill=selected && data.skills.find(s=>s.kind===selected.kind);
  const cell=skill?.cells.find(c=>c.level===selected?.level);
  const complete=useRef<HTMLDivElement>(null);
  const close=()=>setSelected(undefined);
  const journey=()=>go('settings',{journey:true});
  useLayoutEffect(()=>{
    if(confirmed && !selected) {
      complete.current?.focus();
      complete.current?.scrollIntoView?.({block:'center'});
      setConfirmed(false);
    }
  },[confirmed,selected]);
  return <>
    {tab!=='overview' && <div className="pd-row pd-filter">
      <h2><PilotName id={owner} save={save}/></h2>
      <div className="pd-choices" role="group" aria-label="出題方法">
        {(['auto','fixed','focus'] as const).map(item=>
          <button key={item} type="button" data-parent-lane={item} aria-pressed={item===lane}
            onClick={()=>setLane(item)}>{laneLabel[item]}</button>)}
      </div>
    </div>}
    <div tabIndex={-1} ref={complete} className="pd-confirmed" aria-live="polite">
      {!selected && <ActiveFocus {...{save,pilot,data}}/>}
    </div>
    {tab==='overview' && <>
      <div className="pd-pair pd-overview">
        <div className="pd-stack">
          <Summary save={save} data={data} more="このテーマを見る" action={()=>inspect(data.focus)}/>
          <JourneySummary data={data} settings={journey}/>
        </div>
        <div className="pd-stack">
          <Growth data={data}/>
          <button type="button" className="pd-button" onClick={()=>go('records')}>日ごとの変化と冒険の記録へ →</button>
        </div>
      </div>
      <Findings data={data} inspect={inspect}/>
      <button type="button" className="pd-button" onClick={()=>go('learn')}>8領域とテーマ別の記録へ →</button>
    </>}
    {tab==='learn' && <>
      <DomainRadar domains={data.domains}/>
      <Findings data={data} inspect={inspect}/>
      <ThemeHeatmap data={data} inspect={inspect}/>
    </>}
    {tab==='records' && <div className="pd-pair">
      <div className="pd-stack"><Growth data={data}/><Rhythm data={data}/></div>
      <div className="pd-stack"><Milestones entries={data.milestones}/><JourneySummary data={data} settings={journey}/></div>
    </div>}
    <Coverage data={data}/>
    {selected && skill && cell && <ThemeDetail {...{skill,cell,data,save,pilot,close}}
      reserved={()=>{setConfirmed(true);close();}}
      settings={()=>go('settings',{
        theme:skill.theme,scope:data.skills.filter(s=>s.theme===skill.theme).map(s=>s.label).join('、'),
      })}/>}
  </>;
}

export function ParentDashboard({save,pilot,peek,settings,foundation,commonSettings}:Props) {
  const [both,setBoth]=useState(true);
  const [chooseFor,setChooseFor]=useState<'learn'|'records'>();
  const [period,setPeriod]=useState<DashboardPeriod>(14);
  const [tab,setTab]=useState<Tab>('overview');
  const [target,setTarget]=useState<SettingsTarget>();
  const owner=both?'both':pilot.active;
  const title=useRef<HTMLHeadingElement>(null);
  const section=useRef<HTMLElement>(null);

  function select(id:PilotId|'both') {
    setTarget(undefined);
    setBoth(id==='both');
    if(id==='both') setTab('overview');
    else {
      if(chooseFor) setTab(chooseFor);
      if(id!==pilot.active) pilot.onSelect(id);
    }
    setChooseFor(undefined);
  }
  function go(next:Tab,jump?:SettingsTarget) {
    if(both&&(next==='learn'||next==='records')) {setChooseFor(next);return;}
    setChooseFor(undefined);
    setTab(next);
    setTarget(jump);
  }
  useLayoutEffect(()=>{title.current?.focus();},[]);
  useLayoutEffect(()=>{
    const root=section.current;
    const anchor=target?.theme ? root?.querySelector<HTMLElement>('[data-parent-target] select') :
      target?.journey ? root?.querySelector<HTMLElement>('[data-parent-journey] h2') : null;
    if(anchor) {
      if(target?.journey) anchor.tabIndex=-1;
      anchor.focus({preventScroll:true});
      anchor.scrollIntoView?.({block:'center'});
    } else {
      const main=root?.closest('main');
      if(main) main.scrollTop=0;
      if(!root?.contains(document.activeElement)) title.current?.focus({preventScroll:true});
    }
  },[owner,tab,target]);
  return <section ref={section} className="parent pd-stack pd-root" data-screen="settings" data-parent-pilot={owner}
    data-pd-owner={owner} data-parent-view={tab}>
    <div className="pd-head">
      <h1 ref={title} tabIndex={-1}>おうちのひと</h1>
      <div className="pd-choices pd-pilots" role="group" aria-label="見る記録" data-pilot-switch="parent">
        {(['both',...pilotIds] as const).map(id=>
          <button type="button" key={id} data-pilot-choice={id} aria-pressed={owner===id}
            onClick={()=>select(id)}>{id==='both'?'ふたり':pilotInfo[id].alias}</button>)}
      </div>
      {tab!=='settings' && <div className="pd-choices pd-period" role="group" aria-label="集計期間">
        {([7,14] as const).map(value=><button type="button" key={value} data-parent-period={value}
          aria-pressed={value===period} onClick={()=>setPeriod(value)}>{value}日</button>)}
      </div>}
    </div>
    <nav className="pd-tabs" aria-label="おうちのひとのメニュー">
      {(Object.keys(tabs) as Tab[]).map(key=>
        <button type="button" key={key} data-parent-tab={key} aria-current={key===tab?'page':undefined}
          onClick={()=>go(key)}>{both&&key==='settings'?'共通設定':tabs[key]}</button>)}
    </nav>
    {chooseFor&&<p className="pd-focus" role="status">上の「あお」か「りく」を選ぶと、{tabs[chooseFor]}を詳しく見られます。</p>}
    {!both&&tab!=='records'&&foundation}
    {both && tab==='settings' ? <div className="pd-stack pd-settings">
      <h2>共通設定</h2>
      {commonSettings && <div className="panel settings">{commonSettings}</div>}
      <CloudPanel cloud={kaiserCloud} names={{ao:'あお',riku:'りく'}}/>
    </div> : both ? <>
      <CloudBadge cloud={kaiserCloud} className="pd-cloud-status"/>
      <p className="pd-note">あお・りくを選ぶと個別設定を開けます。交代は1人15分が目安です。</p>
      <div className="pd-pair" data-parent-together="">
        {pilotIds.map(id=>{
          const snapshot=id===pilot.active?save:peek(id);
          const data=selectParentDashboard(snapshot,id,period);
          return <Summary key={id} save={snapshot} data={data} more="詳しく見る" action={()=>select(id)}/>;
        })}
      </div>
    </> : tab==='settings' ?
      <div className="pd-stack pd-settings">
        <h2><PilotName id={pilot.active} save={save}/>の設定</h2>
        <CloudPanel cloud={kaiserCloud} names={{ao:'あお',riku:'りく'}}/>
        <FamilySyncCard key={pilot.active} slot={pilot.active}/>
        {settings(target)}
      </div> :
      <Individual key={owner+tab} {...{pilot,save,period,tab,go}}/>}
  </section>;
}
