import { type Arena } from '../game/stages';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { View, Theater3D } from '../three/View';
import { sound } from '../audio/sound';
import { voiceIds } from '../audio/voice';
import { lines } from '../audio/lines';
import { parts, type Robot } from '../game/parts';
import { awakenedName, awakenedSet } from '../game/sets';
import { HapticButton as Tap } from './HapticButton';

import { assembly as times, cues, movieSpeed, rails } from '../anim/theater';

const assembly = times.map((at, i) => ({
  at, word: ['ガシャン！','ガシャン！','ガキン！','ガキン！','シャキーン！','ガシャン！'][i],
}));

type Phase = 'train' | 'join' | 'assemble' | 'eyes' | 'final' | 'end';
type Props = {
  arena: Arena;
  robot: Robot; stars: number; weaponLevel?: number; reduced: boolean; full: boolean; gallery: boolean;
  onExit: () => void; onReplay: () => void;
};

export function Theater({ arena, robot, stars, weaponLevel=1, reduced, full, gallery, onExit, onReplay }: Props) {
  const [phase, setPhase] = useState<Phase>('train');
  const [joined, setJoined] = useState(false);
  const [impact, setImpact] = useState(-1);
  const [clock] = useState(() => ({ start: performance.now(), tapped: false }));
  const exit = useRef(onExit);
  exit.current = onExit;
  const speed = movieSpeed(full);
  const awakened = awakenedSet(robot);
  const title = awakened ? lines.awakenTitle(awakenedName(awakened)) : 'モジカズ・カイザー さんじょう！';

  useEffect(() => {
    clock.start = performance.now();
    sound.music('gattai', {full});
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cue = (time: number, callback: () => void) => timers.push(setTimeout(callback, time * speed - (performance.now() - clock.start)));
    sound.effect('horn');
    sound.say('ちょうとっきゅう カイザーライナー、しゅつげき！');
    for (const t of rails) cue(t, () => sound.effect('rail'));
    cue(cues.join, () => { setPhase('join'); sound.effect('combine'); sound.say('シンカ・ガッタイ！', true); });
    cue(cues.assemble, () => { setPhase('assemble'); sound.effect('bigclank'); });
    assembly.forEach(({ at }, index) => cue(at, () => {
      setImpact(index);
      sound.effect(index === 4 ? 'jet' : 'clank');
    }));
    cue(cues.eyes, () => { setImpact(-1); setPhase('eyes'); sound.effect('kiran'); });
    cue(cues.final, () => {
      setPhase('final');
      sound.effect('flash');
      const entrance=awakened ? title : lines.arrive(parts.color[robot.color]);
      sound.say(voiceIds(entrance) ? entrance : 'ひかりよ！ カイザーに とどけ！');
    });
    let playedToEnd = false;
    cue(cues.end + 50, () => {
      playedToEnd = true;
      if (gallery) setPhase('end');
      else exit.current();
    });
    const skip = () => { if (!playedToEnd) exit.current(); };
    const visibility = () => { if (document.hidden) skip(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', skip);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', skip);
      timers.forEach(clearTimeout);
      if (!playedToEnd) sound.stopVoice();
    };
  }, [full, clock, awakened, gallery, robot.color, speed, title]);

  return <section data-screen="theater" data-phase={phase} data-full={full} data-participated={joined || undefined}
    className="theater" aria-label="シンカ がったいムービー"
    style={{ '--movie-speed': speed, '--movie-aura': awakened?.color ?? '#65e6ff' } as CSSProperties}>
    <div className="movie-skip"><Tap label="スキップ" onClick={() => { sound.stopVoice(); onExit(); }}>⏭️</Tap></div>
    <div className="movie-view">
      <View>
        <Theater3D arena={arena} reduced={reduced} robot={robot} stars={stars} weaponLevel={weaponLevel} speed={speed} clock={clock} cues={assembly}/>
      </View>
      {phase === 'assemble' && impact >= 0 && <span className="movie-impact" key={impact}>{assembly[impact].word}</span>}
    </div>
    <div className="movie-copy">
      {phase === 'join' && <Tap className="gold" disabled={joined} onClick={() => {
        if (joined) return;
        clock.tapped = true;
        setJoined(true);
        sound.effect('spark');
        sound.say('ナイス ガッタイ！');
      }}>{joined ? 'ナイス！' : '👆 ガッタイ！'}</Tap>}
      {phase === 'end' && <Tap className="gold" onClick={onReplay}>🔁 もういちど</Tap>}
    </div>
  </section>;
}
