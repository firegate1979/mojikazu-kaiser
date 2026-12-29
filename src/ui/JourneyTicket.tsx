import { worlds, type WorldId } from '../game/worlds';
import './JourneyTicket.css';

type TicketProps = {
  worldId: WorldId;
  mode: 'frontier' | 'resume' | 'reward' | 'gate' | 'rail';
  night?:boolean;
  progress?: number;
  complete?: boolean;
  onOpenMap?: () => void;
};
const labels = {
  frontier: 'ゆきさき', resume: 'つづき', reward: 'ごほうび', gate: 'とびらの さきへ',
};

// Only the visible station enters this component. No next-world title,
// hidden shortcut or preloaded destination asset can spoil the surprise.
export function JourneyTicket({worldId,mode,night=false,progress=0,complete,onOpenMap}:TicketProps) {
  const place=worlds[worldId];
  const Ticket = onOpenMap ? 'button' : 'div';
  return <Ticket type={onOpenMap ? 'button' : undefined} onClick={onOpenMap} className="journey-ticket" data-world={worldId} data-journey={mode} data-ticket-night={night||undefined}>
    <span className="journey-origin"><i aria-hidden="true">{night?'🌙':place.icon}</i>{place.name}</span>
    {mode!=='rail' ? <span className="journey-call">{labels[mode]}</span> : <>
      <span className="journey-track" aria-hidden="true">
        <span style={{width:Math.round(progress*100)+'%'}}/>
        <svg viewBox="0 0 40 26" style={{left:Math.round(progress*100)+'%'}}>
          <path d="M3 4H1m8 6H3M8 17H1" fill="none" stroke="#7ae4ff" strokeWidth="2" strokeLinecap="round"/>
          <path d="M10 4h12q5 0 9 5l7 8v4H10Z" fill="#fff7cd" stroke="#224e69" strokeWidth="1.5"/>
          <path d="M13 8h6v5h-6zm9 0h5l5 5H22Z" fill="#1c668c"/>
          <path d="M11 17h25" stroke="#ed7154" strokeWidth="3"/>
          <g fill="#1d334e" stroke="#b4eaff"><circle cx="16" cy="22" r="3"/><circle cx="30" cy="22" r="3"/></g>
        </svg>
      </span>
      <span className="journey-cloud" data-arrived={complete||undefined} aria-hidden="true">
        <svg viewBox="0 0 48 32">
          <path d="M11 29a9 9 0 0 1-2-18A10 10 0 0 1 27 7a9 9 0 0 1 14 7a8 8 0 0 1-3 15Z" fill="currentColor"/>
        </svg>
        <b>{complete?'✓':'?'}</b>
      </span>
    </>}
  </Ticket>;
}
