// Stable bits are part of the replay format. Only a regular landing can arm
// one; a bubble changes the next regular die, not the kind of landing.
export const BOARD_EVENTS = [
  {pos:3,  bit:1,  kind:'turbo',     delta:2},
  {pos:10, bit:2,  kind:'lucky',     delta:0},
  {pos:12, bit:4,  kind:'banana',    delta:-1},
  {pos:16, bit:8,  kind:'bubble',    delta:0},
  {pos:23, bit:16, kind:'whirlwind', delta:-2},
  {pos:29, bit:32, kind:'turbo',     delta:3},
  {pos:34, bit:64, kind:'gate',      delta:0},
] as const;

export type BoardEvent = typeof BOARD_EVENTS[number];
export type BoardEventKind = BoardEvent['kind'];
export const boardEventAt = (pos:number) => BOARD_EVENTS.find(e=>e.pos===pos);
export type MovementSegment = 'base'|'forced'|'bonus';
export type LuckyValue = 0|1|2|3; // 0 = star; 1…3 are a separate die, never added to the face.
