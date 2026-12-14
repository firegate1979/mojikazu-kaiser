import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import type { CapsuleDrop } from '../game/gacha';
import { SetProgress } from './Daily';
import { HapticButton as Tap } from './HapticButton';

const rarityNames = { silver: 'ぎん', gold: 'きん', rainbow: 'にじ' };

export function Capsule({ preview, drop, index, total, owned, equip, next }: {
  preview: React.ReactNode; drop: CapsuleDrop; index: number; total: number; owned: string[]; equip: () => void; next: () => void;
}) {
  const [taps, setTaps] = useState(0);
  const [open, setOpen] = useState(false);
  const [equipped, setEquipped] = useState(false);
  const count = useRef(0);
  const totalTaps = drop.rarity === 'rainbow' ? 4 : 3;
  const rarity = open || taps >= 3 ? drop.rarity : taps >= 2 && drop.rarity !== 'silver' ? 'gold' : 'silver';
  const message = drop.kind === 'legend' && drop.upgraded ? 'いっきに パワーアップ！' : drop.isNew ? 'あたらしい パーツ！' : drop.upgraded ? '★ パワーアップ！！' : '★ さいこう パワー！';

  useEffect(() => {
    if (open) {
      sound.effect('capOpen');
      const reset = setTimeout(() => sound.layer({capsuleStage: 0}), 240000 / 136);
      const prefix = drop.kind === 'legend' ? '7こ スタンプ！ レジェンド！ ' : '';
      const suffix = drop.bonusColor ? ' とくべつないろも ゲット！' : '';
      sound.say(`${prefix}${drop.name}！ ${message}${suffix}`);
      return () => { clearTimeout(reset); sound.layer({capsuleStage: 0}); };
    }
    const timer = setTimeout(() => setOpen(true), 3000);
    return () => clearTimeout(timer);
  }, [open, drop.kind, drop.name, drop.bonusColor, message]);

  function knock() {
    if (count.current >= totalTaps) return;
    count.current++;
    const capsuleStage = Math.min(3, count.current);
    sound.layer({ capsuleStage });
    sound.effect('capTap', { stage: capsuleStage });
    setTaps(count.current);
    if (count.current === totalTaps) setOpen(true);
  }

  return <section className="capsule-screen" data-screen="capsule" data-open={open || undefined} data-kind={drop.kind}>
    <div className="capsule-visual" data-rarity={rarity}>
      <h1>{drop.kind === 'boss' ? '👑 ボスきねんカプセル' : drop.kind === 'express' ? '🚄 スペシャルとっきゅうびん' : drop.kind === 'legend' ? '🌈 レジェンドカプセル' : 'メカカプセル'} <small>{index + 1} / {total}</small></h1>
      <div className="mecha-capsule reward-preview">{preview}</div>
      {!open && <>
      {drop.kind === 'express' && <svg className="express-crate" viewBox="0 0 220 90" aria-hidden="true">
        <path d="M14 20 28 7h164l14 13v56l-14 10H28L14 76Z" fill="#79521e" stroke="#ffe5a5" strokeWidth="3"/>
        <rect x="24" y="24" width="172" height="49" rx="7" fill="#75471f" stroke="#ffca5a" strokeWidth="3"/>
        <path d="M37 34v28m16-28v28m114-28v28m16-28v28" stroke="#ecd38b" strokeWidth="5"/>
        <path d="m112 26-18 27h16l-5 19 23-29h-16Z" fill="#fff1ae"/>
      </svg>}
      <svg className="mecha-capsule" viewBox="0 0 220 210" aria-hidden="true" data-cracks={taps}>
        <ellipse cx="110" cy="189" rx="76" ry="12" fill="#070c20" stroke="var(--capsule-light)" strokeOpacity=".5"/>
        <g className="capsule-upper">
          <path d="M35 102Q35 25 110 25T185 102L169 110H51Z" fill="var(--capsule-metal)" stroke="var(--capsule-light)" strokeWidth="4"/>
          <path d="M55 85Q66 45 106 43M121 43Q149 48 164 75" fill="none" stroke="var(--capsule-light)" strokeWidth="6" strokeLinecap="round"/>
          <path d="M88 28 96 13h29l9 16" fill="#314560" stroke="var(--capsule-light)" strokeWidth="3"/>
        </g>
        <g className="capsule-lower">
          <path d="M35 105H185Q185 177 110 184T35 105Z" fill="#213557" stroke="var(--capsule-light)" strokeWidth="4"/>
          <path d="m55 120 22 7 13 35-21-10Zm110 0-22 7-13 35 21-10Z" fill="var(--capsule-metal)"/>
          <path d="m110 86 24 12v23l-24 14-24-14V98Z" fill="#0d1930" stroke="var(--capsule-light)" strokeWidth="4"/>
          <path d="m110 96 5 10 11 2-9 7 2 10-9-5-9 5 2-10-9-7 11-2Z" fill="var(--capsule-light)"/>
        </g>
        <g className="capsule-cracks" fill="none" stroke="#fff0bd" strokeWidth="3" strokeLinejoin="round">
          {taps >= 1 && <path d="m101 28-4 24 22 19-10 17"/>}
          {taps >= 2 && <path d="m43 81 26 4 5 18 12 8m46-42 8-15 26-6"/>}
          {taps >= 3 && <path d="m80 173 14-18-2-17 15-12m43 38-4-16 15-23 19-5"/>}
        </g>
      </svg></>}
    </div>
    <div className="capsule-actions">
      {open ? <>
        <div className="capsule-result" role="status">
          <p>{drop.kind === 'legend' ? '7こスタンプの ごほうび' : rarityNames[drop.rarity] + 'の パーツ'}</p><h2>{drop.name}</h2>
          <b>{message} {'★'.repeat(drop.stars)}</b>
          {drop.bonusColor && <p>🌈 {drop.bonusColor.name} かいほう！</p>}
        </div>
        <Tap className="blue full" disabled={equipped} onClick={() => { equip(); setEquipped(true); }}>
          {equipped ? '✓ そうび したよ！' : '🔧 いま すぐ そうび！'}
        </Tap>
        <Tap className="gold full" onClick={next}>つぎへ ›</Tap>
      </> : <Tap className="gold full capsule-knock" onClick={knock}>トントン たたこう！</Tap>}
    </div>
    <SetProgress owned={open ? [...owned, drop.key] : owned}/>
  </section>;
}
