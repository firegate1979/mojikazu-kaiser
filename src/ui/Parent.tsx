import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { sanitizePilotLabel, withToday, type Save, updateName } from '../game/save';
import { giantTicketState, grantGiantTicket } from '../game/giantTicket';
import { battleStats, progression } from '../game/progressionV91';
import { digits, kana, voiced, type LevelMap, type Profile } from '../learning/curriculum';
import { brainKinds, brainLevels, type BrainKind } from '../learning/brain';
import {foundationMode} from '../learning/foundation';
import { availableDotFigures, dotsGold } from '../learning/dots';
import { tangramPuzzles } from '../learning/tangram';
import { cognitiveKinds, progressFor } from '../learning/cognitive';
import { spatialStations } from '../learning/spatial';
import { pilotInfo, type PilotId } from '../game/pilotProfiles';
import type { Tier2Kind, Tier2Mode, Tier2Observations } from '../game/tier2Practice';
import type { Lv4 } from '../learning/brainTypes';
import type { Question } from '../learning/curriculum';
import { FoundationCard } from './FoundationCard';
import { ParentDashboard, type SettingsTarget } from './ParentDashboard';
import { PilotSwitch } from './PilotSwitch';
import { ParentJourney } from './ParentJourney';
import { ParentBattleV92 } from './ParentBattleV92';
import { lines as routeLines, station } from '../game/routes';
import { PROGRESS_THEMES, progressThemeChoice, routeLimit, setProgressPreset, setProgressRoute, setProgressTheme,
  type ProgressPreset, type ProgressTheme } from '../game/progressSettings';
import '../parent-proficiency.css';
import '../parent-pilots.css';
import '../parent-progress.css';

const focusOptions: Record<Profile['focus'], string> = {
  patrol: 'ぜんぶおまかせパトロール', numbers: 'かず中心', read: 'もじ読み中心', trace: 'もじ書き中心', brain: 'ひらめき中心',
};
const kindNames: Record<BrainKind, string> = {
  shape: 'かたち', pattern: 'きそく（パターン）', compare: 'くらべる', order: 'なんばんめ', odd: 'なかまはずれ', memory: 'きおく（メモリー）', maze: 'めいろ',
  dots: 'てんつなぎ', tangram: 'タングラム',
};

type Area = { label: string; mastery: number; first?: number; seen: number };
const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
const levelsOf = (map: LevelMap, keys: string[]) => keys.map(key => Math.min(2, map[key] ?? 0) / 2);
const brainKeys = (kinds: BrainKind[]) => kinds.flatMap(kind => brainLevels(kind).map(level => `${kind}:${level}`));
const numberKeys = Array.from({ length: 11 }, (_, i) => String(i));

/** The five areas of the radar: mastery 0..1 (average of the 0..2 levels) and the first-try rate. */
export function balance(save: Save): Area[] {
  const stat = (kinds: BrainKind[]) => {
    const seen = kinds.reduce((sum, kind) => sum + (save.brainStats[kind]?.seen ?? 0), 0);
    const first = kinds.reduce((sum, kind) => sum + (save.brainStats[kind]?.first ?? 0), 0);
    return { seen, first: seen ? first / seen : undefined };
  };
  const quick = Object.values(save.quick);
  const quickSeen = quick.reduce((sum, q) => sum + q.seen, 0);
  const letterKeys = kana.filter(char => (save.read[char] ?? 0) > 0 || (save.trace[char] ?? 0) > 0 || save.known.includes(char));
  return [
    // Number order: ⭐ てんつなぎ (1→20, あ→お) counts with the numbers.
    { label: 'かず', mastery: mean([...levelsOf(save.numbers, numberKeys), ...levelsOf(save.brain, brainKeys(['dots']))]), seen: quickSeen,
      first: quickSeen ? quick.reduce((sum, q) => sum + q.fast, 0) / quickSeen : undefined },
    { label: 'もじ', mastery: mean([...levelsOf(save.read, kana), ...levelsOf(save.trace, letterKeys.length ? letterKeys : kana)]), seen: 0 },
    // Space: shapes, 🧩 タングラム and the maze (planning a route) share one axis.
    { label: 'かたち・めいろ', mastery: mean(levelsOf(save.brain, brainKeys(['shape', 'tangram', 'maze']))), ...stat(['shape', 'tangram', 'maze']) },
    { label: 'きそく', mastery: mean(levelsOf(save.brain, brainKeys(['pattern']))), ...stat(['pattern']) },
    { label: 'スキャン・きおく', mastery: mean(levelsOf(save.brain, brainKeys(['compare', 'order', 'odd', 'memory']))),
      ...stat(['compare', 'order', 'odd', 'memory']) },
  ];
}

/** Five-axis radar in plain SVG: grid rings at 25/50/75/100%, the child's shape filled. */
function Radar({ areas }: { areas: Area[] }) {
  const cx = 150, cy = 122, r = 70;
  const point = (i: number, v: number) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / areas.length;
    return [cx + r * v * Math.cos(angle), cy + r * v * Math.sin(angle)] as const;
  };
  const ring = (v: number) => areas.map((_, i) => point(i, v).join(',')).join(' ');
  // A small floor so an area just started is still visible as a dot on its axis.
  const shape = areas.map((a, i) => point(i, Math.max(0.04, a.mastery)).join(',')).join(' ');
  return <svg className="balance-radar" viewBox="0 0 300 250" role="img"
    aria-label={'5分野のバランス：' + areas.map(a => `${a.label} ${Math.round(a.mastery * 100)}%`).join('、')}>
    {[0.25, 0.5, 0.75, 1].map(v => <polygon key={v} points={ring(v)} className="radar-ring"/>)}
    {areas.map((_, i) => <line key={i} x1={cx} y1={cy} x2={point(i, 1)[0]} y2={point(i, 1)[1]} className="radar-axis"/>)}
    <polygon points={shape} className="radar-shape"/>
    {areas.map((a, i) => <circle key={a.label} cx={point(i, Math.max(0.04, a.mastery))[0]} cy={point(i, Math.max(0.04, a.mastery))[1]} r="3.5" className="radar-dot"/>)}
    {areas.map((a, i) => {
      const [x, y] = point(i, 1.24);
      // Long names wrap at '・'; the percentage goes on the last line.
      const words = a.label.split('・').map((word, k, all) => k < all.length - 1 ? word + '・' : word);
      const top = y - (words.length * 13) / 2;
      return <text key={a.label} x={x} y={top} textAnchor={Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end'} dominantBaseline="middle"
        className="radar-label">{words.map((word, k) => <tspan key={k} x={x} dy={k ? 13 : 0}>{word}</tspan>)}
        <tspan x={x} dy="13" className="radar-value">{Math.round(a.mastery * 100)}%</tspan></text>;
    })}
  </svg>;
}

function Bar({ label, value, note }: { label: string; value: number | undefined; note: string }) {
  return <div className="balance-bar">
    <span>{label}</span>
    <meter min={0} max={1} value={value ?? 0} aria-label={label}/>
    <b>{value === undefined ? '—' : Math.round(value * 100) + '%'}</b>
    <small>{note}</small>
  </div>;
}

function Map({ label, items, levels }: { label: string; items: string[]; levels: LevelMap }) {
  return <section className="level-map">
    <h3>{label}</h3>
    <div>{items.map(char => {
      const level = levels[char] ?? 0;
      return <span key={char} data-level={level} aria-label={`${char}、定着 ${level} / 2`}>{char}<small>{level}</small></span>;
    })}</div>
  </section>;
}
const proficiencyThemes = {
  compose: { area: 'かず', title: 'かずの くみあわせ' },
  mora: { area: 'もじ', title: 'えきめい・しりとり' },
};

function ProficiencyCards({ progress }: { progress: Save['cognitiveProgress'] }) {
  const id = useId();
  return <section className="panel parent-proficiency" data-proficiency aria-labelledby={id}>
    <h2 id={id}>テーマ別の練習</h2>
    <div className="proficiency-grid">
      {cognitiveKinds.map(kind => {
        const { area, title } = proficiencyThemes[kind];
        const { level, seen, sample, successes, mastered, exposed } = progressFor(progress, kind);
        const status = mastered ? 'mastered' : exposed || seen > 0 ? 'practicing' : 'unseen';
        const text = { mastered: 'ひとりでできた！', practicing: 'れんしゅう中', unseen: '未体験' }[status];
        const titleId = `${id}-${kind}`;
        return <article className="proficiency-card" data-proficiency-kind={kind} data-proficiency-state={status}
          aria-labelledby={titleId} key={kind}>
          <div className="proficiency-tag">
            <span>{area}</span><b>Lv{level}</b>
          </div>
          <h3 id={titleId}>{title}</h3>
          <p className="proficiency-status">{text}</p>
          <dl className="proficiency-metrics">
            <div><dt>判定した挑戦</dt><dd>{seen > 0 ? `${seen}回` : 'なし'}</dd></div>
            <div><dt>直近の初回正解</dt><dd>{sample > 0 ? `${successes}問` : '判定なし'}</dd></div>
          </dl>
        </article>;
      })}
    </div>
    <p className="proficiency-note">
      直近の初回正解：今のレベルで判定した最新5問までのうち、ヒントなしで最初に正解した数。5問のうち4問で次のレベルに進みます。
      「えきめい・しりとり」は、音声が聞けないときの練習を集計しません。旧版の記録がある場合、累計に含まれます。
    </p>
  </section>;
}

type SaveUpdate = (fn: (previous: Save) => Save,journeyOnly?:boolean) => void | Save;
export type ParentPilotControls = {
  active: PilotId;
  onSelect: (id: PilotId) => void;
  onReset: (id: PilotId) => boolean;
  peek?: (id:PilotId) => Save;
  onUnlock?: () => void;
  onLock?: () => void;
  onClose?: () => void;
  onFocus?: (id:PilotId, kind:Question['kind'], level:Lv4) => boolean;
  onCancelFocus?: (id:PilotId) => boolean;
};

type IdentityProps = {
  kind:'kana'|'parent'; value:string; label:string; note:string; commit:(raw:string)=>string;
};
function IdentityInput({kind,value,label,note,commit}:IdentityProps) {
  const [draft,setDraft]=useState(value);
  const noteId=useId();
  return <div className="parent-pilot-field">
    <label>{label}<input autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
      maxLength={24} value={draft} aria-describedby={noteId}
      data-parent-kana-name={kind==='kana' || undefined} data-parent-pilot-label={kind==='parent' || undefined}
      onChange={event=>setDraft(event.currentTarget.value)}
      onBlur={event=>{if (event.currentTarget.value!==value) setDraft(commit(event.currentTarget.value));}}
      onKeyDown={event=>{if (event.key==='Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur();}}/></label>
    <p id={noteId}>{note}</p>
  </div>;
}

/** A scoped disclosure, not a browser alert. The ID is captured and the whole
 * confirmation unmounts on pilot change, so a review cannot transfer slots. */
function PilotReset({id,alias,label,onReset}:{id:PilotId;alias:string;label?:string;onReset:ParentPilotControls['onReset']}) {
  const [phase,setPhase]=useState<'closed'|'review'|'armed'>('closed');
  const [notice,setNotice]=useState('');
  const [failed,setFailed]=useState(false);
  const card=useId(), title=useId();
  const opener=useRef<HTMLButtonElement>(null), heading=useRef<HTMLHeadingElement>(null);
  const restore=useRef(false), accepted=useRef(false);
  const reviewing=phase!=='closed';
  useLayoutEffect(()=>{
    if (reviewing) heading.current?.focus();
    else if (restore.current) {
      restore.current=false;
      opener.current?.focus();
    }
  },[reviewing]);

  function close() {
    restore.current=true;
    setPhase('closed');
  }

  function reset() {
    if (phase!=='armed' || accepted.current) return;
    accepted.current=true;
    let saved=false;
    try { saved=onReset(id); } catch { /* Present a local storage failure. */ }
    if (!saved) {
      setFailed(true);
      setPhase('review');
      return;
    }
    close();
    setNotice(alias+' の記録と設定を初期化しました。');
  }

  return <div className="parent-pilot-reset">
    <button type="button" className="tap parent-reset-open" data-parent-reset-open=""
      aria-expanded={reviewing} aria-controls={reviewing ? card : undefined} disabled={reviewing}
      ref={opener} onClick={()=>{
        accepted.current=false;
        setNotice('');
        setFailed(false);
        setPhase('review');
      }}>このパイロットを初期化…</button>
    {reviewing && <div role="group" aria-labelledby={title} id={card} className="parent-reset-review" data-parent-reset-for={id}
      onKeyDown={event=>{
        if (event.key==='Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}>
      <h3 id={title} tabIndex={-1} ref={heading}>「{alias}」を初期化しますか？</h3>
      {label && <p>保護者用の表示名：{label}</p>}
      <p>このパイロットの学習・飛行の記録、パーツ、おなまえ、遊び設定を消します。
        もう一人のパイロットには影響しません。消した記録は元に戻せません。家族連携中なら、次の同期でクラウドの表示も初期化されます。</p>
      <label className="parent-reset-check"><input type="checkbox" checked={phase==='armed'}
        onChange={event=>{
          if (event.currentTarget.checked) {
            accepted.current=false;
            setFailed(false);
            setPhase('armed');
          } else setPhase('review');
        }}/>
        「{alias}」だけの記録を消すことを確認しました</label>
      {failed && <p role="alert">初期化できませんでした。ブラウザの保存設定を確認してください。</p>}
      <div className="parent-reset-actions">
        <button type="button" className="tap" data-parent-reset-cancel="" onClick={close}>キャンセル</button>
        <button type="button" className="tap parent-reset-confirm" data-parent-reset-confirm=""
          disabled={phase!=='armed'} onClick={reset}>この記録を消す</button>
      </div>
    </div>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}

function PilotSettings({pilot,save,update,switcher}:{pilot:ParentPilotControls;save:Save;update:SaveUpdate;switcher:boolean}) {
  const title=useId();
  const { active, onSelect }=pilot;
  const { alias }=pilotInfo[active];
  const label=save.parentPilotLabel;
  return <section className="panel settings parent-pilots" data-parent-pilot-panel="" aria-labelledby={title}>
    <h2 id={title}>パイロットの管理</h2>
    {switcher && <PilotSwitch active={active} onSelect={onSelect} placement="parent"/>}
    <p className="parent-pilot-current">表示中：<strong>{alias}</strong>{label && <>（{label}）</>}</p>
    <p>以下の記録と設定は、選択したパイロット専用です。</p>
    <IdentityInput key={active+':'+(label ?? '')} kind="parent" value={label ?? ''} label="保護者用の表示名（任意）"
      note="このブラウザの保護者画面だけに表示します。空欄でも使えます。出題や読み上げには使いません。"
      commit={raw=>{
        const normalized=sanitizePilotLabel(raw) || undefined;
        const next=update(previous=>({...previous,parentPilotLabel:normalized}));
        return next ? next.parentPilotLabel ?? '' : normalized ?? '';
      }}/>
    <p>データはこのブラウザだけに保存されます。ブラウザのデータを消すと学習記録も消えます。</p>
    <PilotReset key={active} id={active} alias={alias} label={label} onReset={pilot.onReset}/>
  </section>;
}

const presetCopy: Record<ProgressPreset, {title:string; detail:string}> = {
  first:{title:'🌱 はじめて',detail:'やさしい問題から'},
  auto:{title:'🚃 じどう',detail:'できた記録に合わせる'},
  challenge:{title:'🔥 チャレンジ',detail:'むずかしめの問題へ'},
};

const progressNames: Record<ProgressTheme, {label:string; icon:string}> = {
  numbers:{label:'かず（かぞえる・くらべる）',icon:'🔢'},
  compose:{label:'かずの くみあわせ',icon:'🚃'},
  share:{label:'わけっこ しゃこ',icon:'🚃'},
  gridMap:{label:'しれい マップえき',icon:'🗺️'},
  story:{label:'おはなし はいたつえき',icon:'📢'},
  balance:{label:'シーソー けいりょうじょ',icon:'⚖️'},
  fold:{label:'かさね・かがみ・おりがみ',icon:'🪞'},
  letters:{label:'もじ（よむ・なぞる）',icon:'✏️'},
  mora:{label:'えきめい・しりとり',icon:'🔊'},
  maze:{label:'めいろ',icon:'🌀'},
  dots:{label:'てんつなぎ',icon:'⭐'},
  tangram:{label:'タングラム',icon:'🧩'},
  bridge:{label:'はしを なおそう',icon:'🌉'},
  camera:{label:'えきの カメラ',icon:'📸'},
  turntable:{label:spatialStations.turntable,icon:'🔄'},
  cargo:{label:spatialStations.cargo,icon:'🧱'},
  shape:{label:'かたち',icon:'🔷'},
  pattern:{label:'パターン',icon:'🔁'},
  scan:{label:'スキャン（くらべる・なかま）',icon:'📡'},
  memory:{label:'メモリー（きおく）',icon:'💡'},
};

/** Show actual completed work, never an assigned difficulty or unfinished puzzle. */
function SpatialScoreCards({scores}:{scores:Save['spatialScores']}) {
  const id=useId();
  const cards=(['turntable','cargo'] as const).flatMap(kind=>{
    const score=scores?.[kind];
    return score && score.seen>0 ? [{kind,score}] : [];
  });
  if(!cards.length) return null;
  return <section className="panel parent-proficiency" data-spatial-scores="" aria-labelledby={id}>
    <h2 id={id}>転車台と荷物ブロックの記録</h2>
    <div className="proficiency-grid">
      {cards.map(({kind,score})=>{
        const {label,icon}=progressNames[kind], titleId=id+'-'+kind;
        return <article className="proficiency-card" data-spatial-score={kind} aria-labelledby={titleId} key={kind}>
          <div className="proficiency-tag"><span>空間の練習</span><b>自動 Lv{score.level}</b></div>
          <h3 id={titleId}><span aria-hidden="true">{icon} </span>{label}</h3>
          <dl className="proficiency-metrics">
            <div><dt>完了した問題</dt><dd>{score.seen}問</dd></div>
            <div><dt>初回正解（累計）</dt><dd>{score.first}問</dd></div>
          </dl>
        </article>;
      })}
    </div>
    <p className="proficiency-note">「自動」のレベルは実際の解答から決まり、保護者が指定する出題レベルとは別です。途中の問題は計上しません。</p>
  </section>;
}

type ProgressChange = (settings:Save['progressSettings']) => Save['progressSettings'];
const progressLevels = [1,2,3,4] as const;

const shareTopics = {
  1:{ label:'対応', describe:'ひとつずつ配る', tip:'お皿を3枚並べ、スプーンを1本ずつ置いてもらいます。置き忘れがないか一緒に見てみましょう。' },
  2:{ label:'過不足', describe:'足りるか、あまるか', tip:'お皿3枚とスプーン2本を並べ、1本ずつ置いたあと「あと何本いる？」と聞いてみましょう。' },
  3:{ label:'保存', describe:'並べ方と数', tip:'同じ本数のスプーンを2列に並べ、片方だけ間を広げます。「数は変わったかな？」と聞いてみましょう。' },
  4:{ label:'等分', describe:'同じ数ずつ分ける', tip:'スプーン6本を2枚のお皿に同じ数ずつ分け、「同じ数になった」とどう確かめるか見せてもらいましょう。' },
} as const;
const gridMapTopics = {
  1:{ label:'順番と隣', describe:'目印から数える', tip:'下の段を隠し、左端の駅に星を置きます。「星の隣はどこ？」「左から3番目は？」と聞いてみましょう。' },
  2:{ label:'段と列', describe:'交わる駅を探す', tip:'「上から2段目、左から3列目に電車を置いてね」。上と左から指でたどって確かめましょう。' },
  3:{ label:'2手の移動', describe:'着く駅を予想する', tip:'左下から「上、右」と進むとどこに着くか、先に指さしてもらいます。電車を1マスずつ動かしてみましょう。' },
  4:{ label:'3手の移動', describe:'行き先や指令を選ぶ', tip:'左下から右上へ行くには「→ ↑ →」と「↑ → ↓」のどちら？ 選んだ順に電車を動かしてみましょう。' },
} as const;
const observationThemes = {
  share:{ title:'数と分け方（わけっこ しゃこ）', tag:'わけっこ', topics:shareTopics,
    review:'お皿を3枚にして、スプーン6本を同じ数ずつ。分け方を見せてもらいましょう。' },
  gridMap:{ title:'位置と移動（しれいマップえき）', tag:'位置と移動', topics:gridMapTopics,
    review:'今度はお子さんが指令を出す番です。大人が電車を動かし、思った駅に着いたか聞いてみましょう。' },
} as const;
const observationText = {
  unobserved:'未観察', supported:'手がかりでできた', independent:'ひとりでできた',
} as const;

/** This reports observed play, not a grade or a measure of the child's ability. */
function LearningObservations({theme,progress}:{
  theme:keyof typeof observationThemes; progress:Save['shareProgress'|'gridMapProgress'];
}) {
  const id=useId();
  const map=theme==='gridMap';
  const {title,tag,topics,review}=observationThemes[theme];
  const observations=progressLevels.map(level=>{
    const record=progress?.[level];
    const status:keyof typeof observationText=record && record.completed>0 && record.independent>0 ? 'independent'
      : record && record.completed>0 && record.supported>0 ? 'supported' : 'unobserved';
    return {level,status,...topics[level]};
  });
  const next=observations.find(o=>o.status==='supported') ?? observations.find(o=>o.status==='unobserved');
  const tipLevel=next?.level ?? 'review';
  return <section className="panel parent-proficiency learning-observations" aria-labelledby={id}
    data-share-observations={map ? undefined : ''} data-grid-map-observations={map ? '' : undefined}>
    <h2 id={id}><span>学びの観察カード</span>{title}</h2>
    <p>最後まで遊んだ問題の記録です。途中の問題や家庭での遊びはここに入りません。</p>
    <div className="proficiency-grid">
      {observations.map(({level,status,label,describe})=>{
        const topicId=id+'-'+level;
        return <article key={level} className="proficiency-card" aria-labelledby={topicId}
          data-share-observation-level={map ? undefined : level} data-share-observation-status={map ? undefined : status}
          data-grid-map-observation-level={map ? level : undefined} data-grid-map-observation-status={map ? status : undefined}>
          <div className="proficiency-tag"><span>{tag}</span><b>Lv{level}</b></div>
          <h3 id={topicId}>{label}：{describe}</h3>
          <p className="proficiency-status">{observationText[status]}</p>
        </article>;
      })}
    </div>
    <p className="proficiency-note">ヒントなしで最初に正解したことがあれば「ひとりでできた」、ヒントややり直しで正解した記録だけなら「手がかりでできた」、まだ記録がなければ「未観察」です。</p>
    <div className="learning-home-tip" data-share-home-tip={map ? undefined : tipLevel} data-grid-map-home-tip={map ? tipLevel : undefined}>
      <h3>{map ? 'おうちで運転手ごっこ' : 'おうちでの一言'}</h3>
      <p>{map && '床や紙に2×3マス（横に3駅）を作り、積み木を電車に見立てます。'}{next?.tip ?? review}</p>
    </div>
  </section>;
}

const storyTopics = {
  1:{ label:'ひとつの指示', describe:'荷物をひとつ選ぶ', tip:'タオルと絵本を並べ、「タオルを持ってきて」と頼んでみましょう。' },
  2:{ label:'ふたつの条件', describe:'荷物と届け先を覚える', tip:'椅子と机を駅に見立てます。「絵本を椅子の駅に届けて」と頼んでみましょう。' },
  3:{ label:'順序', describe:'聞いた順に荷物を積む', tip:'空き箱を貨車に見立て、「最初に絵本、次にタオル」と伝えます。話し終わってから、順に積んでもらいましょう。' },
  4:{ label:'お話の記憶', describe:'登場した人や行き先を思い出す', tip:'「うさぎが絵本を持って電車に乗りました。海の駅で降りました」。話し終わってから「何を持っていた？」と聞いてみましょう。' },
} as const;

/** Completed deliveries only. Keep all three counts visible even for mixed records. */
function StoryObservations({progress}:{progress:Save['storyProgress']}) {
  const id=useId();
  const rows=progressLevels.map(level=>{
    const record=progress?.[level];
    const {independent=0,supported=0,visual=0}=record?.completed ? record : {};
    const status=independent ? 'independent' : supported ? 'supported' : visual ? 'visual' : 'unobserved';
    return {level,status,independent,supported,visual,...storyTopics[level]};
  });
  const next=rows.find(row=>row.status==='supported'||row.status==='visual') ?? rows.find(row=>row.status==='unobserved');
  return <section className="panel parent-proficiency learning-observations" aria-labelledby={id} data-story-observations="">
    <h2 id={id}><span>学びの観察カード</span>聞き取り・おはなし</h2>
    <p>「おはなし はいたつえき」で最後まで答えた問題を、遊び方ごとに記録しています。</p>
    <div className="proficiency-grid">
      {rows.map(({level,label,describe,status,independent,supported,visual})=>{
        const topicId=id+'-'+level;
        return <article key={level} className="proficiency-card" aria-labelledby={topicId}
          data-story-observation-level={level} data-story-observation-status={status}>
          <div className="proficiency-tag"><span>{label}</span><b>Lv{level}</b></div>
          <h3 id={topicId}>{describe}</h3>
          {status==='unobserved' && <p className="proficiency-status">未観察</p>}
          <dl className="proficiency-metrics">
            <div><dt>初回に自力で正解</dt><dd data-story-count="independent">{independent}問</dd></div>
            <div><dt>聞き直し・やり直し</dt><dd data-story-count="supported">{supported}問</dd></div>
            <div><dt>絵を見て練習</dt><dd data-story-count="visual">{visual}問</dd></div>
          </dl>
        </article>;
      })}
    </div>
    <p className="proficiency-note">聞き直しは何度でもできます。音声を一度だけ聞き、最初の回答で正解したときだけ「初回に自力で正解」に入ります。消音時などに絵を見て練習した問題は、聞き取りの記録に含めません。</p>
    <div className="learning-home-tip" data-story-home-tip={next?.level ?? 'review'}>
      <h3>おうちで配達ごっこ</h3>
      <p>{next?.tip ?? '今度はお子さんが駅長さん。荷物と届け先を決めてもらい、大人が配達してみましょう。'}</p>
    </div>
  </section>;
}

const reasoningThemes = {
  balance:{
    title:'つり合いと重さの推理',
    activity:'おうちで量りくらべ',
    setup:'てんびんがあれば、左右の皿が空のときに水平になるのを確かめてから始めます。',
    topics:{
      1:{ mode:'tilt', label:'傾き', describe:'重い方の荷物を選ぶ',
        tip:'大きなスポンジと小さな積み木を両手に持ち、「どちらの皿が下がるかな？」と聞いてみましょう。左右を入れ替えてもう一度。' },
      2:{ mode:'unit', label:'つり合い', describe:'水平にするおもりの数を選ぶ',
        tip:'同じ重さの積み木を左の皿に3個。「右には何個のせる？」と聞き、1個ずつのせて確かめます。' },
      3:{ mode:'transitive', label:'重さの推理', describe:'2台を見ていちばん重い荷物を選ぶ',
        tip:'同じ袋を赤・青・黄の印で区別し、同じ積み木を順に3個、2個、1個入れます。赤と青、青と黄を比べたら「赤と黄はどっちが重い？」。予想してから確かめます。' },
      4:{ mode:'equal', label:'同じ重さ', describe:'荷物を入れ替えたときの傾きを予想する',
        tip:'同じ重さの袋を2つ用意します。片方と絵本を比べてから「もう一つの袋に替えたらどうなる？」。入れ替えて確かめてみましょう。' },
    },
    review:'今度はお子さんが出題役です。3つの荷物から2つずつ選び、どの組み合わせを比べればいちばん重いものが分かるか、考えてもらいましょう。',
  },
  fold:{
    title:'重ね・鏡・折りの予想',
    activity:'おうちで切符づくり',
    setup:'穴あけは大人が行い、紙くずはすぐに片付けます。',
    topics:{
      1:{ mode:'overlap', label:'重ね・鏡', describe:'1＋1・2＋1の重ね合わせと、鏡に映る印1つ',
        tip:'同じ大きさの透ける紙に、1枚は左上、もう1枚は右下に丸を描きます。「重ねると丸はどこ？」。角をそろえて見てみましょう。' },
      2:{ mode:'mirror', label:'重ね・鏡', describe:'2＋2の重ね合わせと、鏡に映る印2〜3つ',
        tip:'方眼紙の真ん中に縦線を引き、左側に丸を2つ描きます。反対側の位置を指さしたら、線に沿って折り、光に透かして確かめます。' },
      3:{ mode:'unfold', label:'鏡・折り', describe:'鏡に映る印4〜5つと、切符の穴1つ',
        tip:'紙の切符を半分に折り、折り目から離れて穴を1つ開けます。「もう一つの穴はどこかな？」。指さしてから開いてみましょう。' },
      4:{ mode:'unfold', label:'折り・2穴', describe:'ずらした2つの穴の広がりを予想する',
        tip:'半分に折った紙の切符に、折り目までの距離と高さを変えて穴を2つ開けます。開くとどこに穴が並ぶか描いてから、切符を広げて比べましょう。' },
    },
    review:'広げた切符を見せ、「どこで折ると穴と穴がぴったり重なるかな？」と聞き、折って確かめます。',
  },
} as const satisfies Record<Tier2Kind,{
  title:string; activity:string; setup:string; review:string;
  topics:Record<typeof progressLevels[number],{mode:Tier2Mode;label:string;describe:string;tip:string}>;
}>;

/** Keep the observations for each level together, including earlier activity in that level. */
function ReasoningObservations({theme,progress}:{theme:Tier2Kind;progress?:Tier2Observations}) {
  const id=useId();
  const {title,topics,activity,setup,review}=reasoningThemes[theme];
  const rows=progressLevels.map(level=>{
    const topic=topics[level];
    const record=progress?.[level];
    const counts=!record?.completed?undefined:theme==='balance'?record.byMode?.[topic.mode]:
      ['overlap','mirror','unfold'].reduce((sum,mode)=>{
        const group=record.byMode?.[mode as Tier2Mode];
        return {independent:sum.independent+(group?.independent??0),supported:sum.supported+(group?.supported??0)};
      },{independent:0,supported:0});
    const {independent=0,supported=0}=counts ?? {};
    const status:keyof typeof observationText=independent ? 'independent' : supported ? 'supported' : 'unobserved';
    return {level,...topic,status,independent,supported};
  });
  const next=rows.find(row=>row.status==='supported') ?? rows.find(row=>row.status==='unobserved');
  return <section className="panel parent-proficiency learning-observations reasoning-observations"
    aria-labelledby={id} {...{[`data-${theme}-observations`]:''}}>
    <h2 id={id}><span>学びの観察カード</span>{title}</h2>
    <p>「{progressNames[theme].label}」で最後まで答えた問題の記録です。出題レベルを変えても記録は変わりません。</p>
    <div className="proficiency-grid">
      {rows.map(({level,mode,label,describe,status,independent,supported})=>{
        const topicId=id+'-'+level;
        return <article key={level} className="proficiency-card" aria-labelledby={topicId}
          {...{[`data-${theme}-observation-level`]:level,[`data-${theme}-observation-status`]:status,
            [`data-${theme}-observation-mode`]:mode}}>
          <div className="proficiency-tag"><span>{label}</span><b>Lv{level}</b></div>
          <h3 id={topicId}>{describe}</h3>
          {status==='unobserved' ? <p className="proficiency-status">未観察</p> :
            <dl className="proficiency-metrics">
              <div><dt>初回に自力で正解</dt><dd {...{[`data-${theme}-count`]:'independent'}}>{independent}問</dd></div>
              <div><dt>手がかり・やり直し</dt><dd {...{[`data-${theme}-count`]:'supported'}}>{supported}問</dd></div>
            </dl>}
        </article>;
      })}
    </div>
    <div className="learning-home-tip" {...{[`data-${theme}-home-tip`]:next?.level ?? 'review'}}>
      <h3>{activity}：{next?.label ?? '応用'}</h3>
      <p>{next?.tip ?? review}</p>
      <details>
        <summary>ほかの遊び方</summary>
        {rows.filter(row=>row!==next).map(row=><p key={row.level}><b>{row.label}：</b>{row.tip}</p>)}
      </details>
      <p className="proficiency-note">{setup}</p>
    </div>
  </section>;
}

const presetKeys = ['first','auto','challenge'] as const;
const routeLabel = (distance:number) => {
  const {line,stop,name}=station(distance);
  return `${routeLines[line].name} ${stop}駅目「${name}」`;
};

/** All writes pass through the current viewed-pilot updater. Browse state is
 * local to this keyed view; only choosing an actual stop changes the save. */
function ProgressPanel({save,update,alias,target}:{save:Save;update:SaveUpdate;alias?:string;target?:SettingsTarget}) {
  const id=useId();
  const settings=save.progressSettings;
  const preset=settings?.preset ?? 'auto';
  const earned=Number.isSafeInteger(save.distance) && save.distance>=0 ? save.distance : 0;
  const route=routeLimit(earned,settings);
  // The parent chooses one of the forty station positions, even when the
  // earned (automatic) journey is already on a later lap.
  const index=route%40;
  const [browsed,setBrowsed]=useState<{from:number;line:number}>();
  const line=browsed?.from===route ? browsed.line : Math.floor(index/10);
  const offset=line*10;
  const selected=settings?.route;
  const edit=(change:ProgressChange)=>update(previous=>({
    ...previous,progressSettings:change(previous.progressSettings),
  }));
  const chooseRoute=(distance:number|undefined)=>{
    setBrowsed(undefined);
    edit(value=>setProgressRoute(value,distance));
  };

  return <section className="panel settings parent-progress" data-parent-progress="" aria-labelledby={id+'-title'}>
    <div className="parent-progress-heading">
      <h2 id={id+'-title'}>練習のレベルと出発駅</h2>
      {alias && <span className="parent-progress-owner">対象：{alias}</span>}
    </div>
    <fieldset className="parent-progress-fieldset" aria-describedby={id+'-preset-note'}>
      <legend>全体のプリセット</legend>
      <p id={id+'-preset-note'}>選び直すとテーマ別の指定が解除されます。学習の記録や出発駅は変わりません。</p>
      <div className="parent-progress-presets">
        {presetKeys.map(key=>
          <button type="button" key={key} className="tap parent-progress-choice" data-progress-preset={key}
            aria-pressed={preset===key} onClick={()=>edit(value=>setProgressPreset(value,key))}>
            <b>{presetCopy[key].title}</b><span>{presetCopy[key].detail}</span>
          </button>)}
      </div>
    </fieldset>
    <fieldset className="parent-progress-fieldset" aria-describedby={id+'-route-note'}>
      <legend>学習の出発駅・40駅</legend>
      <p id={id+'-route-note'}>指定した駅が次の出発駅になり、そこまでの駅で遊べます。手前に戻しても、クリア済みの記録やごほうびは消えません。</p>
      <dl className="parent-progress-status">
        <div><dt>プレイの実績</dt><dd data-progress-earned={earned}>{routeLabel(earned)}{earned>=40 ? `（${station(earned).lap}周目）` : ''}</dd></div>
        <div aria-live="polite"><dt>次の出発駅</dt><dd data-progress-route={selected ?? 'auto'}>
          {routeLabel(route)}<small>{selected===undefined ? '実績に合わせる' : '保護者の指定'}</small></dd></div>
      </dl>
      <div className="parent-progress-route-selects">
        <label>路線
          <select value={line} data-progress-route-line=""
            onChange={event=>setBrowsed({from:route,line:Number(event.currentTarget.value)})}>
            {routeLines.map((item,i)=><option key={item.name} value={i}>{item.icon} {item.name}</option>)}
          </select>
        </label>
        <label>出発駅（路線内の1〜10駅）
          <select value={selected!==undefined && Math.floor(selected/10)===line ? selected : ''} data-progress-route-stop=""
            onChange={event=>{
              const value=event.currentTarget.value;
              if(value!=='') chooseRoute(Number(value));
            }}>
            <option value="" disabled>駅を選ぶ</option>
            {Array.from({length:10},(_,i)=>{
              const distance=offset+i, stop=station(distance);
              return <option key={distance} value={distance}>{stop.stop} {stop.name}{stop.boss ? '（ボス）' : ''}</option>;
            })}
          </select>
        </label>
      </div>
      <div className="parent-progress-route-actions">
        <button type="button" className="tap" data-progress-route-action="first" disabled={index===0}
          onClick={()=>chooseRoute(0)}>最初の駅</button>
        <button type="button" className="tap" data-progress-route-action="prev" disabled={index===0}
          onClick={()=>chooseRoute(index-1)}>前の駅</button>
        <button type="button" className="tap" data-progress-route-action="next" disabled={index===39}
          onClick={()=>chooseRoute(index+1)}>次の駅</button>
        <button type="button" className="tap" data-progress-route-action="last" disabled={index===39}
          onClick={()=>chooseRoute(39)}>最後の駅</button>
      </div>
      <button type="button" className="tap parent-progress-return" data-progress-route-action="auto" disabled={selected===undefined}
        onClick={()=>chooseRoute(undefined)}>実績に合わせる</button>
    </fieldset>
    <details className="parent-progress-themes" data-progress-themes="" open={target?.theme ? true : undefined}>
      <summary>テーマ別のレベル（{PROGRESS_THEMES.length}種類）</summary>
      <p id={id+'-theme-note'}>テーマの「じどう」は、全体のプリセットにかかわらず、できた記録に合わせます。</p>
      {target?.theme && <div className="pd-setting-tip">
        <p>{alias}の「{progressNames[target.theme].label}」の設定です。対象：{target.scope}。変更は次の出題から続きます。</p>
        <button type="button" className="tap" data-parent-restore-auto=""
          disabled={progressThemeChoice(settings,target.theme)==='auto'}
          onClick={()=>edit(previous=>setProgressTheme(previous,target.theme,'auto'))}>このテーマを自動に戻す</button>
      </div>}
      <div className="parent-progress-theme-grid" role="group" aria-label="テーマ別のレベル" aria-describedby={id+'-theme-note'}>
        {PROGRESS_THEMES.map(theme=>{
          const {label,icon}=progressNames[theme];
          return <label key={theme} data-parent-target={target?.theme===theme || undefined}><span><span aria-hidden="true">{icon} </span>{label}</span>
            <select value={progressThemeChoice(settings,theme)} data-progress-theme={theme}
              onChange={event=>{
                const choice=event.currentTarget.value;
                const value=progressLevels.find(level=>String(level)===choice);
                edit(previous=>setProgressTheme(previous,theme,value));
              }}>
              <option value="auto">じどう</option>
              {progressLevels.map(level=><option key={level} value={level}>Lv{level}</option>)}
            </select>
          </label>;
        })}
      </div>
    </details>
  </section>;
}

type ParentProps = {save:Save; update:SaveUpdate; pilot?:ParentPilotControls; reduced?:boolean; classicBattle?:boolean; onBattleControl?:(classic:boolean)=>void; turnReminder?:boolean; onTurnReminder?:(enabled:boolean)=>void};

function BattleControl({classicBattle,onBattleControl}:Pick<ParentProps,'classicBattle'|'onBattleControl'>) {
  return onBattleControl && <label className="toggle-row">バトル操作
    <select value={classicBattle ? 'classic' : 'direct'} onChange={event => onBattleControl(event.target.value === 'classic')}>
      <option value="direct">ダイレクト格闘</option>
      <option value="classic">クラシック</option>
    </select>
  </label>;
}

function ParentSettings({save,update,pilot,reduced=save.reducedFx,switcher,target,classicBattle,onBattleControl}:
  ParentProps & {switcher:boolean; target?:SettingsTarget}) {
  const today=withToday(save), areas=balance(save);
  const paid=progression(save), stats=battleStats(save);
  const dedicated=paid.weaponCores['weapon:'+save.robot.weapon]??0;
  const reward=save.sugorokuReward;
  const numeralDots = foundationMode(save.foundationV1,save.foundationV1?.owner ?? pilot?.active,'numbers') !== 'off';
  return <>
    <div className="panel settings">
      <h2>音と遊ぶ時間</h2>
      <button type="button" className="utility audio" aria-pressed={save.sound} aria-label="おと" data-parent-sound=""
        onClick={()=>update(previous=>({...previous,sound:!previous.sound}))}>すべての音　{save.sound?'ON':'OFF'}</button>
      {([['bgmOn','BGM'], ['seOn','こうかおん'], ['voice','こえ（よみあげ）']] as const).map(([key,label]) =>
        <label className="toggle-row" key={key}>{label} {save[key] ? 'ON' : 'OFF'}
          <input type="checkbox" checked={save[key]} onChange={event =>
            update(previous => ({ ...previous, [key]: event.target.checked }))}/>
        </label>)}
      <label>BGM音量 <input type="range" min="0" max="1" step=".05" value={save.bgm} onChange={event =>
        update(previous => ({ ...previous, bgm: Number(event.target.value) }))}/></label>
      <label>効果音の音量 <input type="range" min="0" max="1" step=".05" value={save.se} onChange={event =>
        update(previous => ({ ...previous, se: Number(event.target.value) }))}/></label>
      <BattleControl {...{classicBattle,onBattleControl}}/>
      <label className="toggle-row">エフェクトひかえめ<input type="checkbox" checked={save.reducedFx} onChange={event =>
        update(previous => ({ ...previous, reducedFx: event.target.checked }))}/></label>
      <label>1日のミッション上限<select value={save.limit} onChange={event =>
        update(previous => ({ ...previous, limit: Number(event.target.value) as Save['limit'] }))}>
        <option value="0">せいげんなし（なんどでも）</option><option value="3">3かい</option>
        <option value="5">5かい</option><option value="10">10かい</option></select></label>
      <label className="toggle-row">目の休憩（10秒）<input type="checkbox" disabled={save.limit === 0}
        checked={save.limit !== 0 && save.eyeBreak} onChange={event =>
        update(previous => ({ ...previous, eyeBreak: event.target.checked }))}/></label>
      <p>目安は、かず・もじ・パトロール・おためし操縦の合計です。ごほうび操縦の追加消費はありません。</p>
      <div className="parent-giant-ticket">
        <p>カイザーマン 変身チケット：<strong>{giantTicketState(save).tickets}枚</strong>（チャージ {giantTicketState(save).gauge}/{giantTicketState(save).goal}）</p>
        <button type="button" className="utility" data-parent-grant-giant=""
          onClick={() => update(previous => grantGiantTicket(previous))}>🌟 カイザーマン チケット +1</button>
      </div>
    </div>
    {pilot && <ParentJourney key={'rail:'+pilot.active} save={save} owner={pilot.active} reduced={reduced} update={update}/>}
    <ProgressPanel key={pilot?.active ?? 'default'} {...{save,update,target}} alias={pilot && pilotInfo[pilot.active].alias}/>
    <div className="panel settings">
      <h2>おなまえヒーロー</h2>
      <IdentityInput key={(pilot?.active ?? 'default')+':'+save.name} kind="kana" value={save.name}
        label="おなまえ（ひらがな）" note="ひらがなの愛称を使えます。この文字が優先して出題され、頭文字を胸のエンブレムにできます。"
        commit={raw=>{
          const name=updateName(save,raw).name;
          const next=update(previous=>updateName(previous,raw));
          return next ? next.name : name;
        }}/>
      <label>伸ばしたいモード
        <select data-parent-focus="" value={save.focus} onChange={event => update(previous => ({ ...previous, focus: event.target.value as Profile['focus'] }))}>
          {Object.entries(focusOptions).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select>
      </label>
      <h3>得意な文字</h3>
      <p>最初は五十音の先頭20文字を選んであります。お子さまに合わせて選び直せます。</p>
      <div className="known-grid">{kana.map(char =>
        <button type="button" key={char} aria-pressed={save.known.includes(char)}
          onClick={() => update(previous => ({ ...previous, known: previous.known.includes(char)
            ? previous.known.filter(item => item !== char) : [...previous.known, char] }))}>{char}</button>)}</div>
    </div>
    {save.distance < 40 && <button className="utility" aria-pressed={!!save.rival}
      onClick={() => update(prev => ({ ...prev, rival: !prev.rival }))}>
      ⚡ ダークカイザー決戦を解放　{save.rival ? 'ON' : 'OFF'}
    </button>}
    <details className="pd-archive" data-parent-equipment="">
      <summary>装備・遊びの記録</summary>
      <div className="stack">
        <ParentBattleV92 key={'notes:'+pilot?.active} save={save} pilot={pilot?.active} names={progressNames}/>
    <section className="panel settings" data-parent-rewards="">
      <h2>すごろくのごほうび</h2>
      <div data-parent-ledger="">
        <p>完走 {paid.patrols}周 ／ 機体 Lv{stats.mechLv}（{paid.xp} XP） ／ 装備中の武器 Lv{stats.weaponLv}</p>
        <p>攻撃力 {stats.ap} ／ 通常時の盾受付 {(stats.shield/1000).toFixed(1)}秒 ／ 反射時チャージ ＋{stats.charge}</p>
        <p>完走後の自動ガチャ：{save.autoGachaV100?.count??0}回（このパイロットの新方式での獲得分）</p>
        {reward?.qualityTier!==undefined && <p>今回の完走分：4 XP、カプセルは{['銀以上','金以上','虹'][reward.qualityTier]}、
          初期チャージ ＋{reward.qualityTier}{reward.qualityTier===2?'、最初の弱点攻撃 ＋1':''}</p>}
      </div>
      <p>完走で機体に4 XP。操縦を終えると勝敗にかかわらず、カプセルが必ず1個届きます。重複したパーツの星は最大4、武器は最大Lv4まで自動で育ちます。</p>
      <p>初回正解と、ヒントの後に別の問題を自力で解けた記録を使います。最大8枠のうち、確認できたのが4〜5枠なら金以上と初期チャージ＋1、6〜8枠なら虹と初期チャージ＋2、最初の弱点攻撃＋1。速さは評価しません。</p>
      <details data-parent-legacy-rewards="">
        <summary>旧版のごほうび記録（参照のみ）</summary>
        <p>整備コア {paid.cores}個 ／ 装備中の武器専用 {dedicated}個 ／ スタンプ {paid.stamps}個 ／ ガチャ券 {paid.vouchers}枚 ／ キラキラバッジ {paid.foils}個</p>
        <p>新しいガチャでは券やコアを発行・消費しません。以前の装備と強化レベルはそのまま使えます。</p>
      </details>
    </section>
      </div>
    </details>
    <details className="pd-archive" data-parent-legacy="">
      <summary>旧版の定着・これまでの観察カード</summary>
      <div className="stack">
        <p>これまでの集計です。「学び」の日付つき記録とは数え方が違い、合算していません。</p>
    <div className="panel settings">
      <h2>学習の記録</h2>
      <p>今日 {today.stamps}回 ／ 累計 {save.plays}回</p>
      <p>おためし操縦は別に今日{today.tests}回、累計{save.totalTests}回。</p>
      {(today.cognitiveDaily ?? 0) > 0 && <p>新テーマの専用練習：今日 {today.cognitiveDaily}問。4問で今日の上限1回分になります。</p>}
      <h3>⚡ 旧版のフルチャージ記録</h3>
      <p>以前の版で保存した記録です。v9.0以降は答える速さで加点しません。</p>
      <div className="quick-grid">{digits.slice(1).map(n => {
        const { seen } = save.quick[n] ?? { seen: 0 };
        return <span key={n}><b>{n}</b> <small>{seen}回</small></span>;
      })}</div>
    </div>
    <div className="panel settings balance" data-balance>
      <h2>5分野のバランス</h2>
      <p>定着度（各分野の 0〜2 の平均を 0〜100% に換算）。外に広がるほど身についています。</p>
      <div className="balance-body">
        <Radar areas={areas}/>
        <div className="balance-bars">
          <h3>定着</h3>
          {areas.map(a => <Bar key={a.label} label={a.label} value={a.mastery} note=""/>)}
        </div>
      </div>
    </div>
    <ProficiencyCards progress={save.cognitiveProgress}/>
    <SpatialScoreCards scores={save.spatialScores}/>
    <LearningObservations theme="share" progress={save.shareProgress}/>
    <LearningObservations theme="gridMap" progress={save.gridMapProgress}/>
    <StoryObservations progress={save.storyProgress}/>
    <ReasoningObservations key={'balance:'+pilot?.active} theme="balance" progress={save.balanceProgress}/>
    <ReasoningObservations key={'fold:'+pilot?.active} theme="fold" progress={save.foldProgress}/>
    <div className="panel">
      <h2>定着マップ</h2><p>0 これから ／ 1 練習済み ／ 2 定着</p>
      <Map label="数字と数の感覚" items={Array.from({length:21}, (_,i)=>String(i))} levels={save.numbers}/>
      <Map label="もじ読み" items={[...kana, ...voiced]} levels={save.read}/>
      <Map label="もじ書き・数字書き" items={[...kana, ...digits]} levels={save.trace}/>
      <section className="brain-map">
        <h3>ひらめき（Lv1〜3、てんつなぎ・タングラムは Lv1〜4 ●解禁・定着）</h3>
        <div>{brainKinds.map(kind => <span key={kind} aria-label={`${kindNames[kind]}、` + brainLevels(kind).map(l => `Lv${l} ${save.brain[`${kind}:${l}`] ?? 0} / 2`).join('、')}>
          {kindNames[kind].replace(/（.*）/, '')}<small>{brainLevels(kind).map(l => ['○', '◐', '●'][save.brain[`${kind}:${l}`] ?? 0]).join('')}</small>
        </span>)}</div>
        <p className="puzzle-progress" data-puzzle-progress>
          ⭐ てんつなぎ 金バッジ（ガイドなし・ノーミス） {dotsGold(save.dotsProgress, numeralDots)} / {availableDotFigures(numeralDots).length} ・
          🧩 タングラム ノーヒント達成 {tangramPuzzles.filter(p => save.tangramProgress?.[p.id]?.stage === 3).length} / {tangramPuzzles.length}
          （ガイドなしの影でクリア {tangramPuzzles.filter(p => (save.tangramProgress?.[p.id]?.stage ?? 0) >= 2).length}）
        </p>
      </section>
    </div>
      </div>
    </details>
    {pilot && <PilotSettings {...{pilot,save,update,switcher}}/>}
  </>;
}

function ParentGate({unlock}:{unlock:()=>void}) {
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState(false);
  const [[left, right]] = useState(() => [3 + Math.floor(Math.random() * 5), 4 + Math.floor(Math.random() * 5)]);
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{heading.current?.focus();},[]);
  return <section className="stack parent parent-gate" data-screen="gate">
    <h1 ref={heading} tabIndex={-1}>おうちのひと</h1>
    <form className="panel gate" data-retry={hint||undefined} onSubmit={event => {
      event.preventDefault();
      if (Number(answer.normalize('NFKC')) === left * right) unlock();
      else {setAnswer('');setHint(true);}
    }}>
      <label htmlFor="gate-answer">{left} × {right} ＝ ？</label>
      <input id="gate-answer" placeholder="？" value={answer} readOnly aria-label="九九の答え" inputMode="none" autoComplete="off"/>
      <div className="gate-keys" role="group" aria-label="数字キー">
        {[1,2,3,4,5,6,7,8,9,'C',0].map(key => <button key={key} type="button" className="tap"
          aria-label={key==='C'?'C ぜんぶ消す':undefined}
          onClick={() => {
            setAnswer(value => key==='C'?'':value.length<2?value+key:value);
            setHint(false);
          }}>{key}</button>)}
        <button type="button" className="tap" aria-label="1文字消す"
          onClick={() => { setAnswer(value => value.slice(0,-1)); setHint(false); }}>⌫</button>
      </div>
      <button type="submit" className="tap gold">ひらく</button>
      {hint && <p role="status">もう一度お試しください。</p>}
    </form>
  </section>;
}

const lockAfterMs=120_000;

export function Parent(props:ParentProps) {
  const [open,setOpen]=useState(false);
  // Keep the elapsed background time even when App refreshes at midnight.
  const controls=useRef(props.pilot);
  useLayoutEffect(()=>{controls.current=props.pilot;});
  useEffect(()=>{
    function close(event:KeyboardEvent) {
      if (event.key!=='Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (controls.current?.onClose) controls.current.onClose();
      else setOpen(false);
    }
    document.addEventListener('keydown',close);
    return ()=>document.removeEventListener('keydown',close);
  },[]);
  useEffect(()=>{
    if (!open) return;
    let since:number|undefined, timer:number|undefined;
    function lock() {
      if (since===undefined) return;
      since=undefined;
      setOpen(false);
      controls.current?.onLock?.();
    }
    function away() {
      if (since!==undefined) return;
      since=Date.now();
      timer=window.setTimeout(lock,lockAfterMs);
    }
    function resume() {
      window.clearTimeout(timer);
      if (since!==undefined && Date.now()-since>=lockAfterMs) lock();
      since=undefined;
    }
    const change=()=>document.visibilityState==='hidden' ? away() : resume();
    document.addEventListener('visibilitychange',change);
    window.addEventListener('pagehide',away);
    window.addEventListener('pageshow',resume);
    return ()=>{
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange',change);
      window.removeEventListener('pagehide',away);
      window.removeEventListener('pageshow',resume);
    };
  },[open]);

  if (!open) return <ParentGate unlock={()=>{props.pilot?.onUnlock?.();setOpen(true);}}/>;
  const {pilot,save}=props;
  // Display can be rolled back independently from recording. Older callers
  // without the isolated read API still get their original single-slot view.
  if (!pilot?.peek || import.meta.env.VITE_PARENT_DASHBOARD==='off') {
    return <section className="stack parent" data-screen="settings" data-parent-pilot={pilot?.active}>
      <h1>おうちのひと</h1>
      {pilot&&<FoundationCard owner={pilot.active} save={save} update={props.update}/>}
      <ParentSettings {...props} switcher/>
    </section>;
  }
  return <ParentDashboard save={save} pilot={pilot} peek={pilot.peek}
    foundation={<FoundationCard owner={pilot.active} save={save} update={props.update}/>}
    commonSettings={<>
      <BattleControl classicBattle={props.classicBattle} onBattleControl={props.onBattleControl}/>
      {props.onTurnReminder&&<label className="toggle-row">15分の交代のお知らせ<input type="checkbox"
        checked={props.turnReminder} onChange={event=>props.onTurnReminder?.(event.target.checked)}/></label>}
    </>}
    settings={target=><ParentSettings {...props} switcher={false} target={target}/>}/>;
}
