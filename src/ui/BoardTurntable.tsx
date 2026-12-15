import { useId, useLayoutEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { parsePart, type Part, type ShapeQuestion } from '../learning/shapes';
import { useAnswerScaffold } from './AnswerScaffold';
import { ShapeArt } from './BrainMission';
import '../board-turntable.css';

export type BoardTurnAngle = 0 | 90 | 180 | 270;
type Props = {
  question: ShapeQuestion;
  reduced?: boolean;
  voiceAllowed?: boolean;
  angle?: BoardTurnAngle;
  onAngle?: (value: BoardTurnAngle) => void;
  assisted?: boolean;
  onSolve: (first: boolean, energy: 1 | 2 | 4) => void;
  onMiss: () => void;
};

const quarter = (angle: number) => ((angle % 360 + 360) % 360) as BoardTurnAngle;
const directions = ['うえ','みぎ','した','ひだり'] as const;
function describe(shape: Part['shape'], angle: BoardTurnAngle) {
  const turn = angle / 90;
  if (shape === 'L') return 'ながい てが ' + directions[turn] + '、みじかい てが ' + directions[(turn + 1) % 4];
  if (shape === 'flag') return 'はたの さきが ' + directions[(turn + 1) % 4];
  if (shape === 'zig') return turn % 2 === 0 ? 'よこながの ジグザグ' : 'たてながの ジグザグ';
  return directions[turn] + ' むき';
}

function sameOrientation(target: Part, angle: BoardTurnAngle): boolean {
  // The two facing directions of the Z-shaped part are not distinguishable
  // after a half turn. The L and flag are not symmetric under rotation.
  const symmetry = target.shape === 'zig' ? 180 : 360;
  return !target.mirror && !target.half && (angle - target.turn) % symmetry === 0;
}

/** The final station rotates a single solid piece against a fixed socket.
 * Turning is exploration; only putting the piece into the socket is an answer. */
export function BoardTurntable(props: Props) {
  return <TurnRound key={props.question.target} {...props}/>;
}

function TurnRound({ question, reduced, voiceAllowed = true, angle, onAngle, assisted, onSolve, onMiss }: Props) {
  const gate = useAnswerScaffold();
  const title = useId();
  const target = parsePart(question.target);
  const [visualAngle, setVisualAngle] = useState<number>(angle ?? 0);
  const current = useRef<number>(angle ?? 0);
  const missed = useRef(false);
  const lastTry = useRef<BoardTurnAngle | undefined>(undefined);
  const done = useRef(false);
  const [fit, setFit] = useState<'idle' | 'retry' | 'seated'>('idle');

  useLayoutEffect(() => {
    if (angle !== undefined && angle !== quarter(current.current)) {
      current.current = angle;
      setVisualAngle(angle);
    }
  }, [angle]);

  const logical = quarter(visualAngle);
  const seated = fit === 'seated';
  function turn(step: -90 | 90) {
    if (done.current) return;
    current.current += step;
    setVisualAngle(current.current);
    setFit('idle');
    onAngle?.(quarter(current.current));
  }

  function submit() {
    if (done.current || !gate.canAnswer()) return;
    const chosen = quarter(current.current);
    if (!sameOrientation(target, chosen)) {
      gate.wrong();
      setFit('retry');
      if (gate.active || lastTry.current !== chosen) {
        lastTry.current = chosen;
        missed.current = true;
        onMiss();
        sound.effect('hint');
      }
      return;
    }
    done.current = true;
    gate.finish();
    setFit('seated');
    const first = !assisted && !missed.current;
    sound.effect('bigclank');
    if (voiceAllowed) sound.say(question.win);
    onSolve(first, first && !gate.assisted ? 4 : 1);
  }

  return <section className="mission mission-shape board-turntable" data-screen="shape"
    data-task="rotate" data-turntable="" data-turntable-angle={logical} data-turntable-fit-state={fit}
    data-turntable-motion={reduced ? 'still' : undefined} aria-labelledby={title}>
    <header className="question-bar board-turntable-title">
      <span aria-hidden="true">🔄</span>
      <h1 id={title}>おなじ むきに まわしてね</h1>
    </header>
    <div className="board-turntable-stage">
      <figure className="board-turntable-figure">
        <div className="board-turntable-dial" data-turntable-dial="" role="img"
          aria-label={'パーツ：' + describe(target.shape, logical)}>
          <div className="board-turntable-piece" style={{ transform: `rotate(${visualAngle}deg)` }}>
            <ShapeArt part={target.shape} fill="#ffca49"/>
          </div>
        </div>
        <figcaption>パーツ</figcaption>
      </figure>
      <span className="board-turntable-arrow" aria-hidden="true">⇢</span>
      <figure className="board-turntable-figure">
        <div className="board-turntable-socket" data-turntable-socket="" role="img"
          aria-label={'わく：' + describe(target.shape, quarter(target.turn))}>
          <ShapeArt part={question.target} shadow/>
          {seated && <ShapeArt part={question.target} fill="#ffca49" className="board-turntable-inserted"/>}
        </div>
        <figcaption>わく</figcaption>
      </figure>
    </div>
    <div className="board-turntable-controls" role="group" aria-label="むきを かえる">
      <button type="button" className="tap board-turntable-turn" aria-label="ひだりに まわす" data-turntable-left=""
        disabled={seated} onClick={() => turn(-90)}><b aria-hidden="true">↶</b> ひだり</button>
      <button type="button" className="tap board-turntable-turn" aria-label="みぎに まわす" data-turntable-right=""
        disabled={seated} onClick={() => turn(90)}><b aria-hidden="true">↷</b> みぎ</button>
      <button type="button" className="tap gold board-turntable-confirm" aria-label="はめる" data-turntable-fit=""
        disabled={seated || gate.locked} onClick={submit}><b aria-hidden="true">◇</b> はめる</button>
      {voiceAllowed && <button type="button" className="tap board-turntable-listen" aria-label="きく"
        disabled={seated} onClick={() => sound.say(question.voice)}><span aria-hidden="true">🔊</span></button>}
    </div>
    <div className="board-turntable-feedback" role="status" aria-atomic="true">
      {seated ? 'ぴったり！' : fit === 'retry' ? 'もう すこし まわしてみよう' : <>
        <span aria-hidden="true">わくと おなじなら「はめる」</span>
        <span className="board-turntable-sr">パーツ：{describe(target.shape, logical)}</span>
      </>}
    </div>
  </section>;
}
