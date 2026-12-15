// Presentation only. The prize was chosen and credited before this screen mounted.
export const TURN = 2 * Math.PI;
export const teeth = (radians:number) => Math.floor(12*radians/TURN + 1e-8);

export function dialAngle(x:number,y:number,r:number) {
  // Near the centre a few pixels of jitter could otherwise make half a turn.
  return Math.hypot(x,y) < Math.max(7,r*.23) ? null : Math.atan2(y,x);
}

export function ratchet(rotation:number, from:number|null, to:number|null) {
  if (from === null || to === null) return rotation;
  // Screen y points down, so a positive short arc is clockwise, including ±π.
  const delta = Math.atan2(Math.sin(to-from),Math.cos(to-from));
  if (delta <= 0 || delta > Math.PI*.75) return rotation;
  return rotation + delta >= TURN-1e-7 ? TURN : rotation+delta;
}

export function rollStart(index:number) {
  return index>0 ? {phase:'dispense' as const,rotation:TURN} : {phase:'coin' as const,rotation:0};
}
