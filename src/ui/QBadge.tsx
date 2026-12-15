// お題バッジ (v6.6): pictogram + a few kana (+ a big number), and for comparisons a tiny
// picture of which end is wanted, so a child who missed the voice still sees the question.
import type { ReactNode } from 'react';
import type { Badge, BadgeBar } from '../learning/brainTypes';

const on = '#ffd54a', off = '#5f7aa8';
function MiniBar({ bar }: { bar: BadgeBar }) {
  const pick = (want: boolean) => ({ fill: want ? on : off });
  let art: ReactNode;
  switch (bar) {
    case 'long':
    case 'short':
      art = <>
        <rect x="3" y="5" width="42" height="7" rx="3.5" {...pick(bar === 'long')}/>
        <rect x="3" y="17" width="16" height="7" rx="3.5" {...pick(bar === 'short')}/>
        <line x1="2" y1="2" x2="2" y2="27" stroke="#c9d6ee" strokeWidth="1.5" strokeDasharray="2 2"/>
      </>;
      break;
    case 'tall':
      art = <>
        <rect x="8" y="2" width="12" height="25" rx="2" {...pick(true)}/>
        <rect x="28" y="15" width="12" height="12" rx="2" {...pick(false)}/>
      </>;
      break;
    case 'big':
    case 'small':
      art = <>
        <circle cx="15" cy="14.5" r="12" {...pick(bar === 'big')}/>
        <circle cx="38" cy="21" r="5.5" {...pick(bar === 'small')}/>
      </>;
      break;
    case 'heavy':
      art = <>
        <line x1="4" y1="22" x2="44" y2="8" stroke="#c9d6ee" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="9" cy="15" r="6.5" {...pick(true)}/>
        <circle cx="39" cy="4.5" r="3.5" {...pick(false)}/>
        <path d="M22 26 L26 17 L30 26 Z" fill="#8aa0c8"/>
      </>;
      break;
  }
  return <svg className="q-bar" viewBox="0 0 48 29" aria-hidden="true" data-bar={bar}>{art}</svg>;
}

// Keep archived question data byte-for-byte stable. Only substitute UI marks.
export const missionMark = (icon:string) => ({'🤖':'⚡','👾':'✦','🦖':'🐾','🐉':'✨'} as Record<string,string>)[icon] ?? icon;

export function QBadge({ badge, children }: { badge: Badge; children?: ReactNode }) {
  return <h1 className="q-badge" data-bar={badge.bar}>
    <span className="q-icon" aria-hidden="true">{missionMark(badge.icon)}</span>
    <span className="q-text">{badge.text}{badge.n !== undefined && <>{badge.text ? ' ' : ''}<strong className="q-n">{badge.n}</strong></>}
      {badge.tail && ' ' + badge.tail}</span>
    {badge.bar && <MiniBar bar={badge.bar}/>}
    {children}
  </h1>;
}
