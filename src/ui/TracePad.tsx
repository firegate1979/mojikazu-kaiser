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

export function TracePad({ glyph, disabled, onComplete, reducedFx }: { glyph: string; disabled: boolean; onComplete: () => void; reducedFx: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paths] = useState(() => strokes[glyph].map(prepare));
  const drawing = useRef(freshDrawing());
  const [stroke, setStroke] = useState(0);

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
      paths.forEach(({ shape }, index) => {
        const done = index < state.stroke;
        ctx.strokeStyle = done ? '#e9a62e' : '#223755';
        ctx.lineWidth = done ? 9 : 18;
        ctx.stroke(shape);
        ctx.strokeStyle = done ? '#fff3b4' : '#416387';
        ctx.lineWidth = done ? 3.6 : 1.1;
        ctx.stroke(shape);
      });
      const active = paths[state.stroke];
      if (active) {
        const { points } = active;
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
        const mark = ([x, y]: Point, radius: number, fill: string, text?: string) => {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, 2 * Math.PI);
          ctx.fillStyle = fill;
          ctx.fill();
          if (text) {
            ctx.fillStyle = '#14203a';
            ctx.font = '900 8px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, x, y + .3);
          }
        };
        mark(points.at(-1)!, 4.1, '#75eaff');
        if (state.pointer === undefined) {
          const start = Math.min(state.next, points.length - 1);
          const ghost = reduced ? start : start + Math.floor((time % 1550) / 1550 * (points.length - start));
          mark(points[ghost], 3.2, '#e8faff');
          mark(points[start], 6.6, '#ffd166', '★');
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
      if (active || state.sparks.length) frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(frame); sound.stopLaser(); };
  }, [paths, reducedFx]);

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
    if (distance(point, active.points[state.next]) > traceRadius * 1.35) {
      sound.effect('hint');
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    state.pointer = event.pointerId;
    state.bounds = bounds;
    state.lastTime = event.timeStamp;
    state.last = point;
    state.next = followCheckpoint(active.points, state.next, point);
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
      state.next = followCheckpoint(active.points, state.next, sample);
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
      data-glyph={glyph} data-stroke={stroke} aria-disabled={disabled}
      onPointerDown={start} onPointerMove={move} onPointerUp={event => end(event.pointerId)}
      onPointerCancel={event => end(event.pointerId)} onLostPointerCapture={event => end(event.pointerId)} />
  </div>;
}
