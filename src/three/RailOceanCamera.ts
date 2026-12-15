import { MathUtils, OrthographicCamera, Vector3 } from 'three';

// A single world. Turning the screen changes the framing, never the coast or the track.
const BACK = [new Vector3(.80, 1, .60), new Vector3(-.53, 1, .848)].map(v => v.normalize());
const DOWN = new Vector3(0, 1, 0);
/** A signed orthographic plane, in track units. Moving the camera only
 * translates and uniformly scales this plane: labels never need re-fitting. */
export function railPlane(wide:boolean) {
  const back=BACK[Number(wide)], right=new Vector3().crossVectors(DOWN,back).normalize();
  return {right,down:new Vector3().crossVectors(right,back)};
}
export function oceanCamera() {
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 280);
  const right = new Vector3(), up = new Vector3(), target = new Vector3();
  const focus = new Vector3(), to = new Vector3();
  let half = 10, lastOrientation: boolean | undefined;
  return {
    camera,
    frame(points: readonly Vector3[], width: number, height: number, wide: boolean, snap: boolean, dt: number) {
      const view = BACK[Number(wide)];
      right.crossVectors(DOWN, view).normalize();
      up.crossVectors(view, right);
      const aspect = Math.max(.24, width / Math.max(1, height));
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity, n = Infinity, f = -Infinity;
      for (const point of points) {
        const x = point.dot(right), y = point.dot(up), z = point.dot(view);
        l = Math.min(l, x); r = Math.max(r, x);
        b = Math.min(b, y); t = Math.max(t, y);
        n = Math.min(n, z); f = Math.max(f, z);
      }
      const goal = Math.max((r-l + 4.4) / (1.68 * aspect), (t-b + 4.4) / 1.57, wide ? 5.8 : 9.1);
      // Opening up must never crop the incoming stop. Closing in has a softer response.
      const k = snap || lastOrientation !== wide ? 1 : 1 - Math.exp(-10 * dt);
      lastOrientation = wide;
      to.copy(right).multiplyScalar((l+r)/2).addScaledVector(up, (b+t)/2 + .62).addScaledVector(view, (n+f)/2);
      focus.lerp(to, k);
      half = MathUtils.lerp(half, goal, goal > half ? Math.max(.4, k) : k);
      // Compensate while panning so all points remain in the padded safe region.
      const safeHalf = Math.max(
        ((r-l)/2 + Math.abs(focus.dot(right)-(l+r)/2) + 1.65) / (.95*aspect),
        ((t-b)/2 + Math.abs(focus.dot(up)-(b+t)/2) + 1.75) / .93,
      );
      const shown = Math.max(half, safeHalf);
      camera.position.copy(focus).addScaledVector(view, 75);
      camera.lookAt(target.copy(focus));
      camera.left = -shown * aspect; camera.right = shown * aspect;
      camera.top = shown; camera.bottom = -shown;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}

export type ScreenPoint = readonly [number, number];
export type MarkerBox = readonly [number, number, number, number];
export const overlaps = (a: MarkerBox, b: MarkerBox) => a[0]<b[2] && b[0]<a[2] && a[1]<b[3] && b[1]<a[3];
const around = (x:number,y:number,r:number):MarkerBox => [x-r,y-r,x+r,y+r];

/** Keep the anchor fixed; move the badge instead and show a leader to its actual stop. */
export function fitBadge(anchor: ScreenPoint, prefer: ScreenPoint, radius: number, width: number, height: number,
  blocked: MarkerBox[], flagsAxis?: 'x'|'y'): ScreenPoint | undefined {
  const [x,y] = anchor;
  const [u,v] = prefer;
  const directions = [[u,v],[-u,-v],[v,-u],[-v,u],[0,1],[1,0],[0,-1],[-1,0]];
  for (const distance of [radius+10, radius+27, radius+46, radius+66, radius+90]) {
    for (const [dx,dy] of directions) {
      const xx = Math.max(radius+3, Math.min(width-radius-3, x+dx*distance));
      const yy = Math.max(radius+3, Math.min(height-radius-3, y+dy*distance));
      // Shift across the axis, not along it, when a flag could trade places with the other route.
      if (flagsAxis === 'x' && Math.abs(xx-x)>Math.max(9,radius-2) ||
          flagsAxis === 'y' && Math.abs(yy-y)>Math.max(9,radius-2)) continue;
      const box = around(xx,yy,radius+2);
      if (height >= radius*2+6 && width >= radius*2+6 && blocked.every(b => !overlaps(box, b))) {
        blocked.push(box);
        return [xx, yy];
      }
    }
  }
}
