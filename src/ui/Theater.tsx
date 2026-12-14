import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { View, Theater3D } from '../three/View';
import { heroPose } from '../anim/moves';
import type { JointName, Pose } from '../anim/poses';
import type { Motion } from '../anim/tween';
import { sound } from '../audio/sound';
import { parts, type Robot } from '../game/parts';
import { awakenedName, awakenedSet } from '../game/sets';
import { HapticButton as Tap } from './HapticButton';
import { Train } from './Robot';
import { paint, RobotRig } from './RobotRig';

const assembly = [
  { at: 3420, joints: ['legR', 'legL'], word: 'ガシャン！', x: .50, y: .70 },
  { at: 3750, joints: ['torso'], word: 'ガシャン！', x: .50, y: .49 },
  { at: 4070, joints: ['armR'], word: 'ガキン！', x: .36, y: .45 },
  { at: 4390, joints: ['armL'], word: 'ガキン！', x: .64, y: .45 },
  { at: 4760, joints: ['wingR', 'wingL'], word: 'シャキーン！', x: .49, y: .33 },
  { at: 5250, joints: ['head'], word: 'ガシャン！', x: .50, y: .29 },
] satisfies { at: number; joints: JointName[]; word: string; x: number; y: number }[];

function assemblyMotion(weapon: number, speed: number): Motion {
  const waiting: Pose = {
    legR: { dy: 130, o: 0 }, legL: { dy: 130, o: 0 }, torso: { dy: -210, o: 0 },
    armR: { dx: -220, r: -190, o: 0 }, armL: { dx: 220, r: 190, o: 0 },
    wingR: { r: -62, s: .15, o: 0 }, wingL: { r: 62, s: .15, o: 0 },
    head: { dy: -170, s: .68, o: 0 },
  };
  const frames: Motion['frames'] = [{ at: 0, pose: waiting }];
  let settled = waiting;
  for (const { at, joints } of assembly) {
    settled = { ...settled };
    for (const joint of joints) delete settled[joint];
    frames.push({ at: (at - 3100) * speed, pose: settled });
  }
  frames.push({ at: 2900 * speed, pose: {} }, { at: 3430 * speed, pose: heroPose(weapon) });
  return { frames, duration: 3430 * speed };
}

type Phase = 'train' | 'join' | 'assemble' | 'eyes' | 'final' | 'end';
type Props = {
  robot: Robot; stars: number; reduced: boolean; full: boolean; gallery: boolean;
  onExit: () => void; onReplay: () => void;
};

export function Theater({ robot, stars, reduced, full, gallery, onExit, onReplay }: Props) {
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
      <View reduced={reduced} fallback={<Movie2D robot={robot} stars={stars} reduced={reduced} phase={phase}
        impact={impact} speed={speed} clock={clock}/>}>
        {fail => <Theater3D robot={robot} stars={stars} speed={speed} clock={clock} cues={assembly} fail={fail}/>}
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

function Movie2D({ robot, stars, reduced, phase, impact, speed, clock }: Pick<Props, 'robot' | 'stars' | 'reduced'> & {
  phase: Phase; impact: number; speed: number; clock: { start: number };
}) {
  const camera = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useMemo(() => assemblyMotion(robot.weapon, speed), [robot.weapon, speed]);
  const awakened = awakenedSet(robot);
  useEffect(() => {
    if (impact >= 0 && !reduced) camera.current?.animate?.([
      { translate: '4px -2px' }, { translate: '-3px 1px' }, { translate: '0 0' },
    ], { duration: 160 * speed });
  }, [impact, reduced, speed]);

  useEffect(() => {
    if (reduced) return;
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const color = paint[robot.color] ?? paint[0];
    const began = clock.start;
    let frame: number;
    function draw(now: number) {
      const t = (now - began) / speed;
      const w = element!.clientWidth, h = element!.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      if (w && h) {
        if (element!.width !== Math.round(w * dpr) || element!.height !== Math.round(h * dpr)) {
          element!.width = Math.round(w * dpr);
          element!.height = Math.round(h * dpr);
        }
        ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx!.clearRect(0, 0, w, h);
        drawEffects(ctx!, w, h, t, color, awakened?.color);
      }
      if (t < 8050) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, element.clientWidth, element.clientHeight);
    };
  }, [clock, awakened, reduced, robot.color, speed]);

  const showTrain = phase === 'train' || phase === 'join';
  return <>
      {showTrain ? <><div className="movie-rails" aria-hidden="true"/><Train loadout={robot} className="movie-train"/></>
        : <div ref={camera} className="movie-camera"><RobotRig loadout={robot} stars={stars} motion={motion} motionStart={clock.start + 3100 * speed} reduced={reduced} movie/></div>}
      <canvas ref={canvas} className="movie-fx" aria-hidden="true"/>
  </>;
}

function drawEffects(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, paint: string[], aura?: string) {
  if (t < 1400) {
    ctx.strokeStyle = '#b6efff';
    ctx.globalAlpha = .3;
    for (let i = 0; i < 31; i++) {
      const x = ((i * 159 + t * 1.4) % (w + 95)) - 95;
      const y = h * ((i * 43 % 103) / 103);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 25 + i % 7 * 14, y);
      ctx.stroke();
    }
  }
  if (t >= 6000 && t < 8050) {
    ctx.strokeStyle = aura ?? '#9ef3ff';
    ctx.globalAlpha = .28;
    for (let i = 0; i < 42; i++) {
      const angle = i / 42 * Math.PI * 2;
      const radius = Math.min(w, h) * (.31 + ((i * 13 + (t - 6000) / 13) % 37) / 100);
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(angle) * radius, h / 2 + Math.sin(angle) * radius);
      ctx.lineTo(w / 2 + Math.cos(angle) * (radius + 100), h / 2 + Math.sin(angle) * (radius + 100));
      ctx.stroke();
    }
  }
  const bursts = [{ at: 3100, x: .5, y: .55 }, ...assembly, { at: 5400, x: .5, y: .29 }];
  bursts.forEach(({ at, x, y }, index) => {
    const progress = (t - at) / (index === 0 ? 560 : 290);
    if (progress < 0 || progress >= 1) return;
    if (index === 0 && progress < .35) {
      ctx.globalAlpha = .36 * (1 - progress / .35);
      ctx.fillStyle = '#c8e9ff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = (1 - progress) * .85;
    const n = index === 0 ? 32 : 15;
    for (let i = 0; i < n; i++) {
      const angle = i / n * Math.PI * 2;
      const distance = progress * (21 + i % 7 * 11);
      ctx.fillStyle = index === 0 ? paint[i % paint.length] : i % 2 ? '#ffdd80' : '#f0fcff';
      const size = index === 0 ? 6 + i % 5 : 3;
      ctx.fillRect(w * x + Math.cos(angle) * distance, h * y + Math.sin(angle) * distance + progress ** 2 * 18, size, size);
    }
  });
  ctx.globalAlpha = 1;
}
