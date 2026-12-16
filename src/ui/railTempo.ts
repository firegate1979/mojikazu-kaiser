// Milliseconds of foreground presentation, never board distance or answer time.
export function railTempo(reduced:boolean, narrated:boolean, quick:boolean) {
  if (reduced) return {
    roll:55, spots:110, group:120, number:narrated ? (quick?338:428) : (quick?150:180),
    first:72, move:72, beat:narrated ? (quick?310:330) : 185, end:narrated ? (quick?310:330) : 113,
  };
  if (quick) return {
    roll:200, spots:145, group:150, number:narrated?200:170, first:210,
    move:narrated?230:200, beat:narrated?310:270, end:narrated?310:190,
  };
  return {
    roll:320, spots:160, group:170, number:narrated?250:190, first:narrated?250:220,
    move:narrated?250:220, beat:narrated?330:290, end:narrated?330:210,
  };
}
type Tempo=ReturnType<typeof railTempo>;

// Travel may overlap the end of *one* word. Never overlap a second word
// or let the next problem take the voice bus before the last count finishes.
export function railHold(t:Tempo, kind:'number'|'step'|'last', voiceMs=0) {
  const travel = kind==='number' ? t.first : kind==='step' ? t.move : 0;
  const minimum = kind==='number' ? t.number+travel : kind==='step' ? t.beat : t.end;
  return Math.max(minimum,voiceMs+20)-travel;
}

// Only the current visible slice owns a timer. No catch-up loop: after a
// stall (or a background tab) each pip still gets its own presentation.
export function railTimer(normal:number, quick:number, run:()=>void, onBounce?:(index:number)=>void) {
  let duration=normal, used=0, start=performance.now(), paused=document.hidden, done=false;
  let timer=0, next=0;
  const beats=onBounce?[.46,.72,.94]:[];
  const elapsed=()=>used+(paused?0:Math.max(0,performance.now()-start));
  const stop=()=>{
    done=true;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',hide);
    window.removeEventListener('pageshow',visibility);
  };
  function schedule() {
    window.clearTimeout(timer);
    if(done||paused) return;
    const now=elapsed();
    // Skip missed bounces, never emit a cluster of stale sounds.
    const before=next;
    while(next<beats.length && now>=beats[next]*duration) next++;
    if(next!==before && now<duration) onBounce?.(next-1);
    const target=next<beats.length ? duration*beats[next] : duration;
    timer=window.setTimeout(tick, Math.max(0,Math.ceil(target-now)));
  }
  function tick() {
    if(done) return;
    if(document.hidden) return hide();
    if(elapsed()+.1<duration) return schedule();
    stop();
    run();
  }
  function hide() {
    if(paused) return;
    used=elapsed();
    paused=true;
    window.clearTimeout(timer);
  }
  function visibility() {
    if(document.hidden) return hide();
    if(!paused||done) return;
    paused=false;
    start=performance.now();
    schedule();
  }
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',visibility);
  schedule();
  return {stop,elapsed,hasten() {
    if(done||quick===duration) return;
    // Rebase this slice from its original start, never restart or rewind it.
    duration=Math.min(duration,Math.max(quick,elapsed()+16));
    schedule();
  }};
}
