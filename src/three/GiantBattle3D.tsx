import { titans } from '../game/titan';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { sound } from '../audio/sound';
import { HOLD_SLOP } from '../game/fight';
import { FULL, HERO_HP, finisher, newGiant, pinch, press, release, strikes, superReady, swipe, type Giant, type GiantEvent, type GiantSetup } from '../game/giantFight';
import { kaijuFor } from '../game/kaiju';
import {PlayCue} from '../ui/PlayCue';
import { HapticButton as Tap } from '../ui/HapticButton';
import { giantFrame, type GiantView } from './GiantFrame';
import { mount, useSurface } from './Stage3D';
import './giant-battle.css';

const HINT_MS = 3800;
const LOOK = { head: 2, wing: 8, weapon: 1, shield: 8, color: 4, emblem: 'あ' };

type Hud = { phase: Giant['phase']; hp: number; foeHp: number; gauge: number; ready: boolean; pinched: boolean; warn: boolean; hint: boolean; finished: boolean };
const hudOf = (g: Giant, touched: number): Hud => ({
  phase: g.phase, hp: g.hp, foeHp: g.foeHp, gauge: Math.floor(g.gauge / FULL * 5), ready: superReady(g), pinched: pinch(g),
  warn: g.phase === 'fight' && g.foe === 'tele', hint: g.phase === 'fight' && (touched===0 || g.now-touched>HINT_MS) && g.foe !== 'knock',
  finished: (g.phase === 'won' || g.phase === 'lost') && g.now - g.phaseAt > (g.phase === 'won' ? 2300 : 650),
});
const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* optional */ } };

function hear(event: GiantEvent, g: Giant) {
  switch (event.type) {
    case 'land': sound.effect('bigclank'); return buzz(40);
    case 'swing': return sound.effect(event.strike === 'flight' ? 'jet' : event.strike === 'shot' ? 'blaster'
      : event.strike === 'starDisc' ? 'spin' : event.strike === 'boltChop' ? 'slash' : 'swish');
    case 'hit': {
      const heavy = !!strikes[event.strike].heavy;
      // Exactly one impact per contact, on the contact: rapid taps stay crisp.
      const kick = event.strike.endsWith('Kick') || event.strike === 'sweep';
      sound.effect('fightHit', heavy ? { power: .9, weapon: 12 } : { power: 1 + event.stage * .08, weapon: kick ? 3 : 0 });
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
    case 'lost': return sound.say('つぎは ここから！');
    case 'won': sound.effect('fallBoom', { delay: .5 }); return sound.say('だいしょうり！');
  }
}

/** The second half of a robot battle: the very same rival, now giant. */
export default function GiantBattle3D({ card, reduced = false, soundEnabled, onSound, setup, onWin, onLoss, onExit }: {
  card: number; setup?:GiantSetup; onLoss?:()=>void; soundEnabled?:boolean; onSound?:()=>void;
  reduced?: boolean;
  /** Called once, at the moment of victory. */
  onWin?: () => void;
  /** Leaving early and going on to the reward are the same door. */
  onExit: () => void;
}) {
  const wonRound = useRef(false);
  const left = useRef(false);
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;
  const onLossRef = useRef(onLoss);
  onLossRef.current = onLoss;
  const view = useRef<GiantView>(null!);
  view.current ??= { state: newGiant(card,setup), bands: null };
  const touched = useRef(0);
  const [hud, setHud] = useState<Hud>(() => hudOf(view.current.state, 0));
  const [confirmBack,setConfirmBack]=useState(false);
  useEffect(()=>{
    if(!confirmBack)return;
    const timer=setTimeout(()=>setConfirmBack(false),2800);
    return ()=>clearTimeout(timer);
  },[confirmBack]);
  const [call, setCall] = useState<{ word: string; id: number; big: boolean } | null>(null);
  const seen = useRef('');
  const { host, canvas, id, recovery } = useSurface('giant-3d', LOOK, 0);

  useLayoutEffect(() => {
    const screen = canvas.current!;
    screen.setAttribute('aria-label', 'ひかりの きょじん カイザーマンと かいじゅうの たたかい');
    return mount(screen, recovery, giantFrame(screen, view, reduced, (g, events) => {
      for (const event of events) {
        hear(event, g);
        if (event.type === 'hit') {
          const dedicated = g.titan === 1 && event.strike === 'boltChop' || g.titan === 2 && event.strike === 'axeKick'
            || g.titan === 3 && event.strike === 'toss';
          setCall({word:dedicated && g.titan ? titans[g.titan].technique+'！' : strikes[event.strike].word,
            id:g.seq,big:!!strikes[event.strike].heavy});
        } else if (event.type === 'lost') onLossRef.current?.();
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
  const leave = () => {
    if (left.current) return;
    left.current = true;
    onExit();
  };

  const fighting = hud.phase === 'fight';
  return <div className="giant-battle" data-titan={setup?.titan} data-phase={hud.phase} data-pinched={hud.pinched || undefined} data-reduced={reduced || undefined}
    onPointerDownCapture={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
    onContextMenu={e => e.preventDefault()}
    onKeyDown={e => {
      if (e.repeat || !(e.target as HTMLElement).closest('.giant-zone') || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      touched.current=view.current.state.now;
      press(view.current.state);
      release(view.current.state);
    }}>
    <div ref={host} style={{ display: 'contents' }}/>
    <button type="button" className="tap giant-zone" aria-label="がめんを タップして たたかう"><span aria-hidden="true"/></button>
    <i className="giant-flash" aria-hidden="true"/>
    <div className="giant-top">
      <Tap className="giant-ui giant-back" label={confirmBack?'おわる？':'もどる'}
        data-confirm-back={confirmBack||undefined} onClick={()=>{
          if(confirmBack) leave();
          else {setConfirmBack(true);sound.effect('small');}
        }}><PlayCue name="undo"/><span>{confirmBack?'おわる？':'もどる'}</span></Tap>
      {hud.phase !== 'entrance' && <>
        <div className="giant-life" aria-label="カイザーマン"><b aria-hidden="true">🌟</b><span><i style={{ width: `${100 * hud.hp / HERO_HP}%` }}/></span></div>
        <div className="giant-life foe" aria-label="あいての たいりょく"><span><i style={{ width: `${100 * hud.foeHp / view.current.state.maxFoeHp}%` }}/></span><b aria-hidden="true">{setup?.titan ? titans[setup.titan].icon : kaijuFor(card).rig==='mecha'?'🤖':'🦖'}</b></div>
      </>}
      {onSound && <button type="button" className="giant-ui battle-audio" aria-label="おと" aria-pressed={soundEnabled} onClick={onSound}>
        <PlayCue name={soundEnabled?'listen':'muted'}/>
      </button>}
    </div>
    {setup?.titan && hud.phase !== 'entrance' && <div className="giant-titan-title">
      {titans[setup.titan].name} <span>{'⬡'.repeat(setup.barriers ?? 0)}</span>
    </div>}
    {hud.phase === 'entrance' && <p className="giant-name">ひかりの きょじん<strong>カイザーマン</strong></p>}
    {call && hud.phase !== 'entrance' && !hud.finished && <p key={call.id} className="giant-call" data-big={call.big || undefined} role="status">{call.word}</p>}
    {hud.warn && <p className="giant-warn" aria-hidden="true">⚠️</p>}
    {fighting && !hud.ready && <div className="giant-gauge" role="meter" aria-label="ひっさつ こうせん" aria-valuemin={0} aria-valuemax={5} aria-valuenow={hud.gauge}>
      <b aria-hidden="true">⚡</b>
      {Array.from({ length: 5 }, (_, i) => <i key={i} data-on={i < hud.gauge || undefined}/>) }
    </div>}
    {hud.ready && <Tap className="giant-ui giant-special" label="ひっさつ クロスこうせん" onClick={special}><span aria-hidden="true">✨</span>ひっさつ こうせん！</Tap>}
    {hud.hint && !hud.ready && <div className="giant-hint" role="status"><span aria-hidden="true">👆</span> タップ！</div>}
    {hud.finished && <div className="giant-win">
      <strong>{hud.phase === 'lost' ? 'つぎは ここから！' : 'だいしょうり！'}</strong>
      <div><Tap className="giant-ui gold" label="つぎへ" onClick={leave}>{hud.phase === 'lost' ? '🔧 つよくなろう' : '🎁 つぎへ'}</Tap></div>
    </div>}
  </div>;
}
