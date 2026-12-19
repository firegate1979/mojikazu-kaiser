import type { PilotId } from '../game/pilotProfiles';
import type { Save } from '../game/save';
import { foundationModes, foundationStage, newFoundation, type FoundationDomain, type FoundationMode } from '../learning/foundation';

import {quantityStage, quantityStart} from '../learning/quantity';

const modes:Record<FoundationMode,string>={auto:'じどう',on:'ON',off:'OFF'};
const domains:Record<FoundationDomain,string>={numbers:'かず',kana:'ひらがな'};
const outcomes={filled:'装填',independent:'初手ぴったり',short:'不足を修正',spill:'余りを修正',visible:'見えている数を選択',retry:'支援あり','probe-correct':'初手正解',
  'quantity-match':'点と量を照合','quantity-counted':'指差しで数えた','quantity-independent':'初手正解',
  'quantity-repaired':'同じ盤で修正','quantity-loaded':'目標まで装填','quantity-practice':'支援あり'};

export function FoundationCard({owner,save,update}:{owner:PilotId;save:Save;update:(fn:(s:Save)=>Save)=>unknown}) {
  const state=save.foundationV1??newFoundation(owner);
  const last=state.last;
  return <section className="panel settings" data-foundation-settings={owner}>
    <h2>きそモード</h2>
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
    {last&&<details>
      <summary>前回の基礎課題</summary>
      <p>{last.lesson.source} {last.lesson.fixed?'固定・予約':'じどう'} {last.lesson.initial!==undefined&&
        <>Lv{last.lesson.initial} → 基礎</>} ／ {outcomes[last.result]}</p>
      {last.lesson.plan.kind==='fill'&&<p>全体 {last.lesson.plan.total}・既存 {last.lesson.plan.held}・空席 {last.lesson.plan.total-last.lesson.plan.held}</p>}
    </details>}
  </section>;
}
