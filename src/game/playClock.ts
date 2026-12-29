import {dayKey} from './stages';
import type {PilotId} from './pilotProfiles';

function storageKey(id:PilotId) { return 'kaiser:play-time:'+id; }

function elapsed(id:PilotId, day:string) {
  try {
    const data=JSON.parse(localStorage.getItem(storageKey(id))??'null');
    if(data?.day===day && Number.isFinite(data.ms)) return Math.min(86_400_000,Math.max(0,data.ms as number));
  } catch { /* Storage can be unavailable in a restricted browser. */ }
  return 0;
}

export function todayPlayMinutes(id:PilotId) {
  return Math.round(elapsed(id,dayKey())/60_000);
}

// Keep this device-only estimate separate from learning records and sync.
export function trackPlayTime(id:PilotId) {
  let start=document.hidden?undefined:Date.now();
  function flush() {
    const now=Date.now();
    if(start!==undefined && now>start) {
      const day=dayKey(new Date(now));
      const midnight=new Date(now).setHours(0,0,0,0);
      const ms=elapsed(id,day)+now-Math.max(start,midnight);
      try { localStorage.setItem(storageKey(id),JSON.stringify({day,ms})); }
      catch { /* The timer is optional when local storage is unavailable. */ }
    }
    start=document.hidden?undefined:now;
  }
  const checkpoint=setInterval(flush,15_000);
  document.addEventListener('visibilitychange',flush);
  function pause() { flush(); start=undefined; }
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',flush);
  return ()=>{
    clearInterval(checkpoint);
    document.removeEventListener('visibilitychange',flush);
    window.removeEventListener('pagehide',pause);
    window.removeEventListener('pageshow',flush);
    flush();
  };
}
