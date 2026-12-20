import { useId } from 'react';
import { pilotInfo, type PilotId } from '../game/pilotProfiles';
import { progressLevel, type ProgressTheme } from '../game/progressSettings';
import type { Save } from '../game/save';
import { skillTheme } from '../game/studyV90';
import type { Question } from '../learning/curriculum';
import { wantedObservations, type Assist } from '../game/wanted';
import { learningOffer, readLearningEngine } from '../learning/learningEngine';
import '../parent-battle-v92.css';

const modes: [Assist,string][] = [['normal','ひとり'],['slow','ゆっくり'],['together','いっしょに']];
type Titles = Record<ProgressTheme,{label:string}>;
// A single menu setting can cover several independently supported tasks.
const grouped: Partial<Record<Question['kind'],string>> = {
  count:'かぞえる',pods:'ポッド',load:'コアを つむ',complement:'10の くみあわせ',teens:'10と いくつ',
  read:'よむ',word:'ことば',trace:'なぞる',compare:'くらべる',order:'なんばんめ',odd:'なかまはずれ',
};

function atHome(theme:ProgressTheme) {
  switch (theme) {
    case 'numbers':case 'compose':case 'share':return '積み木を一緒に数えたら、並べ方を変えてもう一度。';
    case 'letters':case 'mora':case 'story':return '絵本を閉じて「何が出てきた？」と聞いてみましょう。';
    case 'balance':return '左右の手におもちゃを載せて、重さを比べてみましょう。';
    case 'memory':case 'scan':case 'pattern':return 'おもちゃを並べ、ひとつ隠して「何が消えたかな？」。';
    case 'maze':case 'gridMap':case 'dots':return '紙に駅をふたつ描いて、指で道をたどってみましょう。';
    case 'fold':return '紙を半分に折って、開いたときの形を一緒に想像してみましょう。';
    default:return '積み木で見本を作り、同じ形を並べてみましょう。';
  }
}

function LearningNotes({save,pilot,names}:{save:Save;pilot?:PilotId;names:Titles}) {
  const engine=readLearningEngine(save.learningEngineV1,pilot);
  const rows=Object.entries(engine?.skills ?? {}).map(([skill,track])=>{
    const kind=skill as Question['kind']; // readLearningEngine whitelists every skill.
    const theme=skillTheme({kind});
    const label=grouped[kind] ?? names[theme].label;
    const fixed=progressLevel(save.progressSettings,theme);
    // A stored guide for a different fixed level or Auto is not active now.
    const offer=learningOffer(engine,skill,track.recommended,fixed);
    const evidence=[
      track.independent && '最初から自力 '+track.independent+'回',
      track.recoveredTransfer && '別の問題で自力 '+track.recoveredTransfer+'回',
      track.supported && 'ヒントと一緒に '+track.supported+'回',
      track.practiceOnly && '練習のみ '+track.practiceOnly+'回',
    ].filter(Boolean).join(' ／ ');
    return {skill,label,theme,guide:offer.guide,transfers:track.recoveredTransfer,evidence,
      level:fixed?'固定 Lv'+fixed:track.autoInitialized?'自動 Lv'+offer.level:'自動'};
  });
  const transfers=rows.reduce((n,row)=>n+row.transfers,0);
  const supported=rows.filter(row=>row.guide>0);
  return <div data-parent-zpd="">
    <h3>学びの手がかり</h3>
    {rows.length===0 ? <p>まだ記録がありません。ヒントのあとに別の問題を自分で解けると、ここに残ります。</p> : <>
      <div className="notes92-stats">
        <span data-zpd-transfer={transfers}>別題で自力できた <b>{transfers}回</b></span>
        <span data-zpd-support={supported.length}>補助輪サポート中 <b>{supported.length}項目</b></span>
      </div>
      <p>{supported.length ? <>「{supported[0].label}」をおうちで：{atHome(supported[0].theme)}</>
        : 'ヒントのあと、別の問題を自分で解けた回数を記録します。'}</p>
      <details data-adaptive-observations="">
        <summary>自分で解けたことと、ヒントの記録</summary>
        <p>ヒントのあと、別の問題が自分で解けたら自力転移です。慣れると手がかりが減ります。練習のみの記録は自力に含めません。</p>
        {rows.map(({skill,label,guide,evidence,level})=>
          <div key={skill} data-adaptive-skill={skill} data-guide={guide}>
            <strong>{label}</strong> ・ {level}{guide>0 && <em>{guide===2?'一緒に考える':'少し手がかりを添える'}</em>}
            <p>{evidence || '練習中'}</p>
          </div>)}
      </details>
    </>}
  </div>;
}

export function ParentBattleV92({save,pilot,names}:{save:Save;pilot?:PilotId;names:Titles}) {
  const id=useId();
  const observations=wantedObservations(save.wanted);
  return <section className="panel settings notes92" aria-labelledby={id} data-parent-notes={pilot ?? ''}>
    <h2 id={id}>{pilot && pilotInfo[pilot].alias+'の'}観察メモ</h2>
    <LearningNotes {...{save,pilot,names}}/>
    <div data-parent-battle="">
      <h3 id={id+'-battle'}>操縦バトル</h3>
      <p>攻撃を返した回数と、装甲を外した回数です。クラシックの弱点攻撃も含みます。</p>
      <table aria-labelledby={id+'-battle'}>
        <thead><tr><th scope="col">モード</th><th scope="col">攻撃を返した</th><th scope="col">装甲破壊</th></tr></thead>
        <tbody>{modes.map(([mode,label])=>{
          const {reflect,weak}=observations[mode];
          return <tr key={mode} data-battle-mode={mode}>
            <th scope="row">{label}</th>
            <td data-reflect={reflect}>{reflect?reflect+'回':'—'}</td>
            <td data-weak={weak}>{weak?weak+'回':'—'}</td>
          </tr>;
        })}</tbody>
      </table>
      <p>成功時の支援モードに記録します。試し斬りとモード不明の記録は除きます。「—」は記録なしです。</p>
    </div>
  </section>;
}
