import { expect, it } from 'vitest';
import { boardReducer, newBoard, questionCount, readBoard, rollDie } from './sugoroku';
import type { BoardAction, BoardState, Branch } from './sugoroku';

function actions(s: BoardState): BoardAction[] {
  switch (s.phase) {
    case 'idle': return [1, 2, 3].map(value => ({ type: 'roll', value }));
    case 'moving': return [{ type: 'step' }];
    case 'branch': return [{ type: 'choose', branch: 'reward' }, { type: 'choose', branch: 'thrill' }];
    case 'question': return [{ type: 'solve', index: s.solved }];
    case 'complete': return [];
    default: return [{ type: 'resume' }];
  }
}

function trip(branch: Branch, die: number) {
  let s = newBoard(1);
  const history = [s];
  for (let i = 0; i < 100 && s.phase !== 'complete'; i++) {
    const a: BoardAction = s.phase === 'idle' ? { type: 'roll', value: die }
      : s.phase === 'branch' ? { type: 'choose', branch } : actions(s)[0];
    s = boardReducer(s, a);
    history.push(s);
  }
  expect(s).toMatchObject({ pos: 18, remaining: 0, phase: 'complete', solved: 10, shards: 1 });
  return history;
}

it('出目の境界と範囲外の入力を区別する', () => {
  expect([0, 1 / 3, 2 / 3, .99999].map(x => rollDie(() => x,3))).toEqual([1, 2, 3, 3]);
  const s = newBoard(1);
  for (const value of [-1, 0, 1.5, 4, NaN, Infinity]) {
    expect(boardReducer(s, { type: 'roll', value })).toBe(s);
  }
  const moving = boardReducer(s, { type: 'roll', value: 3 });
  expect(boardReducer(moving, { type: 'roll', value: 1 })).toBe(moving);
});

it.each([1, 2, 3])('出目%dでも通過駅・分岐で止まり、両線でちょうど10問', die => {
  for (const branch of ['reward', 'thrill'] as const) {
    const history = trip(branch, die);
    const questions = history.filter(s => s.phase === 'question');
    const expected = [2, 4, 6, 8, 8, branch === 'reward' ? 10 : 12, 12, 14, 16, 18];
    expect(questions.map(s => s.pos)).toEqual(expected);
    expect(questions.map(s => s.solved)).toEqual([0,1,2,3,4,5,6,7,8,9]);
    for (let pos = 0; pos <= 18; pos++) {
      expect(questionCount(pos, branch)).toBe(expected.filter(x => x === pos).length);
    }
    for (const phase of ['branch', 'mist', 'express', 'gift']) {
      expect(history.filter(s => s.phase === phase)).toHaveLength(1);
    }
    const rock = history.findIndex(s => s.phase === 'rock');
    if (branch === 'reward') expect(rock).toBe(-1);
    else {
      expect(history.filter(s => s.phase === 'rock')).toHaveLength(1);
      expect(history[rock]).toMatchObject({ pos: 7, rockCleared: false });
      expect(history[rock + 1]).toMatchObject({ pos: 6, phase: 'repair', rockCleared: true });
      expect(history[rock + 2]).toMatchObject({ pos: 7, remaining: history[rock].remaining, rockCleared: true });
    }
    const express = history.findIndex(s => s.phase === 'express');
    const bonus = branch === 'reward' ? 2 : 1;
    expect(history[express]).toMatchObject({
      energy: bonus, remaining: history[express - 1].remaining - 1 + bonus,
    });
    expect(history[express + 1].remaining).toBe(history[express].remaining);
  }
});

it('8・12の連続問題で古い正解を再送しても、次の問題を飛ばさない', () => {
  for (const s of trip('thrill', 3).filter(s => s.phase === 'question' && [3, 5].includes(s.solved))) {
    const answer = { type: 'solve', index: s.solved } as const;
    const next = boardReducer(s, answer);
    expect(next).toMatchObject({ pos: s.pos, phase: 'question', solved: s.solved + 1 });
    expect(boardReducer(next, answer)).toBe(next);
    expect(boardReducer(next, { type: 'step' })).toBe(next);
  }
});

it('全出目と分岐の到達状態で途中保存を往復し、全経路が完了する', () => {
  const visited = new Set<string>();
  const path = new Set<string>();
  let maxRemaining = 0;
  function visit(s: BoardState) {
    const key = JSON.stringify(s);
    if (visited.has(key)) return;
    expect(path.has(key)).toBe(false);
    path.add(key);
    Object.freeze(s);
    const loaded = readBoard(JSON.parse(key));
    expect(loaded).toEqual(s);
    maxRemaining = Math.max(maxRemaining, s.remaining);
    if (s.phase === 'complete') {
      expect(s).toMatchObject({ solved: 10, pos: 18, remaining: 0 });
      expect(boardReducer(s, { type: 'solve', index: 9 })).toBe(s);
      expect(boardReducer(s, { type: 'roll', value: 3 })).toBe(s);
    }
    for (const a of actions(s)) {
      const next = boardReducer(s, a);
      expect(boardReducer(loaded!, a)).toEqual(next);
      visit(next);
    }
    path.delete(key);
    visited.add(key);
  }
  visit(newBoard(1));
  expect(maxRemaining).toBe(4);
});

it('旧版、破損、到達不能な駅・出題数・報酬・残り歩数を拒否する', () => {
  const s = newBoard(1);
  for (const raw of [null, [], {}, { ...s, v: 2 }, { ...s, pos: 19 }, { ...s, solved: 1 },
    { ...s, shards: 1 }, { ...s, remaining: 2 }, { ...s, phase: 'complete' }]) {
    expect(readBoard(raw)).toBeUndefined();
  }
});
