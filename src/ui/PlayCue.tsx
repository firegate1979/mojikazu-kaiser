import './play-cue.css';

// The control owns the accessible name. These shapes are decoration and
// never encode which answer is correct (including during observation).
const cues = {
  home: <path d="m4 23 20-18 20 18h-6v19H28V29h-8v13H10V23z" fill="#82ddff"/>,
  muted: <><path d="M4 16h8L23 7v34l-11-9H4z" fill="#78d5ff"/><path d="m30 18 12 12m0-12-12 12" stroke="#ffb895" strokeWidth="5"/></>,
  crystal: <><path d="m24 3 19 15-19 27L5 18z" fill="#ffcb47"/><path d="M5 18h38M24 3l-8 15 8 27 8-27z" fill="#fff0a7"/></>,
  train: <><path d="M5 9h19q9 0 17 17v9H5z" fill="#86e7ff"/><path d="M9 14h14q7 0 13 10H9z" fill="#184565"/><circle cx="13" cy="37" r="5"/><circle cx="32" cy="37" r="5"/></>,
  listen: <>
    <path d="M4 16h8L23 7v34l-11-9H4z" fill="#78d5ff"/>
    <path d="M12 17v14M30 16q6 8 0 16M36 9q13 15 0 30" stroke="#ffdf77"/>
  </>,
  hint: <>
    <path d="M18 35c0-7-7-8-7-17a13 13 0 0 1 26 0c0 9-7 10-7 17z" fill="#ffda55"/>
    <path d="M19 19l5 5 5-5m-5 5v8" stroke="#9b6328"/>
    <path d="M19 39h10m-8 4h6"/>
  </>,
  undo: <path d="M18 8 5 21l13 13v-8h7c7 0 11 3 16 11 0-15-7-21-18-21h-5z" fill="#7edfff"/>,
  unpair: <>
    <path d="M17 11H9a6 6 0 0 0-6 6v4a6 6 0 0 0 6 6h7M32 21h7a6 6 0 0 1 6 6v4a6 6 0 0 1-6 6h-8"/>
    <path d="m29 5-9 17 8 2-9 19" stroke="#ffdc65" strokeWidth="5"/>
  </>,
  unload: <>
    <path d="M9 12h30v28H9z" fill="#e5a452"/><path d="M18 13v10l6-3 6 3V13" fill="#ffe9a4"/>
    <path d="M6 35h27" stroke="#202e4c" strokeWidth="5"/><path d="M13 29 6 35l7 6" stroke="#202e4c" strokeWidth="5"/>
  </>,
  check: <path d="m6 24 12 13L42 11" stroke="#123449" strokeWidth="8"/>,
  next: <path d="M6 19h19V9l17 15-17 15V29H6z" stroke="currentColor" fill="currentColor"/>,
  boost: <>
    <path d="M13 30c1-12 10-22 29-24-1 17-10 27-24 29z" fill="#fcffff" stroke="#273859"/>
    <path d="m15 22-8 1-4 6 11-1m12 6-1 8-6 3 1-10" fill="#ed6469" stroke="#273859"/>
    <path d="m10 34-6 10 10-6" fill="#ffdf5e" stroke="#d84a24"/>
    <circle cx="30" cy="18" r="5" fill="#46cdfb" stroke="#273859"/>
  </>,
  dice: <>
    <g stroke="#1a3655" strokeWidth="2.4">
      <path d="M4 12 24 3l20 9-20 10z" fill="#fff"/>
      <path d="M4 12l20 10v23L4 34z" fill="#cceaf9"/>
      <path d="M44 12 24 22v23l20-11z" fill="#8ac9ef"/>
    </g>
    <g stroke="none" fill="#273650">
      <ellipse cx="24" cy="12" rx="5" ry="3.1" fill="#ee454d"/>
      <path d="M12 22a2.9 3.4 0 1 1-5.8 0 2.9 3.4 0 1 1 5.8 0M21 35a2.9 3.4 0 1 1-5.8 0 2.9 3.4 0 1 1 5.8 0"/>
      <ellipse cx="29" cy="35" rx="2.5" ry="3"/><ellipse cx="34" cy="28" rx="2.5" ry="3"/>
      <ellipse cx="39" cy="21" rx="2.5" ry="3"/>
    </g>
  </>,
  target: <>
    <circle cx="22" cy="26" r="18" fill="#ea555b"/>
    <circle cx="22" cy="26" r="11" strokeWidth="5"/>
    <circle cx="22" cy="26" r="3" fill="#fff"/>
    <path d="m22 26 18-18m-7 7V8l8-6v6h6l-7 7z" stroke="#ffdd58" fill="#ffdd58"/>
  </>,
  beam: <>
    <path d="m8 20 20-6 9-8 1 10 7 4-7 4-1 11-8-8-20-1z" fill="#49dbe8" stroke="#173260"/>
    <path d="M5 15h14l-4 16H5z" stroke="#173260" fill="#fff"/>
    <path d="M9 19h5m-6 5h4" stroke="#1c45a5"/>
  </>,
};
export function PlayCue({name}:{name:keyof typeof cues}) {
  return <svg data-play-cue={name} aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="#f3fbff"
    strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">{cues[name]}</svg>;
}

export function Collected({amount}:{amount:number}) {
  return <span className="play-collection" role="img" aria-label={'ほし '+amount+'こ'}>
    {Array.from({length:amount},(_,i)=><i key={i} aria-hidden="true"/>)}
  </span>;
}
