import { SkyrailPeek, MoonPeek, RocketToOrbit } from './FinalePostcards';
import type { WorldId } from '../game/worlds';
import { AbyssPeek, ToyPeek, DesertPeek, SandToSnow, ToyClock } from './MidworldPostcards';

/** An illustrated glimpse, not another rail renderer. The hinged miniature
 * in front and its still replacement use the same 800 × 680 registration. */
const skies:Record<WorldId,[string,string,string]>={
  dino:['#0c9fa6','#ffe89c','#f88762'],volcano:['#50284f','#fa624f','#ffbc4d'],
  abyss:['#0c405c','#12698b','#213659'],toy:['#9968aa','#ffaaca','#ffdc8f'],desert:['#438dc4','#f8b27a','#f6cd7b'],
  skyrail:['#3d9fee','#a9e7ff','#f8fcff'],moon:['#0d153c','#334477','#7394b2'],
  city:['#60caff','#c7f3ff','#fff5bb'],snow:['#15184d','#5156b3','#ffa5af'],
  space:['#1d175d','#6237a1','#eb8ac8'],ocean:['#111651','#534cab','#ffaf94'],
};

function Fern({x,y,angle,size}:{x:number;y:number;angle:number;size:number}){
  return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
    <path d="M0 0 Q-9 -77 0 -139" stroke="#d6ee87" fill="none" strokeWidth="5"/>
    {Array.from({length:6},(_,i)=><g key={i} transform={`translate(-4 ${-14-i*21}) scale(${1-i*.11})`}>
      <path fill="#59c664" d="M0 1 Q-41 6 -48 -30 Q-10 -31 0 1"/>
      <path fill="#a9de5b" d="M0 1 Q37 6 48 -36 Q10 -31 0 1"/>
    </g>)}
    <path d="M0 -131 Q-20 -149 1 -176 Q20 -151 0 -131" fill="#e4ef77"/>
  </g>;
}

function Forest(){
  return <>
    <circle cx="396" cy="282" r="173" fill="#fffbce" opacity=".35"/>
    <circle cx="396" cy="282" r="144" fill="#fffbd0"/>
    <path fill="#78bda1" d="M70 360 117 203 239 286 315 232 440 322 561 206 646 280 706 168 748 430 60 430Z"/>
    <path fill="#307f77" d="M64 194 Q180 184 275 321 Q368 364 506 299 Q600 213 737 255 V440 H64Z"/>
    <g data-gate-cameo="">
      <path fill="#103e49" d="M713 391 H348 Q391 362 411 330 Q452 267 404 222 C388 207 378 208 356 212 C292 226 288 197 309 186 Q322 179 342 161 C359 146 387 149 404 162 C472 209 470 257 496 279 C528 307 597 266 662 322 Q688 342 713 391Z"/>
      <path d="M356 162 Q369 151 390 158" fill="none" stroke="#ffe98a" strokeWidth="5" strokeLinecap="round"/>
      <circle cx="364" cy="178" r="9" fill="#ffdb6b"/><circle cx="362" cy="178" r="5" fill="#152e39"/>
      <circle cx="359" cy="175" r="2.6" fill="#fffad2"/>
      <path d="M308 197 Q320 208 334 196" stroke="#ffe99b" fill="none" strokeLinecap="round" strokeWidth="4"/>
      <path fill="none" d="M280 191 q-12 -15 -28 -9 q7 -21 -20 -23 M513 204 q12 -17 29 -9 q8 -21 28 -21" stroke="#236a64" strokeLinecap="round" strokeWidth="6"/>
    </g>
    <path fill="#165343" d="M47 276 Q146 260 219 332 Q344 385 548 348 Q625 320 761 294 V600 H47Z"/>
    <path fill="#dd974e" d="M143 569 Q109 429 249 396 Q370 356 550 376 Q665 417 660 584Z"/>
    <path fill="#ffda79" d="M160 574 Q148 422 282 402 Q437 366 548 390 Q647 431 635 580Z"/>
    <path fill="#ffe89a" d="M190 493 Q273 399 380 408 L488 385 Q400 374 282 402 Q190 425 190 493"/>
    <path stroke="#d59745" strokeWidth="8" strokeLinecap="round"
      d="M224 481h12 M268 417h5 M492 405h21 M549 438h8 M552 513h16 M272 512h9 M464 547h23"/>
    <g data-gate-print="">
      <g transform="translate(399 472) rotate(-12)">
        <path fill="#b15a33" stroke="#fff2b7" strokeWidth="8" d="M-53 18 C-54 3 -117 -7 -119 -55 Q-117 -80 -45 -37 C-47 -60 -33 -99 -4 -99 C21 -99 28 -60 29 -37 Q95 -87 109 -55 C114 -20 51 -9 42 18 C42 56 11 63 -24 59 Q-57 55 -53 18Z"/>
        <path fill="#824235" d="M-113 -43 Q-101 -58 -32 -18 C-38 -40 -25 -82 -2 -83 Q16 -83 29 -38 Q16 -101 -6 -96 Q-43 -91 -45 -37 Q-120 -83 -113 -43 M30 -24 Q76 -54 106 -45 Q112 -81 30 -36Z"/>
        <path d="M-140 17 h-25 m37 31 -17 10 M133 -7 l23 -11 m-30 52 20 7" stroke="#b15a33" strokeWidth="10" strokeLinecap="round"/>
      </g>
    </g>
    <g data-gate-leaves="">
      <Fern x={154} y={441} angle={17} size={1.07}/><Fern x={157} y={485} angle={42} size={.9}/>
      <Fern x={670} y={413} angle={-34} size={1.05}/><Fern x={642} y={513} angle={-20} size={.89}/>
      <Fern x={632} y={565} angle={-56} size={.69}/><Fern x={202} y={574} angle={37} size={.7}/>
    </g>
  </>;
}

function Volcano(){
  return <>
    <circle cx="403" cy="326" r="197" fill="#ffa342" opacity=".47"/>
    <path fill="#732f4b" d="M64 205 252 330 438 376 542 310 671 185 753 360 V605 H64Z"/>
    <g data-gate-cameo="" fill="#ffd4b1">
      <path d="M371 265 C370 214 289 226 300 177 C252 166 272 99 336 106 C391 57 476 100 466 141 C534 140 536 208 468 212 Q434 210 419 265Z" opacity=".85"/>
      <path d="M384 268 Q392 222 349 194 Q401 185 387 149 Q471 150 452 186 Q397 210 410 268Z" fill="#fff3c6"/>
    </g>
    <path fill="#65233c" d="M100 398 230 336 335 245 462 245 566 337 704 400 V600 H90Z"/>
    <path fill="#dc3e3f" d="M207 345 328 238 458 244 542 321 472 296 438 328 377 301 339 328 349 278Z"/>
    <path fill="#ff8738" d="M308 255 335 235 359 251 394 234 431 249 458 238 482 259 445 275 466 305 409 290 384 326 353 262 303 305Z"/>
    <path fill="#ff5124" d="M83 372 H277 L399 324 553 369 H717 V588 H83Z"/>
    <path fill="#ffce49" d="M251 586 451 497 300 448 411 400 366 369 398 314 388 369 453 398 366 440 555 500 438 581Z"/>
    <path fill="#fff696" d="M329 595 468 506 334 445 425 400 372 367 438 399 357 444 496 497 388 595Z"/>
    <path fill="#38213b" d="M68 324 201 381 368 366 274 401 340 412 243 453 394 498 277 528 239 610 H61Z M736 321 586 366 433 350 484 400 420 436 597 493 488 603 H753Z"/>
    <path fill="#894558" d="M65 350 200 379 363 370 281 393 196 414Z M451 358 602 377 492 390Z M617 481 738 415 625 520 539 547Z M228 455 367 495 250 496 121 447Z"/>
    <g data-gate-leaves="" fill="#fff6de" opacity=".8">
      <path d="M216 441 Q236 401 207 375 Q158 334 229 294 Q195 335 231 364 Q269 404 216 441"/>
      <path d="M556 454 Q524 422 552 388 Q572 368 553 341 Q611 364 573 405 Q552 425 556 454"/>
    </g>
  </>;
}

function Sakura(){
  return <>
    <circle cx="408" cy="298" r="165" fill="#fffce0"/>
    <path fill="#84c4bf" d="M55 251 136 214 339 334 441 300 635 207 738 262 V585 H55Z"/>
    <path fill="#6f99b4" d="M70 356 H166 V322 H228 V349 H258 V292 H320 V355 H474 V326 H520 V273 H586 V353 H749 V519 H70Z"/>
    <g data-gate-cameo="">
      <path fill="#af473c" stroke="#813545" strokeWidth="9" d="M334 463 V239 H466 V463Z"/>
      <path fill="#199785" stroke="#1d6372" strokeWidth="9" strokeLinejoin="round" d="M307 247 400 136 493 247Z"/>
      <circle cx="400" cy="310" r="52" fill="#fffec6" stroke="#f1ad40" strokeWidth="11"/>
      <path d="M400 277 V310 L424 325" stroke="#284363" strokeWidth="11" fill="none" strokeLinecap="round"/>
      <path d="M177 489 H638 V408 H177Z" fill="#ffe4a1"/>
      <path d="M146 422 197 381 H579 L654 422Z" fill="#187c7c"/>
      {[204,264,324,384,444,504,564].map(i=><rect key={i} x={i} y="434" width="33" height="50" rx="8" fill="#344d74"/>)}
    </g>
    <path fill="#70bc9c" d="M58 480 H762 V594 H58Z"/>
    <path fill="#e46c4e" d="M58 528 Q408 426 742 528 V579 Q408 480 58 579Z"/>
    <g data-gate-leaves="">
      {[0,1].map(i=><g key={i} transform={i?'translate(800 -30) scale(-1 1)':undefined}>
        <path d="M141 547 Q151 444 241 331 M183 417 154 327" stroke="#784452" strokeWidth="24" fill="none"/>
        {[[137,312],[221,329],[256,273],[191,248],[131,223]].map(([x,y])=>
          <g key={x} transform={`translate(${x} ${y})`}><circle r="71" fill="#ec79a9"/><circle cy="-17" r="61" fill="#ffb8d6"/><circle cx="22" cy="-41" r="21" fill="#ffe1e7"/></g>)}
      </g>)}
    </g>
  </>;
}

function Aurora(){
  return <>
    <g data-gate-cameo="">
      <path d="M62 197 C234 54 218 338 435 187 S607 239 758 123" stroke="#63ccff" strokeWidth="121" fill="none" opacity=".31"/>
      <path d="M64 240 C234 97 228 373 435 229 S607 286 749 172" stroke="#63eeb5" strokeWidth="52" fill="none" opacity=".55"/>
      <path d="M64 263 C234 120 228 396 435 252 S607 309 749 195" stroke="#bdffbd" strokeWidth="13" fill="none"/>
    </g>
    <path fill="#b9ddff" d="M56 473 211 287 274 338 392 186 506 333 584 268 748 457 V599 H60Z"/>
    <path fill="#587dc4" d="M178 409 390 197 309 386 393 333 513 347 594 409Z"/>
    <path fill="#fbf6ff" d="M290 314 392 184 482 303 412 272 398 309 358 267Z M473 409 584 268 660 361 591 337 559 366 545 346Z"/>
    <path fill="#e5fcff" d="M51 433 Q200 380 403 434 T749 387 V589 H55Z"/>
    {[113,183,232,546,615,681].map((x,i)=><g key={x} transform={`translate(${x} ${507+i%2*33}) scale(${1-i%3*.11})`}>
      <path fill="#1a5673" d="M0 -194 -42 -105 H-24 L-65 -42 H-31 L-75 5 H75 L32 -42 H65 L24 -105 H42Z"/>
      <path fill="#fff" d="M0 -195 -27 -136 H27Z M-39 -79 H39 L53 -59 H-53Z"/>
    </g>)}
  </>;
}

function Orbit(){
  return <g data-gate-cameo="">
    <g transform="translate(401 326) rotate(-20)">
      <circle r="153" fill="#ec765b"/>
      <path d="M-149 -31 A152 152 0 0 1 152 0 Q121 111 -22 117 Q-147 107 -149 -31" fill="#ffbb61"/>
      <path d="M-140 -54 A152 152 0 0 1 139 -59 Q-10 -111 -140 -54" fill="#fff2a6"/>
      <path d="M-152 1 Q-9 -52 152 1 M-120 86 Q4 46 120 86" stroke="#ffeb97" strokeWidth="21" fill="none"/>
      <path d="M-143 -58 C-434 7 -142 91 0 91 S434 7 143 -58" fill="none" stroke="#bd98ff" strokeWidth="39"/>
      <path d="M-143 -61 C-434 0 -142 81 0 81 S434 0 143 -61" fill="none" stroke="#ebfcff" strokeWidth="18"/>
    </g>
    <circle cx="546" cy="150" r="32" fill="#9fffee"/><circle cx="235" cy="522" r="19" fill="#ffbe74"/>
  </g>;
}

function HomeBeacon(){
  return <>
    <path d="M85 395 H723 V595 H85Z" fill="#238fb3"/>
    <path d="M127 457 H295 M440 429 H634 M369 487 H588 M214 542 H388" stroke="#86e1ed" strokeWidth="12" strokeLinecap="round"/>
    <g data-gate-cameo="">
      <path d="M385 232 90 95 V280Z M416 232 724 133 V303Z" fill="#ffe598" opacity=".39"/>
      <path d="M325 450 365 256 H435 L475 450Z" fill="#fff7dc"/>
      <path d="M334 396 345 344 H454 L465 396Z M342 266 H458 V244 H342Z M341 202 400 152 459 202Z" fill="#e45145"/>
      <path d="M366 204 H434 V243 H366Z" fill="#fff698"/>
      <path d="M380 450 V412 H420 V450Z M389 314 V281 H411 V314Z" fill="#294369"/>
    </g>
    <path d="M81 477 205 414 334 428 449 440 527 493 H81Z" fill="#243c60"/>
    <path d="M166 432 284 391 347 432 307 454Z" fill="#438d86"/>
  </>;
}

const postcards={dino:Forest,volcano:Volcano,abyss:AbyssPeek,toy:ToyPeek,desert:DesertPeek,city:Sakura,snow:Aurora,skyrail:SkyrailPeek,space:Orbit,moon:MoonPeek,ocean:HomeBeacon};
export function GatePostcard({world,from}:{world:WorldId;from?:WorldId}){
  const [top,middle,bottom]=skies[world], Illustration=postcards[world];
  return <svg className="gate94-postcard" aria-hidden="true" viewBox="0 0 800 680">
    <defs>
      <linearGradient id="gate94-sky" x2="0" y2="1">
        <stop stopColor={top}/><stop offset=".57" stopColor={middle}/><stop offset="1" stopColor={bottom}/>
      </linearGradient>
      <clipPath id="gate94-view"><rect x="98" y="79" width="604" height="489" rx="41"/></clipPath>
    </defs>
    <g clipPath="url(#gate94-view)">
      <rect x="90" y="65" width="620" height="510" fill="url(#gate94-sky)"/>
      {Array.from({length:20},(_,i)=><path key={i} fill="#fff7bd"
        transform={`translate(${123+(i*241)%560} ${114+(i*81)%(world==='space'?404:136)}) scale(${i%3===1?.88:.46})`}
        d="M0 -15 Q2 -1 12 0 Q2 1 0 15 Q-2 1 -12 0 Q-2 -1 0 -15"/>)}
      <Illustration/>
      {from==='skyrail' && world==='space' && <RocketToOrbit/>}
      {from==='toy' && world==='city' && <ToyClock/>}
      {from==='desert' && world==='snow' && <SandToSnow/>}
    </g>
  </svg>;
}
