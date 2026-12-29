import { useId, type ReactNode } from 'react';
import './SampleAndWorkspace.css';

type Props = {
  /** Non-interactive art only. Keep its accessible description and reveal states. */
  sample: ReactNode;
  /** The original interactive surface, including any co-located hit layer. */
  workspace: ReactNode;
  className?: string;
  choosing?: boolean;
  sampleLabel?: string;
};

/** CSS changes the axis, never the mounted controls or their coordinate system. */
export function SampleAndWorkspace({ sample, workspace, className, choosing, sampleLabel='みほん' }: Props) {
  const sampleTitle = useId();
  const workspaceTitle = useId();
  return <div className={'sample-and-workspace' + (className ? ' ' + className : '')} data-sample-workspace="">
    <div data-sample="" role="group" aria-labelledby={sampleTitle}>
      <h2 id={sampleTitle}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M1.5 12Q12 -3 22.5 12Q12 27 1.5 12Z"/>
          <circle cx="12" cy="12" r="3.3" fill="currentColor" stroke="none"/>
        </svg>
        {sampleLabel}
      </h2>
      <div className="sample-content">{sample}</div>
    </div>
    <div data-workspace="" role="group" aria-labelledby={workspaceTitle}>
      <h2 id={workspaceTitle}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M8 14V4a2 2 0 0 1 4 0v6a2 2 0 0 1 3.8.2 2 2 0 0 1 3.4 1.4c1.6-.3 2.3.6 2.3 2.2 0 3.1-.6 5.7-2.8 8.2H9l-6-7a2 2 0 0 1 3-2.6Z"/>
        </svg>
        {choosing?'えらぶ':'うごかす'}
      </h2>
      <div className="workspace-content">{workspace}</div>
    </div>
  </div>;
}
