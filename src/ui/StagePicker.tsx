import { dayKey, places, stageIds, todayStage, type StageId } from '../game/stages';
import type { Save } from '../game/save';

export function StagePicker({save, pick}: {save: Save; pick: (id?: StageId) => void}) {
  const now = new Date();
  const today = dayKey(now);
  const selected = save.stagePick?.day === today ? save.stagePick.id : undefined;
  const [,name] = places[selected ?? todayStage(now)];
  return <div className="stage-picker">
    <b>{name}</b>
    <div role="group" aria-label="ステージえらび">
      {[undefined,...stageIds].map(id => <button key={id ?? 'auto'} aria-pressed={selected === id}
        aria-label={id ? places[id][1] : 'おまかせ'}
        onClick={() => pick(id)}>{id ? places[id][0] : '🎲'}</button>)}
    </div>
  </div>;
}
