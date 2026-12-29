import { pilotIds, pilotInfo, type PilotId } from '../game/pilotProfiles';
import '../pilot-switch.css';
import {PlayCue} from './PlayCue';

type Props = {
  active: PilotId;
  onSelect: (id: PilotId) => void;
  placement?: 'title' | 'home' | 'parent';
};

export function PilotMark({id}:{id:PilotId}) {
  return <span className="pilot-mark" data-mark={id} aria-hidden="true">
    <PlayCue name={id==='ao'?'train':'dino'}/>
  </span>;
}

export function PilotSwitch({ active, onSelect, placement = 'home' }: Props) {
  return <div className="pilot-switch" data-pilot-switch={placement} role="group" aria-label="あそぶ ひと">
    {pilotIds.map(id => {
      const { alias } = pilotInfo[id];
      const selected = id === active;
      return <button type="button" className="pilot-choice" key={id} data-pilot-choice={id}
        aria-label={alias} aria-pressed={selected} onClick={() => { if (!selected) onSelect(id); }}>
        <span className="pilot-choice-emblem" aria-hidden="true"><PilotMark id={id}/></span>
        <span className="pilot-choice-name">{alias}</span>
        <span className="pilot-choice-indicator" aria-hidden="true">
          {selected && <svg width="13" height="13" viewBox="0 0 16 16" focusable="false">
            <path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>}
        </span>
      </button>;
    })}
  </div>;
}
