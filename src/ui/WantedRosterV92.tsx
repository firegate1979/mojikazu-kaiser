import { wantedEntries, wantedTarget, type BossId, type WantedProgress } from '../game/wanted';
import {PlayCue} from './PlayCue';
import { HapticButton as Tap } from './HapticButton';
import { VitalHeartsV93 } from './VitalHeartsV93';
import './WantedRosterV92.css';

function Emblem({boss}:{boss:BossId}) {
  return <svg viewBox="0 0 32 24" aria-hidden="true">
    {boss===1 ? <path d="M5 18 11 12V6l4-2 2 4 3-5 5 1 2 8-4 5h-7l-6 4Z"/> :
      boss===2 ? <path d="M3 6 12 12 16 7l4 5 9-6-4 9-6 2-3 5-3-5-6-2Z"/> :
        <path d="M2 19 6 4l7 8 3-9 3 9 7-8 4 15-8 2H10Z"/>}
  </svg>;
}

export function WantedRosterV92({progress,onEnter}:{progress?:WantedProgress;onEnter:(id:BossId)=>void}) {
  const target=wantedTarget(progress);
  const rows=wantedEntries(progress);
  const active=rows.find(row=>row.id===target?.id);
  return <section className="panel wanted-notice v92-wanted" aria-label="てはい ボス" data-wanted-notice="">
    <div className="v92-wanted-heading">
      <h2>{active?'🛡️ '+active.name:'🏅 ぜんぶ まもれたね！'}</h2>
      <p>{!active?'おめでとう！':active.hp<active.max?<VitalHeartsV93 hp={active.hp} max={active.max}/>:'てはい ボス · わっかを みて まもろう'}</p>
    </div>
    {active&&<Tap className="blue" label={active.name+'に いく'} onClick={()=>onEnter(active.id)}>
      <PlayCue name="sword"/>{active.hp<active.max?'もういちど あう':'ボスに あいにいく'}
    </Tap>}
    <ol className="v92-wanted-roster" aria-label="てはい ボス">
      {rows.map(item=>{
        const state=item.defeated?'cleared':item.id===active?.id?'active':'locked';
        return <li key={item.id} data-wanted-boss={item.id} data-boss-status={state}
          aria-current={state==='active'?'true':undefined}
          aria-label={item.id+'ごう '+(state==='locked'?'ひみつ':item.name+(state==='cleared'?' まもれた':' あいに いける'))}>
          <span aria-hidden="true">{item.id}</span><Emblem boss={item.id}/>
          <small aria-hidden="true">{state==='cleared'?'★':state==='locked'?'🔒':item.hp===item.max?'✦':'💨'}</small>
        </li>;
      })}
    </ol>
  </section>;
}
