import { Component, lazy, Suspense, useState, type ReactNode } from 'react';

let supported = false;
export function supports3D(reduced = false) {
  if (reduced || typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return false;
  if (supported) return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ok = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    supported = ok;
    return ok;
  } catch {
    return false;
  }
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
  reduced,
  fallback,
  children,
}: {
  reduced: boolean;
  fallback: ReactNode;
  children: (fail: () => void) => ReactNode;
}) {
  const [available, set] = useState(() => supports3D(reduced));
  const [fail] = useState(() => () => set(false));
  if (!available || reduced) return fallback;
  return (
    <Boundary fallback={fallback}>
      <Suspense fallback={fallback}>{children(fail)}</Suspense>
    </Boundary>
  );
}
