/** Static picture-book reef. The shared board adds the rolling stock, both
 * branches, seven event pins and all station labels on the very same path. */
type XY=[number,number];
type Field={
  W:number;H:number;wide:boolean;
  xy:(t:number,b?:number)=>XY;
  side:(t:number,d:number,b?:number)=>XY;
  path:(a:number,b:number,d?:number,lane?:number)=>string;
};
const series=(n:number)=>Array.from({length:n},(_,i)=>i);
const move=([x,y]:XY,s=1)=>'translate('+x+' '+y+') scale('+s+')';

export function AbyssReef({m,id}:{m:Field;id:string}){
  const {W,H,wide,xy,path,side}=m;
  const span=wide?H:W,scale=Math.min(1.13,span/313);
  const spot=(t:number,f:number):XY=>wide?[xy(t)[0],f*H]:[f*W,xy(t)[1]];
  return <g data-layer="abyss-reef">
    <defs>
      <linearGradient id={id+'deep'} x2={wide?'0':'1'} y2={wide?'1':'0'}>
        <stop stopColor="#0c305c"/><stop offset=".43" stopColor="#167aa5"/>
        <stop offset=".65" stopColor="#126398"/><stop offset="1" stopColor="#0d3458"/>
      </linearGradient>
      <g id={id+'coral'}>
        <path d="M-36 11L-42 -1L-26 -16L13 -17L37 -4L31 13L9 20L-18 18Z" fill="#144467"/>
        <path d="M-36 3L-42 -5L-26 -17L13 -21L37 -9L31 4L8 11L-18 10Z" fill="#329698"/>
        <path d="M-11 5Q-9 -6 -28 -9Q-15 -12 -10 -6Q-5 -18 0 -18L-4 3ZM11 4Q12 -12 17 -19L19 -7L28 -12L23 3Z" fill="#63dcc1"/>
        <path d="M0 2V-30M-1 -10L-13 -18V-25M1 -5L12 -14V-23M-13 -18L-20 -19M12 -14H19" stroke="currentColor" fill="none" strokeLinecap="round" strokeWidth="5"/>
        <path d="M0 -30H1M-13 -25H-12M12 -23H13" stroke="#ffeb9a" strokeWidth="5" strokeLinecap="round"/>
      </g>
      <g id={id+'jelly'}>
        <path d="M-12 -3Q-18 6 -10 13T-13 30M-4 -3Q-11 6 -4 13T-4 24M5 0Q0 6 5 13T6 32M13 -2Q7 5 15 11T11 24" stroke="currentColor" strokeWidth="3" fill="none"/>
        <path d="M-19 0C-18 -32 19 -32 19 0Q11 7 6 1Q0 7 -6 1Q-13 7 -19 0" fill="currentColor" stroke="#e0ffff" strokeWidth="2.3"/>
        <circle cx="-8" cy="-14" r="3" fill="#fff"/>
        <path d="M-4 -6H-3M5 -6H6" stroke="#14334d" strokeWidth="4" strokeLinecap="round"/>
      </g>
    </defs>
    <rect width={W} height={H} fill={'url(#'+id+'deep)'}/>
    {series(31).map(i=>{
      const u=(i+.5)/31,v=(i%2?.11:.89)+.064*Math.sin(i*2.39);
      return <g key={i} transform={move(wide?[W*u,H*v]:[W*v,H*u],scale*(.82+.19*(i%3)))}>
        <use href={'#'+id+'coral'} color={['#ff5b8b','#ffae43','#aa91ff'][i%3]}/>
        <g stroke="#97f9ff" strokeWidth="1.5" fill="none" opacity=".76">
          <circle cx="22" cy="-28" r="4"/>
          <circle cx="26" cy="-43" r="2"/>
          <circle cx="13" cy="-52" r="6"/>
        </g>
      </g>;
    })}
    <g data-abyss-landmark="gallery" fill="none">
      {[[.53,3.79,8],[8.87,12.56,9],[14.43,15.78,3]].map(([a,b,n])=><g key={a}>
        <path d={path(a,b)} stroke="#baffff" opacity=".28" strokeWidth="47"/>
        {[-1,1].map(s=><path key={s} d={path(a,b,s*23)} stroke="#71eaea" strokeWidth="3"/>)}
        {series(n+1).map(i=>{
          const t=a+(b-a)*i/n;
          const [x,y]=xy(t),[u,v]=xy(t+.04);
          return <path key={i} d={'M'+side(t,-23)+' Q'+(x+9*(u-x))+','+(y+9*(v-y))+' '+side(t,23)}
            stroke="#cbfffd" opacity=".83" strokeWidth="3.6"/>;
        })}
      </g>)}
    </g>
    <g data-abyss-landmark="manta" transform={move(spot(2,.244),scale*1.14)+' rotate(-12)'}>
      <path d="M0 -9Q-15 -39 10 -56Q25 -70 13 -80" stroke="#6de6fa" strokeWidth="3" fill="none"/>
      <path d="M0 -20Q-11 -9 -55 -20Q-41 4 -19 12Q-19 25 -12 20L-8 14H8L12 20Q19 25 19 12Q41 4 55 -20Q11 -9 0 -20Z" fill="#235da4" stroke="#99fffb" strokeWidth="3.3"/>
      <path d="M-53 -18Q-33 4 -18 5L-11 12Q0 19 11 12L18 5Q33 4 53 -18Q39 4 18 11L14 20Q10 15 7 15Q0 20 -7 15L-15 20L-18 11Q-39 4 -53 -18" fill="#99fffb"/>
      <path d="M-26 -8L-17 -4M26 -8L17 -4" fill="none" stroke="#66e9ff" strokeDasharray="2 6" strokeLinecap="round" strokeWidth="4"/>
      {[-1,1].map(s=><g key={s} transform={'translate('+s*9+' 5)'}>
        <circle r="5" fill="#fff"/><circle r="3" fill="#1a214b"/><circle r="1.3" cy="-1.1" fill="#fff"/>
      </g>)}
      <path d="M-5 10Q0 15 5 10" fill="none" stroke="#152346" strokeWidth="1.8"/>
    </g>
    <g data-abyss-landmark="shipwreck" transform={move(spot(6.5,wide?.132:.112),scale*.76)+' rotate(-17)'}>
      <path d="M-36 -2L-21 19H22L39 -2Z" fill="#b2462c" stroke="#ffbd56" strokeWidth="4"/>
      <path d="M-4 -4L3 -43M-21 -29H17" stroke="#ffdd8e" strokeWidth="3"/>
      <path d="M3 -43L20 -37L1 -34Z" fill="#ff4d71"/>
      <path d="M-19 -28H16L21 -9L13 -10L8 -17L4 -8H-21Z" fill="#ffefca"/>
      <path d="M-14 -27L-17 -9M-3 -27L-6 -9M8 -27L7 -18" stroke="#fe7c54" strokeWidth="5.7"/>
      {[-1,0,1].map(s=><circle key={s} cx={s*14} cy="8" r="4.3" fill="#18354d" stroke="#ffdb74" strokeWidth="2"/>)}
    </g>
    <g data-abyss-landmark="jellies">
      {[-1,1,0].map(i=><use key={i} href={'#'+id+'jelly'} color={i?'#4ddcc5':'#ff8acb'}
        transform={move(spot(6.5+i*.55,i?.815:.72),scale*(i?.76:1.09))}/>)}
    </g>
    <g data-abyss-landmark="dome" transform={move(spot(16.62,.215),scale)}>
      <path d="M-38 11V0H38V11Q0 26 -38 11" fill="#153956" stroke="#ffb63c" strokeWidth="3"/>
      <path d="M-35 0A35 35 0 0 1 35 0Q0 15 -35 0Z" fill="#34c6d8" stroke="#b6ffff" strokeWidth="2.5"/>
      <path d="M-18 5Q-18 -35 0 -35Q18 -35 18 5M0 -35V7M-32 -13Q0 -4 32 -13" stroke="#cffefa" strokeWidth="2" fill="none"/>
      <circle cy="-34" r="6" fill="#ffc755"/>
    </g>
  </g>;
}

export function AbyssHatch({m}:{m:Field}){
  const t=14.35,[x,y]=m.xy(t),[u,v]=m.xy(t+.05);
  return <g data-abyss-landmark="hatch" transform={'translate('+x+' '+y+') rotate('+Math.atan2(v-y,u-x)*180/Math.PI+')'}>
    <ellipse rx="19" ry="37" stroke="#f8a72d" fill="none" strokeWidth="12"/>
    <ellipse rx="18" ry="36" stroke="#24557e" fill="none" strokeWidth="8"/>
    <ellipse rx="13" ry="31" stroke="#9fffff" fill="none" strokeWidth="2.8"/>
    {series(14).map(i=><circle key={i} cx={18*Math.cos(i*Math.PI/7)} cy={36*Math.sin(i*Math.PI/7)} r="2.6" fill={i%2?'#ffe49b':'#c5ffff'}/>)}
  </g>;
}
