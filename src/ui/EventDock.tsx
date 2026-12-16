import { boardEventAt } from '../game/sugoroku';
import { HapticButton as Tap } from './HapticButton';
import '../rail-events.css';

const navy='#122953';
const gold='#ffcd32';
const pink='#ff7181';
const mint='#75f4d8';
const snow='#fffef1';
const azure='#42caff';

function Star() {
  return <g stroke={navy} strokeWidth="4" strokeLinejoin="round">
    <path d="M0-27 9-10 28-7 14 7 17 26 0 17-17 26-14 7-28-7-9-10Z" fill={gold}/>
    <path d="M-20-5 -7-7 0-20 1-12 -4-3Z" fill={snow} stroke="none"/>
    <path d="M-7 1v3M7 1v3" strokeLinecap="round"/>
    <path d="M-3 8q3 4 6 0" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
  </g>;
}

// Only one, two and three pips. No numeral, written instruction or emoji.
function Mini() {
  return <g stroke={navy} strokeWidth="3.7" strokeLinejoin="round">
    <path d="M-24-15 0-26 24-15V14L0 27-24 14Z" fill={snow}/>
    <path d="M-24-15 0-3V27L-24 14Z" fill={mint}/>
    <path d="M24-15 0-3V27L24 14Z" fill="#c3e8ff"/>
    <g stroke="none" fill={navy}>
      <ellipse cy="-14" rx="6" ry="4" fill="#ef4a59"/>
      <circle cx="-17" cy="-4" r="3.5"/><circle cx="-7" cy="13" r="3.5"/>
      <circle cx="18" cy="-5" r="3"/><circle cx="12" cy="4" r="3"/><circle cx="6" cy="13" r="3"/>
    </g>
  </g>;
}
function Bubble() {
  return <>
    <circle r="27" fill="#49bff0" stroke="#f5ffff" strokeWidth="3"/>
    <g transform="translate(1 1) scale(.69)"><Mini/></g>
    <path d="M-21-7Q-16-20-6-21M10 20Q19 16 21 9" stroke="white" strokeWidth="4" fill="none"/>
    <circle cx="21" cy="-21" r="6" fill={mint} stroke={snow} strokeWidth="2"/>
  </>;
}
export function BubbleDie() {
  return <svg className="sg-bubble-die" width="1.2em" height="1.2em" viewBox="-32 -32 64 64" aria-hidden="true" strokeLinecap="round"><Bubble/></svg>;
}
function Rainbow() {
  return <g fill="none">
    {[pink,gold,mint].map((color,i)=>{
      const r=26-i*6;
      return <path key={color} d={`M-${r} 3a${r} ${r} 0 0 1 ${2*r} 0`} stroke={color} strokeWidth="6.5"/>;
    })}
    <g transform="translate(-14 14) scale(.55)"><Star/></g>
    <g transform="translate(14 14) scale(.55)"><Mini/></g>
  </g>;
}

export function EventGlyph({at}:{at:number}) {
  switch(boardEventAt(at)?.kind) {
    case 'turbo': {
      const count=at===3 ? 2 : 3;
      return <g fill="none" strokeLinejoin="round">
        {Array.from({length:count},(_,i)=><path key={i} d="M-7-17 7 0-7 17" stroke={i===count-1 ? snow : i ? mint : azure}
          strokeWidth="9" transform={`translate(${(i-(count-1)*.5)*17} 0)`}/>)}
      </g>;
    }
    case 'lucky': return <Rainbow/>;
    case 'bubble': return <Bubble/>;
    case 'banana': return <g stroke={navy} strokeWidth="3">
      <path d="M-5-26 5-25Q1 2 28 5Q21 17 8 10L-12 25Q-22 25-18 12Q-25 13-29 4Q-2 4-5-26Z" fill={gold}/>
      <path d="M-18 12Q-7 8-3-4M8 10Q6 8 4 4" fill="none"/>
      <path d="M-5-26 5-25" stroke="#8c4c26" strokeWidth="5"/>
      <path d="M-13 18-4 12M-11 4-5-1" stroke={snow} fill="none"/>
    </g>;
    case 'whirlwind': return <g fill="none" strokeWidth="7">
      <path d="M-13 25Q10 22 1 10M-15 2Q-13 15 12 11Q24 8 21-3" stroke={azure}/>
      <path d="M-19-11Q-29 2-1 3Q33 3 23-13" stroke={mint}/>
      <path d="M8-15Q7-8-12-10Q-34-14-17-22Q8-32 24-16" stroke={snow}/>
    </g>;
    case 'gate': return <g strokeWidth="3" stroke={navy}>
      <g className="sg-crossing-arm">
        <path d="M-16 14 24 7" stroke={snow} strokeWidth="10"/>
        <path d="M-2 12 5 10M14 9 21 8" stroke={pink} strokeWidth="10" strokeLinecap="butt"/>
      </g>
      <rect x="-21" y="4" width="15" height="23" rx="4" fill={gold}/>
      <circle cx="-12" r="14" fill={snow}/>
      <path d="M-20 2q2-5 5 0M-10 2q3-5 5 0" fill="none"/>
      <g className="sg-crossing-hat">
        <path d="M-26-12-29-22Q-13-31 3-22L0-12Z" fill={azure}/>
        <path d="M-27-12H4" stroke={gold} strokeWidth="5"/>
      </g>
    </g>;
  }
}

type Choice='star'|'roll';
type Props={ at:number; reduced:boolean; onChoose:(choice:Choice)=>void };
export function EventDock({at,reduced,onChoose}:Props) {
  const spec=boardEventAt(at);
  if(!spec) return null;
  return <div className="sg-event-dock" data-event-at={at} data-static={reduced||undefined}>
    {spec.kind==='lucky' ? (['star','roll'] as const).map(choice=>
      <Tap key={choice} data-lucky={choice} label={choice==='star' ? 'ほしを もらう' : 'もういちど ふる'} onClick={()=>onChoose(choice)}>
        <svg viewBox="-33 -33 66 66" aria-hidden="true" strokeLinecap="round">{choice==='star' ? <Star/> : <Mini/>}</svg>
      </Tap>) :
      <svg className="sg-event-punch" viewBox="-64 -33 128 66" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
        {[-1,1].map(side=><path key={side} d="M40-11 49-18M44 0H57M40 11 49 18" fill="none" stroke={gold} strokeWidth="4" transform={`scale(${side} 1)`}/>)}
        <EventGlyph at={at}/>
      </svg>}
  </div>;
}
