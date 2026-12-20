import type { Series } from '../game/sets';
import { useLayoutEffect, useRef } from 'react';

type Point = { x: number; y: number };
type Style = 'kick' | 'punch' | 'spin' | 'boost' | 'slash' | 'thrust' | 'drill' | 'cannon' | 'heavy' | 'charge' | 'beam';
export type Effect = {
  style: Style; duration: number; hit?: number;
  critical?: boolean; funnels?: boolean; power?: number; fromWeapon?: boolean; series?: Series;
};
const rainbow = ['#ff76b7', '#ffc46c', '#fff185', '#92ffb5', '#65eaff', '#a995ff'];
const blend = (from: Point, to: Point, p: number): Point => ({
  x: from.x + (to.x - from.x) * p,
  y: from.y + (to.y - from.y) * p,
});

function line(ctx: CanvasRenderingContext2D, a: Point, b: Point, width: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function burst(ctx: CanvasRenderingContext2D, at: Point, progress: number, size: number, colors: string[], count: number) {
  if (progress < 0 || progress >= 1) return;
  ctx.globalAlpha = (1 - progress) * .9;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996;
    const reach = size * (.24 + i % 7 * .10) * (.1 + progress);
    const x = at.x + Math.cos(angle) * reach;
    const y = at.y + Math.sin(angle) * reach;
    line(ctx, { x, y }, { x: x + Math.cos(angle) * size * .1, y: y + Math.sin(angle) * size * .1 },
      Math.max(1, size * .055), colors[i % colors.length]);
  }
  ctx.globalAlpha = 1;
}

function arc(ctx: CanvasRenderingContext2D, at: Point, size: number, color: string, reverse = false) {
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, size * .49, size * .77, reverse ? .64 : -.64, -1.7, 1.54);
  ctx.lineWidth = Math.max(2, size * .12);
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function FxCanvas({ effect, reduced }: { effect?: Effect; reduced: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext('2d');
    if (!ctx || !effect) return;
    const stage = element.parentElement!;
    const anchors = ['weapon', 'core', 'enemy'].map(name =>
      stage.querySelector<SVGCircleElement>(`[data-anchor="${name}"]`));
    const start = performance.now();
    let frame = 0;

    function render(now: number) {
      if (!ctx || !effect) return;
      const time = now - start;
      const bounds = element.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.round(bounds.width * dpr);
      const height = Math.round(bounds.height * dpr);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, bounds.width, bounds.height);
      if (time >= effect.duration) return;

      const anchor = (index: number, fraction: number): Point => {
        const node = anchors[index], ctm = node?.getScreenCTM();
        if (!node || !ctm) return { x: bounds.width * fraction, y: bounds.height * .5 };
        const { x, y } = new DOMPoint(node.cx.baseVal.value, node.cy.baseVal.value).matrixTransform(ctm);
        return { x: x - bounds.left, y: y - bounds.top };
      };
      const tip = anchor(0, .32), chest = anchor(1, .2), enemy = anchor(2, .8);
      const size = bounds.height * .53;
      const hit = effect.hit ?? 0;
      const colors = effect.series ? [effect.series.color, '#fff6dd', '#9bf0ff']
        : effect.critical || effect.style === 'beam' ? rainbow : ['#ffd076', '#fff1d0', '#70ecff'];
      ctx.lineCap = 'round';

      if (effect.style === 'charge') {
        const p = time / effect.duration;
        ctx.globalAlpha = .55 * (1 - p);
        arc(ctx, chest, size * (.8 - p * .4), '#77edff');
        ctx.globalAlpha = 1;
      } else if (effect.style === 'beam') {
        const envelope = Math.min(1, time / 125, (effect.duration - time) / 300);
        const beam = size * (.28 + (effect.power ?? 1) * .14) * envelope;
        const origin = effect.fromWeapon ? tip : chest;
        ctx.globalAlpha = reduced ? .65 : .9;
        if (effect.series?.id === 'liner' || effect.series?.id === 'rising') {
          const flight = Math.min(1, time / 340);
          const start = effect.series.id === 'rising' ? { ...origin, y: origin.y + size * .65 } : origin;
          const position = blend(start, enemy, flight);
          arc(ctx, position, size * (1.1 + envelope), effect.series.color, effect.series.id === 'rising');
          arc(ctx, position, size * .7, '#fff6dd');
        } else colors.forEach((color, i) => {
          const offset = (i / (colors.length - 1) - .5) * beam;
          line(ctx, { x: origin.x, y: origin.y + offset * .25 }, { x: enemy.x, y: enemy.y + offset }, Math.max(1, beam * .22), color);
        });
        if (effect.series?.id !== 'liner' && effect.series?.id !== 'rising') {
          line(ctx, origin, enemy, Math.max(1, beam * .19), '#fff5da');
        }
        burst(ctx, enemy, (time - 160) / 750, size * 1.8, colors, reduced ? 5 : 30);
      } else {
        const flight = Math.min(1, Math.max(0, (time - 135) / (hit - 135)));
        if (time >= 135 && time < hit + 180) {
          const projectile = blend(tip, enemy, flight);
          ctx.globalAlpha = reduced ? .65 : 1;
          if (['slash','kick','spin','boost'].includes(effect.style) || effect.critical) {
            arc(ctx, projectile, size, effect.critical ? rainbow[Math.min(5, Math.floor(flight * 6))] : '#ff79bf');
            arc(ctx, { x: projectile.x - 6, y: projectile.y + 5 }, size * .8, '#ffe08a', true);
          }
          if (effect.style === 'thrust' || effect.style === 'punch') line(ctx, tip, projectile, size * .13, '#ffe886');
          if (effect.style === 'drill') burst(ctx, projectile, flight * .75, size * .9, colors, reduced ? 4 : 14);
          if (effect.style === 'cannon' || effect.style === 'heavy') {
            for (let i = 0; i < 3; i++) {
              const p = flight * 1.27 - i * .14;
              if (p <= 0 || p > 1.05) continue;
              const tail = blend(tip, { x: enemy.x, y: enemy.y + (i - 1) * 9 }, Math.max(0, p - .14));
              const head = blend(tip, { x: enemy.x, y: enemy.y + (i - 1) * 9 }, p);
              line(ctx, tail, head, size * .12, '#79f2ff');
              line(ctx, tail, head, size * .04, '#f2ffff');
            }
          }
          if (effect.funnels) {
            for (let i = 0; i < 7; i++) {
              const row = i < 5 ? -1 : 1;
              const p = Math.min(1, flight * 1.5);
              const bit = blend(chest, enemy, p * .69);
              bit.x += (i < 5 ? i : i - 5) * size * .22;
              bit.y += row * size * (.37 + .22 * Math.sin(p * Math.PI));
              const color = row < 0 ? '#ffd276' : '#7bedff';
              if (p > .58) line(ctx, bit, enemy, 1, color);
              ctx.fillStyle = color;
              ctx.fillRect(bit.x - 2, bit.y - 2, 5, 4);
            }
          }
        }
        burst(ctx, enemy, (time - hit) / 360, size * 1.45, colors, reduced ? 5 : 25);
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, element.width, element.height);
    };
  }, [effect, reduced]);

  return <canvas className="battle-fx" ref={canvas} aria-hidden="true"/>;
}
