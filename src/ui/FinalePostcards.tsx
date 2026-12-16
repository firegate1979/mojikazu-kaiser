export function SkyrailPeek(){
  return <>
    <circle cx="530" cy="210" r="82" fill="#fff6bc"/>
    <path d="M91 474Q95 382 172 413Q188 325 297 372Q360 352 396 440Q470 393 523 455Q562 370 638 414Q704 396 720 478V588H91Z" fill="#ecfbff"/>
    <path d="M94 516Q234 424 340 509Q455 461 561 514Q628 464 716 514V592H94Z" fill="#bfd8fa"/>
    <path d="M129 438L693 333M129 390L693 285M129 390V438L220 373 221 421 310 355 310 405 401 340 401 388 491 322 491 373 589 303 589 354 693 285V333"
      fill="none" stroke="#287ca8" strokeWidth="12" strokeLinejoin="round"/>
    <path d="M129 435L693 330" fill="none" stroke="#fff7cc" strokeWidth="6"/>
    <g data-gate-cameo="" transform="translate(0 0)">
      <path d="M233 223Q242 166 335 162Q426 158 449 210Q458 251 375 269Q294 285 233 223Z" fill="#ffc972" stroke="#244973" strokeWidth="9"/>
      <path d="M243 221Q364 246 440 203M266 181Q375 197 420 180" stroke="#f07877" strokeWidth="9" fill="none"/>
      <path d="M303 265L308 292H365L386 263" fill="#37608d" stroke="#244973" strokeWidth="8"/>
      <path d="M245 213L197 181 202 238 242 231Z" fill="#f07877" stroke="#244973" strokeWidth="8"/>
      <circle cx="416" cy="222" r="7" fill="#fffbe1"/>
    </g>
  </>;
}

export function MoonPeek(){
  return <>
    <circle cx="544" cy="219" r="94" fill="#59d9ff" stroke="#b5f4ff" strokeWidth="10"/>
    <path d="M484 182Q515 162 537 178L554 200 531 218 547 256 519 279 501 242 476 227ZM572 161Q612 166 628 208L620 240 592 228 593 206 572 195Z" fill="#8bf5a8"/>
    <path d="M91 445Q323 318 715 417V598H91Z" fill="#9ba7cc"/>
    <ellipse cx="251" cy="490" rx="108" ry="32" fill="#66749d" stroke="#b5bddd" strokeWidth="8"/>
    <ellipse cx="558" cy="480" rx="84" ry="24" fill="#8694b9"/>
    <g data-gate-cameo="">
      <path d="M298 420a99 99 0 0 1 198 0v41H298Z" fill="#46639a" stroke="#def5ff" strokeWidth="10"/>
      <path d="M320 405Q395 309 474 405Z" fill="#80caf4" stroke="#a8ecff" strokeWidth="7"/>
      <path d="M393 338V414M342 371L360 413M445 365L428 414" stroke="#e2fbff" strokeWidth="6" opacity=".8"/>
      <path d="M370 467V426H424V467" fill="#273a65" stroke="#fed677" strokeWidth="8"/>
    </g>
  </>;
}

export function RocketToOrbit(){
  return <g className="gate96-launch" data-rocket-preview="" aria-hidden="true">
    <path className="gate96-plume" d="M403 522Q334 470 381 403L400 309Q413 421 471 464Q488 503 403 522Z" fill="#fff1c6" stroke="#fcd77d" strokeWidth="13"/>
    <g className="gate96-rocket">
      <path d="M352 404 360 266 Q361 182 398 147Q438 183 442 266L451 404 431 422H373Z" fill="#f5fbff" stroke="#4375a6" strokeWidth="10"/>
      <path d="M365 218Q376 173 398 147Q421 172 435 218ZM361 351L331 405 371 396ZM443 351L472 405 435 396Z" fill="#ff777c"/>
      <circle cx="400" cy="268" r="22" fill="#53d9fb" stroke="#173a68" strokeWidth="9"/>
      <path d="M382 418Q398 461 414 418" fill="#ffce55"/>
    </g>
  </g>;
}

const stars=[[178,407],[220,344],[270,364],[316,286],[361,312],[411,247],[457,267],[505,208],[543,229],[581,181],[618,246]] as const;
export function LunarReturn({night=false}:{night?:boolean}){
  return <svg className="gate96-return" aria-hidden="true" viewBox="0 0 800 680" data-return={night?'night':'day'}>
    <defs>
      <linearGradient id="journey96-return-bg" x2="0" y2="1"><stop stopColor="#121640"/><stop offset=".65" stopColor="#1e3b6f"/><stop offset="1" stopColor="#18315c"/></linearGradient>
      <linearGradient id="journey96-return-glow"><stop stopColor="#ffdf7f"/><stop offset=".5" stopColor="#edf8ff"/><stop offset="1" stopColor="#91eafa"/></linearGradient>
    </defs>
    <rect x="93" y="73" width="614" height="498" rx="34" fill="url(#journey96-return-bg)"/>
    {Array.from({length:32},(_,i)=><circle key={i} cx={112+(i*197)%576} cy={100+(i*67)%327} r={i%5===0?3:1.5} fill="#fff9d1" opacity={i%3*.22+.28}/>)}
    <path d="M98 483Q493 419 702 465V567H98Z" fill="#44639e"/>
    <path d="M98 510Q220 470 334 525T706 505V567H98Z" fill="#234974"/>
    <path d="M122 487 198 487 198 507 350 507M173 541H353M461 521H632" stroke="#6fd4ee" fill="none" strokeWidth="4" opacity=".5"/>
    <g data-return-dish="" transform="translate(223 435)">
      <path d="M-25 74H64M3 73L6 23 20 19 38 74" fill="none" stroke="#dce6ff" strokeWidth="13" strokeLinecap="round"/>
      <path d="M-52-23Q-35 42 18 46Q61 37 70-26Q12 12-52-23Z" fill="#e4e9ff" stroke="#7491c6" strokeWidth="8"/>
      <path d="M18 35L20-7" stroke="#245782" strokeWidth="10" strokeLinecap="round"/>
      <circle cx="20" cy="-11" r="10" fill="#fff6c0"/>
    </g>
    <g data-return-beacon="" transform="translate(570 428)">
      <path d="M-32 101-21 12H21L32 101Z" fill="#fff0d1" stroke="#20355e" strokeWidth="6"/>
      <path d="M-25 44H25L28 62H-28ZM-33 0 0-40 33 0Z" fill="#ff777c"/>
      <path d="M-22 0H22V17H-22Z" fill="#fff08d"/>
      <path d="M-29 101H30" stroke="#86c9fd" strokeWidth="6"/>
    </g>
    <path className="gate96-signal" d="M244 425Q390 95 568 429" pathLength="1" fill="none" stroke="url(#journey96-return-glow)" strokeWidth="11" strokeLinecap="round"/>
    <g className="gate96-constellation" data-return-route="">
      <path d={'M'+stars.map(([x,y])=>x+' '+y).join('L')} pathLength="1" fill="none" stroke="#aadefb" strokeWidth="4"/>
      {stars.map(([x,y],i)=><circle key={x} cx={x} cy={y} r={i===0||i===10?9:6} fill="#fff0a3" stroke="#f6fbff" strokeWidth="2"/>)}
    </g>
    <g className="gate96-pass" data-return-ticket="" transform="translate(403 430) rotate(-9)">
      <path d="M-90-42H90V-16A16 16 0 0 0 90 16V42H-90V16A16 16 0 0 0-90-16Z" fill="#ffda82" stroke="#fff3b4" strokeWidth="5"/>
      <path d="M54-31V31" stroke="#a3747e" strokeWidth="3" strokeDasharray="4 4"/>
      <path d="M10-24A30 30 0 1 0 20 23 25 25 0 0 1 10-24Z" fill="#483d82"/>
      <path d="M-48-5-43 5-30 7-39 15-37 28-48 22-60 28-57 15-66 7-53 5Z" fill="#7854a0"/>
      <circle cx="72" cy="0" r="7" fill="#7854a0"/>
    </g>
  </svg>;
}
