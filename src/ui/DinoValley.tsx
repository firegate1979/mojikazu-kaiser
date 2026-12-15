/** Static low-cost SVG art for the same authored stops as Dino.ts. The
 * train, fork markers and number plates belong to the shared RailDiorama. */
type XY = [number,number];
type Field = {
  W:number; H:number; wide:boolean;
  xy:(t:number,b?:number)=>XY;
  path:(from:number,to:number,offset?:number,b?:number)=>string;
};
const series = (n:number)=>Array.from({length:n},(_,i)=>i);
const at = ([x,y]:XY,s=1)=>`translate(${x} ${y}) scale(${s})`;

function LongNeck({calf=false}:{calf?:boolean}) {
  const body=calf?'#ffa033':'#27babc', edge=calf?'#ad4931':'#106080';
  return <g data-sauropod={calf?'calf':'parent'} stroke={edge} strokeWidth="1.7">
    <ellipse cy="1" rx="34" ry="8" fill="#234c3d" opacity=".32" stroke="none"/>
    <path fill={edge} d="M-17 -16L-19 0H-11L-5 -17M4 -19L7 0H15L13 -20Z"/>
    <path fill="#ffbe42" d="M-28 -23Q-28 -40 -20 -34Q-17 -49 -9 -38Q-5 -50 1 -38Q8 -48 11 -32M13 -49Q4 -62 15 -60Q11 -74 23 -69Q26 -84 32 -69Z"/>
    <path fill={body} d="M-24 -29Q-14 -44 4 -35C16 -31 4 -72 25 -72C37 -72 43 -68 43 -61Q42 -52 29 -55C21 -53 34 -9 16 -9L17 0H8L5 -11H-9L-11 0H-20L-19 -14Q-50 -16 -52 -34Q-41 -25 -24 -29Z"/>
    <path fill={calf?'#ffeb8e':'#b0f9d7'} stroke="none" d="M-19 -21Q10 -12 16 -26Q19 -32 21 -42Q26 -10 7 -13Q-10 -12 -19 -21Z"/>
    <path d="M34 -59Q37 -57 41 -60" fill="none"/>
    <circle cx="27" cy="-64" r="4.3" fill="#fffbe8" stroke="none"/>
    <circle cx="28" cy="-64" r="2.35" fill="#182b43" stroke="none"/>
    <path d="M22 -58h4" stroke="#ff966d" strokeWidth="3"/>
    <path d="M-18 -29h1M-10 -31h1M-2 -28h1" strokeWidth="4"/>
  </g>;
}

export function DinoValley({m,id}:{m:Field;id:string}) {
  const {W,H,wide,xy,path}=m;
  const cross=wide?H:W, s=Math.min(1.05,cross/275);
  const [x,y]=xy(6.5,0);
  const lane=(d:number):XY=>wide?[x,y+cross*d]:[x+cross*d,y];
  const water = wide ? `M${x} ${y-cross*.26}q70 6 72 ${cross*.28}t104 ${cross*.62}`
    : `M${x-cross*.28} ${y}q12 -68 ${cross*.32} -90t${cross*.6} -120`;
  const [px,py]=xy(2);
  const family:XY=wide?[px,H*.36]:[W*.225,py];
  return <g data-layer="dino-valley">
    <defs>
      <linearGradient id={id+'moss'} x2={wide?'0':'1'} y2={wide?'1':'0'}>
        <stop stopColor="#276758"/><stop offset=".24" stopColor="#77bf70"/>
        <stop offset=".57" stopColor="#b0d675"/><stop offset="1" stopColor="#488860"/>
      </linearGradient>
      <g id={id+'fern'}>
        <ellipse rx="18" ry="5" fill="#134d46" opacity=".25"/>
        <path d="M0 0Q-8 -18 -23 -14L-16 -8L-17 -12L-10 -6L-11 -10Z M0 0Q-4 -12 -1 -22Q7 -14 0 0Q12 -22 22 -16L15 -10L16 -14L10 -7L10 -11Z" fill="#166150"/>
        <path d="M0 0Q-6 -23 -14 -21L-10 -12L-11 -16ZM0 0Q4 -24 12 -22L9 -13L9 -17ZM0 0Q-13 -10 -22 -4L-14 -2L-15 -5Z" fill="#b4df58"/>
      </g>
      <g id={id+'cycad'}>
        <path d="M-15 4L-5 -5L-4 -31H3L6 0L15 5Z" fill="#865639"/>
        <path d="M-4 -8L4 -6M-4 -16L4 -14M-4 -24L4 -22" stroke="#d49448" strokeWidth="3"/>
        <path d="M0 -30Q-22 -45 -32 -18L-21 -24L-22 -20L-14 -24L-16 -21ZM0 -30Q7 -51 29 -20L20 -25L23 -19L12 -26L11 -22Z" fill="#125b43"/>
        <path d="M0 -30Q-5 -55 -25 -47L-20 -41L-23 -44L-12 -39L-16 -40ZM0 -30Q21 -60 37 -34L21 -37L25 -33L16 -36L18 -33Z" fill="#75ae39"/>
        <path d="M0 -30Q-16 -40 -15 -8L-8 -16L-8 -13L-4 -23ZM0 -30Q12 -37 18 -10L11 -17L12 -13Z" fill="#adcf43"/>
        <circle cx="-2" cy="-29" r="4" fill="#ffba35"/>
        <circle cx="4" cy="-26" r="3.3" fill="#ff7c35"/>
      </g>
      <g id={id+'pillar'}>
        <ellipse rx="22" ry="6" fill="#376448" opacity=".58"/>
        <path d="M-13 0V-32L11 -35V0Z" fill="#826b52"/>
        <path d="M-13 -3V-31H6V-3Z" fill="#d3a764"/>
        <path d="M-9 -25H2V-8H-9Z" fill="#21675b"/>
        <path d="M-4 -23L0 -17L-4 -10L-8 -17Z" fill="#edae49"/>
        <path d="M-16 -29V-37H14V-30L8 -31L9 -17L2 -31Z" fill="#356a42"/>
        <use href={'#'+id+'fern'} x="15" y="3"/>
      </g>
      <g id={id+'track'}>
        <path d="M-4 -2Q-9 -8 -8 -11Q-4 -12 -2 -6Q-3 -14 0 -14Q3 -14 2 -6Q7 -13 9 -10L5 -3Q6 4 1 5Q-5 5 -4 -2Z" fill="#6b7c46"/>
        <path d="M-3 0Q0 5 4 -1" fill="none" stroke="#dfda86" strokeWidth="1.7"/>
      </g>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}moss)`}/>
    {series(35).map(i=>{
      const u=(i+.5)/35, v=(i%2 ? .16:.85)+.13*Math.sin(i*3.26);
      return <g key={i} transform={at(wide?[u*W,v*H]:[v*W,u*H],.76+i%3*.28)}>
        <path d="M-44 -6 -29 -23 7 -18 25 -29 52 -10 49 8 11 16 -33 11Z" fill="#225f4d" opacity=".36"/>
        <path d="M-44 -12 -29 -27 7 -22 25 -33 52 -14 49 2 11 10 -33 5Z" fill={i%3?'#5f9e5b':'#94c562'}/>
        <use href={'#'+id+(i>22 && i%3!==1 ? 'pillar' : i%5===0 || i%5===3 ? 'cycad' : 'fern')}/>
        {i%3===0 && <use href={'#'+id+'fern'} x="-26" y="4"/>}
      </g>;
    })}
    <g fill="none">
      <path d={path(0,18,0,0)} stroke="#ddda8c" opacity=".64" strokeWidth="68"/>
      <path d={water} stroke="#3b7363" strokeWidth="46"/>
      <path d={water} stroke="#2298ab" strokeWidth="40"/>
      <path d={water} stroke="#62dada" strokeWidth="31"/>
      <path d={water} stroke="#bffbed" strokeDasharray="7 13" strokeWidth="3"/>
      <path d={path(7.82,8.68)} stroke="#704232" strokeWidth="24"/>
      <path d={path(7.82,8.68)} stroke="#f4ba55" strokeWidth="21" strokeDasharray="7 2"/>
    </g>
    {series(11).map(i=>{
      const [a,b]=xy(8.32+i*.48);
      const off=cross*(i%2 ? .28:.21);
      return <use key={i} href={'#'+id+'track'} transform={at(wide?[a,b+off]:[a-off,b],s*1.34)+` rotate(${wide?78:-12})`}/>;
    })}
    <g data-dino-landmark="family" transform={at(family,s)}>
      <LongNeck/>
      <g transform="translate(45 24) scale(.57)"><LongNeck calf/></g>
    </g>
    <g data-dino-landmark="falls" transform={at(lane(-.345),s*.89)}>
      <path d="M-40 15 -34 -27 -19 -43 24 -35 39 16Z" fill="#42635e"/>
      <path d="M-40 9 -34 -28 -20 -38 -13 -22 -20 0Z M16 5L22 -32 35 -15 40 9Z" fill="#9d9671"/>
      <path d="M-36 -26 -22 -45 23 -39 31 -28 7 -26Z" fill="#90c354"/>
      <ellipse cy="13" rx="40" ry="14" fill="#278da8"/>
      <path d="M-16 -28H16Q12 -8 25 11Q-2 19 -25 11Q-13 4 -16 -28" fill="#8df2ed"/>
      <path d="M-10 -26Q-8 -2 -15 6M8 -25L11 4M0 -11V9M-29 12Q-24 7 -15 10T7 10T27 12" stroke="#ecffff" strokeWidth="4" fill="none"/>
      <use href={'#'+id+'fern'} x="-34" y="-25"/>
    </g>
    <g data-dino-landmark="nest" transform={at(lane(.345),s*.89)}>
      <ellipse cy="8" rx="39" ry="18" fill="#665433"/>
      <use href={'#'+id+'fern'} x="25" y="0"/>
      {[-1,1,0].map(i=><g key={i} transform={`translate(${i*18} ${i?0:-6}) rotate(${16*i})`}>
        <path d="M0 -20C-8 -20 -14 -4 -11 7C-8 17 9 16 11 7C14 -4 8 -20 0 -20Z" fill="#fff3c0" stroke="#9b7542" strokeWidth="1.6"/>
        <path d="M-4 1h1M2 -11h1M5 6h1" stroke={i<0?'#ec8a3a':'#2aa1a5'} strokeWidth="5"/>
      </g>)}
      <path d="M-34 9Q0 27 35 9M-27 10Q-8 25 22 17" stroke="#d89844" strokeWidth="5" fill="none"/>
      <use href={'#'+id+'fern'} x="-32" y="19"/>
    </g>
  </g>;
}

export function DinoArch({m}:{m:Field}) {
  return <g data-dino-landmark="ruins" transform={at(m.xy(14.6))+ (m.wide?' rotate(90)':'')}>
    {[-1,1].map(i=><g key={i} transform={`translate(${i*26} 0)`}>
      <path d="M-9 9V-29H9V9Z" stroke="#5f614c" fill="#b09f71" strokeWidth="2"/>
      <path d="M-5 6V-28" stroke="#eee1a8" strokeWidth="5"/>
      <path d="M-9 -17H9M-9 -6H9" stroke="#75684d" strokeWidth="2"/>
      <path d="M-12 10H12V4H-12Z" fill="#807857"/>
      <path d="M-1 -21L5 -11L-1 -2L-7 -11Z" fill="#128773" stroke="#ffd468" strokeWidth="2"/>
    </g>)}
    <path d="M-41 -24V-39H41V-24Z" stroke="#595842" fill="#cab581" strokeWidth="2"/>
    <path d="M-42 -36V-43H42V-37L30 -35L28 -16L25 -35H-18L-23 -26L-25 -36Z" fill="#397f4b"/>
    <circle cy="-33" r="12" fill="#12595b" stroke="#ffcd54" strokeWidth="3"/>
    <g fill="#ffdc7a">
      <ellipse cy="-30" rx="4.5" ry="4"/>
      <circle cx="-5" cy="-36" r="2"/><circle cy="-38" r="2"/><circle cx="5" cy="-36" r="2"/>
    </g>
  </g>;
}
