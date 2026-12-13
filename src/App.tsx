import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sound } from './audio/sound';
import { createMission, ranks, type Mode, type Question } from './learning/curriculum';
import { cards, completeMission, dayKey, emblems, owns, parts, persist, readSave, withToday, type Category, type Save } from './game/save';
import { HapticButton as Tap } from './ui/HapticButton';
import { Mission } from './ui/Mission';
import { Robot, Train } from './ui/Robot';
import { Parent } from './ui/Parent';

type Screen = 'title' | 'home' | 'letters' | 'mission' | 'finish' | 'hangar' | 'book' | 'parent' | 'dock' | 'practice';
const categoryNames = { head: 'あたま', wing: 'つばさ', weapon: 'みぎうで', shield: 'たて', color: 'いろ', emblem: 'むね' };
const categoryIcons = { head: '♛', wing: '◭', weapon: '⚔', shield: '⬟', color: '◉', emblem: '★' };

function Stage({ save, pose, onPose }: { save: Save; pose?: number; onPose?: () => void }) {
  return <div className="robot-stage">
    <div className="stage-rings" aria-hidden="true" />
    <div className={pose ? 'pose' : 'standby'} key={pose}><Robot loadout={save.robot}/></div>
    {onPose && <button type="button" className="pose-trigger" aria-label="カイザーの きめポーズ" onClick={onPose}/>}
  </div>;
}

export default function App() {
  const [save, setSave] = useState(readSave);
  const saveRef = useRef(save);
  const [screen, setScreen] = useState<Screen>('title');
  const content = useRef<HTMLElement>(null);
  const [pose, setPose] = useState(0);
  const [category, setCategory] = useState<Category | 'emblem'>('head');
  const [guide, setGuide] = useState('');
  const [mission, setMission] = useState<{ mode: Mode; questions: Question[]; id: number }>();
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Omit<ReturnType<typeof completeMission>, 'save'>>();
  const [finishPhase, setFinishPhase] = useState(false);
  const energy = useRef(0);
  const serial = useRef(0);
  const completed = useRef(false);

  function update(change: (previous: Save) => Save) {
    const current = change(saveRef.current);
    saveRef.current = current;
    persist(current);
    setSave(current);
    return current;
  }

  useLayoutEffect(() => { if (content.current) content.current.scrollTop = 0; }, [screen, index]);
  useEffect(() => {
    sound.configure(save);
  }, [save.sound, save.voice, save.bgm, save.se]);

  function speak(text: string) {
    setGuide(text);
    sound.say(text);
  }

  function go(destination: Screen, announcement = '') {
    sound.stopVoice();
    sound.stopLaser();
    sound.music(destination === 'mission' || destination === 'finish' ? 'sortie' : 'base');
    setPose(0);
    setScreen(destination);
    if (announcement) speak(announcement);
    else setGuide('');
  }

  function start(mode: Mode, glyph?: string, replay = false) {
    const current = saveRef.current.day === dayKey() ? saveRef.current : update(withToday);
    if ((replay || mode === 'patrol') && current.limit && current.stamps >= current.limit) {
      go('dock', replay ? 'きょうの パトロール まんたん！ おやすみドックで じゅうでん しよう！'
        : 'エネルギー まんたん！ きょうも ちきゅうを まもったぞ！');
      return;
    }
    const questions = createMission(mode, current, current.plays);
    if (glyph) {
      const prompt = `ビームで「${glyph}」を なぞろう！`;
      const existing = questions.findIndex(question => question.value === glyph);
      if (existing >= 0) [questions[0], questions[existing]] = [questions[existing], questions[0]];
      else questions[0] = { kind: 'trace', value: glyph, prompt, voice: prompt };
    }
    setMission({ mode, questions, id: ++serial.current });
    setIndex(0);
    energy.current = 0;
    completed.current = false;
    go('mission', replay ? `よし！ つぎの パトロール、はっしん！ ${questions[0].voice}` : questions[0].voice);
    sound.effect(replay ? 'launch' : 'charge');
  }

  function openRewardHangar() {
    const newParts = result?.newParts ?? [];
    if (!newParts.length) {
      go('hangar', 'ロボの パーツを かえてみよう！');
      return;
    }
    update(previous => {
      const robot = { ...previous.robot };
      for (const part of newParts) robot[part.category] = part.index;
      return { ...previous, robot };
    });
    setCategory(newParts[0].category);
    go('hangar', 'あたらしい パーツを そうび したぞ！');
    sound.effect('equip');
  }

  function solve(first: boolean) {
    if (!mission) return;
    const question = mission.questions[index];
    energy.current += first ? 2 : 1;
    if (question.kind === 'word') return;
    const domain = question.kind === 'trace' ? 'trace' : typeof question.value === 'number' ? 'numbers' : 'read';
    const key = String(question.value);
    update(previous => {
      const levels = { ...previous[domain] };
      levels[key] = Math.min(2, (levels[key] ?? 0) + (first || !levels[key] ? 1 : 0));
      return { ...previous, [domain]: levels };
    });
  }

  function advance() {
    if (!mission) return;
    if (index < 3) {
      setIndex(index + 1);
      speak(mission.questions[index + 1].voice);
      return;
    }
    if (completed.current) return;
    completed.current = true;
    const { save: nextSave, ...reward } = completeMission(saveRef.current, energy.current, mission.mode === 'patrol');
    update(() => nextSave);
    setResult(reward);
    setFinishPhase(false);
    go('finish', mission.mode === 'numbers' ? 'カイザー、ヘンシン！！'
      : mission.mode === 'patrol' ? 'カイザー、ヘンシン！ シンカ、ガッタイ！！' : 'れんけつ！ シンカ、ガッタイ！！');
    sound.effect(mission.mode === 'numbers' ? 'transform' : 'combine');
  }

  useEffect(() => {
    if (screen !== 'finish') return;
    const timer = setTimeout(() => {
      setFinishPhase(true);
      sound.effect('beam');
      sound.say('カイザー・レイ！ キラキラ、じょうか！');
    }, 1600);
    return () => clearTimeout(timer);
  }, [screen]);

  const doPose = () => {
    setPose(previous => previous + 1);
    sound.effect('transform');
    sound.say('モジカズ・カイザー、はっしん！');
  };

  function toggleSound() {
    const next = update(previous => ({ ...previous, sound: !previous.sound }));
    sound.configure(next);
    if (next.sound && screen !== 'title') {
      sound.unlock();
      sound.say(guide || 'おと オン！');
    }
  }
  const currentStamps = save.day === dayKey() ? save.stamps : 0;
  const stampSlots = save.limit || Math.max(3, Math.min(currentStamps + 1, 5));

  return <div className="app">
    <header className="topbar">
      <div className="top-left">
        {screen === 'title' || screen === 'home'
          ? <div className="brand"><span aria-hidden="true">✦</span><b>モジカズ・ベース</b></div>
          : <button className="utility back" onClick={() => go(screen === 'practice' ? 'letters' : 'home')}>‹ {screen === 'practice' ? 'もじ' : 'きち'}</button>}
      </div>
      {screen === 'home' && <button className="utility gear" aria-label="おうちのひと" onClick={() => go('parent')}>⚙</button>}
      <button className="utility audio" aria-pressed={save.sound} onClick={toggleSound}>{save.sound ? '🔊 おと ON' : '🔇 おと OFF'}</button>
    </header>
    <main ref={content} className={`content content-${screen}`}>
      {screen === 'title' && <section className="title-screen" data-screen="title">
        <div className="title-head"><p className="eyeline">へんしん ＆ シンカ合体！</p><h1>モジカズ<span>・</span><br/>カイザー</h1><p className="subtitle">もじかず ロボきち</p></div>
        <Stage save={save}/>
        <Tap className="gold launch full" onClick={() => { sound.unlock(); go('home', 'モジカズ・ベースへ ようこそ！'); }}>⚡ はっしん！ <span aria-hidden="true">›</span></Tap>
      </section>}
      {screen === 'home' && <section className="home-screen" data-screen="home">
        <div className="home-hero">
          <div className="home-heading">
            <h1>{save.name ? `${save.name} カイザー` : 'ロボきち'}</h1>
          </div>
          <Stage save={save} pose={pose} onPose={doPose}/>
          <div className="stamps" aria-label={`きょうの パトロール ${currentStamps}かい`}>
            <span>きょうの スタンプ</span>
            {Array.from({ length: stampSlots }, (_, i) => <i className={i < currentStamps ? 'earned' : ''} key={i}>★</i>)}
            {currentStamps > stampSlots && <b>×{currentStamps}</b>}
          </div>
        </div>
        <div className="home-actions">
          <Tap className="gold patrol full" onClick={() => start('patrol')}><span className="action-icon">🌈</span>きょうの パトロール！</Tap>
          <div className="menu-grid">
            <Tap className="blue" onClick={() => start('numbers')}><span className="action-icon">⚡</span>かず チャージ</Tap>
            <Tap className="purple" onClick={() => go('letters','もじレーザー！ すきな あそびを えらぼう！')}><span className="action-icon">✎</span>もじ レーザー</Tap>
            <Tap onClick={() => go('hangar','ロボの パーツを かえてみよう！')}><span className="action-icon">⚙</span>ロボ かいぞう</Tap>
            <Tap onClick={() => go('book','あつめた なかまたちを みよう！')}><span className="action-icon">📖</span>ずかん</Tap>
          </div>
        </div>
      </section>}
      {screen === 'letters' && <section className="stack" data-screen="letters">
        <h1>もじ レーザー</h1><Train/>
        <Tap className="gold full" onClick={() => start('letters')}>✦ ぜんぶ おまかせ</Tap>
        <div className="menu-grid">
          <Tap className="blue" onClick={() => start('read')}>🔤 もじ キャッチ</Tap>
          <Tap className="blue" onClick={() => start('word')}>🚄 ことば れんけつ</Tap>
          <Tap className="purple" onClick={() => start('trace')}>✎ レーザー なぞり</Tap>
          <Tap onClick={() => go('practice','なぞりたい もじを えらぼう！')}>🔎 もじを えらぶ</Tap>
        </div>
      </section>}
      {screen === 'practice' && <section className="stack" data-screen="practice">
        <h1>なぞる もじを えらぶ</h1>
        {ranks.map((rank, i) => <div key={i} className="panel">
          <h2>ランク {i + 1}</h2>
          <div className="letter-grid">{rank.map(char => <Tap key={char} scrollable onClick={() => start('trace', char)}>{char}</Tap>)}</div>
        </div>)}
      </section>}
      {screen === 'mission' && mission && <Mission key={`${mission.id}-${index}`} question={mission.questions[index]}
        index={index} onSolve={solve} next={advance} voiceAllowed={save.sound && save.voice}/>}
      {screen === 'finish' && mission && <section className={`finish stack ${finishPhase ? 'finish-fired' : ''}`} data-screen="finish">
        <div><p className="eyeline">ミッション クリア！</p><h1>{mission.mode === 'numbers' ? 'カイザー・ヘンシン！' : 'シンカ・ガッタイ！'}</h1></div>
        <div className="finish-stage">
          {mission.mode !== 'numbers' && <Train className="combine-train"/>}
          {mission.mode !== 'letters' && <div className="finish-turbine turbine" aria-hidden="true"><b>✦</b></div>}
          <Stage save={save}/>
          <div className="ray" aria-hidden="true"/>
          <span className="monster" aria-hidden="true">👾</span>
          <span className="purified" aria-hidden="true">✦</span>
        </div>
        <div className="rewards" role="status">
          <b>⚡ パーツエネルギー ＋{energy.current}</b>
          {result?.newParts.map(part => <span key={`${part.category}:${part.index}`}>🔧 {part.name} ゲット！</span>)}
          {result?.card && <span>📖 {result.card} ゲット！</span>}
          {mission.mode === 'patrol' && <span>★ きょうの スタンプ {currentStamps}こ</span>}
        </div>
        <div className="finish-actions">
          <Tap className="gold finish-replay" disabled={!finishPhase} onClick={() => start(mission.mode, undefined, true)}>
            <span className="finish-icon" aria-hidden="true">🚀</span>もういっかい！
          </Tap>
          <Tap className={`blue${result?.newParts.length ? ' finish-new-part' : ''}`} disabled={!finishPhase} onClick={openRewardHangar}>
            <span className="finish-icon" aria-hidden="true">🔧</span>{result?.newParts.length ? 'ロボに そうび！' : 'ロボ かいぞう'}
          </Tap>
          <Tap className="purple" disabled={!finishPhase} onClick={() => {
            go('home', 'きちへ おかえり！');
            sound.effect('spark');
          }}>
            <span className="finish-icon" aria-hidden="true">🏠</span>きちへ もどる
          </Tap>
        </div>
      </section>}
      {screen === 'dock' && <section className="stack dock" data-screen="dock">
        <h1>おやすみ じゅうでん</h1><Stage save={save}/>
        <div className="panel"><h2>エネルギー まんたん！</h2><p>きょうも ちきゅうを まもったよ。<br/>また あした パトロール しよう！</p></div>
        <Tap className="gold full" onClick={() => go('home')}>きちに かえる ›</Tap>
      </section>}
      {screen === 'hangar' && <section className="hangar stack" data-screen="hangar">
        <div className="hangar-preview">
          <h1>ロボ かいぞう</h1><Stage save={save} pose={pose} onPose={doPose}/>
          <Tap className="gold full" onClick={doPose}>⚡ はっしん テスト</Tap>
        </div>
        <div className="hangar-controls">
          <div className="category-grid">{Object.entries(categoryNames).map(([key, title]) =>
            <Tap key={key} selected={category === key} onClick={() => { setCategory(key as typeof category); sound.say(title); }}>
              <span aria-hidden="true">{categoryIcons[key as keyof typeof categoryIcons]}</span>{title}
            </Tap>)}</div>
          <div className="part-grid">
            {(category === 'emblem' ? emblems(save.name) : parts[category]).map((name, partIndex) => {
              const unlocked = category === 'emblem' || owns(save, category, partIndex);
              const equipped = category === 'emblem' ? save.robot.emblem === name : save.robot[category] === partIndex;
              return <Tap key={name} scrollable selected={equipped} disabled={!unlocked}
                onClick={() => {
                  update(previous => ({ ...previous, robot: { ...previous.robot,
                    [category]: category === 'emblem' ? name : partIndex } }));
                  setPose(previous => previous + 1);
                  sound.effect('equip');
                  sound.say(`${name}、そうび！`);
                }}>{unlocked ? name : `🔒 ${name}`}</Tap>;
            })}
          </div>
        </div>
      </section>}
      {screen === 'book' && <section className="stack" data-screen="book">
        <h1>ロボきち ずかん</h1>
        <div className="book-grid">{cards.map(([icon, name, detail], i) =>
          <Tap scrollable key={name} disabled={i >= save.cardCount} className="book-card" onClick={() => speak(`${name}。 ${detail}`)}>
            <span aria-hidden="true">{i < save.cardCount ? icon : '◈'}</span>{i < save.cardCount ? name : '？？？'}
          </Tap>)}</div>
        {guide && <p className="panel" role="status">{guide}</p>}
      </section>}
      {screen === 'parent' && <Parent save={save} update={update}/>}
    </main>
  </div>;
}
