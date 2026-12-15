import { useId, type CSSProperties } from 'react';
import { parsePart, partTransform, shapeDefs } from '../learning/shapes';

/**
 * One part in a 100×100 box. `centre` slides a half to the middle; `frame` keeps a half where
 * it belongs and draws the missing half as a dashed outline (かがみ answers).
 */
export function ShapeArt({ part, fill, ghost, shadow, centre, frame, className, style }: {
  part: string; fill?: string; ghost?: boolean; shadow?: boolean; centre?: boolean; frame?: boolean; className?: string; style?: CSSProperties;
}) {
  const clip = useId().replace(/:/g, '');
  const p = parsePart(part);
  const transform = partTransform(p, centre);
  return <svg viewBox="0 0 100 100" aria-hidden="true" className={className} style={style}>
    {p.half && <defs><clipPath id={clip}><rect x={p.half === 'L' ? 0 : 50} y="0" width="50" height="100"/></clipPath></defs>}
    {frame && p.half && <rect className="half-frame" x={p.half === 'L' ? 52 : 4} y="5" width="44" height="90" rx="8"/>}
    <g transform={transform}>
      <path d={shapeDefs[p.shape].d} clipPath={p.half ? `url(#${clip})` : undefined} fillRule="evenodd"
        className={shadow ? 'shape-shadow' : ghost ? 'shape-ghost' : 'shape-solid'} fill={shadow || ghost ? undefined : fill}/>
    </g>
  </svg>;
}
