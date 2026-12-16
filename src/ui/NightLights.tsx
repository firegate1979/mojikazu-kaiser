import { useId } from 'react';
import type { WorldId } from '../game/worlds';
import { nightPalette } from '../three/railScenes/NightPalette';

type MapLayout = {
  W:number; H:number; wide:boolean;
  xy:(t:number,b?:number)=>[number,number];
};
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const sparkle='M0 -6 1.6 -1.6 6 0 1.6 1.6 0 6 -1.6 1.6 -6 0 -1.6 -1.6Z';

// A static cut-paper equivalent for devices without WebGL. These drawings
// are below the tracks, not a filter on the train, number signs or controls.
function Lantern({id}:{id:WorldId}) {
  const {light:a,accent:b}=nightPalette[id];
  switch(id) {
    case 'ocean': return <>
      {range(3).map(k=><path key={k} fill="none" stroke={k===1?a:b} strokeDasharray="1 5"
        strokeWidth={k===1?4:2} d={`M-28 ${k*7-7} q14 14 28 0 t28 0`}/>)}
      <path d={sparkle} transform="translate(16 -16)" fill={a}/>
    </>;
    case 'dino': return <>
      {[-1,1].map(s=><g key={s} transform={`translate(${s*12},0) rotate(${s*13})`}>
        <ellipse rx="11" ry="16" fill={s<0?a:b}/>
        <path d="M-6 1 0 6 6 -1 M-4 -9 -2 -8" strokeWidth="4" stroke="#336575" fill="none"/>
      </g>)}
    </>;
    case 'volcano': return <>
      <path fill={a} d="M-16 16 -11 10 -11 -5H11V10L16 16Z"/>
      <path d="M-5 2H5 M-6 -10q-6 -5 0 -10 M5 -10q6 -7 0 -11" fill="none" stroke={b} strokeWidth="4"/>
    </>;
    case 'abyss': return <>
      <path d="M-26 -13 -3 -6 22 -17" fill="none" stroke={a}/>
      {[-1,0,1].map(s=><g key={s} transform={`translate(${s*21} ${5-9*s*s})`}>
        <path d={sparkle} transform="translate(0 -12)" fill={a}/>
        <path d="M-9 3a9 9 0 0 1 18 0Z M-6 3v6m6 -6v10m6 -10v6" stroke={s?a:b} fill={s?a:b} strokeWidth="2"/>
      </g>)}
    </>;
    case 'toy': return <>
      <circle r="22" fill={a} stroke={b} strokeWidth="3"/>
      <g fill="#27163e">
        <ellipse cx="-4" cy="-7" rx="2.9" ry="9"/><ellipse cx="4" cy="-7" rx="2.9" ry="9"/>
        <ellipse cy="4" rx="9" ry="7"/><ellipse cy="13" rx="7" ry="5"/>
      </g>
      <circle cx="-3" cy="3" r="1.2" fill={a}/><circle cx="3" cy="3" r="1.2" fill={a}/>
    </>;
    case 'city': return <>
      <path fill="#3f4277" stroke={a} d="M-27 15V-1H-10V-13L0 -21 10 -13V-1H27V15Z"/>
      <circle cy="-6" r="8" fill={a}/>
      <path d="M-4 -9 0 -6 4 -10" fill="none" stroke="#3e2958" strokeWidth="2.5"/>
      {[-22,-15,-5,5,15,22].map((x,i)=><rect key={x} x={x-2} y="4" width="4" height="8" fill={i%2?b:a}/>)}
    </>;
    case 'desert': return <>
      {[-1,0,1].map(s=><g key={s} transform={`translate(${s*16},${s*s*4})`}>
        <path d="M-6 15 -4 -3 0 -9 4 -3 6 15Z" fill={s?a:b}/>
        <path d="M0 -8V-20" stroke={s?a:b} strokeWidth="3"/>
        <path d={sparkle} transform="translate(0 -17)" fill="#ffefcc"/>
      </g>)}
    </>;
    case 'snow': return <>
      {range(18).map(i=><path key={i} d={`M${i*3.35-29} ${Math.cos(i*.43)*8+12}v-21`}
        stroke={i%3?b:a} strokeWidth="3" opacity=".8"/>)}
      <path d={sparkle} fill="white" transform="translate(12 -15)"/>
    </>;
    case 'skyrail': return <>
      <path fill="#384b81" stroke={a} d="M-18 -5 -27 -15 -26 4Z M-7 2V13H8V2Z"/>
      <ellipse cy="-5" rx="23" ry="10.5" stroke={a} fill="#395e8a"/>
      {range(6).map(i=><circle key={i} cx={i*7-17} cy="-5" r="2.3" fill={i%2?a:b}/>)}
    </>;
    case 'space': return <>
      {[-1,1].map(s=><g key={s} transform={`translate(${s*7},${s*6}) rotate(-25)`}>
        <path d="M-23 1 12 -2V3Z" fill={s>0?a:b}/>
        <path d={sparkle} transform="translate(14 0) scale(1.4)" fill="white"/>
      </g>)}
    </>;
    case 'moon': return <>
      <circle cx="-10" r="15" fill="#2468ce" stroke={a} strokeWidth="2"/>
      <path d="M-22 -7 -10 -13 -2 -5 -8 1 -17 -1Z M-10 3H-1L-12 12Z" fill="#8dedb2"/>
      <path d="M10 -6Q15 0 10 6 M16 -10Q26 0 16 10" stroke={a} strokeWidth="2" fill="none"/>
      <path d={sparkle} fill={b} transform="translate(28)"/>
    </>;
  }
}

export function NightLights({worldId,m}:{worldId:WorldId;m:MapLayout}) {
  const glow=useId(),{sky,accent,light,effect}=nightPalette[worldId];
  const cross=m.wide?m.H:m.W;
  const scale=Math.min(1.31,cross/262);
  // Match MoonBase and SkyrailVista's physical anchors at the two
  // hero stops instead of drawing a second planet or ship over them.
  const bank=(t:number,r:number)=>{
    const [x,y]=m.xy(t,0);
    return m.wide?[x,cross*r]:[cross*r,y];
  };
  return <g data-rail-night={worldId} data-night-effect={effect} pointerEvents="none" aria-hidden="true" strokeLinecap="round">
    <defs>
      <radialGradient id={glow}>
        <stop stopColor={accent} stopOpacity=".52"/>
        <stop offset="1" stopColor={accent} stopOpacity="0"/>
      </radialGradient>
    </defs>
    <rect width={m.W} height={m.H} fill={sky} opacity=".69"/>
    {range(87).map(i=><path key={i} fill={i%3?light:'#fff6c2'} opacity={i%5?'.7':'1'} d={sparkle}
      transform={`translate(${m.W*((i*37+3)%89)/89} ${m.H*((i*61+7)%97)/97}) scale(${i%5?.38:.78})`}/>)}
    {[1.25,4.1,6.65,9.3,11.9,14.2,16.65].map((t,i)=>{
      if(worldId==='skyrail' && i===0) {
        const [x,y]=bank(1.69,.27);
        return <g key={i} transform={`translate(${x} ${y}) scale(${Math.min(cross/292,1.2)}) rotate(-11)`}>
          <ellipse rx="63" ry="35" fill={`url(#${glow})`}/>
          {range(11).map(j=><circle key={j} cx={9*j-45} cy={8-.26*(j-5)**2} r="2.5" fill={j%2?accent:light}/>)}
          <path d={sparkle} fill="#fff7bd" transform="translate(51 0) scale(1.5)"/>
        </g>;
      }
      if(worldId==='moon' && i===6) {
        const [x,y]=bank(m.wide?16.24:17.54,.23);
        const [dx,dy]=bank(m.wide?17.64:16.24,.25);
        const heading=Math.atan2(x-dx,dy-y)*180/Math.PI, s=Math.min(cross/300,1.28);
        return <g key={i}>
          <g transform={`translate(${x} ${y}) scale(${s})`}>
            <circle r="44" fill="#37afff" fillOpacity=".24" stroke={light} strokeWidth="3"/>
            <circle r="50" fill="none" stroke={light} strokeWidth="3" strokeDasharray="1 9"/>
          </g>
          <g transform={`translate(${dx} ${dy}) scale(${s}) rotate(${heading})`}>
            <path d="M-11-49Q0-56 11-49M-16-58Q0-69 16-58" stroke={light} strokeWidth="3" fill="none"/>
            <path d={sparkle} fill={accent} transform="translate(0 -39) scale(1.7)"/>
          </g>
        </g>;
      }
      // Centre between the nearer edge of the track and the far bank.
      // Use the midpoint at the fork so choosing a lane never moves a light.
      const [x,y]=m.xy(t,0);
      const gutter=(m.wide?y:x)<cross*.5?cross*.82:cross*.18;
      return <g key={i} transform={`translate(${m.wide?x:gutter} ${m.wide?gutter:y}) scale(${scale})`}>
        <circle r="49" fill={`url(#${glow})`}/>
        <Lantern id={worldId}/>
      </g>;
    })}
  </g>;
}
