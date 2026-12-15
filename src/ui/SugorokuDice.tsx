import '../sugoroku-dice.css';

type DiceProps = {
  face: 1 | 2 | 3;
  phase: 'rolling' | 'counting' | 'moving';
  counted: number;
  revealed?: number;
  willResume?: boolean;
  steps: number;
  mist: boolean;
  reduced: boolean;
};

// Spots use a 3x3 face. The opposite sides of the solid sum to seven.
const faces = [[5], [1,9], [1,5,9], [1,3,7,9], [1,3,5,7,9], [1,3,4,6,7,9]];

// The parent owns the roll, timing and audio. Nothing here fires a game event.
export function SugorokuDice({ face, phase, counted, revealed = counted, willResume = false, steps, mist, reduced }: DiceProps) {
  const rolling = phase === 'rolling';
  const lit = rolling ? 0 : Math.max(0, Math.min(counted, face));
  const reading = phase === 'counting';
  const shown = reading ? Math.max(0, Math.min(revealed, face)) : lit;
  const distance = steps === 0 ? 'ここで とまるよ'
    : steps < face ? `${willResume ? 'まず' : 'ここは'} ${steps} ます` : `${steps} ます`;
  return <div className="sg-dice" data-dice-phase={phase} data-face={face}
    data-counted={lit} data-revealed={shown} data-steps={steps} data-reduced={reduced || undefined}
    data-mist={mist || undefined} aria-hidden="true">
    <div className="sg-dice-floor">
      <div className="sg-dice-slide">
        <span className="sg-dice-shadow"/>
        <div className="sg-dice-hop">
          <div className="sg-dice-view">
            <div className="sg-dice-spin">
              <div className="sg-dice-cube">
                {faces.map((spots,i) => <div key={i} className="sg-dice-face" data-value={i+1}
                  data-top={face === i+1 || undefined}>
                  {spots.map((spot,j) => <i key={spot} className="sg-dice-pip"
                    style={{ gridRow: Math.ceil(spot/3), gridColumn: (spot-1)%3 + 1 }}
                    data-lit={face === i+1 && (reading ? j === shown-1 : j < lit) || undefined}
                    data-past={face === i+1 && reading && j < shown-1 || undefined}/>)}
                </div>)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    {!rolling && <div className="sg-dice-result">
      <span className="sg-dice-roll"><b>{face}</b> が でた</span>
      <span className="sg-dice-travel">
        {mist && <span className="sg-dice-mist">もや</span>}
        {steps > 0 && <span className="sg-dice-ticks">
          {Array.from({length:steps}, (_,i) => <i key={i} data-lit={i < lit || undefined}/>)}
        </span>}
        {distance}
      </span>
    </div>}
  </div>;
}
