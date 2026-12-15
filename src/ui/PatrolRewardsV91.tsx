import { useRef, useState } from 'react';
import { paint, partCatalog, type Part } from '../game/parts';
import { progression, voucherChoices, voucherCoreMode, type VoucherChoice } from '../game/progressionV91';
import type { Save } from '../game/save';
import { HapticButton as Tap } from './HapticButton';
import { categoryNames, shortParts } from './labels';
import './PatrolRewardsV91.css';

// Flat enamel emblems, not another WebGL context: the real awarded model
// appears in the existing Capsule machine after the saved choice commits.
function Core() {
  return <svg aria-hidden="true" viewBox="0 0 56 56" className="pr91-core">
    <path fill="#176a98" stroke="#82f9ff" strokeWidth="3" d="M28 3 50 16v24L28 53 6 40V16Z"/>
    <path fill="#3ccfff" d="M28 6 47 17 28 28 9 17Z"/>
    <path fill="#2158ae" d="M47 17v22L28 50V28Z"/>
    <path fill="#ffeb84" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" d="m30 12-14 19h10l-2 13 16-21H30Z"/>
  </svg>;
}
function TrainSeal() {
  return <svg aria-hidden="true" viewBox="0 0 40 40">
    <path fill="currentColor" d="M8 24V11Q8 5 20 5t12 6v13q0 4-4 5l5 6h-5l-2-3H14l-2 3H7l5-6q-4-1-4-5Z"/>
    <g fill="#10264b"><rect x="11" y="11" width="18" height="8" rx="2"/>
      <circle cx="14" cy="24" r="2"/><circle cx="26" cy="24" r="2"/></g>
  </svg>;
}

type PatrolProps = {
  save: Save; tier: 0 | 1 | 2; stampBonus?: boolean;
  onVoucher: () => void; onContinue: () => void;
};

/** A receipt, never a claim button. Opening it again cannot mint a reward. */
export function PatrolRewardsV91({save,tier,stampBonus,onVoucher,onContinue}:PatrolProps) {
  const {stamps,vouchers,patrols}=progression(save);
  const resume=Boolean(save.voucherRevealV91);
  const available=resume || vouchers>0;
  const voucherText=resume?'カプセルを あける':'ガチャけんを つかう';
  return <section className="pr91 pr91-tray" data-screen="patrol-rewards" data-tier={tier} aria-labelledby="pr91-arrived">
    <h1 id="pr91-arrived">ゴール！ <span>おつかれさま！</span></h1>
    <div className="pr91-earnings" data-patrol-base="">
      <div><strong><span aria-hidden="true">⭐</span> +4</strong>ロボ XP</div>
      <div><strong><Core/> +1</strong>せいびコア</div>
      <div><strong><TrainSeal/> +1</strong>スタンプ</div>
    </div>
    {tier>0 && <div className="pr91-insight" data-hirameki-tier={tier} role="status">
      <h2>{tier===2?'⚡⚡ ひらめきコアが ふたつ！':'⚡ ひらめきコア！'}</h2>
      <div><span><Core/> コア +{tier}</span><span>チャージ +{tier}</span></div>
      {tier===2 && <p>🎯 じゃくてんの さいしょの ヒット +1</p>}
    </div>}
    <div className="pr91-pass" data-stamps={stamps} data-vouchers={vouchers}>
      <div className="pr91-punches" role="img" aria-label={'スタンプ '+stamps+' / 3'}>
        {[0,1,2].map(i=><i key={i} data-ink={i<stamps || undefined}><TrainSeal/></i>)}
      </div>
      <strong>🎫 3Dガチャけん ×{vouchers}</strong>
      {stamps===0 && patrols>0 && <span>
        {vouchers>0?'🎫 ガチャけん +1！':'🎫 つかったよ！'} {stampBonus && <b data-stamp-bonus="">スタンプ おまけ +1</b>}
      </span>}
    </div>
    <div className="pr91-actions">
      {available && <Tap className="blue" label={voucherText} data-reward-voucher="" onClick={onVoucher}>
        {resume?'🟠':'🎫'} {voucherText}
      </Tap>}
      <Tap className="gold" label="つぎへ" data-reward-continue="" onClick={onContinue}>つぎへ ›</Tap>
    </div>
  </section>;
}

const colors=['#7fefff','#ac9bff','#ffc565','#61f2e0','#ffdc72','#8bfa84','#bcb6ff','#ff91b5'];
// Distinct silhouettes and short kana names: even the two similar blue
// accessories can be picked without relying on reading or colour alone.
const crests=[
  'M26 48V15l6-12 6 12v33h8v6H18v-6Z',
  'M32 3 46 28l-10-3v24h8v6H20v-6h8V25l-10 3Z',
  'M32 4 51 43H13ZM12 49h40v8H12Z',
  'M7 15h22v17H7Zm28 0h22v17H35ZM20 37h24v14H20Z',
  'M10 8h13v47H10Zm31 0h13v47H41ZM28 14h8v34h-8Z',
  'M30 5 12 36h16l-3 23 28-37H35l5-17Z',
  'M7 10h18v19l-9 21-9-21Zm32 0h18v19l-9 21-9-21Z',
  'M12 6 32 22 52 6l6 10-16 16 16 16-6 10-20-16-20 16-6-10 16-16L6 16Z',
];
function PartBadge({part}:{part:Part}) {
  if(part.category!=='weapon') return <span className="pr91-emblem" aria-hidden="true"
    style={part.category==='color'?{color:paint[part.index][0]}:undefined}>
    {{head:'🤖',wing:'🪽',shield:'🛡️',color:'●'}[part.category]}
  </span>;
  return <svg className="pr91-emblem" viewBox="0 0 64 64" aria-hidden="true">
    <path fill={colors[part.index]} stroke="#f0fcff" strokeWidth="2.2" strokeLinejoin="round" d={crests[part.index]}/>
    {part.index===2 && <path d="m20 28 17-9M15 38l27-11" stroke="#814327" strokeWidth="4"/>}
    {part.index===3 && <path d="M17 32v6h30v-6" fill="none" stroke="#8ee8fc" strokeWidth="4"/>}
    {part.index===4 && <path d="M10 24h44m-44 15h44" stroke="#f0fcff" strokeWidth="3.5"/>}
    {part.index===6 && <path d="M9 20h14m18 0h14M16 53h32" stroke="#8ee8fc" strokeWidth="4"/>}
  </svg>;
}

type PickerProps = {save:Save; onRedeem:(choice:VoucherChoice)=>void; onBack:()=>void};
const choiceId=(choice:VoucherChoice)=>[choice.serial,choice.kind,choice.key].join('/');
function corePrize(save:Save) {
  const mode=voucherCoreMode(save);
  if(mode==='weapon') {
    const name=shortParts.weapon[save.robot.weapon];
    return {mode,label:'いまの ぶきを つよくする',item:name+'　コア +2',gain:'コア +2',hint:name+'に つかえるよ！'};
  }
  if(mode==='universal')
    return {mode,label:'どの ぶきにも',item:'せいびコア +2',gain:'コア +2',hint:'どの ぶきにも つかえるよ！'};
  return {mode,label:'バッジを あつめる',item:'キラキラ バッジ +1',gain:'バッジ +1',hint:'キラキラ バッジ ×'+progression(save).foils};
}

/** Nothing is selected on entry. Changing a selection is free; only the
 * distinct confirm control hands the live choice token to the transaction. */
export function VoucherPickerV91({save,onRedeem,onBack}:PickerProps) {
  const {vouchers,redeemed}=progression(save);
  const choices=voucherChoices(save);
  const [selected,setSelected]=useState<string>();
  const submitted=useRef<number|undefined>(undefined);
  const first=redeemed===0 && choices.length>0 && choices.every(c=>c.kind==='part'&&c.key.startsWith('weapon:'));
  const current=choices.find(c=>choiceId(c)===selected);
  const bonus=corePrize(save);
  function confirm() {
    if(!current || submitted.current===current.serial) return;
    submitted.current=current.serial;
    onRedeem(current);
  }
  return <section className="pr91 pr91-picker" data-screen="voucher-picker" data-first-weapon={first||undefined}
    aria-labelledby="pr91-pick">
    <h1 id="pr91-pick"><span>🎫 ×{vouchers}</span> {first?'ぶきを えらぼう！':choices.length?'どれに する？':'ガチャけん'}</h1>
    <div className="pr91-catalog" role="group" aria-labelledby="pr91-pick" data-count={choices.length}>
      {choices.map(choice=>{
        const id=choiceId(choice), chosen=id===selected;
        const part=choice.kind==='part'?partCatalog.find(item=>item.key===choice.key):undefined;
        const title=part?(first?'':'あたらしい パーツ'):bonus.label;
        const item=part?(first?'':categoryNames[part.category]+' ・ ')+shortParts[part.category][part.index]
          :bonus.item;
        return <button type="button" key={id} className="tap pr91-choice" data-choice-kind={choice.kind}
          data-voucher-choice={choice.key} aria-pressed={chosen} aria-label={title?title+' '+item:item}
          onClick={()=>setSelected(id)}>
          {chosen && <b className="pr91-tick" aria-hidden="true">✓</b>}
          {part?<PartBadge part={part}/>:bonus.mode==='crest'?<span className="pr91-emblem" aria-hidden="true">🌟</span>:<Core/>}
          {title && <span>{title}</span>}
          <strong>{item}</strong>
        </button>;
      })}
    </div>
    <div className="pr91-actions">
      <Tap className="blue" data-voucher-back="" onClick={onBack}>あとで</Tap>
      {choices.length>0 && <Tap className="gold" data-voucher-confirm="" disabled={!current} onClick={confirm}>
        これに する！
      </Tap>}
    </div>
  </section>;
}

export function CoreReceiptV91({save,onContinue}:{save:Save;onContinue:()=>void}) {
  const bonus=corePrize(save);
  return <section className="pr91 pr91-receipt" data-screen="core-receipt" aria-labelledby="pr91-core-win">
    <div className="pr91-gems" aria-hidden="true">{bonus.mode==='crest'?'🌟':<><Core/><Core/></>}</div>
    <h1 id="pr91-core-win">{bonus.gain}！</h1>
    <p>{bonus.hint}</p>
    <Tap className="gold" data-core-continue="" onClick={onContinue}>つぎへ ›</Tap>
  </section>;
}
