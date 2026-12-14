import type { CSSProperties } from 'react';
import { rivalUnlocked, cards, lines, station, type Station } from '../game/routes';
import type { Save } from '../game/save';
import { HapticButton as Tap } from './HapticButton';
import { Enemy } from './Enemy';
import { Train } from './Train';

export function RouteLabel({ trip }: { trip: Station }) {
  const line = lines[trip.line];
  return <span>{line.icon} {line.name}　マップ ›<br/>
    <small>つぎの えき：{trip.name} ／ {trip.boss ? 'ボスせん！' : `ボスまで あと${trip.remaining}えき！`}</small></span>;
}

export function RouteMap({ save, start, picker }: { picker: React.ReactNode; save: Save; start: (distance: number) => void }) {
  const here = station(save.distance);
  return <section data-screen="map" className="route-map">
    <h1>{here.lap === 1 ? 'にっぽん から うちゅうへ' : `★ ナイトパトロール ${here.lap}しゅうめ`}</h1>
    {picker}
    <small>📅 おまかせは ボスの すみかへ。えらぶと ボスも そこに くるよ！ ライバルは ダーク・オービット！</small>
    <Tap className="gold"  onClick={() => start(save.distance)}>🚄 {here.name} へ はっしん！</Tap>
    {rivalUnlocked(save) ? <Tap className="purple rival" onClick={() => start(-1)}>⚡ ライバル決戦！ ダークカイザー</Tap>
      : <small>🔒 40えき クリアで ライバル決戦！</small>}
    <div className="line-grid">{lines.map((line, i) => {
      const base = (here.lap - 1) * 40 + i * 10;
      return <article key={line.name} style={{'--rail':line.color} as CSSProperties} data-current={here.line === i || undefined}>
        <h2>{line.icon} {line.name}</h2>
        <div className="stops">{line.stops.split(' ').map((name, j) => {
          const trip = station(base + j);
          const current = trip.distance === save.distance;
          const available = trip.distance <= save.distance || here.lap > 1;
          const target = trip.distance > save.distance ? trip.distance - 40 : trip.distance;
          return <Tap key={name} scrollable disabled={!available} selected={current}
            label={name + (trip.boss ? ' ' + cards[trip.enemy][1] : '')}
            onClick={() => start(target)}>
            {current ? <Train loadout={save.robot}/> : <b>{trip.boss ? '👑' : available ? '✓' : '○'}</b>}
            {name}
          </Tap>;
        })}</div>
        <p><Enemy variant={station(base + 9).enemy}/> {cards[station(base + 9).enemy][1]}</p>
      </article>;
    })}</div>
  </section>;
}
