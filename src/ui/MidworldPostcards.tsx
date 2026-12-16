/** A momentary clue, never the whole next level. All coordinates match a
 * postcard behind the existing single shared WebGL gate. */
export function AbyssPeek() {
  return <>
    <circle cx="400" cy="324" r="209" fill="#06365d" stroke="#ffd778" strokeWidth="23"/>
    <circle cx="400" cy="324" r="185" fill="#28a8ba" stroke="#a6f1ef" strokeWidth="8"/>
    <path d="M246 278Q324 174 508 207M230 315Q323 234 530 248M282 431Q413 459 543 358"
      stroke="#abebdd" strokeWidth="10" opacity=".36" fill="none" strokeLinecap="round"/>
    <g data-gate-cameo="" transform="translate(0 0)">
      <path d="M254 281Q307 272 359 298Q389 278 409 285Q430 299 444 305Q511 280 559 323
        Q513 335 475 367Q451 388 425 379Q413 391 405 408Q394 437 368 455Q379 409 389 385
        Q323 397 292 360Q273 344 254 281Z" fill="#102c67" stroke="#77fff2" strokeWidth="4"/>
      <path d="M283 303Q331 306 383 333M432 334Q465 326 535 322" stroke="#827ad1" strokeWidth="9" fill="none" strokeLinecap="round"/>
      <circle cx="393" cy="317" r="4" fill="#fff6bf"/><circle cx="416" cy="322" r="4" fill="#fff6bf"/>
    </g>
    <g fill="#d0ffea" fillOpacity=".24" stroke="#bbfffb" strokeWidth="3">
      <circle cx="334" cy="239" r="15"/><circle cx="516" cy="278" r="10"/><circle cx="495" cy="389" r="21"/><circle cx="544" cy="359" r="9"/>
    </g>
    {Array.from({length:12},(_,i)=>{
      const a=i*Math.PI/6;
      return <circle key={i} cx={400+196*Math.cos(a)} cy={324+196*Math.sin(a)} r="6" fill={i%2?'#144063':'#fff6ce'}/>;
    })}
    <g data-gate-leaves="" fill="none" strokeLinecap="round">
      <path d="M156 536Q178 454 161 421M167 496Q130 465 123 428M164 517Q204 477 216 440" stroke="#ff957f" strokeWidth="15"/>
      <path d="M620 543Q635 468 674 434M639 507Q599 470 605 423M645 519Q682 488 724 503" stroke="#9cffb9" strokeWidth="13"/>
    </g>
  </>;
}

export function ToyPeek() {
  return <>
    <circle cx="396" cy="286" r="175" fill="#ffeaa7"/>
    <path d="M95 398 280 365 710 415V592H93Z" fill="#67c8b9"/>
    <path d="M90 481 284 418 700 482" stroke="#e2fff0" strokeWidth="9" fill="none"/>
    <g opacity=".8">
      <path d="M135 375 280 375 280 467 135 467Z M135 375 194 325 339 325 280 375Z" fill="#fda54d"/>
      <path d="M280 375 339 325 339 408 280 467Z" fill="#d46c69"/>
      <path d="M497 385 626 385 626 480 497 480Z M497 385 554 341 683 341 626 385Z" fill="#57a3e1"/>
      <path d="M626 385 683 341 683 433 626 480Z" fill="#367ba3"/>
      <circle cx="211" cy="419" r="22" fill="#fff2bb"/><path d="M530 431h67" stroke="#d7efff" strokeWidth="16" strokeLinecap="round"/>
    </g>
    <g data-gate-cameo="">
      <path d="M164 256Q283 174 461 250M137 313Q255 227 414 279" stroke="#fff3cb" strokeWidth="12" fill="none" strokeLinecap="round"/>
      <circle cx="420" cy="312" r="125" fill="#e95685" stroke="#233e64" strokeWidth="8"/>
      <path d="M301 283Q356 217 500 224Q551 270 541 338Q433 307 361 427Q300 398 295 318Z" fill="#ffd850"/>
      <path d="M361 427Q433 307 541 338Q530 416 451 432Q412 445 361 427Z" fill="#36bfe3"/>
      <path d="M338 251Q382 221 429 227" fill="none" stroke="#fffedb" strokeWidth="14" strokeLinecap="round"/>
      <ellipse cx="410" cy="458" rx="116" ry="21" fill="#274c83" opacity=".32"/>
    </g>
    <g data-gate-leaves="" fill="#fffbef">
      <path d="M242 510l16 -24 16 24-16 24ZM560 292l15-25 15 25-15 25Z"/>
      <circle cx="613" cy="223" r="10"/><circle cx="240" cy="289" r="12"/>
    </g>
  </>;
}

export function DesertPeek() {
  return <>
    <circle cx="435" cy="263" r="153" fill="#fff1b0"/>
    <path d="M91 345Q205 278 337 361T706 340V589H93Z" fill="#e8a05f"/>
    <path d="M91 443Q216 379 393 463Q535 516 702 425V584H91Z" fill="#f5c079"/>
    <path d="M97 484Q219 428 347 498 M126 521Q296 482 384 536 M547 509Q627 472 706 480"
      fill="none" stroke="#cf8153" opacity=".6" strokeWidth="7" strokeLinecap="round"/>
    <g data-gate-cameo="">
      <path d="M192 445 388 208 610 436 392 507Z" fill="#fad58c" stroke="#a36547" strokeWidth="8" strokeLinejoin="round"/>
      <path d="M388 208 610 436 392 507Z" fill="#b36d4e"/>
      <path d="M261 363 389 388 529 361M294 323 389 342 488 319M229 405 390 432 572 405"
        fill="none" stroke="#a57255" strokeWidth="9" opacity=".49"/>
      <path d="M326 475 333 408 380 384 385 492Z" fill="#583953" stroke="#ffcc77" strokeWidth="8"/>
      <circle cx="356" cy="413" r="7" fill="#fff8b8"/>
    </g>
    <g data-gate-leaves="">
      <path d="M114 528Q143 459 215 478Q266 494 239 527Q162 561 114 528Z" fill="#69d8ba"/>
      <path d="M151 528Q166 476 179 440" fill="none" stroke="#885143" strokeWidth="11"/>
      <path d="M176 441Q143 424 122 452Q155 394 179 427Q195 391 234 421Q212 419 183 444" fill="#40966a"/>
    </g>
  </>;
}

export function SandToSnow() {
  return <g aria-hidden="true">
    {[165,286,414,526,637].map((x,i)=><g key={x} transform={`translate(${x} ${417+i%2*59}) scale(${.77+i%3*.14})`}>
      <circle className="gate95-grain" r="13" fill="#e7a254" stroke="#ffedaf" strokeWidth="3"/>
      <path className="gate95-flake" d="M0-23V23M-20-12 20 12M-20 12 20-12M-7-17 0-11 7-17M-7 17 0 11 7 17"
        fill="none" stroke="#fbffff" strokeWidth="4" strokeLinecap="round"/>
    </g>)}
  </g>;
}

/** The toy's wound-up clock shares the city tower's dial position.
 * The hands and brass silhouette give way to the same clock in Sakura. */
export function ToyClock() {
  return <g className="gate95-toy-clock" aria-hidden="true" transform="translate(400 310)">
    <g className="gate95-clock-key">
      <path d="M0-63 V-104 M-21-105C-60-105-60-73-38-73Q-21-73 0-105Q21-73 38-73C60-73 60-105 21-105Z"
        fill="none" stroke="#9a3e62" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M0-63 V-104 M-21-105C-60-105-60-73-38-73Q-21-73 0-105Q21-73 38-73C60-73 60-105 21-105Z"
        fill="none" stroke="#ffe288" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <circle r="77" fill="#ae4f72" stroke="#fff1b7" strokeWidth="6"/>
    <circle r="62" fill="#fff5bb" stroke="#e8a940" strokeWidth="7"/>
    <path d="M0-46V-37M46 0H37M0 46V37M-46 0H-37" stroke="#a46b4b" strokeWidth="5" strokeLinecap="round"/>
    <path d="M0-33V0L24 15" fill="none" stroke="#284363" strokeWidth="10" strokeLinecap="round"/>
  </g>;
}
