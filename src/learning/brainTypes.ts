// Shared shapes of question data, kept apart so curriculum.ts and the
// ひらめき generators can import each other's types without a runtime cycle.
export type Base = { prompt: string; voice: string };
export type Lv = 1 | 2 | 3;
export type LevelMap = Record<string, number>;
