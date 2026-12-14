import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { loadoutKey, type Robot } from '../game/parts';
import { awakenedSet } from '../game/sets';

// The actual surface checks getContext. Never allocate a second context to probe support.
export function supports3D() {
  return typeof document !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined';
}

export function Startup({robot, stars}: {robot: Robot; stars: number}) {
  return <div className="robot startup" data-testid="robot-placeholder" data-loadout={loadoutKey(robot)}
    data-stars={stars} data-emblem={robot.emblem} data-awakened={awakenedSet(robot)?.id}
    role="img" aria-label="カイザー エネルギーリング"/>;
}

export const Theater3D = lazy(() => import('./Theater3D'));
export const HomeRobo3D = lazy(() => import('./HomeRobo3D'));
export const Hangar3D = lazy(() => import('./Hangar3D'));
export const Pilot3D = lazy(() => import('./Pilot3D'));

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function View({
  fallback,
  children,
}: {
  fallback: ReactNode;
  children: (fail: () => void) => ReactNode;
}) {
  const [available, set] = useState(() => supports3D());
  const [fail] = useState(() => () => set(false));
  if (!available) return fallback;
  return (
    <Boundary fallback={fallback}>
      <Suspense fallback={fallback}>{children(fail)}</Suspense>
    </Boundary>
  );
}
