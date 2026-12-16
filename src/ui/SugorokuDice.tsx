import type { CSSProperties } from 'react';
import type { DiceFace } from '../game/sugoroku';
import '../sugoroku-dice.css';

export type DiceRead = 'rolling' | 'spots' | 'first' | 'second' | 'number' | 'moving';
type DiceProps = {
  version: 1 | 2;
  face: DiceFace;
  phase: 'rolling' | 'counting' | 'moving';
  read: DiceRead;
  counted: number;
  revealed: number;
  willResume: boolean;
  steps: number;
  mist: boolean;
  reduced: boolean;
  compact?: 'bubble'|'bonus';
  rollMs?: number;
};

// Physical side and pip value are separate: opposite sides of the normal die
// sum to seven. On the cloud die each value occurs on two opposite faces.
const ordinary = [1,2,3,4,5,6] as const;
const cloudy = [1,2,3,3,2,1] as const;
const faces = {
  1:[5], 2:[1,9], 3:[1,5,9],
  4:[1,7,3,9], 5:[1,3,7,9,5], 6:[1,4,7,3,6,9],
};
const firstGroup = {1:1,2:2,3:3,4:2,5:4,6:3};

// The parent owns the roll, timing and audio. Nothing here fires a game event.
export function SugorokuDice({ version, face, phase, read, counted, revealed, willResume, steps, mist, reduced, compact, rollMs }:DiceProps) {
  const modern = version===2;
  const rolling = phase === 'rolling';
  const reading = phase === 'counting';
  const lit = rolling ? 0 : Math.max(0,Math.min(counted,face));
  const shown = !reading ? lit : !modern ? Math.min(revealed,face)
    : read==='first' ? firstGroup[face] : read==='spots' ? 0 : face;
  const distance = steps === 0 ? 'ここで とまるよ'
    : steps < face ? `${willResume ? 'まず' : 'ここは'} ${steps} ます` : `${steps} ます`;
  const sides = modern && (mist||compact) ? cloudy : ordinary;
  return <div className="sg-dice" data-compact={compact}
    style={rollMs ? {'--roll-ms':rollMs+'ms'} as CSSProperties : undefined} data-version={version} data-dice-phase={phase} data-face={face}
    data-read={read} data-counted={lit} data-revealed={shown} data-steps={steps} data-reduced={reduced || undefined}
    data-mist={mist || undefined} aria-hidden="true">
    <div className="sg-dice-floor">
      <div className="sg-dice-slide">
        <span className="sg-dice-shadow"/>
        <div className="sg-dice-hop">
          <div className="sg-dice-view">
            <div className="sg-dice-spin">
              <div className="sg-dice-cube">
                {sides.map((value,i) => {
                  const top = face===i+1;
                  return <div key={i} className="sg-dice-face" data-side={i+1} data-value={value}
                    data-top={top || undefined}>
                    {faces[value].map((spot,j) => {
                      const group=j<firstGroup[value]?1:2;
                      const litNow=reading ? modern ? (group===1 && read==='first') || (group===2 && read==='second')
                        : j===shown-1 : j<lit;
                      const past=reading && (modern ? group===1 && read==='second' : j<shown-1);
                      return <i key={spot} className="sg-dice-pip" data-group={group}
                        style={{ gridRow: Math.ceil(spot/3), gridColumn: (spot-1)%3 + 1 }}
                        data-lit={top && litNow || undefined} data-past={top && past || undefined}/>;
                    })}
                  </div>;
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    {modern && mist && phase!=='moving' && <span className="sg-cloud-die">☁ もや</span>}
    {!rolling && (!modern || read==='number' || read==='moving') && <div className="sg-dice-result">
      <span className="sg-dice-roll"><b>{face}</b> が でた</span>
      {!modern && <span className="sg-dice-travel">
        {mist && <span className="sg-dice-mist">もや</span>}
        {steps > 0 && <span className="sg-dice-ticks">
          {Array.from({length:steps}, (_,i) => <i key={i} data-lit={i < lit || undefined}/>)}
        </span>}
        {distance}
      </span>}
    </div>}
  </div>;
}

// Always reserve six positions. A future step has an outline, a reached step
// has a filled dot; unavailable positions stay small and inert. No live ticker.
export function DiceSlots({face,counted}:{face:number; counted:number}) {
  return <span className="sg-dice-ticks" role="img" aria-label={face ? `${face}ますの うち ${counted}ます` : 'さいころ'}>
    {ordinary.map(n=><i key={n} data-slot={n} data-active={n<=face || undefined}
      data-lit={n<=counted || undefined} data-current={n===counted || undefined}/>)}
  </span>;
}
