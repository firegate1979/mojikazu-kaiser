import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BOARD_EVENTS } from '../game/sugoroku-events';
import { EventGlyph } from './EventDock';
import { paint, liveryPaint, visualKey, luster, type Robot } from '../game/parts';
import { diceOrigin, type BoardState, type Branch, type DiceMark } from '../game/sugoroku';
import { DinoArch, DinoValley } from './DinoValley';
import { AbyssReef, AbyssHatch } from './AbyssReef';
import { DesertValley, DesertArch } from './DesertValley';
import { SkyrailVista, SkyrailPad } from './SkyrailVista';
import { MoonBase, MoonDock } from './MoonBase';
import { NightLights } from './NightLights';
import { ToyFactory } from './ToyFactory';
import type { WorldId } from '../game/worlds';
import { railSceneFor, railScenes } from '../three/railScenes';
import { boardRail, cutaway, forkAt, railEndAt, railPlatformAt } from '../three/railScenes/RailMap';
import { RailPlates } from '../three/railScenes/RailPlates';

const forest={sky:'#a8e6db',haze:'#e5ffd4',soil:'#86c663',light:'#f7dd99',shade:'#6d7357',rock:'#876648',river:'#54cfd3',deep:'#197294',bridge:'#e6bd67',roof:'#9a5e34',tree:'#347348'};
const painted={
  dino:forest,
  skyrail:{sky:'#b5e2ff',haze:'#f0fbff',soil:'#7eb795',light:'#faffff',shade:'#6a8abc',rock:'#607f9d',river:'#71c4e1',deep:'#24588f',bridge:'#eaf6ff',roof:'#d35163',tree:'#359d87'},
  moon:{sky:'#151a43',haze:'#333961',soil:'#a4add2',light:'#e4ebff',shade:'#6e7aa8',rock:'#8992ac',river:'#7ee6ff',deep:'#165e9e',bridge:'#e1f4ff',roof:'#4c8bb8',tree:'#71c4fa'},
  abyss:{sky:'#0e5275',haze:'#408999',soil:'#225b79',light:'#a5ded7',shade:'#113f61',rock:'#416a83',river:'#3daeb6',deep:'#0a2a53',bridge:'#94f4e3',roof:'#4ec0c9',tree:'#63c6a9'},
  toy:{sky:'#b9ebf6',haze:'#fff4c8',soil:'#fed698',light:'#ffefc9',shade:'#b16d4a',rock:'#375682',river:'#73c5cf',deep:'#255582',bridge:'#ed574b',roof:'#ec544d',tree:'#269d90'},
  desert:{sky:'#9edaf2',haze:'#fff3cf',soil:'#edc37d',light:'#fff1be',shade:'#a56d46',rock:'#98623e',river:'#43b9ba',deep:'#168592',bridge:'#f8d783',roof:'#cc994f',tree:'#278774'},
} as const;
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

// The prototype curves, adapted to the measured map (not the window).
// All scenery, alternate rails, bridge spans, portals and rolling stock share them.
function layout(theme: number, aspect: number, branch: Branch | null, version:BoardState['v'], worldId:WorldId|undefined, forkAxis?: 'x'|'y') {
  const wide = forkAxis ? forkAxis==='y' : aspect >= 1.34;
  const modern=version!==1;
  const dino=worldId==='dino';
  const custom=worldId==='dino'||worldId==='abyss'||worldId==='toy'||worldId==='desert'||worldId==='skyrail'||worldId==='moon' ? worldId : undefined;
  const rail=boardRail(worldId ? railSceneFor(worldId) : railScenes[theme],version);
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
    const bend = dino ? Math.sin((6.5-t)*.42)*.89
      : custom==='abyss' ? .74*Math.sin(a*2.45+1)+.16*Math.cos(a*4)
      : custom==='toy' ? .65*Math.sin(a*3.25)+.21*Math.sin(a*4.15)
      : custom==='desert' ? .8*Math.sin(a*2.75+.2)+.11*Math.sin(a*5)
      : custom==='skyrail' ? .62*Math.sin(a*2.45+1)+.22*Math.sin(a*4.1)
      : custom==='moon' ? .78*Math.sin(a*2.68)+.13*Math.cos(a*4.4) : [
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
        ? [station,H*(custom ? .5 : .56)+H*.17*bend+fork*30]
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
  return { W, H, theme, route, branch, xy, side, path, dino, custom, c: custom ? painted[custom] : palette[theme], rail, stop, viewBox, modern, wide, version };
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
  const rand = () => (seed = (seed * 1_664_525 + 1_013_904_223) >>> 0) / 2**32;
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
    {!m.custom && m.theme === 1 && <path d={path(5.12,7.86,0,-1)} stroke="#8fe4ff" opacity=".46" strokeWidth="15"/>}
  </g>;
}

const Back = memo(function Back({m,night,worldId}: {m: Layout; night?:boolean; worldId?:WorldId}) {
  const id = useId();
  return <>
    {m.custom==='dino' ? <DinoValley m={m} id={id}/>
      : m.custom==='abyss' ? <AbyssReef m={m} id={id}/>
      : m.custom==='toy' ? <ToyFactory m={m} id={id}/>
      : m.custom==='desert' ? <DesertValley m={m} id={id}/>
      : m.custom==='skyrail' ? <SkyrailVista m={m} id={id}/>
      : m.custom==='moon' ? <MoonBase m={m} id={id}/> : <>
      <Terrain m={m} id={id}/>
      <Village m={m}/>
    </>}
    <g data-layer="foundations">
      <Station m={m} t={0}/><Station m={m} t={18}/>
      {!m.custom && <Bridge m={m} front={false}/>}
    </g>
    {night && worldId && <NightLights m={m} worldId={worldId}/>}
    <g data-layer="rails"><Rails m={m}/></g>
    {m.modern && <g data-layer="platform">
      {range(6).map(i=><path key={i}
        d={`M${m.side(m.rail.native(railPlatformAt(m.version)+i),-6)}L${m.side(m.rail.native(railPlatformAt(m.version)+i),6)}`}
        stroke="#ffcb42" strokeWidth="3"/>)}
    </g>}
  </>;
});

const Front = memo(function Front({m,open,dimArch}: {m: Layout; open:boolean; dimArch?:boolean}) {
  if (m.dino) return <g opacity={dimArch ? .25 : 1}><DinoArch m={m}/></g>;
  if (m.custom==='abyss') return <g opacity={dimArch ? .25 : 1}><AbyssHatch m={m}/></g>;
  if (m.custom==='desert') return <g opacity={dimArch ? .25 : 1}><DesertArch m={m}/></g>;
  if (m.custom==='skyrail') return <g opacity={dimArch ? .25 : 1}><SkyrailPad m={m}/></g>;
  if (m.custom==='moon') return <g opacity={dimArch ? .25 : 1}><MoonDock m={m}/></g>;
  if (m.custom==='toy') return null;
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

// The SVG route has a monotone main axis. Its signs can use a regular
// stagger instead of the orthographic layout for the five 3D splines.
function fallbackPlates(m:Layout) {
  return range(railEndAt(m.version)+1).map(n=>{
    const [x,y]=m.stop(n);
    // Keep both fork labels on the selected outer shoulder. The unchosen
    // flag remains unobstructed even on a narrow, tall fallback surface.
    const start=forkAt(m.version);
    const fork=!!m.custom && n>start && n<start+3;
    let offset=(fork ? m.route : n%2 ? -1 : 1)*(m.wide ? 29 : 36);
    if (fork) {
      const [fx,fy]=m.stop(start+1.5);
      const gap=m.route*(m.wide ? fy-y : fx-x);
      offset=m.route*Math.max(Math.abs(offset),gap+25);
    }
    const dx=m.wide?0:clamp(x+offset,13,m.W-13)-x;
    const dy=m.wide?clamp(y+offset,13,m.H-13)-y:0;
    return {x,y,dx,dy};
  });
}

function EventPins({m,plates,bits,active}:{m:Layout; plates:ReturnType<typeof fallbackPlates>; bits:number; active?:number}) {
  return <g data-layer="event-pins">
    {BOARD_EVENTS.map(({pos,kind,bit})=>{
      const p=plates[pos], nx=plates[pos+1];
      // The fallback track is monotone: put the toy on the other shoulder.
      const x=clamp(p.x-Math.sign(p.dx)*46,17,m.W-17), y=clamp(p.y-Math.sign(p.dy)*38,17,m.H-17);
      const angle=kind==='turbo' ? Math.atan2(nx.y-p.y,nx.x-p.x)*180/Math.PI : 0;
      const used=!!(bits&bit) && pos!==active;
      const rim=used ? '#536076' : pos===active ? 'white' : '#ffc844';
      return <g key={pos} data-svg-event={pos} data-dim={used}>
        <path d={`M${p.x} ${p.y}L${x} ${y}`} stroke={rim} strokeWidth="2.4"/>
        <g transform={at([x,y],pos===active ? .54 : .47)}>
          <circle r="32" stroke={rim} strokeWidth="4" fill="#102346"/>
          <g opacity={used ? .32 : 1} transform={`rotate(${angle})`}><EventGlyph at={pos}/></g>
        </g>
      </g>;
    })}
  </g>;
}

// The no-WebGL route follows the exact same loadout and id ordering.
const cabProfiles = [
  'Q18 -11 24 0L30 6', 'Q30 -11 30 6', 'L31 5', 'H16V-8H26V6',
  'L22 -7L21 -4L31 6', 'L17 -10L21 -5H25L31 6',
];
const bodyMotifs = ['', 'M-3-1h2v2h-2zm3 1h2v2H0z', 'M-4 1L-1 -2L1 0L4-1L1 2Z',
  'M-2-2L0 0L2-2L3 0L1 2H-1L-3 0Z', 'M-4 2L1-2L0 0L4-1L1 2Z', 'M0-2L1-1L3 0L1 1L0 2L-1 1L-3 0L-1-1Z'];

type Props = { robot?:Robot; eventBits?:number; eventAt?:number; elapsed?:()=>number; worldId?:WorldId; night?:boolean; dino?:boolean; state: BoardState; theme: number; color: number; duration: number; reduced: boolean; opponent?:number;
  pauseTrain?:boolean; landed?:boolean; diceMarks?:readonly DiceMark[]; forkAxis?:'x'|'y' };
export function RailDiorama({state,dino=false,worldId,night=false,theme,color,robot,duration,reduced,pauseTrain,landed,diceMarks,forkAxis,eventBits,eventAt,elapsed}: Props) {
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
  const m = useMemo(() => layout(theme,aspect,branch,state.v,worldId??(dino?'dino':undefined),axis), [theme,aspect,branch,state.v,dino,worldId,axis]);
  const events=state.v===3 ? state.events : undefined;
  const direction=events?.direction??1;
  const open=!!m.custom || cutaway(state,!!pauseTrain) || (events!==undefined && pos>=31 && pos<38);
  const [body,shell,trim] = paint[color] ?? paint[0];
  const nose=robot?.nose??0, livery=robot?.livery??0;
  const [band,accent]=livery?liveryPaint[livery]:[body,trim];
  const gleam=robot?Math.max(luster(robot,'livery'),luster(robot,'nose')):1;
  const hold = phase==='moving' && !!landed;
  const plates=useMemo(()=>fallbackPlates(m),[m]);
  const focus=phase==='moving' && direction===-1 ? pos-state.remaining :
    phase==='moving' ? diceOrigin(undefined,state)??pos : pos;
  useLayoutEffect(() => {
    const delta = pauseTrain ? 0 : phase === 'moving' ? direction : phase === 'repair' ? 1 : phase === 'rock' ? -1 : 0;
    const car = train.current!, shade = shadow.current!, start = performance.now();
    let frame = 0;
    function draw(now: number) {
      // A slow RAF cannot leave the train short of its highlighted stop.
      const ms=phase==='moving' && delta && elapsed ? elapsed() : now-start;
      const u = hold ? 1 : reduced || !delta ? 0 : clamp(ms/Math.max(1,duration),0,1);
      const ratio = phase === 'moving' ? u : clamp((u-.47)*2.1,0,1);
      const along=pos+delta*ratio, t=m.rail.native(along), [x,y] = m.xy(t);
      car.setAttribute('data-rail-at',along.toFixed(3));
      car.setAttribute('data-rail-knot',t.toFixed(3));
      const high = t > 8.85 && t < 11.15;
      // A small glow at the tunnel's midpoint keeps the current stop legible.
      const opacity = open ? 1 : clamp((Math.abs(t-15)-.60)/.32,.05,1);
      const hop=!reduced && direction===-1 ? Math.sin(Math.PI*u) : 0;
      car.setAttribute('transform',at([x,y-2-hop*(eventAt===23 ? 11 : 6)],high ? 1.1:1)+` rotate(${-8*hop})`);
      car.setAttribute('opacity',String(opacity));
      shade.setAttribute('transform',at([x+(high?6:2),y+(high?15:7)],high ? 1.2:1));
      shade.setAttribute('opacity',String(opacity*.41));
      if (delta && !reduced && u < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [m,pos,phase,reduced,duration,pauseTrain,hold,open,direction,eventAt,elapsed]);

  return <svg ref={svg} data-rail-branch={branch??undefined} viewBox={m.viewBox(focus,phase)} role="img" aria-label={`${night?'ほしぞらごう、':''}れっしゃは ${pos} ますめ`}
    strokeLinecap="round" strokeLinejoin="round">
    <Back m={m} night={night} worldId={worldId}/>
    <g data-layer="train" data-ride-star={events?.star}>
      <ellipse ref={shadow} rx="23" ry="6" fill="#0e2037"/>
      <g ref={train} data-train="" data-visual-key={robot && visualKey(robot)} data-nose={nose} data-livery={livery} stroke="#152441" strokeWidth="1.5">
        <path d={`M-24 5Q-24 -11 -14 -11H7${cabProfiles[nose]}Q26 9 17 9H-23Z`} fill={shell}/>
        {nose===3 && <path d="M19-8V-14H18V-16H24V-14H23V-8Z" fill={body}/>}
        {nose===5 && <path d="M-20-9L-15-16L-10-9Z" fill={body}/>}
        <path d={nose===3?'M-23 1H25V6H-23Z':'M-23 1H23L29 6H-23Z'} fill={band}/>
        {!!livery && [-16,-7,2,11].map(x=><path key={x} transform={`translate(${x},3.5)`}
          d={bodyMotifs[livery]} stroke="none" fill={accent}/>)}
        {gleam>1 && Array.from({length:gleam-1},(_,i)=><circle key={i} r="1.35" cx={4-i*5} cy="-11"
          stroke="#382f51" strokeWidth=".6" fill={gleam===4?'#ff99e5':gleam===3?'#ffdd47':'#83ffff'}/>)}
        <path d="M-15 -7h9v5h-9zm12 0h9v5h-9zm13 0h7l4 5H10z" fill={night?'#fff0a9':'#274878'}/>
        {night && <path d="M-19-7a4 4 0 1 0 2 6 3.6 3.6 0 0 1-2-6Z" fill="#fff5be" stroke="#6d6fa5" strokeWidth=".7"/>}
        <path d="M-21 0H20" stroke={accent} strokeWidth="1.7"/>
        <circle cx="-15" cy="8" r="3" fill="#68758e"/><circle cx="14" cy="8" r="3" fill="#68758e"/>
        {events?.star && <path d="M0-13 2-8 8-7 4-3 5 2 0-1-5 2-4-3-8-7-2-8Z" fill="#ffcd28"/>}
        <path d="M22 2h3" stroke="#ffe66f" strokeWidth="2.6"/>
      </g>
    </g>
    <Front m={m} open={open} dimArch={events!==undefined && pos>=31 && pos<38}/>
    {eventBits!==undefined && <EventPins m={m} plates={plates} bits={eventBits} active={eventAt}/>}
    <RailPlates eventBits={eventBits} eventAt={eventAt} high={events?.high} version={state.v} plates={plates} marks={diceMarks}/>
    {phase==='branch' && ([['reward',1,'★','#ffe291'],['thrill',-1,'◆','#e0b0ff']] as const).map(([lane,d,flag,ink]) =>
      <g key={lane} data-rail-flag={lane} transform={at(m.stop(forkAt(state.v)+(m.custom?1.5:1.65),d))}>
        <circle r="11" fill="#182f48" stroke={ink} strokeWidth="2"/>
        <text fontSize="12" y=".5" dominantBaseline="central" fill={ink}>{flag}</text>
      </g>)}
    {!m.modern && pos === 15 && phase === 'idle' && <g transform={at(m.xy(15))}>
      <circle r="13" fill="#ffdc4d" opacity=".48"/><circle r="7" fill="#fff5b8"/>
    </g>}
  </svg>;
}
