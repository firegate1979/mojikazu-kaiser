// A paper-cut version of the same journey when WebGL isn't available.
// Follow RailDiorama's measured projection, including both fork paths.
type Point=[number,number];
type Field={
  W:number;H:number;wide:boolean;
  xy:(t:number,b?:number)=>Point;
  side:(t:number,d?:number,b?:number)=>Point;
  path:(from:number,to:number,offset?:number,b?:number)=>string;
};
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const at=([x,y]:Point,s=1)=>`translate(${x} ${y}) scale(${s})`;

function Span({m,start,end,b}:{m:Field;start:number;end:number;b:number}){
  const n=4*(end-start),sign=Math.sign(b),c=b>0?'#dc4346':'#156aa9';
  const zig=range(2*n+1).map(i=>
    (i?'L':'M')+m.side(start+i/8,(i%2?8:22)*sign,b).join(' ')).join('');
  return <g fill="none" stroke={c} strokeWidth="3.7" strokeLinejoin="round">
    <path d={m.path(start,end,22*sign,b)}/>
    <path d={zig} stroke={b>0?'#fc6c44':'#1aa9d1'}/>
    <path d={m.path(start,end,0,b)} strokeWidth="19"/>
    {range(n+1).map(i=>{
      const [x,y]=m.side(start+i*.25,22*sign,b);
      return <circle key={i} cx={x} cy={y} r="2.2" fill="#ffd066" strokeWidth="1"/>;
    })}
  </g>;
}

export function SkyrailVista({m,id}:{m:Field;id:string}){
  const {wide,W,H}=m,s=Math.min((wide?H:W)/292,1.2);
  const side=(k:number,r:number):Point=>{
    const [x,y]=m.xy(k,0);
    return wide?[x,H*r]:[W*r,y];
  };
  return <g data-layer="skyrail-vista">
    <defs>
      <linearGradient id={id+'sky'} x2={wide?'0':'1'} y2={wide?'1':'0'}>
        <stop stopColor="#68c4f8"/><stop offset=".55" stopColor="#a5e9ff"/><stop offset="1" stopColor="#54bae8"/>
      </linearGradient>
      <g id={id+'bank'}>
        <path d="M-66 7Q-74 -19 -45 -16Q-32 -47 -11 -28C4 -51 32 -43 32 -16C53 -24 72 -11 64 6Q51 24 33 19Q-3 35 -30 19Q-54 25 -66 7" fill="#fff"/>
        <path d="M-66 7Q-36 14 -30 2Q-11 24 8 3Q28 16 34 -2Q51 10 64 6Q51 24 33 19Q-3 35 -30 19Q-54 25 -66 7" fill="#cff1fc"/>
      </g>
      <g id={id+'isle'}>
        <path d="M-42 0L-32 24L-20 17L-2 46L12 22L24 30L41 0Z" fill="#615c83"/>
        <path d="M-42 0L-32 24L-20 17L-13 29L-9 2L-1 41L12 22L8 -2L24 30L41 0Z" fill="#b38c75"/>
        <ellipse rx="43" ry="15" fill="#219775"/>
        <ellipse cy="-6" rx="41" ry="14" fill="#b6da51"/>
        <path d="M-35 -1l-1 -9l6 4l5 -7v9M29 -6l6 -7l-1 10l6 -3" fill="#149b78"/>
      </g>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}sky)`}/>
    {range(47).map(i=><use key={i} href={'#'+id+'bank'} opacity={i%3?.84:.55}
      transform={at(side(i*18/46,.53+.44*Math.cos(i*2.4)),s*(.46+.25*(i%4)))}/>)}
    <g data-skyrail-landmark="airship" transform={at(side(1.69,.27),s)+' rotate(-11)'}>
      <path d="M-51 0L-57 -26L-34 -14L-29 10L-58 23Z" fill="#de4542"/>
      <path d="M-22 12L-14 26H16L25 11" fill="#fff4ce" stroke="#214b71" strokeWidth="2"/>
      <path d="M-14 21H14" stroke="#2974a6" strokeWidth="5" strokeDasharray="5 2"/>
      <ellipse rx="51" ry="21" fill="#fff7cf"/>
      <path d="M-51 0Q-2 17 51 0C43 26 -40 30 -51 0" fill="#1b9c98"/>
      <path d="M-33 -16Q-41 0 -33 16M33 -16Q41 0 33 16" fill="none" stroke="#ed5342" strokeWidth="7"/>
      <path d="M-47 -5Q-18 -22 40 -10" fill="none" stroke="#fff" strokeWidth="3"/>
    </g>
    <g transform={at(side(6.5,.851),s*.86)} data-skyrail-landmark="windmill">
      <use href={'#'+id+'isle'}/>
      <path d="M-15 -5L-11 -47H11L15 -5Z" fill="#fff8e1" stroke="#cf985d" strokeWidth="1.7"/>
      <path d="M-18 -45L0 -64L18 -45Z" fill="#e94540"/>
      <path d="M-5 -6V-17Q0 -23 5 -17V-6Z" fill="#245678"/>
      {range(4).map(i=><g key={i} transform={`translate(0 -41) rotate(${90*i+37})`}>
        <path d="M0 -7L0 -36H10L6 -7Z" fill="#fff" stroke="#317e9e" strokeWidth="1.5"/>
        <path d="M0 0V-36" stroke="#284673" strokeWidth="2.5"/>
        <path d="M0 -33H9" stroke="#ef5a3b" strokeWidth="5"/>
      </g>)}
      <circle cy="-41" r="4.6" fill="#ffb63d"/>
    </g>
    <g transform={at(side(6.5,.144),s*.8)} data-skyrail-landmark="waterfall">
      <use href={'#'+id+'isle'}/>
      <ellipse cy="-7" rx="31" ry="9" fill="#29c9e9"/>
      <path d="M-19 -5H17L26 64H-25Z" fill="#2ab8eb"/>
      <path d="M-13 -6L-19 56M0 -4L4 47M13 -5L20 55" stroke="#a9fffc" strokeWidth="5"/>
      <use href={'#'+id+'bank'} transform="translate(1 59) scale(.59)"/>
    </g>
    <g transform={at(side(11.53,.219),s*.8)} data-skyrail-landmark="windsock">
      <use href={'#'+id+'isle'}/>
      <path d="M-13 -5V-54" stroke="#244a75" strokeWidth="3"/>
      <circle cx="-13" cy="-54" r="3" fill="#ffb632"/>
      <path d="M-13 -45L-6 -52V-31Z" fill="#244a75"/>
      <path d="M-6 -52L44 -43V-32H-6Z" fill="#e7443d"/>
      <path d="M4 -50L14 -48V-32H4ZM24 -46L34 -45V-32H24Z" fill="#fff"/>
    </g>
    <g transform={at(side(15.3,.187),s*.91)} data-skyrail-landmark="rocket">
      <use href={'#'+id+'isle'}/>
      <path d="M-34 -6V-76H-21V-6L-34 -23L-21 -40L-34 -57L-21 -76M-33 -53H0M-33 -19H0" fill="none" stroke="#db4544" strokeWidth="3.5"/>
      <path d="M-11 -5L-12 -53Q-11 -70 0 -81Q11 -70 12 -53L11 -5Z" fill="#fffcdb" stroke="#326b8a" strokeWidth="1.8"/>
      <path d="M-11 -55Q-10 -74 0 -81Q10 -74 11 -55ZM-9 -26L-21 -5H-8ZM9 -26L21 -5H8Z" fill="#ed5144"/>
      <circle cy="-43" r="7" fill="#50bfff" stroke="#105576" strokeWidth="3"/>
      <path d="M-11 -16H11" stroke="#ffab38" strokeWidth="6"/>
      <path d="M-26 -5H26" stroke="#1c697d" strokeWidth="7"/>
    </g>
    <Span m={m} start={0} end={18} b={1}/>
    <Span m={m} start={5} end={8} b={-1}/>
  </g>;
}

export function SkyrailPad({m}:{m:Field}){
  return <g data-skyrail-landmark="launch-gate" transform={at(m.xy(14.76))+(m.wide?' rotate(90)':'')}>
    {[-1,1].map(d=><g key={d} transform={`translate(${29*d} 0)`}>
      <path d="M-6 4V-31H6V4Z" fill="#d53c42"/>
      <path d="M-6 0L6 -10L-6 -20L6 -30" fill="none" stroke="#fff8d1" strokeWidth="3"/>
      <rect x="-9" y="-2" width="18" height="9" rx="2" fill="#36457a"/>
    </g>)}
    <rect x="-40" y="-38" width="80" height="14" rx="3" fill="#127f86" stroke="#254774" strokeWidth="3"/>
    <path d="M-30 -31H32" stroke="#ffcf49" strokeWidth="6" strokeDasharray="6 5"/>
  </g>;
}
