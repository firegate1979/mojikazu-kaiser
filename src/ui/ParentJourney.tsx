import { useId, useLayoutEffect, useRef, useState } from 'react';
import { journeyMap, nextWorld, setJourneyOverride, type JourneyOverride } from '../game/journeyV1';
import { pilotInfo, type PilotId } from '../game/pilotProfiles';
import { battleStats } from '../game/progressionV91';
import { equippedStars, type Save } from '../game/save';
import { BOARD_V3_GOAL, newEventBoard, type ExpeditionBoard } from '../game/sugoroku';
import { isWorld, worldFor, worldOrder, worlds, type WorldId } from '../game/worlds';
import type { Battle } from '../three/Encounter';
import { railSceneFor } from '../three/railScenes';
import { RailStage3D, type RailStageMode } from '../three/RailStage3D';
import { RailDiorama } from './RailDiorama';
import './ParentJourney.css';

const viewpoints=[
  {label:'出発',pos:0,branch:null},
  {label:'分岐 ★',pos:13,branch:'reward'},
  {label:'分岐 ◆',pos:13,branch:'thrill'},
  {label:'中盤',pos:21,branch:'reward'},
  {label:'終点',pos:BOARD_V3_GOAL,branch:'reward'},
] as const;

type ExhibitProps={
  worldId:WorldId; reduced:boolean; robot:Save['robot']; stars:number; weaponLevel:number;
  close:()=>void;
};

// A detached camera bookmark, not a playable board. No Save, dispatch,
// progression, speech, battle controller, timer, RNG or checkpoint writer.
function RailwayExhibit({worldId,reduced,robot,stars,weaponLevel,close}:ExhibitProps){
  const dialog=useRef<HTMLDialogElement>(null);
  const frame=useRef<HTMLDivElement>(null);
  const [wide,setWide]=useState(false);
  const [mode,setMode]=useState<RailStageMode>('loading');
  const [view,setView]=useState(0);
  const battle=useRef<Battle|undefined>(undefined);
  const {pos,branch}=viewpoints[view];
  const shot:ExpeditionBoard={...newEventBoard(),phase:'idle',batch:null,pos,branch};
  const place=worlds[worldId];
  useLayoutEffect(()=>{
    const modal=dialog.current!, el=frame.current!;
    if(modal.showModal)modal.showModal();
    else modal.setAttribute('open','');
    const resize=()=>setWide(el.clientWidth>el.clientHeight*1.24);
    resize();
    const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(resize);
    observer?.observe(el);
    window.addEventListener('resize',resize);
    return ()=>{
      window.removeEventListener('resize',resize);
      observer?.disconnect();
      if(modal.open)modal.close?.();
    };
  },[]);
  return <dialog className="journey-viewer" data-world-preview={worldId} ref={dialog}
    aria-label="見学・記録なし" onCancel={close}>
    <header>
      <h3>{place.name}<small>見学・記録なし</small></h3>
      <button type="button" className="tap blue" data-close-preview="" onClick={close}>閉じる</button>
    </header>
    <div className="sg-map" ref={frame}>
      {mode!=='fallback' && <RailStage3D state={shot} robot={robot} stars={stars} weaponLevel={weaponLevel}
        eventBits={0} reduced={reduced} spec={railSceneFor(worldId)} wide={wide}
        duration={440} paused={false} landed={false} marks={[]} battle={battle} onMode={setMode} onOrder={()=>{}}/>}
      {mode!=='3d' && <div className="sg-diorama-fallback" data-rail-stage={mode}>
        <RailDiorama worldId={worldId} state={shot} opponent={place.enemy} theme={place.theme} color={robot.color}
          duration={440} reduced={reduced} eventBits={0} forkAxis={wide?'y':'x'}/>
      </div>}
    </div>
    <div role="group" aria-label="見学する場所">
      {viewpoints.map(({label},i)=><button key={label} className="tap" type="button" aria-pressed={view===i}
        onClick={()=>setView(i)}>{label}</button>)}
    </div>
  </dialog>;
}

type Props={
  save:Save; owner:PilotId; reduced:boolean;
  update:(change:(previous:Save)=>Save,journeyOnly?:boolean)=>void;
};

export function ParentJourney({save,owner,reduced,update}:Props){
  const id=useId();
  const journey=save.journeyV1;
  const override=journey?.override;
  const [picked,setPicked]=useState<WorldId>();
  const [inspect,setInspect]=useState<WorldId>(nextWorld(save));
  const [viewing,setViewing]=useState(false);
  const stops=journeyMap(save).filter(stop=>stop.kind!=='cloud');
  const frontier=stops.find(stop=>stop.kind==='frontier');
  const stamped=stops.filter(stop=>stop.kind==='cleared'||stop.historic);
  const target=override?.worldId ?? stops.find(stop=>stop.worldId===picked)?.worldId ?? frontier?.worldId ?? stops[0]?.worldId;
  const pinned=save.sugorokuReward ?? save.sugoroku;
  const pending=journey?.pendingGate;
  const paused=!!(pending || save.sugorokuReward || journey?.routeVersion===1 || save.journeyReadOnly || !target);
  const change=(setting?:JourneyOverride)=>{
    if (!paused) update(previous=>setJourneyOverride(previous,owner,setting),true);
  };
  return <section data-parent-journey="" className="panel settings parent-progress journey-parent" aria-labelledby={id}>
    <div className="parent-progress-heading">
      <h2 id={id}>冒険の列車</h2>
      <span className="parent-progress-owner">対象：{pilotInfo[owner].alias}</span>
    </div>
    <dl className="parent-progress-status">
      <div><dt>今の続き</dt><dd data-journey-current="">
        {save.journeyReadOnly?'記録を確認してください':pinned?worlds[worldFor(pinned)].name:
          pending?worlds[pending.from].name:frontier?worlds[frontier.worldId].name:'全区間を完走'}
        <small>{save.sugorokuReward?'ごほうび受取中':pending?'扉の予告が未視聴':save.sugoroku?'乗車中':frontier?'本線の次の行き先':''}</small>
      </dd></div>
      <div><dt>次回の指定</dt><dd data-journey-setting={override?.kind??'auto'} aria-live="polite">
        {override ? worlds[override.worldId].name : '自動でつづき'}
        {override && <small>{override.kind==='fixed'?'固定':'次の一回だけ'}</small>}
      </dd></div>
    </dl>
    <div className="journey-stamps"><h3>完走した場所</h3>
      {stamped.length?stamped.map(({worldId})=><span key={worldId} data-earned-stamp={worldId}>
        <b aria-hidden="true">★</b> {worlds[worldId].name}
      </span>):<p>まだありません。</p>}
    </div>
    <fieldset className="parent-progress-fieldset" disabled={paused}>
      <legend>次の新規乗車</legend>
      <div className="parent-progress-route-selects">
        <label>開通済みの行き先
          <select data-journey-world="" value={target??''} onChange={event=>{
            const choice=event.currentTarget.value;
            if(!isWorld(choice))return;
            setPicked(choice);
            if(override)change({kind:override.kind,worldId:choice});
          }}>
            {stops.map(({worldId})=><option key={worldId} value={worldId}>{worlds[worldId].name}</option>)}
          </select>
        </label>
        <label>乗車方法
          <select data-journey-mode="" value={override?.kind??'auto'} onChange={event=>{
            const kind=event.currentTarget.value;
            if(kind==='auto')change();
            else if(target && (kind==='once'||kind==='fixed'))change({kind,worldId:target});
          }}>
            <option value="auto">自動でつづき</option>
            <option value="once">次の一回だけ</option>
            <option value="fixed">この場所で固定</option>
          </select>
        </label>
      </div>
      <p>{paused?save.journeyReadOnly?'記録を上書きせず、アプリを更新して読み直してください。':
        '今の乗車・ごほうび・扉の予告が終わると指定できます。':
        override?'乗車中の列車は変わりません。再訪しても本線の進み具合は変わりません。':
        '行き先を選び、「次の一回だけ」か「この場所で固定」を選んでください。'}</p>
      {override && <button className="tap parent-progress-return" type="button" data-journey-auto=""
        onClick={()=>{setPicked(undefined);change();}}>自動に戻す</button>}
    </fieldset>
    <fieldset className="parent-progress-fieldset">
      <legend>保護者の見学・記録なし</legend>
      <p>未開通の景色も表示します。見学しても開通せず、学習記録・ごほうび・次回の指定は変わりません。</p>
      <div className="parent-progress-route-selects">
        <label>見学先
          <select data-preview-world="" value={inspect} onChange={event=>{
            const target=event.currentTarget.value;
            if(isWorld(target))setInspect(target);
          }}>
            {worldOrder.map(world=><option key={world} value={world}>{worlds[world].name}</option>)}
          </select>
        </label>
        <button className="tap blue" type="button" data-journey-preview="" aria-haspopup="dialog"
          onClick={()=>setViewing(true)}>確認して見学する</button>
      </div>
      {viewing && <RailwayExhibit worldId={inspect} reduced={reduced} robot={save.robot} stars={equippedStars(save)}
        weaponLevel={battleStats(save).weaponLv} close={()=>setViewing(false)}/>}
    </fieldset>
  </section>;
}
