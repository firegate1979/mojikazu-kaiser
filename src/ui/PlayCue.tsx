import './play-cue.css';

// The control owns the accessible name. These shapes are decoration and
// never encode which answer is correct (including during observation).
const cues = {
  ear: <>
    <path d="M9 19a15 15 0 0 1 29 0c0 9-8 10-11 16-2 6-6 10-11 7-5-2-4-7-4-11" fill="#ffcb79"/>
    <path d="M16 20a8 8 0 1 1 15 4c-2 3-6 4-7 7l-2 4m-6-13 4 5" stroke="#914719" strokeWidth="3"/>
  </>,
  dino: <>
    <path d="M4 31c7 1 10-2 13-8l5-12 9-6 10 3 4 9-7 5h-9l-1 9 6 6-2 5h-7l-3-8-3 8H9l4-8z" fill="#f68b71" stroke="#6d2a36"/>
    <path d="m36 20-5 1 2 4 4-4m-12 4-4 3" stroke="#ffedd4"/>
    <circle cx="33" cy="12" r="2.5" fill="#10213b" stroke="none"/>
  </>,
  crescent: <>
    <path d="M32 5a19 19 0 1 0 11 27C26 34 16 17 32 5Z" fill="#ffca52" stroke="#524025"/>
    <path d="M12 29q3 9 13 11" stroke="#fff3b6"/>
  </>,
  hero: <>
    <path d="M24 4c10 0 17 8 17 18v11L31 44H17L7 33V22C7 12 14 4 24 4Z" fill="#e7f9ff" stroke="#6bb8da"/>
    <path d="M7 29l9 9v5m25-14-9 9v5M24 5v14" stroke="#e56e65" strokeWidth="5"/>
    <path d="M12 22l9 2-2 6-7-2Zm24 0-9 2 2 6 7-2Z" fill="#ffde76" stroke="#915a25" strokeWidth="1.7"/>
    <path d="M20 36h8" stroke="#3a526c"/>
  </>,
  scenery: <>
    <rect x="4" y="7" width="40" height="34" rx="5" fill="#2b6682"/>
    <path d="m7 34 13-16 9 11 5-7 7 12Z" fill="#91ead8" stroke="#e7fbff"/>
    <circle cx="33" cy="16" r="4" fill="#ffd974" stroke="none"/>
  </>,
  movie: <>
    <path d="M5 20h38v19H5Z" fill="#6887da"/>
    <path d="m5 20-1-9 37-6 2 9Z" fill="#94ebec"/>
    <path d="m13 10 6 7m5-9 6 7m5-8 5 6" stroke="#254069"/>
    <path d="m21 24 9 5-9 6Z" fill="#ffe28a" stroke="none"/>
  </>,
  shoulder: <>
    <path d="M5 38V21l8-9h22l8 9v17H30V26H18v12Z" fill="#83d6ec"/>
    <path d="M9 25h8m14 0h8M19 16h10" stroke="#385e93"/>
  </>,
  wing: <path d="M9 37 29 8l14-3-4 19-17 13Z" fill="#8fd8f9"/>,
  shield: <><path d="m24 5 16 6v13c0 9-8 16-16 20-8-4-16-11-16-20V11z" fill="#79c7ec"/><path d="M24 13v23m-8-15h16" stroke="#244c7a"/></>,
  turtle: <>
    <path d="M4 30c5-3 6-9 11-9h21c3-5 9-4 9 2 0 4-4 6-8 6l-4 8h-6l1-6H18l-4 6H8l2-7Z" fill="#99f9bd" stroke="#c9ffe1"/>
    <path d="M10 26a13 13 0 0 1 25 0Z" fill="#30c997" stroke="#c9ffe1"/>
    <path d="m19 16 5 10 4-9" stroke="#17685c" strokeWidth="2"/>
    <circle cx="41" cy="22" r="1.5" fill="#173448" stroke="none"/>
  </>,
  numbers: <>
    <rect x="5" y="5" width="38" height="38" rx="8" fill="#3189d9"/>
    <path d="m12 17 5-4v21m-5 0h11m3-17c1-6 12-5 12 1 0 4-7 8-11 14v2h11" stroke="#fff6cd" strokeWidth="4"/>
  </>,
  pencil: <>
    <path d="M10 27 32 5l11 11-22 22-15 5z" fill="#ffbb64" stroke="#fff2be"/>
    <path d="m11 27 10 11M27 10l11 11" stroke="#90402f"/>
    <path d="m6 43 4-10 6 6z" fill="#24476f"/>
  </>,
  map: <>
    <path d="m4 10 12-5 16 5 12-5v32l-12 6-16-6-12 6z" fill="#a9edbf" stroke="#efffdc"/>
    <path d="M16 5v32m16-27v33M8 30l14-10 9 5 9-12" stroke="#245a84" strokeWidth="3"/>
    <circle cx="28" cy="18" r="5" fill="#ffae56"/>
  </>,
  robot: <>
    <path d="m11 9 5 5h16l5-5v27l-7 6H18l-7-6z" fill="#84cfff"/>
    <rect x="14" y="18" width="20" height="10" rx="3" fill="#203958"/>
    <path d="M19 23h2m6 0h2m-9 12h8" stroke="#ffdf77" strokeWidth="4"/>
  </>,
  book: <>
    <path d="M4 8q12-5 20 3 8-8 20-3v29q-12-4-20 3-8-7-20-3z" fill="#d7d2ff"/>
    <path d="M24 12v26m-15-20 8-1m-8 7 8-1m14-6 8 1m-8 5 8 1" stroke="#6453a9"/>
  </>,
  sword: <>
    <path d="m17 25 21-20 6-1-1 7-20 22z" fill="#b2ecff"/>
    <path d="m13 22 13 13m-8-6L7 41" stroke="#ffcf59" strokeWidth="5"/>
  </>,
  lock: <><rect x="11" y="19" width="26" height="22" rx="5" fill="#385773"/><path d="M17 20v-6a7 7 0 0 1 14 0v6m-7 9v5"/></>,
  grip: <path d="M11 13h26M11 24h26M11 35h26" strokeWidth="5"/>,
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
    <path d="M18 22V12l6-5h17v24H18Z" fill="#ffb76f" stroke="#ffe9c2"/>
    <path d="M18 13h17l6-6m-6 6v17" stroke="#9e543d" strokeWidth="2"/>
    <path d="M29 29 8 38m0 0 5-10m-5 10 12 2" stroke="#bdfaff" strokeWidth="5"/>
  </>,
  body: <>
    <path d="M6 14 17 8l7 4 7-4 11 6-5 11-6-2-2 17H19l-2-17-6 2Z" fill="#5375c4"/>
    <path d="m18 17 6 5 6-5-2 9h-8Z" fill="#a8f6ff" stroke="#223764"/>
  </>,
  helmet: <>
    <path d="m8 4 16 12L40 4l-6 16 5 8-4 12-11 4-11-4-4-12 5-8Z" fill="#9adaf8" stroke="#2e5f91"/>
    <path d="m9 7 15 11L39 7" stroke="#ffd46d" strokeWidth="4"/>
    <path d="M15 24h18l-2 6H17Z" fill="#295879" stroke="#d1ffff"/>
  </>,
  emblem: <>
    <path d="m24 4 17 10v20L24 44 7 34V14Z" fill="#677ccd"/>
    <path d="m24 13 4 7 8 1-6 6 1 8-7-4-7 4 1-8-6-6 8-1Z" fill="#ffcb68" stroke="#ffedc4"/>
  </>,
  palette: <>
    <path d="M12 7c-9 5-12 18-5 27s19 10 25 5c4-4-5-7-1-11 2-3 9 0 12-6C46 9 24 1 12 7Z" fill="#e6c693" stroke="#fff2d7"/>
    <circle cx="13" cy="19" r="4" fill="#ec7451" stroke="none"/>
    <circle cx="23" cy="13" r="4" fill="#8066d4" stroke="none"/>
    <circle cx="34" cy="17" r="4" fill="#2fa7ac" stroke="none"/>
    <circle cx="16" cy="30" r="4" fill="#fff3bd" stroke="none"/>
  </>,
  duel: <>
    <path d="M11 30 34 7l8-1-1 8-24 24M29 28 8 7l-3-1 1 9 15 15" fill="#96e5fa" stroke="#d7fdff"/>
    <path d="m9 28 11 11m-5-5-7 8m20-12 10 10m-5-5 8 7" stroke="#ffd280" strokeWidth="5"/>
  </>,
  ticket: <>
    <path d="M5 10h38v8a6 6 0 0 0 0 12v8H5v-8a6 6 0 0 0 0-12Z" fill="#e9b97a" stroke="#fff2d7"/>
    <path d="M33 15v18" stroke="#83543d" strokeDasharray="2 4"/>
    <path d="m20 15 2.5 6 6.5.8-4.8 4.5 1.2 6.3-5.4-3.1-5.4 3.1 1.2-6.3-4.8-4.5 6.5-.8Z" fill="#fff1bd" stroke="#83543d" strokeWidth="2"/>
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
