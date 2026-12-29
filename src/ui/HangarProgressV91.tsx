import { useLayoutEffect, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { robotLook, visualKey } from '../game/parts';
import { battleStats } from '../game/progressionV91';
import type { Save } from '../game/save';
import { HapticButton as Tap } from './HapticButton';
import { PlayCue } from './PlayCue';
import { MedalsV92, TargetDummyV92 } from './TargetDummyV92';
import './HangarProgressV91.css';

type Stats = ReturnType<typeof battleStats>;
const meters = [
  ['ap', '⚔️', 'こうげき', 11],
  ['shield', '🛡️', 'まもり', 3000],
  ['charge', '⚡', 'ひっさつ', 4],
] as const;

/** Base-mode reflect window (seconds), energy per reflection and AP are the
 * battle values, not a score guessed from rarity or number of stars. */
function Comparison({ before, after }: { before:Stats; after:Stats }) {
  return <div className="v91-meters" data-hangar-meters="">
    {meters.map(([id,icon,name,max])=>{
      const from=before[id], to=after[id];
      const direction=from<to?'つよく なる':from>to?'ちいさく なる':'おなじ';
      return <div key={id} data-meter={id} data-before={from} data-after={to}
        data-direction={from<to?'up':from>to?'down':'same'}>
        <span aria-hidden="true">{icon}</span>
        {from!==to && <strong aria-label={name+' '+direction}><b>{from<to?'↗':'↘'}</b></strong>}
        <div className="v91-track" aria-hidden="true">
          <i style={{width:100*to/max+'%'}}/>
          {from!==to&&<em style={{left:100*from/max+'%'}}/>}
        </div>
      </div>;
    })}
  </div>;
}

// Equipping is the only operation here. Level-ups come from real patrols
// and duplicate weapons. A practice run cannot mint or spend anything.
export function HangarProgressV91({save,battleAction}:{save:Save;battleAction?:ReactNode}) {
  const [testing,setTesting]=useState(false);
  const practice=()=>{
    setTesting(true);
    sound.say('ためしぎり！');
  };
  const current=battleStats(save);
  // Persist the immediately previous loadout for comparison until the next
  // real equip. Changing tabs, posing and reopening a panel aren't equips.
  const key=visualKey(robotLook(save))+':'+current.mechLv+':'+current.weaponLv;
  const [last,compare]=useState({key,current,before:current});
  useLayoutEffect(()=>{
    if (last.key!==key) compare({key,current,before:last.current});
  },[key,last.key]);
  return <section className="v91-strip" data-hangar-progress="" aria-label="ロボの ちから">
    <div className="hangar-practice" role="group" aria-label="ためして みる">
      {battleAction}
      <Tap className="purple" label="ためしぎりと バッジ" data-dummy-open="" onClick={practice}>
        <PlayCue name="target"/> ためしぎり
      </Tap>
    </div>
    <details className="hangar-power">
      <summary>ロボの ちから <span className="v100-rank" role="img" aria-label={'ロボの つよさ ほし '+current.mechLv+'こ'}>
        <small aria-hidden="true">{'★'.repeat(current.mechLv)}</small>
      </span></summary>
      <Comparison before={last.before} after={current}/>
      <MedalsV92 save={save} compact/>
    </details>
    {testing&&<TargetDummyV92 save={save} close={()=>setTesting(false)}/>}
  </section>;
}
