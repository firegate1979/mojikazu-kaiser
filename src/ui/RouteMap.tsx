import { useState, type CSSProperties } from 'react';
import { rivalUnlocked, lines, station, lineTabs as tabs } from '../game/routes';
import { routeLimit } from '../game/progressSettings';
import type { Save } from '../game/save';
import { sound } from '../audio/sound';
import { HapticButton as Tap } from './HapticButton';


export function RouteMap({ save, start }: { save: Save; start: (distance: number) => void }) {
  const manual=save.progressSettings?.route!==undefined;
  const selected=routeLimit(save.distance,save.progressSettings);
  const here = station(selected);
  const [line, setLine] = useState(here.line);
  const base = (here.lap - 1) * 40 + line * 10;
  const route = lines[line];
  return <section data-screen="map" data-route-limit={selected} data-manual-route={manual||undefined} className="rail-map route-map" style={{'--rail':route.color} as CSSProperties}>
    <div className="route-tabs">
      {tabs.map((label,i) => <Tap key={label} selected={line === i}
        onClick={() => { setLine(i); sound.effect('connect'); sound.say(label.split(' ')[1]); }}>
        <span>{label.split(' ')[0]}</span>{label.split(' ')[1]}
      </Tap>)}
      {rivalUnlocked(save) && <Tap className="purple rival" onClick={() => start(-1)}><span>🖤</span>ライバル</Tap>}
    </div>
    <div className="stops">{route.stops.split(' ').map((name, j) => {
      const distance = base + j;
      const current = distance === selected;
      const available = distance<=selected || (!manual && here.lap>1);
      return <Tap key={name} data-station-index={distance%40} disabled={!available} selected={current} label={name}
        onClick={() => start(!manual && distance > save.distance ? distance - 40 : distance)}>
        {j+1}<span>{current ? '🚄' : available ? '⭐' : j === 4 || j === 9 ? '' : '🔒'}</span>
        {(j === 4 || j === 9) && <b>{j === 4 ? '👾' : '👑'}</b>}
      </Tap>;
    })}</div>
    <Tap className="gold patrol" onClick={() => start(selected)}>🚀 しゅつどう！</Tap>
  </section>;
}
