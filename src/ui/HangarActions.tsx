import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {PlayCue} from './PlayCue';

export function HangarActions({children}:{children:ReactNode}) {
  const [open,setOpen]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    if(!open || !dialog.current) return;
    const panel=dialog.current;
    if(panel.showModal) panel.showModal();
    else panel.setAttribute('open','');
    return ()=>{if(panel.open)panel.close?.();};
  },[open]);
  return <>
    <button className="tap hangar-actions-trigger" type="button" aria-haspopup="dialog"
      data-hangar-actions="" onClick={()=>setOpen(true)}><PlayCue name="duel"/> ためして みる</button>
    {open&&<dialog ref={dialog} className="hangar-actions-dialog" aria-labelledby="hangar-actions-title"
      onCancel={event=>{event.preventDefault();setOpen(false);}}>
      <h2 id="hangar-actions-title">ロボの おためし</h2>
      {children}
      <button type="button" className="tap" onClick={()=>setOpen(false)}>とじる</button>
    </dialog>}
  </>;
}
