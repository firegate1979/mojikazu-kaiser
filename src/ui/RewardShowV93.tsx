import { robotLook } from '../game/parts';
import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { battleStats, progression, type QualityTier } from '../game/progressionV91';
import { orbArrival, punchAt, rewardCues as cue, rewardVisual } from '../game/rewardVisualV93';
import { equippedStars, type Save } from '../game/save';
import { View } from '../three/View';
import { RewardStage3D } from '../three/RewardStage3D';
import './RewardShowV93.css';

const cueTimes=[...Object.values(cue),orbArrival(2),orbArrival(3)];

type Props = {
  save:Save; tier:QualityTier; stampBonus?:boolean; reduced:boolean; replay?:boolean; ticketOnly?:boolean;
};

function Star({lit, hit, bonus}:{lit:boolean;hit:boolean;bonus:boolean}) {
  return <i data-stamp-lit={lit} data-punched={hit||undefined} data-stamp-bonus={bonus||undefined}>
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <path d="M40 6 50 27 74 30 56 47 61 71 40 59 19 71 24 47 6 30 30 27Z"
        strokeWidth="5" strokeLinejoin="round"/>
      {lit && <path d="M40 10 49 29 69 31 47 38 40 55 33 38 11 31 31 29Z" fill="#fff9ab" stroke="none"/>}
    </svg>
  </i>;
}

/** No handoff from a timer into the save or route. Buttons remain active
 * throughout. One foreground clock keeps the machine behind the last punch
 * on slow devices and stops all queued UI effects when the child moves on. */
export function RewardShowV93({save,tier,stampBonus,reduced,replay=false,ticketOnly=false}:Props) {
  const {stamps,vouchers}=progression(save);
  // For a direct rematch Pilot has already verified this victory issued a
  // new ticket. An older unopened capsule is not a claim on this new row.
  const visual=ticketOnly
    ? {tier,issued:true,count:3,held:1,accelerated:true,levelUp:false}
    : rewardVisual(save,tier,stampBonus);
  const {issued,count,held,levelUp,accelerated}=visual;
  const still=reduced||replay||typeof requestAnimationFrame!=='function';
  const start=still?cue.finish:ticketOnly?cue.stamp:0;
  const clock=useRef<number>(start);
  const [beat,setBeat]=useState<number>(start);
  const lit=punchAt(visual,beat);
  useEffect(()=>{
    let active=true, frame=0, last=-1;
    let mark=start;
    clock.current=start;
    setBeat(start);
    const advance=(now:number)=>{
      if(!active)return;
      if(!document.hidden){
        const delta=last<0?0:Math.min(.12,Math.max(0,(now-last)/1000));
        const t=clock.current=Math.min(cue.finish,clock.current+delta);
        const crossed=(n:number)=>mark<n && n<=t;
        if(crossed(cue.chest))sound.effect('coreOn',{stage:1});
        if(crossed(cue.weapon))sound.effect('chargeUp',{stage:tier+1});
        if(crossed(cue.stamp) || (accelerated && crossed(cue.extra)))sound.effect('gachaDock');
        if(issued && crossed(cue.party)){
          sound.effect('gachaOpen');
          sound.say('ほしが そろったよ！ ガチャを まわそう！',true);
        } else if(!issued && levelUp && crossed(cue.stamp))sound.say('ロボが つよく なったよ！',true);
        if(cueTimes.some(crossed))setBeat(t);
        mark=t;
        last=now;
      } else last=-1;
      if(clock.current<cue.finish)frame=requestAnimationFrame(advance);
    };
    // A discarded StrictMode mount must not produce a second voice cue.
    queueMicrotask(()=>{
      if(!active || replay)return;
      if(still) {
        if(issued)sound.say('ほしが そろったよ！ ガチャを まわそう！');
        else if(levelUp)sound.say('ロボが つよく なったよ！');
        else sound.say('パトロール おつかれさま！');
      } else {
        if(!ticketOnly)sound.say('ひかりよ！ カイザーに とどけ！');
        frame=requestAnimationFrame(advance);
      }
    });
    return ()=>{active=false;if(frame)cancelAnimationFrame(frame);};
  },[start,still,replay,tier,ticketOnly,issued,accelerated,levelUp]);

  return <div className="show93" data-punch={beat>=cue.finish?'done':beat>=cue.stamp?'stamp':'flight'}
    data-show-gold={issued && beat>=cue.party} data-still={still||undefined} data-only={ticketOnly||undefined}>
    <div className="show93-stage" data-patrol-base="" data-level-up={levelUp && !ticketOnly || undefined}>
      <View fallback={<div className="show93-rescue" aria-label={issued?'ガチャけん':'パワーアップ'}>{issued?'🎫':'⚡'}</div>}>
        <RewardStage3D robot={robotLook(save)} weaponLevel={battleStats(save).weaponLv} stars={equippedStars(save)}
          visual={visual} reduced={still} time={clock} ticketOnly={ticketOnly}/>
      </View>
      {!ticketOnly && <div className="show93-energy" role="img"
        aria-label={levelUp?'ロボが つよく なったよ！':'パワーが たまったよ！'}
        data-absorbed={beat>=orbArrival(1+tier)} data-hirameki-tier={tier||undefined}>
        <i data-energy="chest" data-landed={beat>=orbArrival(0)}/>
        {Array.from({length:1+tier},(_,n)=><i key={n} data-energy="weapon" data-landed={beat>=orbArrival(n+1)}/>)}
        {levelUp && <span aria-hidden="true">❯❯</span>}
      </div>}
    </div>
    <div className="show93-ticket" data-stamps={stamps} data-vouchers={vouchers}
      role="img" aria-label={lit===3?'ほしが そろったよ！':'ほし '+lit+'こ'}>
      {[0,1,2].map(i=><Star key={i} lit={i<lit} hit={!still && i>=held && i<lit}
        bonus={accelerated && i===count-1}/>)}
    </div>
  </div>;
}
