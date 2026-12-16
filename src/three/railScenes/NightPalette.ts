import type { WorldId } from '../../game/worlds';

// The same identifiers and two lantern inks for each 3-D set and its
// no-WebGL print. Kept free of Three so the print does not need WebGL.
export const nightPalette = {
  ocean:   { effect:'plankton',       sky:'#101d49', light:'#69fff4', accent:'#6fc6ff' },
  dino:    { effect:'glowing-eggs',   sky:'#122e42', light:'#ffda68', accent:'#6bffbc' },
  volcano: { effect:'steam-lamps',    sky:'#311c41', light:'#ff9c57', accent:'#ffeb94' },
  abyss:   { effect:'jelly-stars',    sky:'#091936', light:'#69f9ff', accent:'#ff89e9' },
  toy:     { effect:'shadow-play',    sky:'#32204b', light:'#ffda74', accent:'#ffa4b4' },
  city:    { effect:'window-relay',   sky:'#182048', light:'#ffdd86', accent:'#ff97ad' },
  desert:  { effect:'sun-pillars',    sky:'#29194b', light:'#ffc053', accent:'#85f4ef' },
  snow:    { effect:'great-aurora',   sky:'#10265a', light:'#67ffce', accent:'#bc98ff' },
  skyrail: { effect:'airship-lights', sky:'#162656', light:'#5bffff', accent:'#ff6a84' },
  space:   { effect:'star-trails',    sky:'#090d2b', light:'#86dcff', accent:'#c891ff' },
  moon:    { effect:'earth-reply',    sky:'#080e28', light:'#5cf6ff', accent:'#ffeb87' },
} as const satisfies Record<WorldId,{effect:string;sky:string;light:string;accent:string}>;
