import { Component, useMemo, useState, type ReactNode } from 'react';
import { Recovery } from './Stage3D';

// Keep all scenes in the initial build. A running PWA cannot lose a deferred
// scene chunk when a newer service worker replaces its precache.
export { default as Zukan3D } from './Zukan3D';
export { default as Theater3D } from './Theater3D';
export { default as HomeRobo3D } from './HomeRobo3D';
export { default as Hangar3D } from './Hangar3D';
export { default as Pilot3D } from './Pilot3D';
export { default as GiantBattle3D } from './GiantBattle3D';

class Boundary extends Component<{ retry: () => void; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.retry(); }
  render() { return this.state.failed ? null : this.props.children; }
}

// Only remount the renderer, never the movie clock, game state or controls.
export function View({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const recovery = useMemo(() => ({ attempt, retry: () => setAttempt(attempt + 1) }), [attempt]);
  if (attempt > 2) return <>{fallback}<button className="render-retry" onClick={() => setAttempt(0)}>🔄 もういちど</button></>;
  return <Recovery.Provider key={attempt} value={recovery}>
    <Boundary retry={recovery.retry}>{children}</Boundary>
  </Recovery.Provider>;
}
