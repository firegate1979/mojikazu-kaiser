import { expect, it } from 'vitest';
import { kaiju, kaijuFor, attacks } from './kaiju';
import { roster, cards, bossCard, isBoss, station } from './routes';
import { Kaiju3D } from '../three/Kaiju3D';
import { Mesh } from 'three';
import { spawn, type Enemy } from './enemyAI';
import { V } from '../three/geometry';

it('covers all monsters and preserves the collection IDs', () => {
  const ids = roster.flatMap((team, i) => [...team, bossCard(i, false), bossCard(i, true)]);
  expect(new Set(ids)).toEqual(new Set(Object.keys(kaiju).map(Number)));
  expect(ids).toHaveLength(19);
  expect(new Set(Array.from({ length: 40 }, (_, i) => station(i).enemy))).toEqual(new Set(ids));
  const specs = Object.values(kaiju);
  expect(new Set(specs.map((s) => s.element)).size).toBe(10);
  expect(new Set(specs.flatMap((s) => s.attacks))).toEqual(new Set(Object.keys(attacks)));
  expect(kaijuFor(-1)).toBe(kaiju[2]);
  for (const card of ids) {
    const s = kaijuFor(card);
    expect(cards[card][1]).toBeTruthy();
    expect(s.card).toBe(card);
    expect(!!s.form).toBe(isBoss(card));
    if (s.form) expect(s.form).toBe(card % 5 ? 'final' : 'mid');
    expect(s.special.charge).toBeGreaterThanOrEqual(1.8);
  }
});
it.each(Object.values(kaiju))('poses and disposes card $card ($rig)', (spec) => {
  const k = Kaiju3D(spec);
  expect(k.base).toBe(spec.scale * (spec.form === 'mid' ? 1.15 : spec.form ? 1.35 : 1));
  const geometries = new Set(),
    materials = new Set();
  let calls = 0;
  k.g.traverse((o) => {
    if (o instanceof Mesh) {
      calls++;
      geometries.add(o.geometry);
      materials.add(o.material);
      o.geometry.addEventListener('dispose', () => geometries.delete(o.geometry));
      o.material.addEventListener('dispose', () => materials.delete(o.material));
    }
  });
  expect(calls).toBeLessThanOrEqual(60);
  for (const act of ['roar', 'attack', 'charge', 'fire', 'knock', 'stun', 'down'] as Enemy['act'][]) {
    for (const attack of spec.attacks) {
      k.g.position.set(0, 0, -12);
      k.update(1, 0.1, { ...spawn(spec.card), act, attack, hp: 5, now: act === 'down' ? 1.9 : 1 }, V(0, 0, 4), false);
      expect(k.anchors.src.getWorldPosition(V()).toArray().every(Number.isFinite)).toBe(true);
    }
  }
  if (spec.form) expect(k.x.halo?.visible).toBe(true);
  k.dispose();
  expect(geometries.size + materials.size).toBe(0);
});
