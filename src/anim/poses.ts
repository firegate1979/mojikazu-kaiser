export const pivots = {
  root: [180, 205], legR: [150, 196], shinR: [140, 244], legL: [210, 196], shinL: [220, 244],
  torso: [180, 205], wingR: [150, 140], wingL: [210, 140], head: [180, 112], eyes: [180, 88],
  armR: [108, 128], foreR: [84, 168], weapon: [58, 210], armL: [252, 128], foreL: [276, 168],
  shield: [276, 168],
} as const;
export type JointName = keyof typeof pivots;
export type JointPose = { r?: number; dx?: number; dy?: number; s?: number; sy?: number; o?: number };
export type Pose = Partial<Record<JointName, JointPose>>;

export const poses = {
  saberUp:{armR:{r:155},foreR:{r:15},weapon:{r:-155},torso:{r:4}},
  saberDown:{armR:{r:35},foreR:{r:-10},weapon:{r:-145},torso:{r:-7}},
  saberUp2:{armR:{r:115},foreR:{r:-25},weapon:{r:-135},torso:{r:3}},
  drill:{armR:{r:78},foreR:{r:4},weapon:{r:-172},torso:{r:-6}},
  cannon:{armR:{r:78},foreR:{r:0},weapon:{r:-168}},
  guard:{armL:{r:60},foreL:{r:55}},
  cross:{armR:{r:-40},foreR:{r:-95},armL:{r:40},foreL:{r:95},wingR:{r:-14},wingL:{r:14}},
  burst:{armR:{r:78},foreR:{r:0},weapon:{r:-168},armL:{r:-40},foreL:{r:-30},wingR:{r:-16},wingL:{r:16}},
  fold:{armR:{r:-25,s:.7},armL:{r:25,s:.7},foreR:{r:-70},foreL:{r:70},legR:{r:-8,dy:-55},legL:{r:8,dy:-55},shinR:{r:55},shinL:{r:-55},head:{dy:42,s:.75},wingR:{r:-35,s:.8},wingL:{r:35,s:.8},torso:{sy:.82}},
  air:{legR:{r:-14},shinR:{r:28},legL:{r:6},shinL:{r:-12}},
  lean:{torso:{r:-7}},
  finsaber:{armR:{r:155},foreR:{r:15},weapon:{r:-155},armL:{r:-38},foreL:{r:-22},wingR:{r:-14},wingL:{r:14},head:{r:-6}},
  findrill:{armR:{r:122},foreR:{r:8},weapon:{r:-170},armL:{r:-38},foreL:{r:-22},wingR:{r:-14},wingL:{r:14},head:{r:-6}},
  fincannon:{armR:{r:100},foreR:{r:0},weapon:{r:-150},armL:{r:-38},foreL:{r:-22},wingR:{r:-14},wingL:{r:14},head:{r:-6}}
} satisfies Record<string, Pose>;
export const lance: Pose = { armR: { r: 68 }, weapon: { r: -132 }, torso: { r: -10 }, root: { dx: -50 } };
