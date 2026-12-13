export { RobotRig as Robot } from './RobotRig';

export function Train({ className = '' }: { className?: string }) {
  return <svg className={`train ${className}`} viewBox="0 0 300 130" aria-hidden="true">
    <path d="M10 111H290" stroke="#56d9ff" strokeWidth="3"/>
    <path d="M20 103Q49 60 92 48Q137 38 276 47L290 100Z" fill="#dff6ff" stroke="#22375b" strokeWidth="4"/>
    <path d="M21 103H288L285 82H39Z" fill="#13ae94"/>
    <path d="M60 66Q77 50 116 49L109 71H54Z" fill="#123252"/>
    <path d="M133 52h35v17h-35zm48 0h35v17h-35zm48 0h35v17h-35z" fill="#36a7c5"/>
    <path d="M44 82h237" stroke="#ffc95a" strokeWidth="6"/>
    <circle cx="91" cy="104" r="8" fill="#182a48"/><circle cx="231" cy="104" r="8" fill="#182a48"/>
  </svg>;
}
