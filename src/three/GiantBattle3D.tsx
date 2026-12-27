import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { sound } from '../audio/sound';
import { HOLD_SLOP } from '../game/fight';
import { FOE_HP, FULL, HERO_HP, finisher, newGiant, pinch, press, release, strikes, superReady, swipe, type Giant, type GiantEvent } from '../game/giantFight';
import { kaijuFor } from '../game/kaiju';
import { HapticButton as Tap } from '../ui/HapticButton';
import { giantFrame, type GiantView } from './GiantFrame';
import { mount, useSurface } from './Stage3D';
import './giant-battle.css';

/** Rivals in turn: a different silhouette and colour every time. */
export const GIANT_RIVALS = [19, 4, 18, 9, 14, 8] as const;
const HINT_MS = 3800;
const LOOK = { head: 2, wing: 8, weapon: 1, shield: 8, color: 4, emblem: 'あ' };

type Hud = { phase: Giant['phase']; hp: number; foeHp: number; gauge: number; ready: boolean; pinched: boolean; warn: boolean; hint: boolean; finished: boolean };
const hudOf = (g: Giant, touched: number): Hud => ({
  phase: g.phase, hp: g.hp, foeHp: g.foeHp, gauge: Math.floor(g.gauge / FULL * 5), ready: superReady(g), pinched: pinch(g),
  warn: g.phase === 'fight' && g.foe === 'tele', hint: g.phase === 'fight' && g.now - touched > HINT_MS && g.foe !== 'knock',
  finished: g.phase === 'won' && g.now - g.phaseAt > 2300,
});
const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* optional */ } };

function hear(event: GiantEvent, g: Giant) {
  switch (event.type) {
    case 'land': sound.effect('bigclank'); return buzz(40);
    case 'swing': return sound.effect(event.strike === 'flight' ? 'jet' : event.strike === 'shot' ? 'blaster'
      : event.strike === 'starDisc' ? 'spin' : event.strike === 'boltChop' ? 'slash' : 'sky');
    case 'hit': {
      const heavy = !!strikes[event.strike].heavy;
      sound.effect('fightHit', { power: heavy ? 1.35 : 1 + event.stage * .08, weapon: heavy ? 5 : 0 });
      if (event.strike.endsWith('Kick') || event.strike === 'sweep') sound.effect('kick');
      if (heavy) sound.effect('crack');
      return buzz(heavy ? 32 : 14);
    }
    case 'dodge': return sound.effect('jet');
    case 'evade': return sound.effect('kiran');
    case 'tele': return sound.effect('roar', { skeleton: kaijuFor(g.card).rig });
    case 'hurt': sound.effect('shield'); return buzz(55);
    case 'pinch': return sound.effect('hint');
    // Two-note heartbeat of the star core.
    case 'pulse': return sound.effect('coreOn', { stage: 6 });
    case 'full': return sound.effect('fullCharge');
    case 'super': return sound.effect('transform');
    case 'beam': return sound.effect('cannon');
    case 'superHit': sound.effect('boom'); return buzz([60, 30, 90]);
    case 'knock': return sound.effect('thud');
    case 'won': sound.effect('fallBoom', { delay: .5 }); return sound.say('だいしょうり！');
  }
}

export default function GiantBattle3D({
  reduced = false,
  tickets = 1,
  gauge = 0,
  goal = 10,
  onWin,
  onStudy,
  onExit,
}: {
  reduced?: boolean;
  tickets?: number;
  gauge?: number;
  goal?: number;
  onWin?: () => void;
  onStudy?: () => void;
  onExit: () => void;
}) {
  const round = useRef(0);
  const wonRound = useRef(false);
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;
  const view = useRef<GiantView>(null!);
  view.current ??= { state: newGiant(GIANT_RIVALS[0]), bands: null };
  const touched = useRef(0);
  const [hud, setHud] = useState<Hud>(() => hudOf(view.current.state, 0));
  const [call, setCall] = useState<{ word: string; id: number; big: boolean } | null>(null);
  const seen = useRef('');
  const { host, canvas, id, recovery } = useSurface('giant-3d', LOOK, 0);

  useLayoutEffect(() => {
    const screen = canvas.current!;
    screen.setAttribute('aria-label', 'ひかりの きょじん カイザーマンと かいじゅうの たたかい');
    return mount(screen, recovery, giantFrame(screen, view, reduced, (g, events) => {
      for (const event of events) {
        hear(event, g);
        if (event.type === 'hit') setCall({ word: strikes[event.strike].word, id: g.seq, big: !!strikes[event.strike].heavy });
        else if (event.type === 'evade') setCall({ word: 'ひらり！', id: g.seq, big: true });
        else if (event.type === 'super') setCall(null);
        else if (event.type === 'beam') setCall({ word: 'クロス こうせん！！', id: g.seq, big: true });
        else if (event.type === 'pinch') setCall({ word: 'ひかりの ちから ぜんかい！', id: g.seq, big: true });
        else if (event.type === 'won' && !wonRound.current) {
          wonRound.current = true;
          onWinRef.current?.();
        }
      }
      if (g.hero || g.dodge) touched.current = g.now;
      const next = hudOf(g, touched.current), key = JSON.stringify(next);
      if (key !== seen.current) { seen.current = key; setHud(next); }
    }), 'stage', reduced, 'town');
  }, [id, recovery, reduced]);

  const gesture = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null);
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.giant-ui')) return;
    sound.unlock();
    const g = view.current.state, rect = e.currentTarget.getBoundingClientRect();
    touched.current = g.now;
    // Extra fingers are extra punches; only the first one can swipe or hold.
    const primary = !gesture.current;
    press(g, (e.clientY - rect.top) / Math.max(1, rect.height), view.current.bands ?? undefined);
    if (primary) gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.id !== e.pointerId || active.done) return;
    const dx = e.clientX - active.x, dy = e.clientY - active.y, far = Math.hypot(dx, dy);
    if (far >= Math.max(34, Math.min(56, Math.min(innerWidth, innerHeight) * .09))) {
      active.done = true;
      touched.current = view.current.state.now;
      swipe(view.current.state, dx, dy);
    } else if (far >= HOLD_SLOP) release(view.current.state);
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== e.pointerId) return;
    gesture.current = null;
    release(view.current.state);
  }
  const special = useCallback(() => {
    sound.unlock();
    finisher(view.current.state);
  }, []);
  const again = useCallback(() => {
    if (tickets < 1) return;
    round.current++;
    wonRound.current = false;
    touched.current = 0;
    setCall(null);
    view.current.state = newGiant(GIANT_RIVALS[round.current % GIANT_RIVALS.length]);
    sound.effect('transform');
  }, [tickets]);

  const fighting = hud.phase === 'fight';
  return <div className="giant-battle" data-phase={hud.phase} data-pinched={hud.pinched || undefined} data-reduced={reduced || undefined}
    onPointerDownCapture={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
    onContextMenu={e => e.preventDefault()}
    onKeyDown={e => {
      if (e.repeat || !(e.target as HTMLElement).closest('.giant-zone') || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      press(view.current.state);
      release(view.current.state);
    }}>
    <div ref={host} style={{ display: 'contents' }}/>
    <Tap className="giant-zone" label="がめんを タップして たたかう" onClick={() => {}}><span aria-hidden="true"/></Tap>
    <i className="giant-flash" aria-hidden="true"/>
    <div className="giant-top">
      <Tap className="giant-ui giant-back" label="もどる" onClick={onExit}>↩</Tap>
      {hud.phase !== 'entrance' && <>
        <div className="giant-life" aria-label="カイザーマン"><b aria-hidden="true">🌟</b><span><i style={{ width: `${100 * hud.hp / HERO_HP}%` }}/></span></div>
        <div className="giant-life foe" aria-label="かいじゅう"><span><i style={{ width: `${100 * hud.foeHp / FOE_HP}%` }}/></span><b aria-hidden="true">🦖</b></div>
      </>}
    </div>
    {hud.phase === 'entrance' && <p className="giant-name" key={round.current}>ひかりの きょじん<strong>カイザーマン</strong></p>}
    {call && hud.phase !== 'entrance' && !hud.finished && <p key={call.id} className="giant-call" data-big={call.big || undefined} role="status">{call.word}</p>}
    {hud.warn && <p className="giant-warn" aria-hidden="true">⚠️</p>}
    {fighting && !hud.ready && <div className="giant-gauge" aria-label={`ひっさつ ${hud.gauge}`}>
      {Array.from({ length: 5 }, (_, i) => <i key={i} data-on={i < hud.gauge || undefined}>★</i>)}
    </div>}
    {hud.ready && <Tap className="giant-ui giant-special" label="ひっさつ クロスこうせん" onClick={special}><span aria-hidden="true">✨</span>ひっさつ こうせん！</Tap>}
    {hud.hint && !hud.ready && <div className="giant-hint" aria-hidden="true"><span>👆</span></div>}
    {hud.finished && <div className="giant-win">
      <strong>だいしょうり！</strong>
      {tickets >= 1 ? <div>
        <Tap className="giant-ui gold" label="つぎの かいじゅう" onClick={again}>🦖 つぎの かいじゅう！（🌟 ×{tickets}）</Tap>
        <Tap className="giant-ui" label="きちへ もどる" onClick={onExit}>🏠</Tap>
      </div> : <div className="giant-win-empty" role="status">
        <p className="giant-win-charge">
          <span>🌟 あと {Math.max(1, goal - gauge)}もんで へんしん！</span>
          <small>⚡ {gauge}/{goal}</small>
        </p>
        <div className="giant-win-actions">
          <Tap className="giant-ui gold" label="パワーを ためる" onClick={onStudy ?? onExit}>🚀 しゅつどう！</Tap>
          <Tap className="giant-ui" label="きちへ もどる" onClick={onExit}>🏠</Tap>
        </div>
      </div>}
    </div>}
  </div>;
}
