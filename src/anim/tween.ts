import { pivots, type JointName, type JointPose, type Pose } from './poses';

export type Motion = {
  duration: number;
  frames: { at: number; pose: Pose }[];
};

const neutral = { dx: 0, dy: 0, r: 0, s: 1, sy: 1, o: 1 };
const fields = Object.keys(neutral) as (keyof JointPose)[];
const joints = Object.keys(pivots) as JointName[];

export function samplePose({ frames }: Motion, time: number): Pose {
  const right = frames.findIndex(frame => frame.at > time);
  if (right === -1) return frames[frames.length - 1].pose;
  if (right === 0) return frames[0].pose;
  const from = frames[right - 1], to = frames[right];
  const t = (time - from.at) / (to.at - from.at);
  const mix = t * t * (3 - 2 * t);
  const pose: Pose = {};
  for (const name of joints) {
    const start = from.pose[name], end = to.pose[name];
    if (!start && !end) continue;
    const joint: JointPose = {};
    for (const field of fields) {
      const a = start?.[field] ?? neutral[field];
      const b = end?.[field] ?? neutral[field];
      joint[field] = a + (b - a) * mix;
    }
    pose[name] = joint;
  }
  return pose;
}

export function jointTransform({ dx = 0, dy = 0, r = 0, s = 1, sy = 1 }: JointPose, [x, y]: readonly [number, number]) {
  return `translate(${x + dx} ${y + dy}) rotate(${r}) scale(${s} ${s * sy}) translate(${-x} ${-y})`;
}
