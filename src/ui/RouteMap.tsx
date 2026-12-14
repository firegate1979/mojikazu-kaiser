import { useState, type CSSProperties } from 'react';
import { rivalUnlocked, lines, station } from '../game/routes';
import type { Save } from '../game/save';
import { sound } from '../audio/sound';
import { HapticButton as Tap } from './HapticButton';

const tabs = ['🚄 ひかり','⚡ ５のせ','🌋 だくてん','🌌 うちゅう'];

export function RouteMap({ save, start }: { save: Save; start: (distance: number) => void }) {
  const here = station(save.distance);
  const [line, setLine] = useState(here.line);
  const base = (here.lap - 1) * 40 + line * 10;
  const route = lines[line];
  return <section data-screen="map" className="rail-map route-map" style={{'--rail':route.color} as CSSProperties}>
    <div className="route-tabs">
      {tabs.map((label,i) => <Tap key={label} selected={line === i}
        onClick={() => { setLine(i); sound.effect('connect'); sound.say(label.split(' ')[1]); }}>
        <span>{label.split(' ')[0]}</span>{label.split(' ')[1]}
      </Tap>)}
      {rivalUnlocked(save) && <Tap className="purple rival" onClick={() => start(-1)}><span>🖤</span>ライバル</Tap>}
    </div>
    <div className="stops">{route.stops.split(' ').map((name, j) => {
      const distance = base + j;
      const current = distance === save.distance;
      const available = distance <= save.distance || here.lap > 1;
      return <Tap key={name} disabled={!available} selected={current} label={name}
        onClick={() => start(distance > save.distance ? distance - 40 : distance)}>
        {j+1}<span>{current ? '🚄' : available ? '⭐' : j === 4 || j === 9 ? '' : '🔒'}</span>
        {(j === 4 || j === 9) && <b>{j === 4 ? '👾' : '👑'}</b>}
      </Tap>;
    })}</div>
    <Tap className="gold patrol" onClick={() => start(save.distance)}>🚀 しゅつどう！</Tap>
  </section>;
}
