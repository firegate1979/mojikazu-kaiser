import { useLayoutEffect, useRef, useState } from 'react';
import { lines } from '../audio/lines';
import { sound } from '../audio/sound';
import { loadoutKey, partKey, parts, type Robot } from '../game/parts';
import { battleStats, progression, tuneWeapon, tuningCost } from '../game/progressionV91';
import type { Save } from '../game/save';
import { HapticButton as Tap } from './HapticButton';
import { shortParts } from './labels';
import { MedalsV92, TargetDummyV92 } from './TargetDummyV92';
import './HangarProgressV91.css';

type Stats = ReturnType<typeof battleStats>;
type Props = {
  save: Save;
  update: (edit:(current:Save)=>Save)=>Save;
  onVoucher: ()=>void;
  onPose: ()=>void;
};
const meters = [
  ['ap', '⚔️', 'こうげき', 11],
  ['shield', '🛡️', 'まもり', 3000],
  ['charge', '⚡', 'ひっさつ', 4],
] as const;

/** Base-mode reflect window (seconds), energy per reflection and AP are the
 * battle values, not a score guessed from rarity or number of stars. */
function Comparison({ before, after, compact=false }: { before:Stats; after:Stats; compact?:boolean }) {
  return <div className="v91-meters" data-hangar-meters={compact?'':undefined} data-compare={!compact?'':undefined}>
    {meters.map(([id,icon,name,max])=>{
      const from=before[id], to=after[id];
      const direction=from<to?'つよく なる':from>to?'ちいさく なる':'おなじ';
      return <div key={id} data-meter={id} data-before={from} data-after={to}
        data-direction={from<to?'up':from>to?'down':'same'}>
        <span aria-hidden="true">{icon}{!compact && ' '+name}</span>
        <strong aria-label={name+' '+direction}><b>{from<to?'↗':from>to?'↘':'→'}</b></strong>
        <div className="v91-track" aria-hidden="true">
          <i style={{width:100*to/max+'%'}}/>
          {from!==to&&<em style={{left:100*from/max+'%'}}/>}
        </div>
      </div>;
    })}
  </div>;
}

// The selected weapon is local until the child chooses そうび. Previewing
// another weapon must neither spend cores nor change which part earns them.
function Workshop({save, update, onPose, close, practice}:Omit<Props,'onVoucher'>&{close:()=>void;practice:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [index,choose]=useState(save.robot.weapon);
  const [applied,setApplied]=useState<Stats>();
  const paying=useRef(false);
  const [equippedFrom,setEquippedFrom]=useState<Stats>();
  useLayoutEffect(()=>{
    const node=ref.current!;
    if (node.showModal) node.showModal();
    else node.setAttribute('open','');
    return ()=>{ if (node.open) node.close?.(); };
  },[]);
  const data=progression(save);
  const actual=battleStats(save);
  const selected:Robot={...save.robot,weapon:index};
  const preview=battleStats(save,selected);
  const here=save.robot.weapon===index;
  const cost=tuningCost(preview.weaponLv);
  const dedicated=data.weaponCores[partKey('weapon',index)]??0;
  const balance=data.cores+dedicated;
  const choices=parts.weapon.map((_,n)=>n).filter(n=>save.owned.includes(partKey('weapon',n)));
  const turn=(delta:number)=>{
    const position=choices.indexOf(index);
    choose(choices[(position+delta+choices.length)%choices.length]);
    paying.current=false;
    setApplied(undefined);
    setEquippedFrom(undefined);
    sound.effect('connect');
  };
  // Pure preview: the same rules and cap as combat. No synthetic cores needed.
  const after=here && !applied && !equippedFrom && cost && balance>=cost
    ? battleStats(tuneWeapon(save,index,preview.weaponLv)) : preview;
  const equip=()=>{
    const next=update(s=>s.owned.includes(partKey('weapon',index))
      ? {...s,robot:{...s.robot,weapon:index}} : s);
    if (next.robot.weapon!==index) return;
    setEquippedFrom(actual);
    onPose();
    sound.effect('dock');
    sound.say(lines.equip(parts.weapon[index]));
  };
  const tune=()=>{
    if (paying.current) return;
    paying.current=true;
    const next=update(s=>s.robot.weapon===index ? tuneWeapon(s,index,preview.weaponLv) : s);
    if (next.robot.weapon!==index || battleStats(next).weaponLv!==preview.weaponLv+1) {
      paying.current=false;
      return;
    }
    setApplied(actual);
    onPose();
    sound.effect('bigclank');
    sound.say('ぶきが つよく なったよ！');
  };
  return <dialog ref={ref} className="v91-workshop" data-workshop="" aria-label="ロボの せいび" onCancel={close}>
    <div className="v91-tools">
      <header>
        <strong>🔧 せいび</strong>
        <small aria-label="ロボの ちから">{'★'.repeat(actual.mechLv)}</small>
        <Tap label="とじる" data-workshop-close="" onClick={close}>✕</Tap>
      </header>
      <div className="v91-bench">
        <div className="v91-picker">
          <Tap label="まえの ぶき" data-weapon-prev="" disabled={choices.length<2} onClick={()=>turn(-1)}>◀</Tap>
          <strong aria-live="polite" data-workshop-weapon={index}>
            {shortParts.weapon[index]}
            <small>{here?'そうびちゅう':'おためし'} ・ {'★'.repeat(preview.weaponLv)}</small>
          </strong>
          <Tap label="つぎの ぶき" data-weapon-next="" disabled={choices.length<2} onClick={()=>turn(1)}>▶</Tap>
        </div>
        <div className="v91-supply">
          {cost>0 ? <b role="img" aria-label={balance>=cost?'ひかりが そろったよ！':'ひかりを あつめよう！'}>
            {Array.from({length:cost},(_,i)=><i key={i} className="pr93-orb" data-lit={balance>i}/>)}
          </b> : <span>🏆</span>}
        </div>
        <div className="v91-badges">
          <span aria-label="あつめた ほし">{'★'.repeat(data.stamps)}{'☆'.repeat(3-data.stamps)}</span>
          {!!data.vouchers&&<span>🎫</span>}
          {data.foils>0&&<span data-foil="">✨ キラキラ バッジ</span>}
        </div>
        {here&&<Tap className="purple" data-workshop-dummy="" onClick={practice}>🎯 ためしぎり</Tap>}
      </div>
      <div className="v91-action">
        <div className="v91-status" role="status">{applied
          ? <b data-workshop-applied="">✨ {'★'.repeat(applied.weaponLv)} → {'★'.repeat(actual.weaponLv)} つよく なったよ！</b>
          : equippedFrom ? 'そうび できたよ！'
          : !here ? 'いま → そうびすると'
          : !cost ? '⭐ ぶきは さいこうレベル！'
          : balance>=cost ? 'いま → '+'★'.repeat(preview.weaponLv+1)+' に すると'
          : 'いまの ちから'}</div>
        <Comparison before={applied??equippedFrom??actual} after={after}/>
        {!here
          ? <Tap className="blue" data-workshop-equip="" onClick={equip}>🦾 そうびする</Tap>
          : applied
            ? <Tap className="blue" data-workshop-done="" onClick={close}>ロボを みる</Tap>
            : equippedFrom && cost && balance>=cost
              ? <Tap className="blue" data-workshop-preview="" onClick={()=>setEquippedFrom(undefined)}>🔧 つよさを みる</Tap>
              : cost
                ? <Tap className={balance>=cost?'gold':''} data-tune="" disabled={balance<cost}
                    label={balance>=cost?'つよくする':'ひかりを あつめよう'} onClick={tune}>
                    {balance>=cost?'🔧 つよくする':'💎 ひかりを あつめよう'}
                  </Tap>
                : <Tap className="blue" data-workshop-done="" onClick={close}>ロボを みる</Tap>}
      </div>
    </div>
  </dialog>;
}

export function HangarProgressV91({save,update,onVoucher,onPose}:Props) {
  const [open,setOpen]=useState(false);
  const [testing,setTesting]=useState(false);
  const practice=()=>{
    setTesting(true);
    sound.say('ためしぎり！');
  };
  const data=progression(save), current=battleStats(save);
  // Persist the immediately previous loadout for comparison until the next
  // real equip. Changing tabs, posing and reopening a panel aren't equips.
  const key=loadoutKey(save.robot)+':'+current.mechLv+':'+current.weaponLv;
  const [last,compare]=useState({key,current,before:current});
  useLayoutEffect(()=>{
    if (last.key!==key) compare({key,current,before:last.current});
  },[key,last.key]);
  return <section className="v91-strip" data-hangar-progress="" aria-label="ロボの ちから">
    <Comparison compact before={last.before} after={current}/>
    <Tap className="blue" label="せいび" data-workshop-open="" onClick={()=>{
      setOpen(true);
      sound.say('ぶきを つよく しよう！');
    }}><span><span className="v92-wrench">🔧 </span>せいび</span><small>{'★'.repeat(current.mechLv)}</small></Tap>
    <Tap className="purple" label="ためしぎりと バッジ" data-dummy-open="" onClick={practice}>
      <span>🎯 ためしぎり</span><MedalsV92 save={save} compact/>
    </Tap>
    {(data.vouchers>0||save.voucherRevealV91)&&<Tap className="gold" label={save.voucherRevealV91?"カプセルを あける":"ガチャけん"} data-hangar-voucher="" onClick={onVoucher}>
      {save.voucherRevealV91 ? <>✨<small>あける</small></> : <>🎫<small>ガチャ</small></>}
    </Tap>}
    {open&&<Workshop save={save} update={update} onPose={onPose} close={()=>setOpen(false)} practice={practice}/>}
    {testing&&<TargetDummyV92 save={save} close={()=>setTesting(false)}/>}
  </section>;
}
