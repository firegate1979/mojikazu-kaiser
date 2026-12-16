// Static fallback for low-power devices and WebGL loss. RailDiorama draws
// all rails, moving trains and fixed labels over this same logical itinerary.
type Point=[number,number];
type Field={W:number;H:number;wide:boolean;xy:(t:number,b?:number)=>Point};
const at=([x,y]:Point,s=1)=>`translate(${x} ${y}) scale(${s})`;
const range=(n:number)=>Array.from({length:n},(_,i)=>i);

export function MoonBase({m,id}:{m:Field;id:string}) {
  const {W,H,wide,xy}=m, cross=wide?H:W, s=Math.min(cross/300,1.28);
  const side=(t:number,d:number):Point=>{
    const [x,y]=xy(t,0);
    return wide?[x,H*d]:[W*d,y];
  };
  const earth=side(wide?16.24:17.54,.23),dish=side(wide?17.64:16.24,.25);
  const heading=Math.atan2(earth[0]-dish[0],dish[1]-earth[1])*180/Math.PI;
  return <g data-layer="moon-base">
    <defs>
      <linearGradient id={id+'-mare'} x2={wide?'0':'1'} y2={wide?'1':'0'}>
        <stop stopColor="#252955"/><stop offset=".12" stopColor="#939eca"/>
        <stop offset=".53" stopColor="#e6ebfa"/><stop offset="1" stopColor="#9ea9cc"/>
      </linearGradient>
      <radialGradient id={id+'-globe'} cx=".3" cy=".27" r=".79">
        <stop stopColor="#76efff"/><stop offset=".54" stopColor="#168beb"/><stop offset="1" stopColor="#202970"/>
      </radialGradient>
      <g id={id+'-crater'}>
        <ellipse cx="3" cy="4" rx="48" ry="32" fill="#797eae" opacity=".54"/>
        <ellipse rx="47" ry="32" fill="#dce4fa"/>
        <ellipse rx="37" ry="25" fill="#7e8bb0"/>
        <ellipse cx="4" cy="5" rx="31" ry="18" fill="#a7b2d2"/>
        <path d="m-9 9 5-12L6 5l7 1 4 6Z" fill="#d2dbef"/>
        <path d="m-4-3 5 14 16 1-4-6-7-1Z" fill="#7b87ad"/>
      </g>
      <g id={id+'-collector'} stroke="#34416d" strokeLinejoin="round">
        <path d="M0 19V-2" strokeWidth="5"/><path d="M-33 1-20-17H33L20 1Z" fill="#4257b4" strokeWidth="2"/>
        <path d="M-26-8H26M-20 1-7-17M-7 1 6-17M6 1 19-17" stroke="#8ee6ff"/>
        <path d="M-7 18H7" strokeWidth="4"/>
      </g>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}-mare)`}/>
    {range(78).map(i=>{
      const u=(i+.32*Math.sin(i*1.6))/78,v=.039+.034*Math.cos(i*2.4);
      return <circle key={i} cx={W*(wide?u:v)} cy={H*(wide?v:u)} r={i%5?.92:1.7} fill="#fffce2"/>;
    })}
    {[[1,.27,1.07],[2.6,.89,.53],[3.5,.32,1.39],[4.6,.19,.48],[5,.9,.7],[8.5,.79,1.13],[9,.19,.45],[10,.68,.63],[11.2,.17,1.34],
      [12.37,.8,.74],[13.39,.36,.8],[14,.86,.71],[15.1,.22,.49],[17.1,.85,.99]].map(([t,d,k],i)=>
      <use key={i} href={'#'+id+'-crater'} transform={at(side(t,d),k*s)}/>)}
    {[[.4,.83],[2,.21],[4,.83],[8.21,.2],[10.84,.79],[12.71,.22],[14.24,.19]].map(([t,d],i)=>
      <use key={i} href={'#'+id+'-collector'} transform={at(side(t,d),s)}/>)}
    <g transform={at(side(6.6,.84),s)} data-moon-landmark="observatory">
      <ellipse cy="15" rx="38" ry="11" fill="#727fa7"/>
      <path d="M-30 10V-3a30 30 0 0 1 60 0v13Q0 25-30 10Z" fill="#fcfeff" stroke="#414c7f" strokeWidth="3"/>
      <path d="M-16-29Q-5-30 2-34Q20-16 15 2L-1 2Z" fill="#18335b"/>
      <path d="M-29-4Q0 6 29-4V7Q0 16-29 7Z" fill="#128fba"/>
      <path d="M-30 10Q0 20 30 10" fill="none" stroke="#ffac3e" strokeWidth="4"/>
      <g transform="rotate(-29 3 -22)">
        <path d="M-2-17H45V-30H-2Z" fill="#67d4f6" stroke="#213461" strokeWidth="2"/>
        <ellipse cx="44" cy="-23.5" rx="6" ry="9" stroke="#ffc253" strokeWidth="4" fill="#184278"/>
      </g>
    </g>
    <g transform={at(side(6.46,.2),s)} data-moon-landmark="rover">
      <path d="M-42 2V-38H2V2Z" fill="#445886" stroke="#fbfaff" strokeWidth="7"/>
      <path d="M-48-38H8" stroke="#ff9851" strokeWidth="8"/>
      <path d="M-28 0H2L31 28H-9Z" fill="#7e8caf"/>
      <g transform="translate(6 9) rotate(-12)" stroke="#23375f" strokeWidth="3">
        <path d="M-26 3V-12H25V3Z" fill="#ffb93e"/>
        <path d="M10-12V-28M-17-12V-28" strokeWidth="4"/>
        <path d="M-21-31L-16-26M-1-40H22V-27H-1Z" fill="#273857" stroke="#fbfeff"/>
        <path d="M5-36V-31M16-36V-31" stroke="#96faff"/>
        {[-18,0,18].map(x=><circle key={x} cx={x} cy="5" r="7" fill="#f2b339" strokeWidth="6"/>)}
      </g>
    </g>
    <g transform={at(earth,s)} data-moon-landmark="earth">
      <circle r="50" fill="#535da9"/><circle r="43" fill={`url(#${id}-globe)`} stroke="#9afbff" strokeWidth="3"/>
      <path d="M-33-19-14-35 7-30 21-20 15-11-1-7-6 2-19-4-32-4ZM-12 19 1 11 16 16 14 27-7 31Z" fill="#7ee5a9"/>
      <path d="M-31-15Q-16-22-1-17M9 0Q24 5 31-4M-31 14-20 11" stroke="#f3fcff" strokeWidth="4" strokeLinecap="round" fill="none"/>
    </g>
    <g transform={at(dish,s)} stroke="#37547e" strokeWidth="3" data-moon-landmark="dish">
      <path d="M-8 20 0-9 8 20ZM-16 21H16" fill="#d1dbf4"/>
      <g transform={`rotate(${heading})`}>
        <path d="M-31-18Q0 25 31-18Z" fill="#fafcff"/>
        <path d="M-24-18 0-39 24-18Z" fill="none"/><circle cy="-39" r="6" stroke="none" fill="#ffb238"/>
        <path d="M-11-49Q0-56 11-49M-16-58Q0-69 16-58" stroke="#128fba" fill="none" strokeLinecap="round"/>
      </g>
    </g>
  </g>;
}

export function MoonDock({m}:{m:Field}) {
  return <g data-moon-landmark="airlock" transform={at(m.xy(14.83))+(m.wide?' rotate(90)':'')}>
    <path d="M-30 7V-21L-20-33H20L30-21V7" stroke="#273753" strokeWidth="15" fill="none"/>
    <path d="M-30 7V-21L-20-33H20L30-21V7" stroke="#e3edfa" strokeWidth="10" fill="none"/>
    <path d="M-30-6V-18M30-6V-18M-17-33H17" stroke="#038dbb" strokeWidth="6"/>
    {[-1,1].map(i=><circle key={i} cx={22*i} cy="-30" r="5" fill="#ffbd3b" stroke="#384370" strokeWidth="2"/>)}
  </g>;
}
