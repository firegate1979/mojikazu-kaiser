import { useEffect, useRef, useState } from 'react';
import { partKey } from '../game/parts';
import { awakenedName, setIndex, setSlots, sets, type Series } from '../game/sets';
import { HapticButton as Tap } from './HapticButton';

const glyphs = ['♛', '◭', '⚔', '⬟'];
const slots = ['あたま', 'つばさ', 'ぶき', 'たて'];

export function SetProgress({ owned }: { owned: readonly string[] }) {
  return <div className="set-progress" aria-label="かくせい セットの あつまりぐあい">
    {sets.map(series => {
      const found = setSlots.map(slot => owned.includes(partKey(slot, setIndex(series, slot))));
      const total = found.filter(Boolean).length;
      return <div className="series-badge" key={series.id}>
        <b>{series.icon} {series.name}</b>
        <span className="series-slots">{found.map((hasPart, i) => <span key={slots[i]} data-found={hasPart}
          aria-label={`${slots[i]} ${hasPart ? 'ゲット' : 'まだ'}`}>{glyphs[i]}</span>)} <strong>{total}/4</strong></span>
        {total === 3 && <small>あと1パーツで {awakenedName(series)} に かくせい合体！</small>}
      </div>;
    })}
  </div>;
}

export function StampCard({ days, series }: { days: number; series: Series }) {
  const count = days ? (days - 1) % 7 + 1 : 0;
  return <div className="daily-card">
    <div aria-label={`7こスタンプカード ${count}こ`} className="stamp-card">
      <b>7こ スタンプ</b>
      <span aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} data-earned={i < count}>★</i>)}</span>
    </div>
    <p>きょうの おすすめ {series.icon} {series.name}</p>
  </div>;
}

export function EyeBreak({ next }: { next: () => void }) {
  const [seconds, setSeconds] = useState(10);
  const callback = useRef(next);
  const finished = useRef(false);
  callback.current = next;
  const done = () => {
    if (finished.current) return;
    finished.current = true;
    callback.current();
  };
  useEffect(() => {
    const end = Date.now() + 10000;
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 200);
    const finish = setTimeout(done, 10000);
    return () => { clearInterval(timer); clearTimeout(finish); };
  }, []);
  return <section className="eye-break" data-screen="break">
    <h1>🌟 めの やすけい</h1>
    <p>まどの そとの とおくを みて、<br/>5 かぞえよう！</p>
    <div className="break-count" role="timer" aria-label="のこり びょう">{seconds}</div>
    <button className="utility" type="button" onClick={done}>おうちのひと用・スキップ ›</button>
  </section>;
}
