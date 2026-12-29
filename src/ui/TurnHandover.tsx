import {useEffect,useState} from 'react';
import {pilotInfo,type PilotId} from '../game/pilotProfiles';
import {resolveHandover,shouldOfferHandover} from '../game/playClock';
import {PilotMark} from './PilotSwitch';

export function TurnHandover({pilot,enabled,onSwitch}:{pilot:PilotId;enabled:boolean;onSwitch:(id:PilotId)=>void}) {
  const [visible,setVisible]=useState(()=>enabled&&shouldOfferHandover(pilot));
  useEffect(()=>{
    // On a result screen the active timer flushes its last partial interval.
    const timer=setTimeout(()=>setVisible(enabled&&shouldOfferHandover(pilot)),0);
    return ()=>clearTimeout(timer);
  },[pilot,enabled]);
  if(!enabled||!visible)return null;
  const partner=pilot==='ao'?'riku':'ao';
  function finish(switchPilot:boolean) {
    resolveHandover(pilot);
    setVisible(false);
    if(switchPilot) onSwitch(partner);
  }
  return <aside className="turn-handover" aria-label="15ふんの こうたい">
    <p role="status">⏱ 15ふん あそんだよ！</p>
    <button type="button" className="tap" onClick={()=>finish(true)}>
      <PilotMark id={partner}/> {pilotInfo[partner].alias}と こうたい
    </button>
    <button type="button" className="tap" onClick={()=>finish(false)}>つづける</button>
  </aside>;
}
