export type Point = readonly [number, number];

// Centerlines in a 100 × 100 writing square. Each path is one pen stroke.
export const strokes: Record<string, readonly string[]> = {
  し: ['M38 17 C36 40 30 72 44 80 Q63 92 82 67'],
  つ: ['M17 38 C44 29 72 27 79 43 C91 64 63 77 48 80'],
  く: ['M66 16 Q46 38 30 49 Q26 53 33 58 Q54 74 68 87'],
  へ: ['M15 61 L39 35 Q43 31 49 36 L86 67'],
  て: ['M16 31 Q51 28 82 23 C52 38 38 58 55 72 Q62 79 72 81'],
  ひ: ['M18 31 L39 25 C15 55 18 80 43 82 C67 83 74 59 61 28 Q71 42 86 48'],
  そ: ['M27 21 L66 19 L36 43 Q54 41 81 39 C37 55 37 79 66 84'],
  ろ: ['M29 23 L68 20 L39 48 C92 32 92 87 43 83'],
  こ: ['M26 30 Q54 25 72 31 L67 37', 'M25 62 Q17 80 76 76'],
  い: ['M23 25 Q16 68 37 77 L47 64', 'M67 30 Q83 41 85 62'],
  り: ['M33 21 Q26 52 34 58 L42 46', 'M66 19 C72 59 58 77 46 85'],
  う: ['M37 16 Q51 19 62 24', 'M22 43 C87 14 83 70 47 85'],
  け: ['M22 23 Q14 61 23 76 L30 64','M43 42 L84 37','M63 20 C73 55 61 76 47 85'],
  と: ['M35 20 Q40 43 49 50','M74 34 C24 48 17 83 75 80'],
  に: ['M22 24 Q14 63 22 77 L30 66','M44 34 Q64 31 80 34','M45 59 Q37 74 82 72'],
  ら: ['M39 17 Q53 20 65 26','M34 34 L29 61 C72 32 94 69 61 82 Q48 88 38 87'],
  ち: ['M20 34 Q47 34 78 27','M49 17 L37 55 C80 34 91 75 47 85'],
  さ: ['M22 34 Q51 33 78 25','M43 17 Q49 44 65 54 L56 51','M32 63 Q20 82 70 84'],
  き: ['M23 28 L74 22','M22 45 L79 37','M43 15 Q47 47 66 62 L55 58','M30 66 Q20 83 69 84'],
  た: ['M17 34 L60 27','M42 16 Q36 55 19 83','M56 50 Q71 44 84 48','M54 66 Q43 82 87 79'],
  よ: ['M54 32 L82 28','M52 16 Q59 48 57 72 C51 93 15 84 24 71 Q37 56 83 79'],
  は: ['M22 22 Q13 58 22 78 L29 66','M42 38 L83 31','M64 18 Q75 64 64 77 C49 92 25 65 53 65 Q66 65 87 78'],
  ほ: ['M19 23 Q12 61 19 77 L27 66','M39 26 L83 20','M39 43 L84 36','M62 24 Q74 66 62 79 C46 93 27 65 53 66 Q68 67 87 79'],
  ま: ['M24 29 L78 23','M25 45 L75 40','M49 15 Q62 58 50 77 C36 93 12 71 37 66 Q49 61 83 79'],
  も: ['M41 17 C28 65 24 87 57 85 Q80 82 76 62','M20 35 Q42 43 57 37','M18 54 Q37 63 58 56'],
  せ: ['M14 46 L88 34','M61 18 Q65 38 57 59 L49 53','M34 24 C29 75 35 83 76 77'],
  や: ['M16 47 C42 29 77 22 83 38 Q91 58 63 60','M56 16 L53 34','M31 22 Q44 58 50 85'],
  ゆ: ['M20 30 Q14 50 23 68 C31 32 78 21 84 49 C91 76 54 80 43 64','M54 18 C64 44 60 77 46 87'],
  わ: ['M38 19 Q33 54 37 85','M17 40 L39 31 Q23 54 14 67 C42 36 74 26 83 49 Q93 71 64 80'],
  れ: ['M34 17 L34 85','M14 39 L39 31 L14 70 C41 44 69 16 72 38 C72 62 61 89 88 73'],
  ね: ['M35 18 L34 85','M15 39 L39 29 L13 68 C45 36 78 23 80 58 C84 93 48 86 57 71 Q63 60 87 83'],
  ん: ['M54 18 L19 82 C31 60 49 47 53 63 C54 87 68 93 83 60'],
  え: ['M38 17 L64 26','M22 44 L72 36 L19 84 C37 62 55 56 57 69 Q55 90 83 80'],
  お: ['M17 36 L60 29','M41 18 C42 44 42 80 31 82 C3 81 20 56 49 51 C81 45 86 70 66 81','M72 24 L86 38'],
  か: ['M16 42 Q68 21 64 48 C59 72 51 87 40 75','M44 17 Q35 51 20 80','M73 31 Q85 39 91 54'],
  な: ['M17 34 L58 27','M41 16 Q35 48 19 65','M70 29 L85 39','M64 48 C63 65 74 77 59 84 C32 92 35 65 61 67 Q71 68 86 79'],
  あ: ['M21 32 L79 24','M44 17 Q37 48 45 76','M63 40 C55 73 18 94 17 67 C18 42 82 35 84 62 Q86 78 64 86'],
  め: ['M27 28 Q33 53 56 73','M59 19 C55 50 28 91 17 73 C4 48 75 22 83 54 Q90 77 68 85'],
  の: ['M50 27 C43 57 34 79 19 72 C0 56 35 18 64 26 C101 37 84 73 65 80'],
  ぬ: ['M27 26 Q34 55 54 72','M61 18 C55 49 34 86 19 77 C1 57 58 25 76 45 C96 64 62 99 58 76 Q57 62 87 83'],
  む: ['M17 37 L59 29','M42 17 Q49 54 33 69 C12 82 11 50 31 51 C52 53 19 88 52 86 Q73 85 78 75','M70 30 L86 45'],
  み: ['M26 26 L53 22 C48 44 37 73 24 76 C4 78 17 44 51 52 Q71 57 88 68','M73 39 Q70 71 57 84'],
  す: ['M15 35 L85 28','M56 16 C60 40 62 69 44 62 C29 56 41 38 54 47 Q73 65 46 86'],
  ふ: ['M42 16 Q53 20 61 27','M48 35 C34 50 61 53 62 69 Q65 88 43 79','M33 58 Q24 71 14 75','M73 55 Q82 61 87 74'],
  る: ['M28 24 L71 20 L37 50 C74 32 96 64 69 80 C47 94 28 76 43 70 Q57 63 64 82'],
  を: ['M18 33 L73 26','M45 17 Q37 42 23 58 C51 40 63 50 59 70','M84 49 C46 55 21 78 49 83 Q63 87 80 83'],
  0: ['M50 17 C21 16 15 80 46 83 C80 89 85 17 50 17'],
  1: ['M49 19 L49 82'],
  2: ['M28 32 C39 6 74 16 72 38 Q70 53 27 81 L76 81'],
  3: ['M28 27 C70 8 84 37 52 48 C89 46 80 92 28 78'],
  4: ['M53 18 L24 62 L78 62','M64 19 L64 83'],
  5: ['M73 20 L32 20 L26 49 C89 27 90 96 28 78'],
  6: ['M67 19 C32 22 15 71 43 82 C82 96 88 37 43 50 L32 55'],
  7: ['M24 20 L76 20 L45 83'],
  8: ['M50 48 C12 33 27 17 50 17 C72 17 89 35 50 48 C6 65 21 83 50 83 C81 83 94 65 50 48'],
  9: ['M68 47 C57 60 24 60 24 37 C24 11 70 9 72 36 Q76 65 49 83'],
  10: ['M26 22 L26 80','M65 22 C40 21 39 80 65 81 C91 82 91 21 65 22'],
};

export function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export const traceRadius = 9.5; // About 26 CSS pixels at a 280 px writing size.

export function followCheckpoint(points: Point[], next: number, position: Point, width = traceRadius) {
  // Require checkpoints in order, and use a smaller target at the end of the stroke.
  const radius = next === points.length - 1 ? Math.min(width * 0.72, 7) : width;
  return next < points.length && distance(points[next], position) <= radius ? next + 1 : next;
}

const goalReach = 12; // The goal ring (6) plus a small fingertip.

/** 0…1 of the stroke under the finger itself; checkpoints run a little ahead of it. */
export function strokeProgress(points: Point[], next: number, finger?: Point) {
  const last = points.length - 1;
  if (next > last) return 1;
  let at = Math.max(0, next - 1);
  if (finger && next > 0) {
    let nearest = Infinity;
    for (let i = Math.max(0, next - 3); i < next; i++) {
      const [ax, ay] = points[i], dx = points[i + 1][0] - ax, dy = points[i + 1][1] - ay;
      const size = dx * dx + dy * dy;
      const t = size ? Math.max(0, Math.min(1, ((finger[0] - ax) * dx + (finger[1] - ay) * dy) / size)) : 0;
      const gap = distance(finger, [ax + dx * t, ay + dy * t]);
      if (gap < nearest) { nearest = gap; at = i + t; }
    }
  }
  return at / last;
}

/** A child who lifts just short of the flag believes the line is finished. */
export function reachesGoal(points: Point[], next: number, finger?: Point) {
  const progress = strokeProgress(points, next, finger);
  return progress >= .88 || !!finger && progress >= .75 && distance(finger, points.at(-1)!) <= goalReach;
}

export type Press = { next: number; restart?: true };
/** Where a finger put down on the pad picks the stroke up, or undefined if it is nowhere near. */
export function pressStroke(points: Point[], next: number, finger: Point, width = traceRadius): Press | undefined {
  const last = points.length - 1;
  const near = width * 1.35;
  const fromStart = distance(finger, points[0]);
  if (next <= 0) return fromStart <= near ? { next: followCheckpoint(points, 0, finger, width) } : undefined;
  // Tapping the flag closes the last gap.
  if (next >= last || strokeProgress(points, next) >= .85) {
    if (next > last || distance(finger, points[last]) <= Math.max(goalReach, width)) return { next: points.length };
  }
  const fromHead = distance(finger, points[next - 1]), toNext = distance(finger, points[next]);
  if (next > 3 && fromStart <= near && fromStart < Math.min(fromHead, toNext))
    return { next: followCheckpoint(points, 0, finger, width), restart: true };
  // A thick finger beside the tip still takes hold of it. One touch moves the
  // line on by one checkpoint at most, so tapping ahead cannot skip the writing.
  if (fromHead <= Math.max(near, 18) || toNext <= width)
    return { next: next < last && toNext < fromHead ? next + 1 : next };
  // Anywhere on the finished part: slide along it back to the tip.
  return points.slice(0, next).some(point => distance(finger, point) <= near) ? { next } : undefined;
}

export function samplePointerSegment(from: Point, to: Point): Point[] {
  const count = Math.max(1, Math.ceil(distance(from, to) / 2.5));
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  });
}
