import type { setSlots } from '../game/sets';

export function SeriesPart({ slot, variant, armor, metal, accent }: {
  slot: (typeof setSlots)[number]; variant: number; armor: string; metal: string; accent: string;
}) {
  const shapes = {
    head: [
      <><path d="M143 71Q150 34 180 26Q210 34 217 71L198 75 180 55 162 75Z" fill={armor}/><path d="m153 60 27-26 27 26-27-11Z" fill="#ffe59d"/></>,
      <><path d="m147 72-12-32 8-9 22 33 15-13 15 13 22-33 8 9-12 32-33 9Z" fill={armor}/><path d="m148 78 26 4-6 11-16-2Zm64 0-26 4 6 11 16-2Z" fill="#bcff7f"/></>,
      <><path d="M180 71 133 24 160 35 180 55 200 35 227 24Z" fill={metal}/><path d="m180 49 10 11-10 11-10-11Z" fill="#b7a0ff"/></>,
      <><path d="m157 72 4-25 19-28 14 31 9 22-23-10Z" fill={metal}/><path d="m171 52 9-18 8 18-8 9Z" fill="#ff6f98"/></>,
    ],
    wing: [
      <><path d="M153 148 58 62 112 61 138 127 59 101 37 64 65 48" fill="none" stroke="#ffe699" strokeWidth="8"/><path d="M37 54h73l6 17H32Z" fill={metal}/><path d="m56 110 79 24 14 30-74-10Z" fill={armor}/></>,
      <><path d="m152 143-34-57-72-9-14 27 26 46 29 14Z" fill={armor}/><path d="m47 99 41 10-9 44-26-18Z" fill="#97fd75"/><path d="m56 152 25 2-9 28-10-14Z" fill="#b9fbff"/></>,
      <><path d="M151 144 29 30 49 89 20 65 39 119 27 99 52 149 94 173Z" fill={metal}/><path d="m41 57 78 76-65-39m-8 21 59 39-49-17" fill="none" stroke="#acaaff" strokeWidth="4"/></>,
      <><path d="M154 143 80 57 40 57 25 93 55 151 107 169Z" fill={metal}/><path d="m32 90 37 47 55 16-28-29-42-54Z" fill="#e45272"/><circle cx="66" cy="104" r="19" fill="#b2f8ff" stroke="#fa9dcf"/><path d="m66 90 9 14-9 14-9-14Z" fill="#fff"/></>,
    ],
    weapon: [
      <><path d="M24 124h55l10 70-26 28-37-14Z" fill={armor}/><path d="M29 123h43v27H29Z" fill={metal}/><path d="M39 132h24m-26 32h36m-34 12h36" stroke="#ffe48f" strokeWidth="6"/></>,
      <><path d="M54 56 82 99 58 178 75 181 72 199H44l-5-17 9-6-13-58Z" fill="#b6ff91"/><path d="m55 77 11 29-12 57-7-48Z" fill="#f5fff1"/><path d="M53 196h13v27H53Z" fill={metal}/></>,
      <><path d="M19 126h24v67H19zm36 0h24v67H55z" fill={metal}/><path d="m27 133 8 2v39h-8Zm36 2 8-2v41h-8Z" fill="#b09bff"/><path d="M25 179h48l9 24-25 19-26-13Z" fill={armor}/></>,
      <><path d="m24 187 2-36 13-12 7 18 9-25 10 3-1 23 12-11 9 14-8 36-18 24-28-11Z" fill={metal}/><path d="m31 181 4-10 36 22-7 10Zm42-12 4 9-36 25-8-8Z" fill="#ff6f97"/></>,
    ],
    shield: [
      <><path d="m260 129 62 4 11 79-49 23-29-22Z" fill={armor}/><path d="M271 147h47v53h-47Z" fill={metal}/><path d="M294 145v57m-21-18h43" stroke="#ffcf68" strokeWidth="6"/></>,
      <><path d="m254 173 24-30 37 1 23 29-17 39-39 11-27-25Z" fill={armor}/><circle cx="294" cy="183" r="23" fill="#254946" stroke="#99ff9c" strokeWidth="5"/><path d="m297 167-13 19h10l-3 12 15-19h-12Z" fill="#efffdc"/></>,
      <><path d="m284 116 39 24 11 54-54 49-35-54 14-46Z" fill={metal}/><path d="m262 150 27 29 30-30-13 43-26 24-17-28Z" fill="#a5b6ff"/><path d="m282 162 11 16-10 16-9-16Z" fill={accent}/></>,
      <><path d="m290 121 40 24 4 48-40 44-44-33-3-48Z" fill="#ff8fae" fillOpacity=".52" stroke="#ffcbe3" strokeWidth="5"/><path d="m290 144 21 26-18 41-23-27Z" fill="#deffff" fillOpacity=".66"/><circle cx="291" cy="173" r="9" fill="#55ebff"/></>,
    ],
  };
  return <g data-series-part={slot} data-variant={variant}>{shapes[slot][variant]}</g>;
}
