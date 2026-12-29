import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Question } from '../learning/curriculum';
import { PlayCue } from './PlayCue';
import './AnswerScaffold.css';

export type ScaffoldState = {
  revision: number;
  misses: number;
  assisted: boolean;
  hinting?: boolean;
  practiceOnly?: boolean;
};
type Phase = 'observing' | 'ready' | 'hint' | 'done';
type Gate = ScaffoldState & {
  active: boolean;
  locked: boolean;
  guide: number;
  canAnswer: () => boolean;
  wrong: () => void;
  help: () => void;
  finish: () => void;
  practice: () => void;
  support: () => void;
  slip: () => void;
  busy: (value: boolean) => void;
  order: <T>(items: readonly T[]) => T[];
};

const noop = () => {};
const idle = { revision: 0, misses: 0, assisted: false };
const Context = createContext<Gate>({
  ...idle, active:false, locked:false, guide:0, canAnswer:()=>true, wrong:noop, help:noop,
  finish:noop, practice:noop, support:noop, slip:noop, busy:noop, order:items=>[...items],
});
export const useAnswerScaffold = () => useContext(Context);

export const observeMs = 1000;
export const decomposeMs = 2000;
export const bridgeCompareMs = 3200;
export const demonstrationMs = 2800;
const hasDemonstration=(q:Question)=>q.kind==='teens'||(q.kind==='fold'&&q.mode!=='unfold');

// Miniature strategy models. Split visible stimuli into chunks or use a
// parallel example. Never inspect candidates, hidden cells or answer indices.
type Cue = [string,string,string,string];
function example(q:Question): Cue {
  switch (q.kind) {
    case 'count': return q.value>5 ? ['●●●●●','＋','●'.repeat(q.value-5),'5こずつ まとめよう'] :
      ['●○●','→','●●','ひかる ところだけ'];
    case 'load': case 'pods': return ['●●●●●','＋','●●','5こずつ まとめよう'];
    case 'complement': return ['●●●○○','→','○○','あきを かぞえよう'];
    case 'teens': return ['10','＋','●●','10の つぎから'];
    case 'compose': return q.level===4 ? ['●●｜●●','→','●｜●●●','わけかたを かえよう'] :
      q.level===3 ? ['●●○○','→','●●●●','あいた ところを うめよう'] :
      ['●'.repeat(q.parts[0]),'＋','▲'.repeat(q.parts[1]),'いろごとに かぞえよう'];
    case 'share': return q.level===4 ? ['●●●●','→','🚃●● 🚃●●','ひとつずつ くばろう'] : ['● ●','↓ ↓','□ □','ひとりに ひとつ'];
    case 'read': return ['👂','→','👀','おとと かたちを くらべよう'];
    case 'word': return ['🍊','→','み・か・ん','はじめから いってみよう'];
    case 'mora': return q.task==='first' ? ['さかな','→','さ','はじめの おと'] : ['いす','→','すいか','おわりの おとから'];
    case 'memory': return q.task==='heard' ? ['👂','→','🎨','いろを いってみよう'] : ['👀','→','① ②','ひとつずつ おぼえよう'];
    case 'story': return q.mode==='item'||q.mode==='what' ? ['👂','→','📦','なにが でてきた？'] :
      q.mode==='delivery' ? ['👂','→','📦 → 🏠','なにを？ どこに？'] :
      q.mode==='who' ? ['👂','→','🐾','だれが でてきた？'] :
      q.mode==='where' ? ['👂','→','🚉','どこに とどけた？'] :
      ['👂','→','① ②','はじめは？ つぎは？'];
    case 'pattern': {
      if (q.rule==='turn') return ['↑ →','↻','↓ ←','むきの かわりかた'];
      const unit=q.rule==='size'?'·•●':q.rule==='ABC'?'◆○△':q.rule==='AAB'?'◆◆○':q.rule==='ABB'?'◆○○':'◆○';
      return [unit,'→',unit,'くりかえしを みつけよう'];
    }
    case 'order': return q.from==='front' ?
      q.facing==='left' ? ['🚂','→','① ②','まえから かぞえよう'] : ['② ①','←','🚂','まえから かぞえよう'] :
      q.from==='top' ? ['①','↓','②','うえから かぞえよう'] :
      q.from==='right' ? ['★','→','🚃','みぎどなりを みよう'] : ['★','↔','🚃','となりを みよう'];
    case 'odd': return q.task==='turn' ? ['↑ ↑','｜','←','むきを くらべよう'] :
      q.task==='color' ? ['🔵🔵','｜','🟡','いろを くらべよう'] : ['🐱 🐶','｜','🍎','なかまに わけよう'];
    case 'compare': return q.subject==='seesaw' ? ['●','＼','●●','したが おもい'] :
      ['┃━━','┃','━━━','はしを そろえよう'];
    case 'shape': return q.task==='compose' ? ['◣','＋','◥','はしを あわせよう'] :
      q.task==='silhouette' ? ['△','→','● ● ●','かどを かぞえよう'] :
      q.task==='mirror' ? ['◀','┊','▶','せんから おなじだけ'] : ['↑','↻','→','めじるしを まわそう'];
    case 'turntable': return ['↑','↻','→','ひっくりかえさず まわそう'];
    case 'bridge': return ['□ ▢ □','→','□ □ □','はしから くらべよう'];
    case 'cargo': return q.level===1 ? ['□ □','＋','□','れつごとに かぞえよう'] : ['🧊','↓','□','したの はこも かぞえよう'];
    case 'camera': return ['📷','→','▂ ▆ ▃','てまえから みよう'];
    case 'gridMap': return q.mode==='intersection' ? ['↓','＋','→','たてと よこの であう ところ'] :
      q.mode==='ordinal' ? q.cols===1 ? ['①','↓','②','うえから かぞえよう'] : ['①','→','②','ひだりから かぞえよう'] :
      q.mode==='neighbor' ? ['★','↔','□','ほしの となりを みよう'] :
        ['🚂','→','↑','ひとますずつ すすめよう'];
    case 'balance': return q.mode==='transitive' ? ['● ＞ ◆','◆ ＞ ▲','● ＞ ▲','おなじ にもつを つなごう'] :
      q.mode==='unit'||q.mode==='equal' ? ['●●','＝','● ●','ひとつずつ そろえよう'] : ['●','＼','●●','したが おもい'];
    case 'fold': return q.mode==='overlap' ? ['◀','＋','▶','おなじ ますに かさねよう'] :
      q.axis==='horizontal' ? ['●','↕','●','うえと したに おなじだけ'] :
      ['●','┊','●','せんから おなじだけ'];
    case 'trace': return ['●','→','✎','はじめの てんから'];
    case 'maze': return ['🚂','↱','🏁','さきを みてから すすもう'];
    case 'dots': return ['①','→','②','つぎの てんを さがそう'];
    case 'tangram': return ['◣','＋','◥','かどを あわせよう'];
  }
}

type Props = {
  question: Question;
  children: ReactNode;
  initial?: Partial<ScaffoldState>;
  guide?: number;
  onChange?: (s:ScaffoldState) => void;
  onVariant?: (revision:number) => void;
  interleaveAnswer?:boolean;
};

/** Mount once per logical slot, not per variant. Only answer submissions use
 * this lock. Drawing, positioning, listening and undo are not submissions.
 * Persisted evidence changes synchronously before the parent can advance. */
export function AnswerScaffold({question,children,initial,guide=0,onChange,onVariant,interleaveAnswer=false}:Props) {
  const [state,setState] = useState<ScaffoldState>(()=>({...idle,...initial}));
  const [phase,setPhase] = useState<Phase>(state.hinting?'hint':interleaveAnswer?'ready':'observing');
  const [playing,busy] = useState(false);
  const evidence = useRef(state);
  const current = useRef(phase);
  const callbacks = useRef({onChange,onVariant});
  useLayoutEffect(()=>{ callbacks.current = {onChange,onVariant}; });
  useLayoutEffect(()=>{
    current.current = phase;
    return ()=>{ current.current = 'done'; };
  }, [phase]);

  const transition = useCallback((next:Phase)=>{
    current.current = next;
    setPhase(next);
  },[]);
  const publish = useCallback((patch:Partial<ScaffoldState>)=>{
    const next = {...evidence.current,...patch};
    evidence.current = next;
    setState(next);
    callbacks.current.onChange?.(next);
  },[]);
  const revision = state.revision;
  const demonstration=hasDemonstration(question);
  const alive = useCallback(()=>current.current!=='done' && evidence.current.revision===revision,[revision]);
  const canAnswer = useCallback(()=>alive() && current.current==='ready',[alive]);
  const prompt = useCallback((miss:boolean)=>{
    if (!canAnswer()) return;
    transition('hint'); // also blocks the next event in the same React batch
    publish({misses:evidence.current.misses+Number(miss),assisted:true,hinting:true});
  },[canAnswer,publish,transition]);
  const practice = useCallback(()=>{
    if (alive() && !evidence.current.practiceOnly) publish({practiceOnly:true});
  },[alive,publish]);
  const support = useCallback(()=>{
    if (alive() && !evidence.current.assisted) publish({assisted:true});
  },[alive,publish]);
  // A genuine slip while tracing a continuous path is evidence too, but
  // must not interrupt the gesture, erase its geometry or replace its goal.
  const slip = useCallback(()=>{
    if (alive()) publish({assisted:true,misses:evidence.current.misses+1});
  },[alive,publish]);
  const finish = useCallback(()=>{
    if (alive()) transition('done');
  },[alive,transition]);

  useEffect(()=>{
    if (phase!=='observing' && phase!=='hint') return;
    const timer = setTimeout(()=>{
      if (current.current!==phase || !alive()) return;
      if (phase==='observing') return transition('ready');
      transition(interleaveAnswer?'ready':'observing');
      busy(false);
      publish({revision:revision+1,hinting:false});
      callbacks.current.onVariant?.(revision+1);
    },phase==='observing'?observeMs:question.kind==='bridge'?bridgeCompareMs:demonstration?demonstrationMs:decomposeMs);
    return ()=>clearTimeout(timer);
  },[phase,revision,alive,publish,transition,interleaveAnswer,question.kind,demonstration]);

  // Return a copy even for the original order. Never mutate the saved deck.
  const order = useCallback(<T,>(items:readonly T[]):T[]=>{
    const cut=items.length ? revision % items.length : 0;
    return [...items.slice(cut),...items.slice(0,cut)];
  },[revision]);
  const wrong = useCallback(()=>prompt(true),[prompt]);
  const help = useCallback(()=>prompt(false),[prompt]);
  const [a,b,c,label] = example(question);
  const localHelp = demonstration || ['bridge','turntable','cargo','camera','compose'].includes(question.kind);
  const drawing = ['trace','maze','tangram','dots'].includes(question.kind);
  return <Context.Provider value={{...state,active:true,locked:phase!=='ready',guide,
    canAnswer,wrong,help,finish,practice,support,slip,busy,order}}>
    {children}
    <aside data-answer-scaffold="" data-phase={phase} data-revision={revision} data-misses={state.misses}
      data-assisted={!!state.assisted} data-practice-only={!!state.practiceOnly} data-guide={guide}>
      {phase==='hint' && !demonstration && <div data-answer-hint="" role="status">
        <strong><PlayCue name="hint"/> いっしょに</strong>
        <div className="study-example" aria-hidden="true"><i>{a}</i><i>{b}</i><i>{c}</i></div>
        <b>{label}</b>
      </div>}
      {phase==='observing' && !drawing && !playing && <div className="study-look" role="status">
        👀 {guide>0?label:'よく みよう'}
      </div>}
      {phase==='ready' && !localHelp && !drawing && !playing &&
        <button type="button" data-answer-help="" aria-label="いっしょに かんがえる" onClick={help}>
          {guide===2 && <span aria-hidden="true" className="study-preview">{a} {b} {c}</span>}
          {guide===2 ? <>💡 {label}</> : <><PlayCue name="hint"/> いっしょに</>}
        </button>}
    </aside>
  </Context.Provider>;
}
