import { useEffect, useRef, useState } from 'react';
import { dayKey, places, stageIds, todayStage, type StageId } from '../game/stages';
import type { Save } from '../game/save';

export function StagePicker({save, pick}: {save: Save; pick: (id?: StageId) => void}) {
  const [,refresh] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const now = new Date();
  const today = dayKey(now);
  const selected = save.stagePick?.day === today ? save.stagePick.id : undefined;
  const [icon,,name,top,horizon] = places[selected ?? todayStage(now)];
  useEffect(() => {
    const next = new Date();
    next.setHours(24,0,0,0);
    const timer = setTimeout(() => refresh(n => n+1), +next - Date.now() + 100);
    return () => clearTimeout(timer);
  }, [today]);
  useEffect(() => {
    const el = bar.current!;
    const button = el.querySelector<HTMLElement>('[aria-pressed=true]')!;
    el.scrollLeft = button.offsetLeft - (el.clientWidth - button.offsetWidth)/2;
  }, [selected]);
  return <div className="stage-picker" style={{background: 'linear-gradient(115deg,'+top+',#071429 75%,'+horizon+')'}}>
    <b>🗺️ {selected ? 'えらんだ' : 'きょうの'} ステージ：{icon} {name}（{['にち','げつ','か','すい','もく','きん','ど'][now.getDay()]}ようび）</b>
    <div ref={bar} role="group" aria-label="ステージえらび">
      {[undefined,...stageIds].map(id => <button key={id ?? 'auto'} aria-pressed={selected === id}
        onClick={() => pick(id)}>{id ? places[id][0]+places[id][1] : '📅 おまかせ'}
        {id && !save.seenStages.includes(id) && <small>NEW!</small>}</button>)}
    </div>
  </div>;
}
