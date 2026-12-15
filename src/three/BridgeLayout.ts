import type { BlockHouse } from '../learning/spatial';

/**
 * A front-facing orthographic workbench. The two rows are spaced so even
 * the lower mark of a two-storey rear block can never be hidden by the row
 * in front. The minus-Z side is up on screen. No solved/target data enters
 * the camera fit or hit geometry.
 */
export const bridgeLayout = {
  pitch: .8,
  aimY: 1.26,
  dx: 1.66,
  dz: 2.46,
  dy: .62,
  width: 1.48,
  depth: .67,
};
const {pitch, aimY, dx, dz, dy}=bridgeLayout;
const cosine=1/Math.hypot(1,pitch);
const rowPitch=dz*pitch*cosine;
export function bridgeCell({cols,rows}:BlockHouse, index:number) {
  return [(index%cols-(cols-1)/2)*dx, ((rows-1)/2-Math.floor(index/cols))*dz] as const;
}
export const bridgeEdge=({cols}:BlockHouse)=>cols*dx/2-.34;
export const bridgeRailZ=({rows}:BlockHouse)=>-(rows-1)*dz/2-.855;

/** Both Draw paths use this exact frustum. DOM targets are inside a
 * centred, aspect-fitted box: no stale rect when turning a phone sideways. */
export function bridgeFrame({cols,rows}:BlockHouse) {
  const width=cols*dx+.1, height=(rows-1)*rowPitch+2.86;
  return {
    width, height,
    slotWidth:cols*dx/width,
    slotHeight:rows*rowPitch/height,
    slotCenter:.5+(aimY-dy)*cosine/height,
  };
}
