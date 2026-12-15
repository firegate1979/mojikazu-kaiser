import { MissionOperand3D } from '../three/MissionOperand3D';
// 📡 スキャンレーダー views. The items on screen are the answer buttons: trains to
// compare, towers, kaiju, the seesaw riders, cars counted from the locomotive, and the
// four "which one is different" cards. The badge above says what to look for.
import type { CSSProperties, ReactNode } from 'react';
import type { ScanQuestion } from '../learning/scan';
import { families, kaijuIcons, tileColor, tileMark } from '../learning/scan';
import { HapticButton } from './HapticButton';

type ChoiceProps = {
  q: ScanQuestion; hint: number; solved: boolean; glow: boolean; wrong: string[]; locked: boolean;
  choose: (option: string) => void;
};

// Keep the old save's category and item order. Different pictures of one
// creature scale identically, and each rider matches its own answer button.
const scanCards=[19,14,8,9,13,4];
const cardOf=(id:string)=>scanCards[kaijuIcons.indexOf(id)]??2;
const arrowPath = 'M50 8 L86 50 H63 V92 H37 V50 H14 Z';
export function OddItem({ item }: { item: string }) {
  if (item.startsWith('tile:')) return <span className={`scan-tile c-${tileColor(item)}`}><b>{tileMark(item)}</b></span>;
  if (item.startsWith('arrow:')) return <svg viewBox="0 0 100 100" className="scan-arrow" style={{ transform: `rotate(${item.slice(6)}deg)` }}>
    <path d={arrowPath}/></svg>;
  const family=families.dino.findIndex(icon=>icon===item.slice(6));
  return <span className="scan-emoji">{family<0?item.slice(6):<MissionOperand3D model={scanCards[family]}/>}</span>;
}

/**
 * The seesaw is the one comparison drawn as its own picture above the two riders' buttons.
 * Everything else (v6.6) is the answer buttons themselves: no separate radar strip, the
 * question is in the badge right above them.
 */
export function ScanStage({ q, hint, solved }: { q: ScanQuestion; hint: number; solved: boolean }) {
  if (q.kind !== 'compare' || q.subject !== 'seesaw') return null;
  const heavy = Number(q.value);
  return <div className="brain-stage scan-stage seesaw-stage" data-heavy={heavy === 0 ? 'left' : 'right'} data-solved={solved || undefined}>
    <div className={'seesaw' + (hint ? ' bounce' : '')} key={hint} aria-hidden="true">
      <div className="seesaw-beam">
        {q.icons.map((icon, i) => <span key={i} className={'rider rider-' + i}><MissionOperand3D model={cardOf(icon)}/></span>)}
      </div>
      <span className="seesaw-pivot"/>
      {hint > 0 && <b className={'seesaw-down down-' + (heavy === 0 ? 'left' : 'right')}>⬇</b>}
    </div>
  </div>;
}

/** The real locomotive at the front, with its まえ flag: cars are counted from here. */
function Locomotive({ facing }: { facing: 'right' | 'left' }) {
  return <span className={'scan-loco facing-' + facing} aria-hidden="true">
    <b className="loco-flag">まえ</b>
    <svg viewBox="0 0 100 60" className="loco-art">
      <path d="M4 50 V22 Q4 14 14 14 H52 C76 14 92 30 97 46 Q98 50 94 50 Z" className="loco-body"/>
      <path d="M58 20 C72 21 82 29 87 38 H58 Z" className="loco-window"/>
      <rect x="14" y="22" width="12" height="10" rx="2" className="loco-pane"/>
      <rect x="32" y="22" width="12" height="10" rx="2" className="loco-pane"/>
      <rect x="4" y="38" width="92" height="5" className="loco-stripe"/>
      <circle cx="22" cy="54" r="5" className="loco-wheel"/><circle cx="70" cy="54" r="5" className="loco-wheel"/>
    </svg>
  </span>;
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
      return <div className="choices scan-choices rows" data-layout="rows" data-aligned={aligned || undefined} data-offset={q.offsets.some(o => o > 0) || undefined}>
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
        <span className="scan-kaiju" style={{ '--scale': q.sizes[i] / 100 } as CSSProperties}><MissionOperand3D model={cardOf(q.icons[i])}/></span>
      </Choice>)}
    </div>;
    return <div className="choices scan-choices two" data-layout="two">
      {q.options.map((option, i) => <Choice key={option} option={option} index={i} p={p} label={i === 0 ? 'ひだりの かいじゅう' : 'みぎの かいじゅう'}>
        <span className="scan-emoji"><MissionOperand3D model={cardOf(q.icons[i])}/></span>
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
    // まえ: one train, the real locomotive in front and the cars coupled behind it.
    const loco = q.from === 'front' ? <Locomotive key="loco" facing={q.facing}/> : null;
    return <div className={`choices scan-choices train facing-${q.facing}`} data-layout="train" data-from={q.from}
      data-count={counting || undefined} style={{ '--cars': q.items.length + (loco ? 1 : 0) } as CSSProperties}>
      {q.facing === 'left' && loco}
      {q.items.map((item, i) => item === 'kaiser'
        ? <span key="kaiser" className={'scan-kaiser' + (q.from === 'right' ? ' right-hand' : '') + (hint ? ' cue' : '')} aria-label="カイザー">
          <span className="kaiser-body"><MissionOperand3D model="pilot"/></span>
          {q.from === 'right' && (hint > 0 || solved) && <span className="kaiser-hand" aria-hidden="true">✊</span>}
          {q.from === 'right' && hint > 0 && <span className="kaiser-point" aria-hidden="true">➡</span>}
        </span>
        : <Choice key={i} option={String(i)} index={i} p={p}
          className={(loco ? 'coupled ' : '') + (counting && q.count.indexOf(i) < q.nth ? 'counted' : '')}
          style={{ '--step': q.count.indexOf(i) } as CSSProperties}>
          <span className="scan-car">{item}</span>
          {badge(i)}
        </Choice>)}
      {q.facing === 'right' && loco}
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
