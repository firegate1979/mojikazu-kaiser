type Point=[number,number];
type Field={
  W:number;H:number;wide:boolean;
  xy:(t:number,b?:number)=>Point;
  side:(t:number,d:number,b?:number)=>Point;
  path:(a:number,b:number,d?:number,branch?:number)=>string;
};
const each=(n:number)=>Array.from({length:n},(_,i)=>i);
const colors=['#ef4342','#ffb627','#188ed5','#22bba5','#fb7999'];

// Static, cheap book illustration. The common layer adds the real track,
// numbered signs, one moving train and the seven event pins on top.
export function ToyFactory({m,id}:{m:Field;id:string}) {
  const {W,H,wide,xy,side,path}=m;
  const span=wide?H:W,scale=Math.min(1.17,span/301);
  const at=([x,y]:Point,s=1)=>'translate('+x+' '+y+') scale('+s*scale+')';
  const edge=(t:number,f:number):Point=>wide?[xy(t)[0],f*H]:[f*W,xy(t)[1]];
  const gear='#'+id+'cog';
  return <g data-layer="toy-factory">
    <defs>
      <pattern id={id+'tiles'} width="158" height="90" patternUnits="userSpaceOnUse">
        <rect width="158" height="90" fill="#f9cd8b"/>
        <path d="M1 1H157V44H1ZM1 46H77V89H1ZM80 46H157V89H80Z" fill="#ffe0ad"/>
        <path d="M8 9H96M90 53H117" strokeWidth="3" stroke="#fff0d9"/>
      </pattern>
      <g id={id+'cog'}>
        {each(12).map(i=><g key={i} transform={'rotate('+30*i+')'}>
          <rect x="-4" y="-39" width="8" height="10" rx="2" fill="currentColor"/>
          {i%2===0&&<path d="M0 0V-30" stroke="#fda729" strokeWidth="6"/>}
        </g>)}
        <circle r="28" stroke="currentColor" strokeWidth="9" fill="none"/>
        <circle r="10" fill="#fff1b6" stroke="currentColor" strokeWidth="5"/>
        <circle r="4" fill="#2e5269"/>
      </g>
      <g id={id+'block'}>
        <path d="M-22 16H15L28 6V-26H-6L-22 -14Z" fill="#8e4f3d" opacity=".43"/>
        <path d="M-18 13V-16L-7 -24H21V5L11 13Z" fill="currentColor"/>
        <path d="M-18 -16L-7 -24H21L11 -16Z" fill="white" opacity=".46"/>
        <path d="M11 -16L21 -24V5L11 13Z" fill="#193552" opacity=".35"/>
        <path d="M-4 -12L-1 -6L6 -5L1 0L2 7L-4 4L-10 7L-9 0L-14 -5L-7 -6Z" fill="#fff3cd"/>
        <ellipse cx="-4" cy="-21" rx="5" ry="3" fill="currentColor"/>
        <ellipse cx="9" cy="-21" rx="5" ry="3" fill="currentColor"/>
      </g>
    </defs>
    <rect width={W} height={H} fill={'url(#'+id+'tiles)'}/>
    <path d={path(0,18,0,0)} stroke="#f8bc78" strokeWidth="33" fill="none"/>
    {each(20).map(i=><g key={i} transform={at(edge(.37+i*.89,i%2?.11:.89),.95)} color={colors[i%5]}>
      <use href={'#'+id+'block'}/>
      {i%3===0&&<use href={'#'+id+'block'} color={colors[(i+1)%5]} y="-28"/>}
    </g>)}
    <g data-toy-landmark="wheel" transform={at(edge(2.25,.276),1.29)}>
      <path d="M-22 45L0 0L22 45M-27 45H27" stroke="#2862ae" strokeWidth="6" fill="none"/>
      <use href={gear} color="#ef4d35"/>
      {each(6).map(i=><g key={i} transform={'rotate('+60*i+') translate(0 -30) rotate('+-60*i+')'}>
        <path d="M-7 4L0 -5L7 4" stroke="#406589" strokeWidth="2" fill="none"/>
        <path d="M-8 3H8Q8 15 0 15Q-8 15 -8 3" fill={colors[i%5]} stroke="#fff6c8" strokeWidth="1.6"/>
      </g>)}
    </g>
    <g data-toy-landmark="race" fill="none">
      <path d={path(.12,3.97,span*.19)} stroke="#2260aa" strokeWidth="15"/>
      <path d={path(.12,3.97,span*.19)} stroke="#62dfd8" strokeWidth="9"/>
      <g transform={at(side(1.98,span*.19),1.2)}>
        <circle r="12" fill="#ef423f" stroke="#8f4032" strokeWidth="1.5"/>
        <path d="M-9 -8Q-8 3 9 8L11 3Q1 1 -3 -11Z" fill="#fff9e0"/>
        <circle cx="-3" cy="-6" r="2.8" fill="white"/>
      </g>
    </g>
    <g data-toy-landmark="fork">
      <use href={gear} color="#1f77c1" transform={at(edge(6.5,.205),1.42)}/>
      {each(6).map(i=><path key={i} fill="none" stroke={colors[i%5]} strokeWidth="30"
        strokeLinecap="butt" d={path(5.3+.4*i,5.7+.4*i,0,1)}/>)}
    </g>
    <g data-toy-landmark="ribbon" transform={at(xy(14.58),1.16)+(wide?' rotate(90)':'')}>
      <path d="M-44 21V-32H44V21H20V-14H-20V21Z" fill="#f14d45" stroke="#ac3a34" strokeWidth="2"/>
      <path d="M-33 20V-27M33 20V-27M-44 0H-21M21 0H44" stroke="#ffcd33" strokeWidth="6"/>
      <rect x="-49" y="-37" width="98" height="14" rx="3" fill="#c73541"/>
      <path d="M0 -25V-38C-19 -69 -39 -39 0 -38C19 -69 39 -39 0 -38" stroke="#ffca25" strokeWidth="7" fill="none"/>
    </g>
  </g>;
}
