import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { paint } from '../game/parts';
import { boardEnd, currentBoardChallenge, isGoal, questionCount, questionKind, type BoardState, type Branch, type DiceMark } from '../game/sugoroku';
import { railScenes } from '../three/railScenes';
import { boardRail, cutaway, forkAt, gateInk, railEndAt, railGateAt, railPlatformAt, stationIcon } from '../three/railScenes/RailMap';
import { Enemy } from './Enemy';

const palette = [
 {sky:'#b7e3f4',haze:'#ecf5c9',soil:'#70a964',light:'#cee597',shade:'#42704e',rock:'#687966',river:'#32a6c2',deep:'#197294',bridge:'#d94947',roof:'#de7055',tree:'#2f754b'},
 {sky:'#a1def5',haze:'#fff2cb',soil:'#99be78',light:'#efd39a',shade:'#567652',rock:'#a39579',river:'#238fc9',deep:'#154f8c',bridge:'#f7f9ff',roof:'#d47758',tree:'#4e8850'},
 {sky:'#e3a193',haze:'#ffd5a1',soil:'#af7051',light:'#dd9e69',shade:'#704338',rock:'#5c3d42',river:'#ff6c24',deep:'#aa302b',bridge:'#ffbd6a',roof:'#a94737',tree:'#687454'},
 {sky:'#97c6eb',haze:'#dceefa',soil:'#bee0e6',light:'#f0f9fd',shade:'#81adbf',rock:'#6687a2',river:'#72b0d7',deep:'#4286b8',bridge:'#d7f4fe',roof:'#6c8db9',tree:'#347780'},
 {sky:'#17234c',haze:'#344177',soil:'#657fad',light:'#9eadd7',shade:'#3a4a77',rock:'#4b5c8e',river:'#497af8',deep:'#2448a5',bridge:'#88eaff',roof:'#6f71ad',tree:'#768dbd'},
];
type Color = typeof palette[number];
type Point = [number, number];
const range = (count: number) => Array.from({length: count}, (_, i) => i);
const fmt = (v: number) => Math.round(v * 10) / 10;
const at = ([x, y]: Point, s = 1) => `translate(${fmt(x)} ${fmt(y)}) scale(${s})`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// The prototype's five curves, adapted to the measured map (not the window).
// All scenery, alternate rails, bridge spans, portals and rolling stock share them.
function layout(theme: number, aspect: number, branch: Branch | null, version:BoardState['v'], forkAxis?: 'x'|'y') {
  const wide = forkAxis ? forkAxis==='y' : aspect >= 1.34;
  const modern=version!==1;
  const rail=boardRail(railScenes[theme],version);
  const viewH = wide ? clamp(620 / aspect, 212, 374) : clamp(355 / aspect, 368, 550);
  const viewW = viewH * aspect;
  // A longer itinerary must scroll rather than squash two numbered rows
  // into a single sprite. The view always accommodates an 8→16 preview.
  const stride=Math.min(54,(wide ? viewW : viewH)/11);
  const extent=railEndAt(version)*stride+122;
  const H=modern&&!wide ? extent : viewH, W=modern&&wide ? extent : viewW;
  const route = branch === 'thrill' ? -1 : 1;
  function xy(t: number, b = route): Point {
    const u = t / 18, a = u * Math.PI;
    const bend = [
      Math.sin(a * 3.1 + .1),
      Math.sin(a * 2.5 + 1.1) * .86 + Math.sin(a * 4) * .13,
      Math.sin(a * 3.5 + 2.2) * .71 + Math.sin(a * 6.4) * .23,
      Math.sin(a * 4 + 3.1) * .72 + Math.sin(a * 7.1) * .22,
      Math.sin(a * 2.55 + 4.2) * .86 + Math.cos(a * 5) * .12,
    ][theme];
    const fork = t > 5 && t < 8 ? Math.sin((t - 5) * Math.PI / 3) ** 2 * b : 0;
    if(modern) {
      const station=61+rail.logical(t)*stride;
      return wide
        ? [station,H*.56+H*.17*bend+fork*30]
        : [W*.5+W*.218*bend+fork*Math.min(W*.115,38), H-station];
    }
    return wide
      ? [36 + (W - 72) * u, H * .54 + H * .205 * bend + fork * 30]
      : [W * .5 + W * .234 * bend + fork * Math.min(W * .12, 38), H - 27 - (H - 84) * u];
  }
  function side(t: number, d = 0, b = route, along = 0): Point {
    const [x, y] = xy(t, b), [ax, ay] = xy(t - .025, b), [bx, by] = xy(t + .025, b);
    const len = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / len, dy = (by - ay) / len;
    return [x - dy * d + dx * along, y + dx * d + dy * along];
  }
  function path(start: number, end: number, d = 0, b = route) {
    const n = Math.ceil((end - start) * 12);
    return range(n + 1).map(i => (i ? 'L' : 'M') + side(start + i * (end - start) / n, d, b).map(fmt).join(' ')).join('');
  }
  const stop=(pos:number,b=route) => xy(rail.native(pos),b);
  function viewBox(pos:number,phase:BoardState['phase']) {
    if(!modern) return `0 0 ${W} ${H}`;
    const duel=phase==='question';
    const focus=phase==='branch' ? (pos+16)/2 : duel||phase==='complete' ? pos : pos+2.45;
    const mid=61+focus*stride;
    const scale=duel ? .68 : 1, w=viewW*scale,h=viewH*scale;
    const center=duel ? stop(focus) : wide ? [mid,H/2] : [W/2,H-mid];
    const x=clamp(center[0]-w/2,0,W-w), y=clamp(center[1]-h/2,0,H-h);
    return `${fmt(x)} ${fmt(y)} ${w} ${h}`;
  }
  return { W, H, theme, route, branch, xy, side, path, c: palette[theme], rail, stop, viewBox, modern, wide, version };
}
type Layout = ReturnType<typeof layout>;

function Mountain({ c, hot }: {c: Color; hot: boolean}) {
  return <g>
    <ellipse cx="2" cy="11" rx="45" ry="7" fill="#122a43" opacity=".18"/>
    <path d="M-44 10 -15 -33 -4 -23 12 -44 45 11Z" fill={c.rock}/>
    <path d="M-44 10 -15 -33 -5 10Z" fill={c.shade}/>
    <path d="M10 -43 45 11 14 9 2 -3Z" fill={c.soil}/>
    <path d="M-25 -18 -15 -33 -4 -23 12 -44 29 -16 18 -21 12 -16 7 -23 -1 -12 -14 -21Z"
      fill={hot ? '#ff8b39' : c.light}/>
    {hot && <path fill="#ffce63" d="M6 -36 12 -44 20 -31 11 -35 17 -20 10 -25 12 -7 6 -27 11 -29Z"/>}
  </g>;
}

function Village({m}: {m: Layout}) {
  const { c, W, H, theme, side } = m;
  let seed = 1671 + theme * 43;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pieces = range(118).map(i => {
    const t = .4 + rand() * 17.2, d = (rand() > .5 ? 1 : -1) * (34 + rand() * 102);
    const [x,y] = side(t, d);
    if (x < 9 || x > W - 10 || y < 35 || y > H - 8 || Math.abs(t - 4) < 1.55 || Math.abs(t - 10) < 1.1) return;
    const s = .47 + rand() * .59, h = 14 + Math.floor(rand() * 4) * 6;
    const house = theme === 1 || i % 4 === 0;
    return <g key={i} transform={at([x,y],fmt(s))}>
      <ellipse cx="3" cy="2" rx="11" ry="4" fill="#112337" opacity=".21"/>
      {(t < 3 || (theme === 0 && t < 14)) && i % 3 !== 0 ? <>
        <rect x="-9" y={-h} width="18" height={h} fill="#fff3cb"/>
        <path d={`M9 0l7 -6v-${h}l-7 6Z`} fill={c.shade}/>
        <path d={house ? 'M-11 0 0 -10 11 0 18 -6 7 -16 0 -10Z' : 'M-9 0  -2 -6 16 -6 9 0Z'}
          transform={`translate(0 ${-h})`} fill={c.roof} stroke="#52475a" strokeWidth=".8"/>
        {range(Math.floor(h / 6)).map(j => <path key={j} d={`M-6 ${4-h+6*j}h4m4 0h4`}
          stroke={j%3 === 2 ? '#f39a66' : '#49769c'} strokeWidth="3.5"/>)}
      </> : theme === 4 ? <>
        <path d="M-13 1H8L17 -7H-4Z" fill={c.rock}/><path d="M0 -3V-25" stroke={c.bridge} strokeWidth="2"/>
        <circle cy="-25" r="3" fill="#ffe18c"/>
      </> : <>
        <path d="M0 0V-13" stroke="#815741" strokeWidth="3"/>
        {theme === 3 || i%3 === 0 ? <>
          <path d="M-10 -5 -5 -13 -8 -13 -3 -20 -6 -20 0 -29 9 -13 6 -13 11 -5Z" fill={c.tree}/>
          <path d="M-6 -19 0 -29 7 -18 1 -20 -2 -17Z" fill={c.light}/>
        </> : <>
          <circle cx="-3" cy="-14" r="9" fill={c.tree}/><circle cx="4" cy="-14" r="8" fill={c.tree}/>
          <circle cx="-4" cy="-17" r="5" fill={c.light} opacity=".7"/>
        </>}
      </>}
    </g>;
  });
  return <g data-layer="village">{pieces}
    {theme === 1 && <g transform={at(side(4.65,-58))}>
      <path d="M-21 5 -9 -4H15L25 6 6 12H-12Z" fill={c.light}/>
      <path d="M-7 3 -4 -36H4L7 3Z" fill="#fff9db" stroke={c.shade}/>
      <path d="M-6 -12H6M-5 -25H5M-8 -42H8" stroke="#d7383e" strokeWidth="6"/>
      <circle cy="-38" r="4" fill="#ffe458"/>
    </g>}
    {theme === 2 && <g transform={at(side(4,-46))}>
      <path d="M-24 4 -16 -18H16L23 4 19 13H-20Z" fill="#9b8c7e" stroke="#674b42"/>
      <path d="M-16 -18H16L22 -13H-21Z" fill="#ede0be"/>
      <path d="M-7 -10 -5 17M5 -10 4 19" stroke="#ffe597" strokeWidth="3"/>
    </g>}
    {theme === 4 && <g transform={at(side(1.1,36))}>
      <path d="M-19 0V-45H2M-19 -27 -6 -22M-19 -14 -6 -10" fill="none" stroke="#a7dfff" strokeWidth="3"/>
      <path d="M-9 0 -6 -32 0 -44 7 -32 9 0Z" fill="#fff5d8"/>
      <path d="M-8 -14 -15 1 -5 -1M7 -14 15 1 6 0" fill="#ff886b"/><circle cy="-25" r="4" fill="#669be3"/>
    </g>}
  </g>;
}

function Terrain({ m, id }: {m: Layout; id: string}) {
  const { W, H, theme, c, side, path } = m;
  const space = theme === 4, radius = Math.max(W, H);
  const road = `M${side(10,-radius)}L${side(10,radius)}`;
  const water = `M${side(4,-radius,1,42)}Q${side(4,-100,1,-36)} ${side(4,-42,1,-5)}T${side(4,48,1,1)}T${side(4,radius,1,-27)}`;
  const span = theme === 1 ? 62 : 41;
  return <g data-layer="terrain">
    <defs>
      <linearGradient id={id+'sky'} x2="0" y2="1"><stop stopColor={c.sky}/><stop offset="1" stopColor={c.haze}/></linearGradient>
      <linearGradient id={id+'river'} x2="1" y2="1"><stop stopColor={c.deep}/><stop offset=".55" stopColor={c.river}/><stop offset="1" stopColor={c.deep}/></linearGradient>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}sky)`}/>
    {space ? <>
      <circle cx={W*.22} cy={H*.21} r={H*.14} fill="#557bdc"/>
      <ellipse transform={`translate(${W*.22} ${H*.21}) rotate(-19)`} rx={H*.22} ry={H*.047} fill="none" stroke="#92d3fe" strokeWidth="3"/>
      {range(80).map(i => <circle key={i} cx={W*((i*37)%83)/83} cy={H*((i*i*21)%89)/89} r={.45+i%3*.4} fill="#fff"/>)}
    </> : <>
      {range(8).map(i => <g key={i} transform={at([W*i/7, H*(.12+i%3*.016)], .69+i%3*.22)}>
        <Mountain c={c} hot={theme===2}/>
      </g>)}
      {theme === 3 && <path d={`M0 21Q${W*.35} 76 ${W*.52} 29T${W} 38`} fill="none" stroke="#73ffcf" strokeWidth="15" opacity=".45"/>}
    </>}
    <path d={`M0 ${H*.21}Q${W*.26} ${H*.12} ${W*.51} ${H*.2}T${W} ${H*.2}V${H}H0Z`} fill={c.soil}/>
    {range(22).map(i => <g key={i} transform={at([(i*1193 % 103)/103*W, H*(.24+((i*627)%79)/100)], .8+i%4*.24)}>
      <path d="M-44 -12 -30 -21 0 -18 22 -26 40 -20 52 -9 43 4 16 10 -14 8 -36 0Z" fill={c.light} opacity=".5"/>
      <path d="M-44 -12 -36 0 -14 8 16 10 43 4 49 -4 45 9 16 16 -15 14 -39 5Z" fill={c.shade} opacity=".65"/>
    </g>)}
    <g fill="none">
      <path d={path(0,18)} stroke={c.light} strokeWidth="45" opacity=".42"/>
      <path d={road} stroke="#eee0b8" strokeWidth="36"/>
      <path d={road} stroke="#51576a" strokeWidth="31"/>
      <path d={road} stroke="#fffadb" strokeWidth="1.6" strokeDasharray="8 8"/>
      <path d={water} stroke={c.light} strokeWidth={span+19}/>
      <path d={water} stroke={c.deep} strokeWidth={span+8}/>
      <path d={water} stroke={`url(#${id}river)`} strokeWidth={span}/>
      {range(21).map(i => <path key={i} className="sg-ripple" style={{animationDelay:`${i*-.23}s`}}
        d={`M${side(4, (i-10)*17, 1, 9 * Math.sin(i*1.4))}q5 -3 10 0t9 0`}
        stroke={theme===2?'#ffe28d':'#dafdff'} strokeWidth="1.4"/>)}
    </g>
  </g>;
}

const spans = [[2.9, 5.05], [8.85, 11.15]];
function Bridge({m, front}: {m: Layout; front: boolean}) {
  const { path, xy, side, c, theme } = m;
  return <>{spans.map(([a,b], j) => {
    const viaduct = j === 1;
    const suspension = !viaduct && (theme === 1 || theme === 2);
    const ink = viaduct ? '#dae6ed' : c.bridge;
    const edge = front ? 9.5 : -9.5, h = viaduct ? 4 : 10;
    const nose = (t: number, lift: number): Point => {
      const [x,y] = side(t,edge);
      return [fmt(x),fmt(y-lift)];
    };
    return <g key={j} data-bridge={viaduct ? 'viaduct' : suspension ? 'suspension' : 'truss'} fill="none">
      {!front && <>
        <path d={path(a,b)} transform="translate(4 12)" stroke="#14203b" opacity=".27" strokeWidth="20"/>
        {range(4).map(i => <g key={i} transform={at(xy(a+.24+i*.55))}>
          <ellipse cx="4" cy="22" rx="11" ry="4" fill="#172b40" opacity=".32"/>
          <path d="M-6 0H6L5 21H-4Z" stroke="#586980" fill={viaduct ? ink:c.rock}/>
          <path d="M6 0H10L8 18 5 21Z" fill={c.shade}/>
          <path d="M-3 4 -2 19" stroke={c.light}/>
        </g>)}
        <path d={path(a,b)} stroke={c.rock} strokeWidth="24"/>
        <path d={path(a,b)} stroke="#cbd3d3" strokeWidth="20"/>
      </>}
      <path d={path(a,b,edge)} stroke={ink} strokeWidth={viaduct ? 2.7 : 3}/>
      {range(7).map(i => {
        const t = a+(b-a)*i/7, u = a+(b-a)*(i+1)/7;
        return <path key={i} d={`M${nose(t,h)}L${nose(u,h)} ${nose(t,0)}Z`}
          stroke={ink} strokeWidth={viaduct ? 1 : 1.65}/>;
      })}
      {suspension && <>
        <path d={`M${nose(a+.1,0)}v-31 M${nose(b-.1,0)}v-31`} stroke={ink} strokeWidth="4.5"/>
        <path d={`M${nose(a+.1,29)}Q${nose((a+b)/2,-5)} ${nose(b-.1,29)}`} stroke={ink} strokeWidth="2.6"/>
      </>}
    </g>;
  })}</>;
}

function Station({m,t}: {m: Layout; t: number}) {
  const { xy, c, W } = m;
  const [x,y] = xy(t);
  return <g transform={at([clamp(x + (x > W/2 ? -27:27), 32, W-33),y-7])}>
    <ellipse cy="1" rx="25" ry="7" fill="#1b2e4a" opacity=".22"/>
    <path d="M-23 -4H21L32 -10H-12Z" fill={c.light} stroke={c.shade}/>
    <path d="M-15 -8V-24H15V-8Z" fill="#fff4ce" stroke="#5c6e7e"/>
    <path d="M15 -8 23 -14V-30L15 -24Z" fill={c.shade}/>
    <path d="M-18 -23 0 -39 8 -45 26 -29 18 -23Z" fill={c.bridge} stroke="#3d536b"/>
    <path d="M-18 -23 0 -39 18 -23Z" fill={c.roof}/>
    <path d="M-5 -8V-19H5V-8Z" fill="#31516e"/>
    <path d="M-13 -17H-7M7 -17H13" stroke="#92c5e2" strokeWidth="5"/>
    <path d="M-22 -4V-25" stroke="#53687c" strokeWidth="2.5"/>
    <rect x="-26" y="-32" width="8" height="14" rx="3" fill="#304053"/>
    <circle cx="-22" cy="-28" r="2.5" fill={t ? '#ff6555' : '#5e343c'}/>
    <circle cx="-22" cy="-22" r="2.5" fill={t ? '#335d5c' : '#7afbc4'}/>
  </g>;
}

function Rails({m}: {m: Layout}) {
  const { c, path, route, side } = m;
  return <g fill="none">
    {[-route,route].map((b,i) => {
      const a = i ? 0 : 5, end = i ? 18 : 8;
      return <g key={b} opacity={!i && m.branch ? .55 : 1}>
        <path d={path(a,end,0,b)} stroke={c.rock} strokeWidth="14"/>
        <path d={path(a,end,0,b)} stroke={c.shade} strokeWidth="11"/>
        <path d={range((end-a)*8+1).map(j =>
          `M${side(a+j/8,-5.9,b).map(fmt)}L${side(a+j/8,5.9,b).map(fmt)}`).join('')} stroke="#473c3c" strokeWidth="2.2"/>
        {[-3.1,3.1].map(d => <g key={d}>
          <path d={path(a,end,d,b)} stroke="#1a2d46" strokeWidth="3.2"/>
          <path d={path(a,end,d,b)} stroke="#e0e9ed" strokeWidth="1.35"/>
        </g>)}
      </g>;
    })}
    {m.theme === 1 && <path d={path(5.12,7.86,0,-1)} stroke="#8fe4ff" opacity=".46" strokeWidth="15"/>}
  </g>;
}

const Back = memo(function Back({m}: {m: Layout}) {
  const id = useId();
  return <>
    <Terrain m={m} id={id}/>
    <Village m={m}/>
    <g data-layer="foundations">
      <Station m={m} t={0}/><Station m={m} t={18}/>
      <Bridge m={m} front={false}/>
    </g>
    <g data-layer="rails"><Rails m={m}/></g>
    {m.modern && <g data-layer="platform">
      {range(6).map(i=><path key={i}
        d={`M${m.side(m.rail.native(railPlatformAt(m.version)+i),-6)}L${m.side(m.rail.native(railPlatformAt(m.version)+i),6)}`}
        stroke="#ffcb42" strokeWidth="3"/>)}
    </g>}
  </>;
});

const Front = memo(function Front({m,open}: {m: Layout; open:boolean}) {
  const { xy, theme, c, path } = m;
  const [x,y] = xy(15);
  return <g data-layer="foreground">
    <Bridge m={m} front/>
    {!open && <>
    <path d={path(14.15,15.85)} stroke={c.rock} strokeWidth="24" fill="none"/>
    <g transform={at([x,y+5],1.12)}><Mountain c={c} hot={theme===2}/></g>
    {[14.15,15.85].map(t => <g key={t} transform={at(xy(t),.82)}>
      <path d="M-12 7V-2A12 12 0 0 1 12 -2V7Z" fill="#0c1931" stroke={c.light} strokeWidth="3.8"/>
      <path d="M-13 7H13" stroke={c.rock} strokeWidth="3"/>
      <circle cx="-7" cy="-5" r="1.7" fill="#ffdf88"/><circle cx="7" cy="-5" r="1.7" fill="#ffdf88"/>
    </g>)}
    </>}
  </g>;
});

function Stops({m,state}: {m: Layout; state: BoardState}) {
  const icons: Record<number,string> = {0:'🚉',3:'⚡',5:'🔀',7:state.branch === 'thrill' ? (state.rockCleared?'🔧':'🪨') : '⚡',8:'👾',9:'🌫️',11:'💨',13:'🎁',18:'👑'};
  if (state.branch === 'thrill') icons[12] = '🔒';
  return <g>
    {range(boardEnd(state)+1).map(t => {
      if(m.modern && !state.branch && (t===14 || t===15)) return null;
      const gate=railGateAt(state.v,t);
      const icon = !m.modern ? icons[t] :
        t===state.pos && questionKind(state)==='middle' ? '👾' : stationIcon(t,state.branch,state.v);
      const count = !m.modern && questionCount(t,state.branch);
      const position = at(m.stop(t));
      if (!icon && !count) return <circle key={t} transform={position} r="2.8" fill="#f8ffff"/>;
      return <g key={t} transform={position} data-rail-gate={gate?.pos} data-rail-gate-id={gate?.id}>
        {gate && <>
          <title>{gate.label}</title>
          <path d="M-6 -8 -3 -15H3L6 -8Z" fill={gateInk(gate)}/>
        </>}
        <circle r={gate ? 12:icon ? 10:7.5} stroke={gate ? gateInk(gate) : '#fff5cc'} strokeWidth={gate ? '2':'1.5'}
          fill={t<state.pos ? '#107558':icon ? '#172d4c':'#1371cb'}/>
        {icon ? <text y="4" fontSize={gate ? '13':'12'} fill={gate ? gateInk(gate) : '#fff'}>{icon}</text> :
          <path d="M0 -4.5 4 0 0 4.5 -4 0Z" fill="#c5fbff"/>}
      </g>;
    })}
    {!m.modern && !m.branch && <g transform={at(m.xy(7,-1))}>
      <circle r="10" fill="#682d68" stroke="#fff3c5" strokeWidth="1.5"/>
      <text y="4" fontSize="12" fill="#fff">🪨</text>
    </g>}
  </g>;
}

function DiceSteps({m, marks}: {m:Layout; marks:readonly DiceMark[]}) {
  return <g data-layer="dice-steps" aria-hidden="true">
    {marks.map(({pos,count,kind,reached}) => {
      const [x,y] = m.stop(pos);
      const offset=count%2 ? -27 : 27;
      const [a,b] = !m.modern ? m.side(pos,count%2 ? -24 : 24) :
        m.wide ? [x,clamp(y+offset,19,m.H-19)] : [clamp(x+offset,19,m.W-19),y];
      const id = kind === 'bonus' ? '＋' + count : String(count);
      const edge = reached ? '#b5ffd7' : kind === 'bonus' ? '#b9f6ff' : '#fff5aa';
      const body = reached ? '#084737' : kind === 'bonus' ? '#113e68' : '#232444';
      return <g key={pos} className="sg-step" data-step={count} data-step-pos={pos}
        data-step-kind={kind} data-step-reached={reached || undefined}>
        <circle cx={x} cy={y} r="13" fill="none" stroke={edge} strokeWidth="2.5" opacity={reached ? .5 : .88}/>
        <line x1={x} y1={y} x2={a} y2={b} stroke={edge} strokeWidth="2"/>
        <g transform={at([a,b])}>
          <circle className="sg-step-halo" r="16" fill={edge} opacity=".27"/>
          <circle r="11.5" fill={body} stroke={edge} strokeWidth="1.8"/>
          <text y=".5" dominantBaseline="central" fill="#fff" fontSize={kind === 'bonus' ? 10 : 14}>{id}</text>
        </g>
      </g>;
    })}
  </g>;
}

function Opponent({m,pos,id}:{m:Layout;pos:number;id:number}) {
  const [x,y]=m.xy(m.rail.enemyKnot(pos,m.branch)), [cx,cy]=m.stop(pos);
  // Even the very longest fork span gets a readable silhouette on a small
  // screen; the contact shadow stays at the actual meeting point.
  const size=Math.min(46,Math.max(24,Math.hypot(cx-x,cy-y)*1.15));
  return <g data-rail-opponent={id} transform={at([x,y])} aria-hidden="true">
    <svg x={-size/2} y={-size*.76} width={size} height={size*.9}>
      <Enemy variant={id}/>
    </svg>
  </g>;
}

type Props = { state: BoardState; theme: number; color: number; duration: number; reduced: boolean; opponent?:number;
  pauseTrain?:boolean; landed?:boolean; diceMarks?:readonly DiceMark[]; forkAxis?:'x'|'y' };
export function RailDiorama({state,theme,color,duration,reduced,pauseTrain,landed,diceMarks,forkAxis,opponent=2}: Props) {
  const svg = useRef<SVGSVGElement>(null), train = useRef<SVGGElement>(null), shadow = useRef<SVGEllipseElement>(null);
  const [aspect,setAspect] = useState(1);
  useLayoutEffect(() => {
    const el = svg.current!;
    function resize() {
      if (el.clientHeight) setAspect(clamp(Math.round(el.clientWidth / el.clientHeight * 100) / 100, .42, 4.5));
    }
    resize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { branch,pos,phase } = state;
  const axis=state.v!==1 && phase==='question' ? undefined : forkAxis;
  const m = useMemo(() => layout(theme,aspect,branch,state.v,axis), [theme,aspect,branch,state.v,axis]);
  const open=cutaway(state,!!pauseTrain);
  const [body,shell,trim] = paint[color] ?? paint[0];
  const hold = phase==='moving' && !!landed;
  const rescueRobot = (phase==='repair' || phase==='question' || phase==='complete');
  const powered=state.v===3 && currentBoardChallenge(state)?.kind==='middle';
  useLayoutEffect(() => {
    const delta = pauseTrain ? 0 : phase === 'moving' || phase === 'repair' ? 1 : phase === 'rock' ? -1 : 0;
    const car = train.current!, shade = shadow.current!, start = performance.now();
    let frame = 0;
    function draw(now: number) {
      // A slow RAF cannot leave the train short of its highlighted stop.
      const u = hold ? 1 : reduced || !delta ? 0 : clamp((now-start)/duration,0,1);
      const ratio = phase === 'moving' ? u : clamp((u-.47)*2.1,0,1);
      const along=pos+delta*ratio, t=m.rail.native(along), [x,y] = m.xy(t);
      if (m.modern) svg.current!.setAttribute('viewBox',m.viewBox(along,phase));
      car.setAttribute('data-rail-at',along.toFixed(3));
      car.setAttribute('data-rail-knot',t.toFixed(3));
      const high = t > 8.85 && t < 11.15;
      // A small glow at the tunnel's midpoint keeps the current stop legible.
      const opacity = open ? 1 : clamp((Math.abs(t-15)-.60)/.32,.05,1);
      car.setAttribute('transform',at([x,y-2],high ? 1.1:1));
      car.setAttribute('opacity',String(opacity));
      shade.setAttribute('transform',at([x+(high?6:2),y+(high?15:7)],high ? 1.2:1));
      shade.setAttribute('opacity',String(opacity*.41));
      if (delta && !reduced && u < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [m,pos,phase,reduced,duration,pauseTrain,hold,open]);

  return <svg ref={svg} viewBox={m.viewBox(pos,phase)} role="img" aria-label={`れっしゃは ${pos} ますめ`}
    strokeLinecap="round" strokeLinejoin="round">
    <Back m={m}/>
    <g data-layer="train">
      <Stops m={m} state={state}/>
      <ellipse ref={shadow} rx="23" ry="6" fill="#0e2037"/>
      <g ref={train} data-train="" data-rail-form={powered ? 'kaiser' : undefined}
        data-rail-transform={powered ? 'ready' : undefined} stroke="#152441" strokeWidth="1.5">
        {rescueRobot ? <g transform={powered ? "translate(0 -5) scale(1.17)" : "translate(0 -4)"}>
          {powered && <>
            <ellipse cy="15.2" rx="19" ry="5.1" fill="none" stroke="#ffde80" strokeWidth="1.6"/>
            <path d="M-7 -5 -22 -20 -19 -9 -13 2 -8 -1M7 -5 22 -20 19 -9 13 2 8 -1" fill="#ffc65e"/>
            <path d="M-18 -14 -11 -4M18 -14 11 -4" stroke="#fff1af" strokeWidth="1.35"/>
          </>}
          <path d="M-5 0 -10 13H-2L0 8 2 13H10L5 0M-12 -8l-3 9 4 2 3-8M12 -8l3 9-4 2-3-8" fill={body}/>
          <path d="M-10 -9 -6 -12H6l4 3-3 10H-7Z" fill={shell}/>
          <path d="M-8 -18 -12 -24 -5 -21H5l7-3-4 6v7H-8Z" fill={body}/>
          <path d="M-6 -16H6M-5 -5H5" stroke={powered ? '#fff2a8' : trim} strokeWidth="2.7"/>
        </g> : <>
        <path d="M-24 5Q-24 -11 -14 -11H7Q18 -11 24 0L30 6Q26 9 17 9H-23Z" fill={shell}/>
        <path d="M-23 1H23L29 6H-23Z" fill={body}/>
        <path d="M-15 -7h9v5h-9zm12 0h9v5h-9zm13 0h7l4 5H10z" fill="#274878"/>
        <path d="M-21 0H20" stroke={trim} strokeWidth="1.7"/>
        <circle cx="-15" cy="8" r="3" fill="#68758e"/><circle cx="14" cy="8" r="3" fill="#68758e"/>
        <path d="M22 2h3" stroke="#ffe66f" strokeWidth="2.6"/>
        </>}
      </g>
    </g>
    <Front m={m} open={open}/>
    {m.modern && phase==='question' && <Opponent m={m} pos={pos} id={opponent}/>}
    {m.modern && isGoal(state) && <g transform={at(m.stop(pos))}>
      <circle cx="21" cy="-27" r="12" fill="#152b44" stroke="#ffe291" strokeWidth="1.8"/>
      <text x="21" y="-22" fontSize="14" fill="#fff">🏁</text>
    </g>}
    {phase==='branch' && ([['reward',1,'★','#ffe291'],['thrill',-1,'◆','#e0b0ff']] as const).map(([lane,d,flag,ink]) =>
      <g key={lane} data-rail-flag={lane} transform={at(m.stop(forkAt(state.v)+1.65,d))}>
        <circle r="11" fill="#182f48" stroke={ink} strokeWidth="2"/>
        <text fontSize="12" y=".5" dominantBaseline="central" fill={ink}>{flag}</text>
      </g>)}
    {diceMarks?.length ? <DiceSteps m={m} marks={diceMarks}/> : null}
    {!m.modern && pos === 15 && phase === 'idle' && <g transform={at(m.xy(15))}>
      <circle r="13" fill="#ffdc4d" opacity=".48"/><circle r="7" fill="#fff5b8"/>
    </g>}
  </svg>;
}
