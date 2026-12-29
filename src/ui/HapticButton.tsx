import type {ReactNode} from 'react';

type Props = {
  children: ReactNode; onClick: () => void; disabled?: boolean; className?: string;
  label?: string; selected?: boolean; scrollable?: boolean;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
};

export function HapticButton({children,onClick,disabled,className='',label,selected,scrollable,...data}:Props) {
  return <button {...data} type="button" className={`tap ${className}${scrollable?' tap-scroll':''}`}
    aria-label={label} aria-pressed={selected} disabled={disabled} onClick={onClick}>{children}</button>;
}
