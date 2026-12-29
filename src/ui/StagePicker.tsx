import { useLayoutEffect, useRef, useState } from 'react';
import { dayKey, places, stageIds, todayStage, type StageId } from '../game/stages';
import type { Save } from '../game/save';
import { PlayCue } from './PlayCue';

export function StagePicker({save, pick}: {save: Save; pick: (id?: StageId) => void}) {
  const now = new Date();
  const today = dayKey(now);
  const selected = save.stagePick?.day === today ? save.stagePick.id : undefined;
  const [,name] = places[selected ?? todayStage(now)];
  return <div className="stage-picker">
    <b>{name}</b>
    <div role="group" aria-label="ステージえらび">
      {[undefined,...stageIds].map(id => <button key={id ?? 'auto'} aria-pressed={selected === id}
        aria-label={id ? places[id][1] : 'おまかせ'}
        onClick={() => pick(id)}>{id ? places[id][0] : '🎲'}</button>)}
    </div>
  </div>;
}

// This legacy preference is for training and the hangar movie, never for
// choosing a railway destination. Do not expose journey-only sets here.
export function HangarScenery(props: Parameters<typeof StagePicker>[0]) {
  const [open,setOpen]=useState(false);
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current;
    if (!open || !dialog) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open','');
    return ()=>{ if (dialog.open) dialog.close?.(); };
  },[open]);
  return <>
    <button className="utility" type="button" data-scenery-open="" aria-haspopup="dialog" title="れんしゅうの はいけい" aria-label="れんしゅうの はいけい"
      onClick={()=>setOpen(true)}><PlayCue name="scenery"/> はいけい</button>
    {open && <dialog ref={ref} className="scenery-panel" aria-label="れんしゅうの はいけい" onCancel={()=>setOpen(false)}>
      <h2>れんしゅうの はいけい</h2>
      <StagePicker {...props}/>
      <button type="button" className="tap blue" data-scenery-close="" onClick={()=>setOpen(false)}>とじる</button>
    </dialog>}
  </>;
}
