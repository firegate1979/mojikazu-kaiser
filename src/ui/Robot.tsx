import type { Robot as Loadout } from '../game/parts';
import { paint } from './RobotRig';
export { RobotRig as Robot } from './RobotRig';

export function Train({ className = '', loadout }: { className?: string; loadout?: Loadout }) {
  const [main, shell, accent] = loadout ? paint[loadout.color] ?? paint[0] : ['#13ae94', '#dff6ff', '#ffc95a'];
  return <svg className={`train ${className}`} viewBox="0 0 300 130" aria-hidden="true">
    <path d="M10 111H290" stroke="#56d9ff" strokeWidth="3"/>
    <path d="M20 103Q49 60 92 48Q137 38 276 47L290 100Z" fill={shell} stroke="#22375b" strokeWidth="4"/>
    <path d="M21 103H288L285 82H39Z" fill={main}/>
    <path d="M60 66Q77 50 116 49L109 71H54Z" fill="#123252"/>
    <path d="M133 52h35v17h-35zm48 0h35v17h-35zm48 0h35v17h-35z" fill="#36a7c5"/>
    <path d="M44 82h237" stroke={accent} strokeWidth="6"/>
    <circle cx="91" cy="104" r="8" fill="#182a48"/><circle cx="231" cy="104" r="8" fill="#182a48"/>
    {loadout && <text x="205" y="99" fill="#fff" stroke="#102441" strokeWidth="2.5" paintOrder="stroke" textAnchor="middle" fontWeight="900" fontSize="17">{loadout.emblem}</text>}
  </svg>;
}
