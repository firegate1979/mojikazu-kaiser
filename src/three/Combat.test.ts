import { expect, test } from 'vitest';
import { attackDuration, attackFor, combos, missionMoves } from '../anim/moves';
import { initialRobot } from '../game/save';
import { parts } from '../game/parts';
import { combat } from './Combat';
import { Robot3D } from './Robot3D';
import { V } from './geometry';

test('6連続の技に異なる全身ポーズがあり、正解攻撃も毎回変わる', () => {
  expect(new Set(missionMoves).size).toBe(5);
  const rig = Robot3D(initialRobot);
  const poses = new Set<string>();
  for (const move of combos) {
    const cue = attackFor(0, move);
    const strike = combat(move, rig.kind, cue.hit / attackDuration, false);
    rig.update(0, 1, strike.pose);
    poses.add(JSON.stringify(['anR','anL','wrR','wrL'].map(j => rig.J[j].getWorldPosition(V()).toArray())));
    if (move === 'high') {
      expect(rig.J.anR.getWorldPosition(V()).y).toBeGreaterThan(2);
      expect(rig.J.anL.getWorldPosition(V()).y).toBeLessThan(.4);
    }
    if (move === 'rush') expect(rig.J.wrR.getWorldPosition(V()).y).toBeGreaterThan(3);
    expect(cue.hits.every(t => t > 0 && t < attackDuration)).toBe(true);
    expect(combat(move, rig.kind, 1, false).advance).toBe(0);
  }
  rig.dispose();
  expect(poses.size).toBe(6);
});

test('全装備で技の軌道が有限で、演出ひかえめ時は宙返りと横回転を省く', () => {
  for (const weapon of parts.weapon.keys()) {
    const rig = Robot3D({...initialRobot,weapon});
    for (const move of combos) {
      for (let i=0; i<=30; i++) {
        const reduced = combat(move, rig.kind, i/30, true);
        expect(reduced.pitch).toBe(0);
        expect(reduced.yaw).toBe(0);
        const strike = combat(move, rig.kind, i/30, false);
        rig.hover.rotation.set(strike.pitch, strike.yaw, strike.roll);
        rig.update(i/30, 1/30, strike.pose);
        expect(rig.J[strike.joint].getWorldPosition(V()).toArray().every(Number.isFinite)).toBe(true);
      }
    }
    rig.dispose();
  }
});
