import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { sound } from '../audio/sound';
import { lines } from '../audio/lines';
import { distance, followCheckpoint, samplePointerSegment, strokes, traceRadius, type Point } from '../learning/strokes';

const svgNamespace = 'http://www.w3.org/2000/svg';
function prepare(path: string) {
  const element = document.createElementNS(svgNamespace, 'path');
  element.setAttribute('d', path);
  const length = element.getTotalLength();
  const steps = Math.max(3, Math.ceil(length / 9));
  const points: Point[] = Array.from({ length: steps + 1 }, (_, i) => {
    const { x, y } = element.getPointAtLength(length * i / steps);
    return [x, y];
  });
  return { shape: new Path2D(path), points };
}

type Drawing = {
  stroke: number; next: number; pointer?: number; last?: Point;
  bounds?: DOMRect; lastTime?: number;
  sparks: { point: Point; time: number }[];
};
const freshDrawing = (): Drawing => ({ stroke: 0, next: 0, sparks: [] });

export function TracePad({ glyph, disabled, onComplete, reducedFx, quantityLink, guide, width=traceRadius }: { glyph: string; disabled: boolean; onComplete: () => void; reducedFx: boolean; quantityLink?: boolean; guide?:readonly string[]; width?:number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paths] = useState(() => (guide??strokes[glyph]).map(prepare));
  const drawing = useRef(freshDrawing());
  const [stroke, setStroke] = useState(0);
  const quantity = quantityLink && /^(?:[1-9]|10)$/.test(glyph) ? Number(glyph) : 0;

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const scale = canvas.current!.width / 100;
    const reduced = reducedFx || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const render = (time: number) => {
      const state = drawing.current;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, 100, 100);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // v6.7: strokes still to come are dim, the one to write now is bright; finished ones are gold.
      paths.forEach(({ shape }, index) => {
        const done = index < state.stroke;
        const now = index === state.stroke;
        ctx.strokeStyle = done ? '#e9a62e' : now ? '#2c5c92' : '#172640';
        ctx.lineWidth = done ? 9 : 18;
        ctx.stroke(shape);
        ctx.strokeStyle = done ? '#fff3b4' : now ? '#9fe6ff' : '#2c4166';
        ctx.lineWidth = done ? 3.6 : now ? 1.6 : 1;
        ctx.stroke(shape);
      });
      const label = ([x, y]: Point, radius: number, fill: string, text: string, color = '#14203a') => {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = .9;
        ctx.strokeStyle = '#0b1426';
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = `900 ${(radius * 1.3).toFixed(1)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y + .4);
      };
      // ② ③ … at the start of every stroke still to come.
      paths.forEach(({ points }, index) => {
        if (index > state.stroke) label(points[0], 4.2, '#5f7aa8', String(index + 1), '#e6efff');
      });
      const active = paths[state.stroke];
      if (active) {
        const { points } = active;
        // Three chevrons along the stroke show which way to go.
        for (const at of [.25, .5, .75]) {
          const k = Math.min(points.length - 2, Math.floor((points.length - 1) * at));
          if (k < 1 || k < state.next) continue;
          const [x, y] = points[k], [nx, ny] = points[k + 1];
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.atan2(ny - y, nx - x));
          ctx.beginPath();
          ctx.moveTo(-2.4, -3.2);
          ctx.lineTo(1.8, 0);
          ctx.lineTo(-2.4, 3.2);
          ctx.lineWidth = 1.7;
          ctx.strokeStyle = '#ffe9a0';
          ctx.stroke();
          ctx.restore();
        }
        if (state.next > 0) {
          ctx.beginPath();
          for (const [x, y] of points.slice(0, state.next)) ctx.lineTo(x, y);
          if (state.last) ctx.lineTo(...state.last);
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#44ddff';
          ctx.shadowBlur = 12;
          ctx.shadowColor = '#38ddff';
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.lineWidth = 1.7;
          ctx.strokeStyle = '#e7fdff';
          ctx.stroke();
        }
        // The goal: a flag in a ring at the end of the stroke.
        const [gx, gy] = points.at(-1)!;
        ctx.beginPath();
        ctx.arc(gx, gy, 6, 0, 2 * Math.PI);
        ctx.fillStyle = '#0b1426';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#75eaff';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx - 1.6, gy + 3.4);
        ctx.lineTo(gx - 1.6, gy - 3.6);
        ctx.lineTo(gx + 3.4, gy - 2);
        ctx.lineTo(gx - 1.6, gy - .4);
        ctx.fillStyle = '#ff7fa8';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = .8;
        ctx.fill();
        ctx.stroke();
        if (state.pointer === undefined) {
          const start = Math.min(state.next, points.length - 1);
          const ghost = reduced ? start : start + Math.floor((time % 1550) / 1550 * (points.length - start));
          ctx.beginPath();
          ctx.arc(points[ghost][0], points[ghost][1], 3.2, 0, 2 * Math.PI);
          ctx.fillStyle = '#e8faff';
          ctx.fill();
          // ① on the start of the stroke to write now (★ for a one-stroke letter).
          label(points[start], 6.6, '#ffd166', paths.length > 1 ? String(state.stroke + 1) : '★');
        }
      }
      state.sparks = state.sparks.filter(spark => time - spark.time < 350);
      if (!reduced) {
        state.sparks.forEach(({ point: [x, y], time: start }) => {
          const age = (time - start) / 350;
          if (age < 0) return;
          ctx.globalAlpha = 1 - age;
          for (let i = 0; i < 6; i++) {
            const angle = i * Math.PI / 3;
            ctx.fillStyle = i % 2 ? '#ffd369' : '#b2f5ff';
            ctx.fillRect(x + Math.cos(angle) * age * 10, y + Math.sin(angle) * age * 10, 1.6, 1.6);
          }
        });
        ctx.globalAlpha = 1;
      }
      if (quantity) {
        const fraction = (state.stroke + (active ? state.next / active.points.length : 0)) / paths.length;
        const lit = Math.floor(fraction * quantity);
        const slots = quantity > 5 ? 10 : 5;
        for (let i = 0; i < slots; i++) {
          const x = 50 - (slots - 1) * 4 + i * 8 + (slots === 10 ? (i >= 5 ? 2 : -2) : 0);
          ctx.beginPath();
          ctx.arc(x, 95, 2.6, 0, 2 * Math.PI);
          ctx.fillStyle = i < lit ? '#ffe089' : i < quantity ? '#5f7aa8' : '#2c4166';
          ctx.fill();
        }
      }
      if (active || state.sparks.length) frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(frame); sound.stopLaser(); };
  }, [paths, reducedFx, quantity]);

  function position(event: PointerEvent<HTMLCanvasElement>, rect: DOMRect): Point {
    return [(event.clientX - rect.left) * 100 / rect.width, (event.clientY - rect.top) * 100 / rect.height];
  }

  function end(pointer: number) {
    if (drawing.current.pointer !== pointer) return;
    drawing.current.pointer = undefined;
    drawing.current.last = undefined;
    drawing.current.bounds = undefined;
    sound.stopLaser();
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    const state = drawing.current;
    const active = paths[state.stroke];
    if (disabled || !active || state.pointer !== undefined || event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = position(event, bounds);
    if (distance(point, active.points[state.next]) > width * 1.35) {
      sound.effect('hint');
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    state.pointer = event.pointerId;
    state.bounds = bounds;
    state.lastTime = event.timeStamp;
    state.last = point;
    state.next = followCheckpoint(active.points, state.next, point,width);
    sound.startLaser();
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const state = drawing.current;
    const active = paths[state.stroke];
    const bounds = state.bounds;
    if (state.pointer !== event.pointerId || !state.last || !active || !bounds) return;
    const rect = event.currentTarget.getBoundingClientRect();
    // A rotation can move the pad under a captured pointer. Keep the checkpoint
    // and let the player resume from it without joining two viewport positions.
    if (rect.x !== bounds.x || rect.y !== bounds.y || rect.width !== bounds.width || rect.height !== bounds.height) {
      end(event.pointerId);
      return;
    }
    const point = position(event, rect);
    const speed = distance(state.last, point) * 16 / Math.max(4, event.timeStamp - state.lastTime!);
    state.lastTime = event.timeStamp;
    const before = state.next;
    for (const sample of samplePointerSegment(state.last, point)) {
      state.next = followCheckpoint(active.points, state.next, sample,width);
      if (state.next === active.points.length) break;
    }
    state.last = point;
    sound.laserPitch(state.next / active.points.length, speed);
    if (state.next > before) state.sparks.push({ point: active.points[state.next - 1], time: performance.now() });
    if (state.next === active.points.length) {
      end(event.pointerId);
      sound.core(8);
      state.stroke++;
      state.next = 0;
      setStroke(state.stroke);
      if (state.stroke === paths.length) onComplete();
      else sound.say(lines.nextStroke(state.stroke + 1));
    }
  }

  return <div className={`trace-pad ${stroke === paths.length ? 'trace-complete' : ''}`}>
    <canvas ref={canvas} width="600" height="600" aria-label={`「${glyph}」の なぞりキャンバス`}
      data-glyph={glyph} data-stroke={stroke} data-strokes={paths.length} aria-disabled={disabled}
      onPointerDown={start} onPointerMove={move} onPointerUp={event => end(event.pointerId)}
      onPointerCancel={event => end(event.pointerId)} onLostPointerCapture={event => end(event.pointerId)} />
  </div>;
}
