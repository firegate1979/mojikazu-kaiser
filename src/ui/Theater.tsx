import { type Arena } from '../game/stages';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { View, Theater3D } from '../three/View';
import { sound } from '../audio/sound';
import { parts, type Robot } from '../game/parts';
import { awakenedName, awakenedSet } from '../game/sets';
import { HapticButton as Tap } from './HapticButton';

const assembly = [3420, 3750, 4070, 4390, 4760, 5250].map((at, i) => ({
  at, word: ['ガシャン！','ガシャン！','ガキン！','ガキン！','シャキーン！','ガシャン！'][i],
}));

type Phase = 'train' | 'join' | 'assemble' | 'eyes' | 'final' | 'end';
type Props = {
  arena: Arena;
  robot: Robot; stars: number; reduced: boolean; full: boolean; gallery: boolean;
  onExit: () => void; onReplay: () => void;
};

export function Theater({ arena, robot, stars, reduced, full, gallery, onExit, onReplay }: Props) {
  const [phase, setPhase] = useState<Phase>('train');
  const [joined, setJoined] = useState(false);
  const [impact, setImpact] = useState(-1);
  const [clock] = useState(() => ({ start: performance.now(), tapped: false }));
  const exit = useRef(onExit);
  exit.current = onExit;
  const speed = full ? 1 : .54;
  const awakened = awakenedSet(robot);
  const title = awakened ? `${awakenedName(awakened)} かくせい！！` : 'モジカズ・カイザー さんじょう！';

  useEffect(() => {
    clock.start = performance.now();
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cue = (time: number, callback: () => void) => timers.push(setTimeout(callback, time * speed));
    sound.effect('horn');
    sound.say('ちょうとっきゅう カイザーライナー、しゅつげき！');
    for (const t of [85, 320, 555, 790, 1025, 1260]) cue(t, () => sound.effect('rail'));
    cue(1400, () => { setPhase('join'); sound.effect('combine'); sound.say('シンカ・ガッタイ！', true); });
    cue(3100, () => { setPhase('assemble'); sound.effect('bigclank'); });
    assembly.forEach(({ at }, index) => cue(at, () => {
      setImpact(index);
      sound.effect(index === 4 ? 'boost' : 'clank');
    }));
    cue(5400, () => { setImpact(-1); setPhase('eyes'); sound.effect('kiran'); });
    cue(6000, () => {
      setPhase('final');
      sound.effect(awakened ? 'purify' : 'transform');
      sound.say(awakened ? title : `モジカズ・カイザー、${parts.color[robot.color]}、さんじょう！`);
    });
    let playedToEnd = false;
    cue(8050, () => {
      playedToEnd = true;
      if (gallery) setPhase('end');
      else exit.current();
    });
    return () => {
      timers.forEach(clearTimeout);
      if (!playedToEnd) sound.stopVoice();
    };
  }, [clock, awakened, gallery, robot.color, speed, title]);

  const caption = phase === 'train' ? 'ちょうとっきゅう モード！'
    : phase === 'join' ? 'シンカ・ガッタイ！！'
    : phase === 'eyes' ? 'キラーン！！' : phase === 'final' || phase === 'end' ? title : '';
  return <section data-screen="theater" data-phase={phase} data-full={full} data-participated={joined || undefined}
    className="theater" aria-label="シンカ がったいムービー"
    style={{ '--movie-speed': speed, '--movie-aura': awakened?.color ?? '#65e6ff' } as CSSProperties}>
    <div className="movie-skip"><Tap onClick={() => { sound.stopVoice(); onExit(); }}>{phase === 'end' ? 'かくのうこへ ›' : 'スキップ ›'}</Tap></div>
    <div className="movie-view">
      <View>
        <Theater3D arena={arena} reduced={reduced} robot={robot} stars={stars} speed={speed} clock={clock} cues={assembly}/>
      </View>
      {phase === 'assemble' && impact >= 0 && <span className="movie-impact" key={impact}>{assembly[impact].word}</span>}
    </div>
    <div className="movie-copy">
      {caption && <h1>{awakened && (phase === 'final' || phase === 'end')
        ? <><span>{awakenedName(awakened)}</span> <span>かくせい！！</span></> : caption}</h1>}
      {(phase === 'final' || phase === 'end') && <p>{parts.weapon[robot.weapon]}{awakened && ` · ${awakened.move}`}</p>}
      {phase === 'join' && <Tap className="gold" disabled={joined} onClick={() => {
        if (joined) return;
        clock.tapped = true;
        setJoined(true);
        sound.effect('spark');
        sound.say('ナイス ガッタイ！');
      }}>{joined ? 'ナイス ガッタイ！' : '👆 ガッタイ！'}</Tap>}
      {phase === 'end' && <Tap className="gold" onClick={onReplay}>🔁 もういちど みる</Tap>}
    </div>
  </section>;
}
