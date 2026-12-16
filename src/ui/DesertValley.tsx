// The rail, its fixed plates, flags and event pins are owned by RailDiorama.
type Point=[number,number];
type Field={W:number;H:number;wide:boolean;xy:(t:number,b?:number)=>Point;
  path:(from:number,to:number,offset?:number,b?:number)=>string};
const series=(n:number)=>Array.from({length:n},(_,i)=>i);
const at=([x,y]:Point,s=1)=>`translate(${x} ${y}) scale(${s})`;

export function DesertValley({m,id}:{m:Field;id:string}) {
  const {W,H,wide,xy,path}=m, cross=wide?H:W, s=Math.min(cross/287,1.25);
  const side=(t:number,d:number):Point=>{
    const [x,y]=xy(t,0);
    return wide?[x,H*d]:[W*d,y];
  };
  return <g data-layer="desert-valley">
    <defs>
      <linearGradient id={id+'sand'} x2={wide?'0':'1'} y2={wide?'1':'0'}>
        <stop stopColor="#d97e46"/><stop offset=".4" stopColor="#ffde88"/>
        <stop offset=".65" stopColor="#ffd679"/><stop offset="1" stopColor="#ea9755"/>
      </linearGradient>
      <g id={id+'pyramid'}>
        <path d="M-47 3L0 -57L87 0L17 14Z" fill="#b3573c"/>
        <path d="M-47 3L0 -57L16 13Z" fill="#ffdf8d"/>
        <path d="M16 13L0 -57L46 1Z" fill="#d67a3b"/>
        <path d="M-37 -9L13 -1L37 -9M-29 -20L10 -14L29 -20M-21 -30L7 -27L21 -30" fill="none" stroke="#b76837" strokeWidth="1.4"/>
        <path d="M-14 -39L5 -36L14 -39L0 -57Z" fill="#115978"/>
        <path d="M-8 -47L3 -45L8 -47L0 -57Z" fill="#ffcc28"/>
        <path d="M-25 7V-12L-9 -10V10Z" fill="#212c5d" stroke="#efab4b" strokeWidth="4"/>
        <path d="M-29 -12L-5 -9" stroke="#138f93" strokeWidth="4"/>
      </g>
      <g id={id+'dune'}>
        <path d="M-63 11Q-20 -25 1 -21L65 9Q0 26 -63 11" fill="#ffcd71"/>
        <path d="M-61 10Q-6 -43 62 8Q21 -9 -61 10" fill="#dc8447"/>
        {series(4).map(i=><path key={i} d={`M-52 ${10+i}Q0 ${i*6-16} 55 ${8+i}`}
          fill="none" stroke="#ffedaa" strokeWidth="1.6"/>)}
      </g>
      <g id={id+'pillar'}>
        <path d="M-9 0L3 -31L34 -7L9 0Z" fill="#955037" opacity=".51"/>
        <path d="M-7 0L-5 -35L0 -43L5 -35L7 0Z" fill="#ffecad" stroke="#a55438" strokeWidth="1.4"/>
        <path d="M-6 -30H6M-7 -6H7M0 -23V-12" stroke="#125d78" strokeWidth="4"/>
        <path d="M-8 -2H8" stroke="#08aa9c" strokeWidth="4"/>
      </g>
      <g id={id+'palm'}>
        <path d="M0 0Q4 -27 10 -31" stroke="#8f5033" strokeWidth="6" fill="none"/>
        <path d="M10 -31Q-2 -49 -18 -23L-8 -26L-10 -22L0 -29L-1 -25ZM10 -31Q28 -51 32 -15L26 -25L25 -21L18 -30L19 -25Z" fill="#157353"/>
        <path d="M10 -31Q-8 -36 -9 -10L-3 -18L-3 -15ZM10 -31Q18 -41 22 -16L16 -23L15 -20Z" fill="#5db637"/>
        <circle cx="8" cy="-29" r="3" fill="#ffb129"/>
      </g>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}sand)`}/>
    {series(39).map(i=><use key={i} href={'#'+id+'dune'} transform={at(side(18*i/39,(i%2?.18:.86)+.11*Math.sin(i*4)),s*(.75+.2*(i%4)))}/>)}
    <path d={path(0,18,0,0)} fill="none" stroke="#ffe1a7" strokeWidth="58" opacity=".56"/>
    {[1.1,3.04,9.55,10.8,13,14.85,16.77].map((t,i)=><use key={i} href={'#'+id+'pyramid'}
      transform={at(side(t,i===2||i===3?.776:.224),s*(i===5?1.24:i%2?.58:.85))}/>)}
    <g data-desert-landmark="oasis" transform={at(side(6.5,.854),s*.87)}>
      <ellipse rx="46" ry="29" stroke="#93bc43" strokeWidth="6" fill="#70e5dc"/>
      <ellipse rx="38" ry="22" fill="#169ebd"/>
      <path d="M-27 -4Q-22 -6 -14 -4T-3 -4M-4 7Q1 5 10 7T22 7" fill="none" stroke="#dffff7" strokeWidth="2"/>
      <use href={'#'+id+'palm'} x="-31" y="-14"/><use href={'#'+id+'palm'} x="19" y="-18"/>
      <use href={'#'+id+'palm'} x="28" y="16"/>
    </g>
    <g data-desert-landmark="sundial" transform={at(side(6.5,.151),s*.8)}>
      <use href={'#'+id+'pillar'} x="-41" y="9"/><use href={'#'+id+'pillar'} x="41" y="9"/>
      <ellipse rx="33" ry="23" fill="#fff1b9" stroke="#14476c" strokeWidth="6"/>
      <ellipse rx="27" ry="18" fill="none" stroke="#e79726" strokeWidth="4" strokeDasharray="3 9"/>
      <path d="M-3 0L23 8L0 -4Z" fill="#a96941"/>
      <path d="M0 0V-27L-16 -4Z" fill="#00a998" stroke="#123f6c" strokeWidth="2"/>
    </g>
    {series(8).map(i=><use key={i} href={'#'+id+'pillar'} transform={at(side(12.22+i*.55,.854),s*.82)}/>)}
  </g>;
}

export function DesertArch({m}:{m:Field}) {
  return <g data-desert-landmark="sun-gate" transform={at(m.xy(14.76))+(m.wide?' rotate(90)':'')}>
    {[-1,1].map(i=><g key={i} transform={`translate(${28*i} 0)`}>
      <path d="M-8 6V-32H8V6Z" fill="#ffe498" stroke="#b36542" strokeWidth="2"/>
      <path d="M-9 2H9M-9 -25H9M0 -19V-5" stroke="#136d83" strokeWidth="4"/>
    </g>)}
    <path d="M-42 -37H42V-25H-42Z" fill="#20b5aa" stroke="#164664" strokeWidth="3"/>
    <circle cy="-31" r="16" stroke="#ffcf42" strokeWidth="3" fill="#103658"/>
    <g transform="translate(0 -31)" fill="#ffcb3c">
      {series(8).map(i=><path key={i} d="M-3 -3L0 -13L3 -3Z" transform={`rotate(${45*i})`}/>)}
      <circle r="5" fill="#fff0a7"/>
    </g>
  </g>;
}
