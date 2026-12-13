import { useId } from 'react';
import type { Robot as Loadout } from '../game/save';

const paint = [
  ['#2e74ee','#effaff','#fb4d62'],
  ['#0fc497','#e1fff0','#ffc550'],
  ['#e84754','#ffd5d9','#ff9763'],
  ['#e7a72c','#fff1b9','#6a7cff'],
  ['#839fc4','#f4faff','#35dff9'],
  ['#4b4a69','#bcb8db','#ed87fc'],
];

export function Robot({ loadout }: { loadout: Loadout }) {
  const id = useId();
  const [main, shell, accent] = paint[loadout.color] ?? paint[0];
  const armor = `url(#${id}-armor)`;
  const metal = `url(#${id}-metal)`;
  return <svg className="robot" viewBox="0 0 360 332" role="img" aria-label="カスタムしたカイザーロボ">
    <defs>
      <linearGradient id={`${id}-armor`} x2=".85" y2="1"><stop stopColor={shell}/><stop offset=".29" stopColor={main}/><stop offset="1" stopColor="#14244c"/></linearGradient>
      <linearGradient id={`${id}-metal`} x2=".55" y2="1"><stop stopColor="#fff"/><stop offset=".5" stopColor={shell}/><stop offset="1" stopColor="#52668c"/></linearGradient>
      <radialGradient id={`${id}-light`}><stop stopColor="#d9fbff" stopOpacity=".85"/><stop offset="1" stopColor="#19d6ff" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="180" cy="307" rx="143" ry="24" fill={`url(#${id}-light)`}/>
    <ellipse cx="180" cy="304" rx="120" ry="17" fill="#092447" stroke="#50d7f8" strokeWidth="2"/>
    <ellipse cx="180" cy="303" rx="91" ry="10" fill="#133b63" stroke="#2f87b0" strokeDasharray="9 8"/>
    <g className="robot-body" stroke="#081529" strokeWidth="3.5" strokeLinejoin="round">
      {[false,true].map(mirror => <g key={String(mirror)} transform={mirror ? 'translate(360) scale(-1 1)' : ''}>
        {loadout.wing === 0 && <><path d="M154 125 39 53 47 122 91 155 54 140 70 171 149 163Z" fill={armor} stroke="#67aaff"/><path d="m41 56 107 72-38-4-62-18Z" fill={accent}/><path d="m54 116 72 28-42-5Z" fill="#bff6ff" stroke="none"/></>}
        {loadout.wing === 1 && <><path d="M145 131 22 55 58 133 22 122 80 166 150 157Z" fill="#6be9fc" stroke="#dcfcff"/><path d="m44 84 91 52-53 9Z" fill={main}/></>}
        {loadout.wing === 2 && Array.from({ length: mirror ? 2 : 5 }, (_, i) =>
          <path key={i} transform={`translate(${25 + (i % 3) * 25} ${49 + Math.floor(i / 3) * 47}) rotate(-24)`}
            d="M0 12 12 0 24 12 24 40 12 50 0 40Z" fill={mirror ? '#3ed9ff' : '#ffce54'} stroke="#e9fbff"/>)}
        {loadout.wing === 3 && <><path d="m65 42 35 6 14 27-8 93H57l-5-91Z" fill={metal}/><path d="m65 52 28 4 7 53-39-4Z" fill={main}/><path d="m60 145 40 4-4 30H64Z" fill="#2fdbff"/></>}
        <path d="m119 189 57 8-10 51-15 16-34-3-9-34Z" fill={armor}/>
        <path d="m118 238 48 4-2 43-15 16-50-1-8-13Z" fill={metal}/>
        <path d="m103 276 53 2-2 15-52 2-10-8Z" fill={main}/>
        <path d="m124 244 24 3-6 22-23-1Z" fill="#253951"/>
        <path d="m113 116-35 3-17 28 6 32 33 4 22-28Z" fill={armor}/>
        <path d="m69 163 29 1 6 45-23 14-20-22Z" fill={metal}/>
        <path d="m72 128 27-3-5 16-27 9Z" fill={accent}/>
        <path d="m71 193 20 4 5 16-10 12-16-8Z" fill="#263d63"/>
      </g>)}
      <path d="M116 183 244 183 232 221 208 231 180 216 152 231 127 221Z" fill={armor}/>
      <path d="M112 118 149 100H211L248 118 224 175 209 192H151L135 175Z" fill={metal}/>
      <path d="m114 119 45 8 21 19 21-19 45-8-14 29-38 24h-28l-39-24Z" fill={armor}/>
      <path d="m142 174 38 14 38-14-10 16-28 11-28-11Z" fill={accent}/>
      <path d="m151 68 13-19 32 0 13 19 3 31-13 17h-38l-13-17Z" fill={metal}/>
      <path d="m147 74 33 7 33-7-5 22-28 7-28-7Z" fill="#17294b"/>
      <path d="m156 82 19 4-5 7-12-2Zm48 0-19 4 5 7 12-2Z" fill="#54f5ff" stroke="none"/>
      <path d="m170 98 10-3 10 3-1 10-9 5-9-5Z" fill={accent}/>
      {loadout.head === 0 && <path d="M180 79 134 40 155 47 180 62 205 47 226 40Z" fill="#ffcd50"/>}
      {loadout.head === 1 && <path d="M142 67 158 40Q179 20 204 42L218 67 180 54Z" fill={armor} stroke="#dcfaff"/>}
      {loadout.head === 2 && <path d="M153 67 148 42 165 55 180 21 196 55 212 43 207 68 180 59Z" fill="#5af1ff"/>}
      {loadout.head === 3 && <path d="M146 69 158 45 180 50 203 45 215 69 204 86 180 77 157 86Z" fill={accent}/>}
      <path d="m173 57 7-9 7 9-7 9Z" fill="#ff5a73"/>
      <path d="m180 126 23 12 1 27-24 14-24-14 1-27Z" fill="#11243e" stroke="#ffd373" strokeWidth="4"/>
      <text x="180" y="160" textAnchor="middle" fill="#ffdf82" stroke="none" fontSize="23" fontWeight="900">{loadout.emblem}</text>
      {loadout.weapon === 0 && <g transform="rotate(-18 57 213)"><path d="M51 182 52 71 61 52 67 78 64 183Z" fill="#ff70bd" stroke="#ffd9fc"/><path d="m58 81 2 103" stroke="#fff" strokeWidth="3"/><rect x="45" y="181" width="27" height="15" rx="4" fill={accent}/><rect x="52" y="192" width="13" height="36" rx="4" fill={metal}/></g>}
      {loadout.weapon === 1 && <g transform="rotate(-16 60 206)"><path d="M60 58 42 111 57 106 55 232H66L64 106 80 111Z" fill="#ffd35d" stroke="#fff2b5"/></g>}
      {loadout.weapon === 2 && <><path d="m32 190 18-64 19 9 18 69-27 22Z" fill={metal}/><path d="m42 154 32 13m-38 9 43 14" stroke={main} strokeWidth="8"/></>}
      {loadout.weapon === 3 && <><path d="M29 132h47l11 64-20 28-36-12Z" fill={armor}/><ellipse cx="51" cy="140" rx="20" ry="13" fill="#193157" stroke="#63dbff"/><ellipse cx="51" cy="140" rx="9" ry="6" fill="#64fbff"/></>}
      {loadout.shield === 0 && <><path d="m271 123 51 17-1 57-36 44-34-43 3-53Z" fill={armor} stroke="#c3eaff"/><path d="m286 146 20 8-2 38-19 27-17-27 1-36Z" fill={accent}/></>}
      {loadout.shield === 1 && <><path d="M258 181Q267 134 295 131Q330 138 335 181L318 218H275Z" fill={metal}/><path d="m271 164 22-18 25 19-10 15h-28Z" fill={main}/><path d="M267 190h59" stroke={accent} strokeWidth="6"/></>}
      {loadout.shield === 2 && <path d="M273 130 331 151 325 207 285 237 243 196Z" fill="#62e8ff" fillOpacity=".43" stroke="#a0f4ff" strokeWidth="5"/>}
      {loadout.shield === 3 && <path d="m286 132 13 29 32 3-24 21 6 32-28-16-27 17 5-32-24-21 32-4Z" fill="#ffd267" stroke="#fff0ab"/>}
    </g>
  </svg>;
}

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
