import { actionFrame, weaponAction } from '../game/weaponActionV92';

type Props = { weapon:number; elapsed:number; reduced:boolean; weak?:boolean };

// Overlay for the 360 × 160 practice lane. A purely visual component: no
// callbacks, scheduled work, save access or second hit on replay/remount.
export function WeaponActionV92({weapon, elapsed, reduced, weak}:Props) {
  if (!(elapsed >= 0 && elapsed < weaponAction(weapon).duration)) return null;
  const {kind,time,count,windup,flash,opacity} = actionFrame(weapon,elapsed,reduced);
  const x = 80 + 194 * windup;
  const tint = weak ? '#ffdf62' : '#82f6ff';
  return (
    <svg viewBox="0 0 360 160" aria-hidden="true" data-action-fx={kind} data-hit-stage={count}
      style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',zIndex:1}}>
      <g opacity={opacity} strokeLinecap="round" strokeLinejoin="round">
        {kind === 'sword' && <g transform={'translate('+(x-274)+' 0)'}>
          <path d="M119 115Q258 100 319 24Q278 109 119 115" fill="#fa81bd" stroke="#fff" strokeWidth="3"/>
          <path d="M201 118Q259 104 301 65" stroke={tint} strokeWidth="4" fill="none"/>
        </g>}
        {kind === 'lance' && <g transform={'translate(78 82) scale('+windup+' 1)'}>
          <path d="M0 0L153 -6L145 -16L216 0L145 16L153 6Z" stroke="#f4ffff" strokeWidth="3" fill={tint}/>
          <path d="M38 -12H110M13 12H89" stroke="#fff" strokeWidth="3"/>
        </g>}
        {kind === 'drill' && <g transform={'translate('+x+' 80)'}>
          <path d="M-98 -21L5 0L-98 21Z" fill="#f7b634" stroke="#fff" strokeWidth="3"/>
          {[0,1,2,3].map(i=>{
            const offset=18*i+((time%150)/150)*18, r=19-offset*.18;
            return <ellipse key={i} cx={offset-91} rx="7" ry={r} fill="none" stroke="#fff6bd" strokeWidth="3"/>;
          })}
          {[0,1,2,3].map(i=><circle key={i} cx={-56+i*14} cy="-34" r="5"
            fill={i<count?tint:'#264574'} stroke="#fff"/>)}
        </g>}
        {kind === 'heavy' && <g transform={'translate('+x+' 85) rotate('+(-62+82*windup)+')'}>
          <path d="M-78 0H0" stroke="#e1bd77" strokeWidth="9"/>
          <path d={weapon === 13 ? 'M-7 -8L-4 -22L21 -32L27 -13L24 13L18 26L-4 17Z'
            : 'M-14 -31H14L19 -24V24L14 31H-14L-19 24V-24Z'}
            fill={weapon === 13 ? '#387eb3' : '#854055'} stroke="#fff0bc" strokeWidth="3"/>
          {count > 0 && <ellipse rx={22+35*(1-flash)} ry="17" fill="none" stroke={tint} strokeWidth="4"/>}
        </g>}
        {kind === 'cannon' && (count === 0 ? <g>
          <circle cx="94" cy="82" r={34-14*windup} fill="none" stroke={tint} strokeWidth="3"/>
          <circle cx="94" cy="82" r={4+14*windup} fill="#fff" stroke={tint} strokeWidth="3"/>
        </g> : <g>
          <path d="M92 82H274" stroke={tint} strokeWidth="23" />
          <path d="M92 82H274" stroke="white" strokeWidth="9" />
          <circle cx="274" cy="82" r={22+16*(1-flash)} fill="none" stroke={tint} strokeWidth="5"/>
        </g>)}
        {flash > 0 && <path transform={'translate(274 80) scale('+(weak?1.2:.86)+')'} opacity={flash}
          d="M0 -30L7 -8L28 -12L11 5L20 25L0 14L-20 25L-11 5L-28 -12L-7 -8Z"
          fill="#fff" stroke={tint} strokeWidth="4"/>}
      </g>
    </svg>
  );
}
