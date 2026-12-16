import { memo, type RefObject } from 'react';
import { Vector3, type OrthographicCamera } from 'three';
import type { BoardState, Branch, DiceMark } from '../../game/sugoroku';
import { boardEventAt } from '../../game/sugoroku-events';
import { railPlane } from '../RailOceanCamera';
import { type boardRail, gateInk, railEndAt, railGateAt, railPlatformAt } from './RailMap';

type Version = BoardState['v'];
type Rail = ReturnType<typeof boardRail>;
export type Plate = { x:number; y:number; dx:number; dy:number };
const distanceSquared = (x:number, y:number, p:{x:number;y:number},lift=0) =>
  (x-p.x)**2+Math.max(0,y-p.y,p.y-lift-y)**2;

/**
 * One layout per route, branch and orientation, independent of the die, train
 * and camera pan. Stagger boards on the two shoulders of the actual spline.
 * On a hairpin, move further out or angle the stem to leave both the other
 * boards and the rolling envelope free. All distances are in track units.
 */
export function placePlates(rail:Rail, version:Version, branch:Branch|null, wide:boolean) {
  const goal=railPlatformAt(version), end=railEndAt(version);
  const { right,down }=railPlane(wide);
  const onPlane=(p:Vector3)=>({x:p.dot(right),y:p.dot(down)});
  const centerline=Array.from({length:end*4+1},(_,i)=>onPlane(rail.point(i/4,branch)));
  const used:{x:number;y:number}[]=[];
  const plates=Array.from({length:end+1},(_,n)=>{
    const anchor=rail.point(n,branch), {x,y}=centerline[n*4];
    let dx=0, dy=0;
    if (n>0 && n<=goal) {
      const t=onPlane(rail.tangent(n,branch));
      const normal=Math.atan2(t.y,t.x)+Math.PI/2;
      const side=n%2 ? -1 : 1;
      let best=Infinity;
      for (const length of [1.8,2.05,2.4,2.75,3.1,3.5,3.9,4.3]) {
        if (best<=length) break;
        for (const direction of [side,-side]) for(const turn of [0,.23,-.23,.46,-.46,.69,-.69,.92,-.92]) {
          const cost=length + (direction===side?0:.5) + Math.abs(turn)*3;
          if(cost>=best) continue;
          const a=direction*length*Math.cos(normal+turn), b=direction*length*Math.sin(normal+turn);
          // Prefer clear, short stems. Never drop a sign on a dense layout.
          let score=cost;
          for(const p of used) score+=100*Math.max(0,2.93**2-distanceSquared(x+a,y+b,p));
          // Protect the projected height of the cab, not just the rail head.
          for(const p of centerline) score+=10*Math.max(0,1.69**2-distanceSquared(x+a,y+b,p,.85));
          if(score<best) { best=score; dx=a; dy=b; }
        }
      }
      used.push({x:x+dx,y:y+dy});
    }
    return {x,y,dx,dy,anchor,quarters:centerline.slice(n*4,n*4+4),sign:anchor.clone().addScaledVector(right,dx).addScaledVector(down,dy)};
  });
  return plates;
}
export type TrackPlates = ReturnType<typeof placePlates>;

/** The entire leg, including the longest six and the five platform buffers,
 * fits a single shot. No train coordinates participate once the shot opens. */
export function rollFrame(rail:Rail, plates:TrackPlates, start:number, end:number, branch:Branch|null) {
  const points=[...rail.landmarks(start),rail.point(Math.max(0,start-.85),branch)];
  if(start===0) points.push(rail.point(rail.logical(3.5),branch));
  for(let n=start;n<=Math.min(end,plates.length-1);n++) {
    const p=plates[n];
    points.push(p.anchor, p.sign, p.anchor.clone().add(new Vector3(0,1.4,0)));
    if(n<end) points.push(rail.point(n+.5,branch));
  }
  return points;
}

// 2 × 12.2 × .119 is below the 2.92u minimum separation on every route.
export const plateScale=(scale:number,h:number)=>Math.min(.119, Math.min(1.35,Math.max(1,h/520))/scale);

/** Transform a single parent group. No per-label DOM query, visibility test,
 * collision search or position write as the train traverses a square. */
export function syncPlates(group:SVGGElement,camera:OrthographicCamera,w:number,h:number) {
  const p=new Vector3().project(camera);
  const scale=w/(camera.right-camera.left);
  const transform=`translate(${(p.x+1)*w*.5} ${(1-p.y)*h*.5}) scale(${scale})`;
  if(group.getAttribute('transform')===transform) return;
  group.setAttribute('transform',transform);
  // Unit typography with a shared zoom cap; don't magnify to billboard
  // scale on a tablet or let neighboring plates touch when zooming out.
  group.style.setProperty('--plate-ink',String(plateScale(scale,h)));
}

// The departure board belongs in a quiet corner. Choose it once on the
// opening shot, never by moving station numbers to make space for the title.
export function placeTitle(title:HTMLElement, plates:TrackPlates, camera:OrthographicCamera, w:number, h:number) {
  const edgeX=title.offsetWidth+24, edgeY=title.offsetHeight+23;
  const costs=[0,0,0,0];
  plates.forEach(({sign},n)=>{
    const p=sign.clone().project(camera), x=(p.x+1)*w*.5, y=(1-p.y)*h*.5;
    if(x< -16||y< -16||x>w+16||y>h+16) return;
    for(let k=0;k<4;k++) {
      if((k%2?w-x:x)<edgeX && (k<2?y:h-y)<edgeY) costs[k]+=n<=6 ? 100 : 1;
    }
  });
  const best=Math.min(...costs);
  title.style.visibility=best>=100 ? 'hidden' : '';
  title.style.inset=['7px auto auto 8px','7px 8px auto auto','auto auto 7px 8px','auto 8px 7px auto'][costs.indexOf(best)];
}

const Sign = memo(function Sign({n,version,p,mark,reached,kind,gl,used,active,high}:{
  n:number; version:Version; p:Plate; mark?:number; reached?:boolean; kind?:DiceMark['kind']; gl:boolean; used?:boolean; active?:boolean; high?:boolean;
}) {
  const goal=railPlatformAt(version);
  const numbered=n>0 && n<=goal;
  const gate=railGateAt(version,n);
  const ink=n>=goal?'#ffcf58':gate?gateInk(gate):'#f0faff';
  return <g data-rail-mark={n} data-rail-number={numbered?n:undefined}
    data-event-kind={used===undefined ? undefined : boardEventAt(n)?.kind} data-event-used={used}
    data-event-active={active} data-high-reached={high}
    data-rail-gate={gate?.pos} data-rail-gate-id={gate?.id} data-terminal={n>=goal||undefined}
    data-step={mark} data-step-pos={mark?n:undefined} data-step-kind={kind} data-step-reached={reached||undefined}
    data-rail-ring={gl&&mark?'':undefined} visibility="visible" transform={`translate(${p.x} ${p.y})`}>
    <title>{n===0?'しゅっぱつ':n>=goal?'ゴール':gate?.label??`${n} ますめ`}</title>
    {numbered && <line x2={p.dx} y2={p.dy} stroke={ink} strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>}
    <g className="sg-plate-size">
      <circle data-origin="" r={numbered?3.5:5} fill={ink} stroke="#142845" strokeWidth="1.4"/>
      {!numbered && <circle data-badge-dot="" r="2" fill="#162d4e"/>}
    </g>
    {numbered && <g transform={`translate(${p.dx} ${p.dy})`}>
      <g className="sg-plate-size">
        <circle r="12.2" fill="#132841"/>
        <circle data-badge-dot="" r="10.9" fill={n===goal?'#ffcf58':'#132841'} stroke={ink} strokeWidth="1.65"/>
        <text y=".4" dominantBaseline="central" textAnchor="middle" fill={n===goal?'#132841':'#fff'}>{n}</text>
      </g>
    </g>}
  </g>;
});

export function RailPlates({plates,version,marks,plane,eventBits,eventAt,high}:{eventBits?:number;eventAt?:number;high?:number;plates:readonly Plate[];version:Version;marks?:readonly DiceMark[];
  plane?:RefObject<SVGGElement|null>}) {
  return <g ref={plane} data-rail-plates="" aria-hidden="true">
    {plates.map((p,n)=>{
      const m=marks?.find(a=>a.pos===n);
      const tile=eventBits===undefined ? undefined : boardEventAt(n);
      return <Sign used={tile ? !!(tile.bit & eventBits!) : undefined} active={tile && eventAt===n || undefined}
        high={high!==undefined && n<=high || undefined} key={n} n={n} version={version} p={p} gl={!!plane} mark={m?.count} kind={m?.kind} reached={m?.reached}/>;
    })}
  </g>;
}
