import type { PilotId } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import { foundationModes, foundationStage, newFoundation, type FoundationDomain, type FoundationMode } from '../learning/foundation';

import {numeralDigits} from '../learning/numeralFoundation';
import {kanaLetters} from '../learning/kanaDictionary';
import {familiarKana, kanaStart} from '../learning/kanaFoundation';
import {quantityStage, quantityStart} from '../learning/quantity';
import {kotobaTopicLines} from '../learning/kotobaTopics';
import {parentAnalyticsDayLabel,parentAnalyticsDayNumber} from '../game/parentAnalyticsV1';

const modes:Record<FoundationMode,string>={auto:'じどう',on:'ON',off:'OFF'};
const domains:Record<FoundationDomain,string>={numbers:'かず',kana:'ひらがな'};
const outcomes={filled:'装填',independent:'初手ぴったり',short:'不足を修正',spill:'余りを修正',visible:'見えている数を選択',retry:'支援あり','probe-correct':'初手正解',
  'quantity-match':'点と量を照合','quantity-counted':'指差しで数えた','quantity-independent':'初手正解',
  'kana-explored':'絵と拍の練習','kana-independent':'自力で正解','kana-supported':'支援あり','kana-unavailable':'音なしで練習','kana-compared':'字の形を比較',
  'numeral-explored':'字の名前を聞いた','numeral-independent':'自力で正解','numeral-supported':'支援あり','numeral-unavailable':'音なしで練習',
  'quantity-repaired':'同じ盤で修正','quantity-loaded':'目標まで装填','quantity-practice':'支援あり',
  'kotoba-independent':'自力で正解','kotoba-supported':'支援あり','kotoba-practice':'練習'};

export function FoundationCard({owner,save,update}:{owner:PilotId;save:Save;update:(fn:(s:Save)=>Save)=>unknown}) {
  const state=save.foundationV1??newFoundation(owner);
  const last=state.last;
  const kana=state.kanaProgress??kanaStart;
  const familiar=familiarKana(kana);
  const practising=kanaLetters.filter(letter=>kana.letters[letter]&&!familiar.includes(letter));
  const day=parentAnalyticsDayNumber();
  const topics=owner==='ao'&&day!==undefined?kotobaTopicLines(state.days?.[parentAnalyticsDayLabel(day)]?.topics):[];
  return <section className="panel settings" data-foundation-settings={owner}>
    <h2>きそモード</h2>
    {topics.map(line=><p key={line}>{line}</p>)}
    {(Object.keys(domains) as FoundationDomain[]).map(domain=><div key={domain}>
      <label className="toggle-row foundation-setting"><span>{domains[domain]}</span>
        <select aria-label={domains[domain]+'のきそモード'} value={state.policy[domain]} onChange={event=>{
          const value=event.currentTarget.value as FoundationMode;
          update(previous=>{
            const prior=previous.foundationV1??newFoundation(owner);
            return {...previous,foundationV1:{...prior,policy:{...prior.policy,[domain]:value}}};
          });
        }}>{foundationModes.map(mode=><option key={mode} value={mode}>{modes[mode]}</option>)}</select>
      </label>
      <p data-foundation-stage={domain}>{foundationStage(state,domain)}</p>
    </div>)}
    <p data-foundation-stage="quantity">すうじ（かぞえる・数字えらび）：{quantityStage(state.quantity??quantityStart,state.policy.numbers)}</p>
    {state.policy.numbers !== 'off' && <p data-foundation-stage="numerals">すうじ コール：
      {numeralDigits.map(digit=>{
        const record=state.numerals?.digits[digit];
        return digit + ' ' + (record?.mastered ? '習得' : 'N' + (record?.level ?? 0));
      }).join('・')}
    </p>}
    <div className="foundation-kana-progress">
      <p>とくいな字：{familiar.join('・')||'まだありません'}</p>
      <p>れんしゅう中の字：{practising.join('・')||'まだありません'}</p>
      <label className="foundation-setting"><span>優先したい字</span>
        <select aria-label="優先したいひらがな" value={kana.priority[0]??''} onChange={event=>{
          const priority=kanaLetters.filter(letter=>letter===event.currentTarget.value);
          update(previous=>{
            const prior=previous.foundationV1??newFoundation(owner);
            return {...previous,foundationV1:{...prior,kanaProgress:{...(prior.kanaProgress??kanaStart),priority}}};
          });
        }}><option value="">おまかせ</option>{kanaLetters.map(letter=><option key={letter}>{letter}</option>)}</select>
      </label>
      {state.lastKana?.lesson.plan.kind==='kana'&&<p>前回：{state.lastKana.lesson.plan.letter} ／ {outcomes[state.lastKana.result]}</p>}
    </div>
    {last&&<details>
      <summary>前回の基礎課題</summary>
      <p>{last.lesson.source} {last.lesson.fixed?'固定・予約':'じどう'} {last.lesson.initial!==undefined&&
        <>Lv{last.lesson.initial} → 基礎</>} ／ {outcomes[last.result]}</p>
      {last.lesson.plan.kind==='fill'&&<p>全体 {last.lesson.plan.total}・既存 {last.lesson.plan.held}・空席 {last.lesson.plan.total-last.lesson.plan.held}</p>}
    </details>}
  </section>;
}
