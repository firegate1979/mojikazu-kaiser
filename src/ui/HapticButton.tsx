import { useState, type ReactNode } from 'react';

type Props = {
  children: ReactNode; onClick: () => void; disabled?: boolean; className?: string;
  label?: string; selected?: boolean; scrollable?: boolean;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
};

function supportsNativeSwitch() {
  return navigator.maxTouchPoints > 0 && typeof navigator.vibrate !== 'function'
    && /AppleWebKit/.test(navigator.userAgent)
    && (/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel');
}

export function HapticButton({ children, onClick, disabled, className = '', label, selected, scrollable, ...data }: Props) {
  const [native] = useState(supportsNativeSwitch);
  const classes = `tap ${className}`;
  if (!native) {
    return <button {...data} type="button" className={classes} aria-label={label} aria-pressed={selected}
      disabled={disabled} onClick={onClick}>{children}</button>;
  }
  return <label {...data} className={`${classes} haptic${scrollable ? ' haptic-scroll' : ''}`}
    data-disabled={disabled || undefined} aria-disabled={disabled || undefined}
    data-selected={selected || undefined}
    onClick={event => { if (disabled) event.preventDefault(); }}>
    <input type="checkbox" {...{ switch: '' }} aria-label={label} disabled={disabled}
      onInput={() => { if (!disabled) onClick(); }} />
    {children}
  </label>;
}
