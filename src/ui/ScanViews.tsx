// 📡 スキャンレーダー views. The items on screen are the answer buttons: trains to
// compare, towers, kaiju, the seesaw riders, cars counted from the ▶ nose, and the
// four "which one is different" cards. No words, only pictures, motion and voice.
import type { CSSProperties, ReactNode } from 'react';
import type { ScanQuestion } from '../learning/scan';
import { tileColor, tileMark } from '../learning/scan';
import { HapticButton } from './HapticButton';

type ChoiceProps = {
  q: ScanQuestion; hint: number; solved: boolean; glow: boolean; wrong: string[]; locked: boolean;
  choose: (option: string) => void;
};

const arrowPath = 'M50 8 L86 50 H63 V92 H37 V50 H14 Z';
export function OddItem({ item }: { item: string }) {
  if (item.startsWith('tile:')) return <span className={`scan-tile c-${tileColor(item)}`}><b>{tileMark(item)}</b></span>;
  if (item.startsWith('arrow:')) return <svg viewBox="0 0 100 100" className="scan-arrow" style={{ transform: `rotate(${item.slice(6)}deg)` }}>
    <path d={arrowPath}/></svg>;
  return <span className="scan-emoji">{item.slice(6)}</span>;
}

/** What the radar screen shows above the answers: the subject being scanned and, for counting, the cue. */
export function ScanStage({ q, hint, solved }: { q: ScanQuestion; hint: number; solved: boolean }) {
  let cue: ReactNode = null;
  if (q.kind === 'compare') {
    if (q.subject === 'seesaw') {
      const heavy = Number(q.value);
      return <div className="brain-stage scan-stage seesaw-stage" data-heavy={heavy === 0 ? 'left' : 'right'} data-solved={solved || undefined}>
        <span className="radar-sweep" aria-hidden="true"/>
        <div className={'seesaw' + (hint ? ' bounce' : '')} key={hint} aria-hidden="true">
          <div className="seesaw-beam">
            {q.icons.map((icon, i) => <span key={i} className={'rider rider-' + i}>{icon}</span>)}
          </div>
          <span className="seesaw-pivot"/>
          {hint > 0 && <b className={'seesaw-down down-' + (heavy === 0 ? 'left' : 'right')}>⬇</b>}
        </div>
        {solved && <span className="lock-on" aria-hidden="true">🎯</span>}
      </div>;
    }
    cue = <span className="scan-subject">{{ train: '🚄', tower: '🏢', kaiju: q.icons[0] }[q.subject]}</span>;
  } else if (q.kind === 'order') {
    cue = q.from === 'front' ? <><b className="scan-arrow-cue">{q.facing === 'right' ? '▶' : '◀'}</b><b className="scan-nth">{q.nth}</b></>
      : q.from === 'top' ? <><b className="scan-arrow-cue">⬆</b><b className="scan-nth">{q.nth}</b></>
      : <span className="scan-subject">🤖</span>;
  } else {
    cue = <span className="scan-subject">🔍</span>;
  }
  return <div className="brain-stage scan-stage" data-solved={solved || undefined}>
    <span className="radar-sweep" aria-hidden="true"/>
    <div className="scan-cue" aria-hidden="true">{cue}</div>
    {solved && <span className="lock-on" aria-hidden="true">🎯</span>}
  </div>;
}

function Choice({ option, index, p, className = '', style, children, label }: {
  option: string; index: number; p: ChoiceProps; className?: string; style?: CSSProperties; children: ReactNode; label?: string;
}) {
  const correct = option === p.q.value;
  const tried = p.wrong.includes(option);
  return <HapticButton label={label ?? `こたえ ${index + 1}`}
    className={`choice scan-choice ${className} ${tried ? 'tried' : ''} ${p.solved && correct ? 'gold' : ''} ${p.glow && correct ? 'glow' : ''}`}
    disabled={p.locked || p.solved || tried} onClick={() => p.choose(option)}>
    <span data-option={option} data-correct={correct || undefined} className="brain-option scan-option" style={style}>{children}</span>
  </HapticButton>;
}

export function ScanChoices(p: ChoiceProps) {
  const { q, hint, solved } = p;
  if (q.kind === 'compare') {
    if (q.subject === 'train') {
      const aligned = hint > 0 || solved;
      return <div className="choices scan-choices rows" data-layout="rows" data-aligned={aligned || undefined}>
        {q.options.map((option, i) => <Choice key={option} option={option} index={i} p={p}>
          <span className="scan-train" style={{ '--offset': aligned ? 0 : q.offsets[i] } as CSSProperties}>
            {Array.from({ length: q.sizes[i] }, (_, k) => <i key={k} className={k === 0 ? 'nose' : ''}/>)}
          </span>
        </Choice>)}
      </div>;
    }
    if (q.subject === 'tower') return <div className="choices scan-choices cols" data-layout="cols">
      {q.options.map((option, i) => <Choice key={option} option={option} index={i} p={p}>
        <span className={'scan-tower' + (hint ? ' tops' : '')} style={{ '--floors': q.sizes[i] } as CSSProperties}>
          {Array.from({ length: q.sizes[i] }, (_, k) => <i key={k}/>)}
        </span>
      </Choice>)}
    </div>;
    if (q.subject === 'kaiju') return <div className="choices scan-choices cols" data-layout="cols">
      {q.options.map((option, i) => <Choice key={option} option={option} index={i} p={p} className={hint ? 'wobble' : ''}>
        <span className="scan-kaiju" style={{ '--scale': q.sizes[i] / 100 } as CSSProperties}>{q.icons[i]}</span>
      </Choice>)}
    </div>;
    return <div className="choices scan-choices two" data-layout="two">
      {q.options.map((option, i) => <Choice key={option} option={option} index={i} p={p} label={i === 0 ? 'ひだりの かいじゅう' : 'みぎの かいじゅう'}>
        <span className="scan-emoji">{q.icons[i]}</span>
      </Choice>)}
    </div>;
  }
  if (q.kind === 'order') {
    // The pointing count: 1, 2, 3 … from the front (or top) up to the answer, on a hint and after solving.
    const counting = (hint > 0 || solved) && (q.from === 'front' || q.from === 'top');
    const badge = (i: number) => {
      const step = q.count.indexOf(i);
      return counting && step >= 0 && step < q.nth
        ? <em className="count-badge" key={`${hint}-${solved}`} style={{ animationDelay: step * 0.45 + 's' }}>{step + 1}</em> : null;
    };
    if (q.from === 'top') return <div className="choices scan-choices stack" data-layout="stack" data-count={counting || undefined}>
      {q.options.map((option, i) => <Choice key={option} option={option} index={i} p={p}
        className={counting && q.count.indexOf(i) < q.nth ? 'counted' : ''} style={{ '--step': q.count.indexOf(i) } as CSSProperties}>
        <span className="scan-crate">{q.items[i]}</span>{badge(i)}
      </Choice>)}
    </div>;
    const front = q.from === 'front' ? (q.facing === 'right' ? q.items.length - 1 : 0) : -1;
    return <div className={`choices scan-choices train facing-${q.facing}`} data-layout="train" data-from={q.from}
      data-count={counting || undefined} style={{ '--cars': q.items.length } as CSSProperties}>
      {q.items.map((item, i) => item === 'kaiser'
        ? <span key="kaiser" className={'scan-kaiser' + (q.from === 'right' ? ' right-hand' : '') + (hint ? ' cue' : '')} aria-label="カイザー">
          <span className="kaiser-body">🤖</span>
          {q.from === 'right' && <span className="kaiser-hand" aria-hidden="true">✊</span>}
          {q.from === 'right' && hint > 0 && <span className="kaiser-point" aria-hidden="true">➡</span>}
        </span>
        : <Choice key={i} option={String(i)} index={i} p={p}
          className={(i === front ? 'loco ' : '') + (counting && q.count.indexOf(i) < q.nth ? 'counted' : '')}
          style={{ '--step': q.count.indexOf(i) } as CSSProperties}>
          <span className="scan-car">{item}</span>
          {i === front && <b className="nose-mark" aria-hidden="true">{q.facing === 'right' ? '▶' : '◀'}</b>}
          {badge(i)}
        </Choice>)}
    </div>;
  }
  // なかまはずれ: on a hint the three of a kind hop together, the odd one stays put.
  return <div className="choices scan-choices odd" data-layout="odd" data-task={q.task}>
    {q.items.map((item, i) => <Choice key={i} option={String(i)} index={i} p={p}
      className={hint > 0 && String(i) !== q.value ? 'family-hop' : ''}>
      <OddItem item={item}/>
    </Choice>)}
  </div>;
}
