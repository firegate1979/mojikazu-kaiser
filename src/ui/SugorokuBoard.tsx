import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { equippedStars, type Save } from '../game/save';
import type { Arena } from '../game/stages';
import { rollDie, type BoardAction, type BoardState } from '../game/sugoroku';
import { HomeRobo3D, View } from '../three/View';
import { HapticButton as Tap } from './HapticButton';
import { RailDiorama } from './RailDiorama';
import '../sugoroku.css';

type Props = {
  state: BoardState;
  theme: number;
  onTheme: (n: number) => void;
  dispatch: (action: BoardAction) => void;
  arena: Arena;
  save: Save;
  reduced: boolean;
  children?: ReactNode;
  onFinish: () => void;
};

const themes = [['🏙️','まち'],['🌊','うみ'],['🌋','かざん'],['❄️','ゆきやま'],['🪐','うちゅう']];
const call = {
  idle: 'さいころを ふろう！', moving: 'しゅっぱつ！', branch: 'どっちに いく？',
  rock: 'いわだ！ もどろう', repair: 'なおったよ！', mist: 'もやもや そろり',
  express: 'きゅうこう！', charge: 'じゅうでん！', gift: 'きんの かけら！',
  question: '', complete: 'だいせいこう！',
};

export function SugorokuBoard({ state, theme, onTheme, dispatch, arena, save, reduced, children, onFinish }: Props) {
  const { phase, pos, solved, energy, shards, roll, remaining } = state;
  const moving = phase === 'moving';
  const scene = phase === 'rock' || phase === 'repair' || phase === 'mist' ||
    phase === 'express' || phase === 'charge' || phase === 'gift';
  const duration = reduced ? moving ? 100 : 720 : moving ? (pos === 9 ? 690 : 460) : 1480;
  const send = useRef(dispatch);
  useLayoutEffect(() => { send.current = dispatch; }, [dispatch]);
  // React StrictMode and a changing parent callback must not add duplicate steps.
  useEffect(() => {
    if (!moving && !scene) return;
    const id = window.setTimeout(() => send.current({type: moving ? 'step' : 'resume'}), duration);
    return () => window.clearTimeout(id);
  }, [moving, scene, pos, phase, duration]);

  const meter = <div className="sg-meter">
      <span>🚉 {pos} / 18</span>
      <div className="sg-lamps" role="meter" aria-label="できた もんだい" aria-valuemin={0} aria-valuemax={10} aria-valuenow={solved}>
        {Array.from({length: 10}, (_, i) => <i key={i} data-lit={i < solved || undefined}/>)}
      </div>
      <span>⚡{energy}　🎁{shards}</span>
    </div>;

  // Stage3D owns one canvas: unmount the event View before mounting BattleMission.
  if (phase === 'question') return <section className="sg-question" data-screen="sugoroku" data-phase={phase} data-pos={pos}>
    {meter}
    {children}
  </section>;

  const line = themes[theme] ? theme : 0;
  const captionText = (pos === 14 || pos === 15) && moving
    ? line === 4 ? 'わーぷ！' : 'とんねるだ！'
    : phase === 'express' ? `きゅうこう！ ＋${energy}` : call[phase];
  return <section className="sg-board" data-screen="sugoroku" data-theme={line}
    data-phase={phase} data-pos={pos} data-reduced={reduced || undefined}>
    <nav className="sg-tabs" aria-label="けしき">
      {themes.map(([icon, name], i) => <Tap key={name} selected={i === line} label={name}
        disabled={phase !== 'idle'} onClick={() => { sound.effect('small'); onTheme(i); }}>
        <span aria-hidden="true">{icon}</span>{name}
      </Tap>)}
    </nav>
    {meter}
    <div className="sg-map">
      <RailDiorama state={state} theme={line} color={save.robot.color} duration={duration} reduced={reduced}/>
      {(scene || phase === 'complete') && <div className="sg-hero">
        <View><HomeRobo3D arena={arena} robot={save.robot} stars={equippedStars(save)}
          pose={reduced ? 0 : pos + 1} reduced={reduced}/></View>
      </div>}
    </div>
    <div className="sg-controls">
      <strong role="status">{captionText}</strong>
      {phase === 'branch' ? <div className="sg-choice">
        <Tap className="gold" label="ごほうびせん" onClick={() => { sound.effect('connect'); dispatch({type:'choose',branch:'reward'}); }}>⭐ ごほうび</Tap>
        <Tap className="purple" label="どきどきせん" onClick={() => { sound.effect('connect'); dispatch({type:'choose',branch:'thrill'}); }}>👾 どきどき</Tap>
      </div> : phase === 'complete' ?
        <Tap className="gold sg-goal" label="ごほうびを もらう" onClick={onFinish}>🌟 ごほうび！</Tap>
        : <Tap className="gold sg-die" label="さいころを ふる" disabled={phase !== 'idle'}
          onClick={() => { sound.effect('connect'); dispatch({ type:'roll', value:rollDie() }); }}>
          {phase === 'idle' ? <><span aria-hidden="true">🎲</span>ふる！</> :
            <><b>{'●'.repeat(roll)}</b> あと {remaining} ます</>}
        </Tap>}
    </div>
  </section>;
}
