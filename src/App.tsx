import { StagePicker } from './ui/StagePicker';
import { stageFor, visit, type Arena } from './game/stages';
import { View, Zukan3D, Hangar3D, HomeRobo3D } from './three/View';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sound } from './audio/sound';
import { createMission, ranks, type Mode, type Question } from './learning/curriculum';
import { awakenedBoss, rivalStage, rivalUnlocked, cards, isBoss, roster, station, type Station } from './game/routes';
import { RouteLabel, RouteMap } from './ui/RouteMap';
import { Enemy } from './ui/Enemy';
import { Pilot } from './ui/Pilot';
import { collect, completeMission, dailyLimitReached, dayKey, emblems, equippedStars, owns, parts, partStars, persist, readSave, todaySeries, tomorrowKey, withToday, type Category, type Save } from './game/save';
import { HapticButton as Tap } from './ui/HapticButton';
import { BattleMission } from './ui/BattleMission';
import { Capsule } from './ui/Capsule';
import type { CapsuleDrop } from './game/gacha';
import { Train } from './ui/Train';
import { awakenedName, awakenedSet, recommendedSet } from './game/sets';
import { EyeBreak, SetProgress, StampCard } from './ui/Daily';
import { Theater } from './ui/Theater';
import { Parent } from './ui/Parent';

type Screen = 'pilot' | 'test' | 'map' | 'title' | 'home' | 'letters' | 'mission' | 'capsule' | 'theater' | 'break' | 'finish' | 'hangar' | 'book' | 'parent' | 'dock' | 'practice';
const categoryNames = { head: 'あたま', wing: 'つばさ', weapon: 'みぎうで', shield: 'たて', color: 'いろ', emblem: 'むね' };
const categoryIcons = { head: '♛', wing: '◭', weapon: '⚔', shield: '⬟', color: '◉', emblem: '★' };

function Stage({ save, pose, onPose, reduced, focus }: { focus?: Category; save: Save; pose?: number; onPose?: () => void; reduced: boolean }) {
  const stars = equippedStars(save);
  return <div className="robot-stage">
    <div className="stage-rings" aria-hidden="true" />
    <View>
      <HomeRobo3D focus={focus} reduced={reduced} robot={save.robot} stars={stars} pose={pose ?? 0}/>
    </View>
    {onPose && <button type="button" className="pose-trigger" aria-label="カイザーの きめポーズ" onClick={onPose}/>}
  </div>;
}

export default function App() {
  const [save, setSave] = useState(readSave);
  const saveRef = useRef(save);
  const [screen, setScreen] = useState<Screen>('title');
  const content = useRef<HTMLElement>(null);
  const [card, setCard] = useState<number>();
  const [pose, setPose] = useState(0);
  const [category, setCategory] = useState<Category | 'emblem'>('head');
  const [guide, setGuide] = useState('');
  const [mission, setMission] = useState<{ arena: Arena; picked: boolean; mode: Mode; questions: Question[]; id: number; variant: number; trip?: Station }>();
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Omit<ReturnType<typeof completeMission>, 'save'>>();
  const [movie, setMovie] = useState({ gallery: false, run: 0 });
  const [capsuleIndex, setCapsuleIndex] = useState(0);
  const [systemReduced, setSystemReduced] = useState(false);
  const energy = useRef(0);
  const serial = useRef(0);
  const completed = useRef(false);

  function update(change: (previous: Save) => Save) {
    const changed = change(saveRef.current);
    const current = changed.robot === saveRef.current.robot ? changed : collect(changed);
    saveRef.current = current;
    persist(current);
    setSave(current);
    return current;
  }

  useLayoutEffect(() => { if (content.current) content.current.scrollTop = 0; }, [screen, index]);
  useEffect(() => {
    sound.configure(save);
  }, [save.sound, save.voice, save.bgm, save.se, save.bgmOn, save.seOn]);
  useEffect(() => sound.listen(), []);

  useEffect(() => {
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!preference) return;
    const sync = () => setSystemReduced(preference.matches);
    sync();
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  function speak(text: string, enqueue = false) {
    setGuide(text);
    sound.say(text, enqueue);
  }

  function go(destination: Screen, announcement = '', boss = false, arena = mission?.arena) {
    if (destination !== 'capsule') sound.stopVoice();
    sound.stopLaser();
    // Theater starts its one-shot on mount using the same clock as the 3D cues.
    if (destination !== 'theater') {
      const battle = destination === 'mission' || destination === 'pilot';
      const track = battle && (boss || arena === 'dark-orbit') ? 'boss'
        : destination === 'pilot' ? 'pilot'
        : destination === 'mission' || destination === 'test' ? 'belt'
        : destination === 'capsule' || destination === 'book' ? 'capsule' : 'base';
      sound.music(track, { stage: arena });
    }
    setPose(0);
    setCard(undefined);
    setScreen(destination);
    if (announcement) speak(announcement);
    else setGuide('');
  }

  function openDock(current = saveRef.current) {
    const tomorrow = recommendedSet(current.owned, tomorrowKey());
    go('dock', `きょうの エネルギー 100パーセント！ あしたは『${tomorrow.name}セット』の スペシャルとっきゅうびんが くるよ！ おやすみ〜！`);
  }

  function openTheater(gallery: boolean) {
    setMovie(previous => ({ gallery, run: previous.run + 1 }));
    go('theater', '', !gallery && !!mission?.trip?.boss, gallery ? stageFor(saveRef.current) : mission?.arena);
  }

  function start(mode: Mode, glyph?: string, replay = false, distance?: number) {
    const current = saveRef.current.day === dayKey() ? saveRef.current : update(withToday);
    if (dailyLimitReached(current)) {
      openDock(current);
      return;
    }
    if (distance === rivalStage.distance && !rivalUnlocked(current)) return;
    const trip = mode !== 'patrol' ? undefined
      : distance === rivalStage.distance ? rivalStage : station(distance ?? current.distance);
    const line = trip?.line ?? station(current.distance).line;
    const questions = createMission(mode, current, current.plays, Math.random, line, trip?.boss);
    if (glyph) {
      const prompt = `ビームで「${glyph}」を なぞろう！`;
      const existing = questions.findIndex(question => question.value === glyph);
      if (existing >= 0) [questions[0], questions[existing]] = [questions[existing], questions[0]];
      else questions[0] = { kind: 'trace', value: glyph, prompt, voice: prompt };
    }
    const arena = stageFor(current, trip);
    update(previous => visit(previous, arena));
    setMission({ arena, picked: !!current.stagePick && trip?.enemy !== 32, mode, questions, id: ++serial.current, trip, variant: trip?.enemy ?? [2,4,6,8][current.plays % 4] });
    setIndex(0);
    energy.current = 0;
    completed.current = false;
    go('mission', trip?.boss ? `ボス！ ${cards[trip.enemy][1]}！ ${questions[0].voice}` : replay ? `よし！ つぎの パトロール、はっしん！ ${questions[0].voice}` : questions[0].voice, trip?.boss, arena);
    sound.effect(replay ? 'launch' : 'charge');
  }

  function openLetters() {
    if (dailyLimitReached(saveRef.current)) openDock();
    else go('letters', 'もじレーザー！ すきな あそびを えらぼう！');
  }

  function equipReward({ category, index }: CapsuleDrop) {
    const next = update(previous => ({ ...previous, robot: { ...previous.robot, [category]: index } }));
    setCategory(category);
    setPose(n => n + 1);
    sound.effect('dock');
    const complete = awakenedSet(next.robot);
    sound.say(complete ? awakenedName(complete) + '、かくせい！' : 'パーツを そうび したぞ！');
  }

  function solve(first: boolean, charge: 1 | 2 | 4) {
    if (!mission) return;
    const question = mission.questions[index];
    energy.current += charge;
    if (question.kind === 'word') return;
    const domain = question.kind === 'trace' ? 'trace' : typeof question.value === 'number' ? 'numbers' : 'read';
    const key = question.kind === 'complement' ? 'to10-' + question.value : String(question.value);
    update(previous => {
      const levels = { ...previous[domain] };
      levels[key] = Math.min(2, (levels[key] ?? 0) + (first || !levels[key] ? 1 : 0));
      let quick = previous.quick;
      if ((question.kind === 'count' || question.kind === 'pods') && question.value > 0) {
        const stats = quick[key] ?? { seen: 0, fast: 0 };
        quick = { ...quick, [key]: { seen: stats.seen + 1, fast: stats.fast + Number(charge === 4) } };
      }
      return { ...withToday(previous), quick, [domain]: levels };
    });
  }

  function advance(afterCharge = false) {
    if (!mission || index >= mission.questions.length - 1) return;
    setIndex(index + 1);
    speak(mission.questions[index + 1].voice, afterCharge);
  }

  function finishBattle() {
    if (!mission || completed.current) return;
    completed.current = true;
    const { save: nextSave, ...reward } = completeMission(saveRef.current, energy.current, Math.random, dayKey(), mission.trip);
    update(() => nextSave);
    setCapsuleIndex(0);
    setResult(reward);
    openTheater(false);
  }

  const doPose = () => {
    setPose(previous => previous + 1);
    sound.effect('bigclank');
    sound.effect('transform');
    sound.say(awakened ? awakenedName(awakened) + '、かくせい！' : parts.weapon[save.robot.weapon] + '、はっしん！');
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
  const todayRuns = save.day === dayKey() ? save.todayRuns : 0;

  const reduced = save.reducedFx || systemReduced;
  const awakened = awakenedSet(save.robot);
  const tomorrow = recommendedSet(save.owned, tomorrowKey());
  const reward = result?.drops[capsuleIndex];
  const canEquip = reward && save.robot[reward.category] !== reward.index;
  const here = station(save.distance);
  const picker = <StagePicker save={save} pick={id => update(previous => ({
    ...withToday(previous), stagePick: id ? {id,day: dayKey()} : undefined
  }))}/>;
  if (screen === 'pilot' || screen === 'test') {
    const test = screen === 'test';
    return <div className="app" data-reduced={reduced || undefined}>
      <Pilot arena={test ? stageFor(save,here) : mission!.arena} save={save} reduced={reduced} test={test} trip={test ? here : mission!.trip!}
        register={id => { if (!test) update(previous => collect(previous, id)); }}
        exit={() => {
          if (!test) go('capsule');
          else if (dailyLimitReached(saveRef.current)) openDock();
          else go('hangar');
        }}/>
    </div>;
  }
  if (screen === 'theater') return <div className="app theater-app" data-reduced={reduced || undefined}>
    <Theater arena={movie.gallery ? stageFor(save) : mission!.arena} key={movie.run} robot={save.robot} stars={equippedStars(save)} reduced={reduced}
      full={movie.gallery || Boolean(result?.fullMovie)} gallery={movie.gallery}
      onExit={() => {
        if (movie.gallery) go('hangar');
        else if (mission?.trip) go('pilot', mission.trip.boss ? 'ボスに とどめだ！ ひっさつ こうせん！' : 'そうじゅう スタート！ そらを タップで ジャンプ！', mission.trip.boss);
        else go('capsule');
      }} onReplay={() => openTheater(true)}/>
  </div>;

  return <div className="app" data-reduced={reduced || undefined}>
    <header className="topbar">
      <div className="top-left">
        {screen === 'title' || screen === 'home'
          ? <div className="brand"><span aria-hidden="true">✦</span><b>モジカズ・ベース<small>3D v6.0</small></b></div>
          : <button className="utility back" onClick={() => go(screen === 'practice' ? 'letters' : 'home')}>‹ {screen === 'practice' ? 'もじ' : 'きち'}</button>}
      </div>
      {screen === 'home' && <button className="utility gear" aria-label="おうちのひと" onClick={() => go('parent')}>⚙</button>}
      <button className="utility audio" aria-pressed={save.sound} onClick={toggleSound}>{save.sound ? '🔊 おと ON' : '🔇 おと OFF'}</button>
    </header>
    <main ref={content} className={`content content-${screen}`}>
      {screen === 'title' && <section className="title-screen" data-screen="title">
        <div className="title-head"><p className="eyeline">へんしん ＆ シンカ合体！</p><h1>モジカズ<span>・</span><br/>カイザー</h1><p className="subtitle">もじかず ロボきち</p></div>
        <Stage save={save} reduced={reduced}/>
        <Tap className="gold launch full" onClick={() => { sound.unlock(); go('home', 'モジカズ・ベースへ ようこそ！'); }}>⚡ はっしん！ <span aria-hidden="true">›</span></Tap>
      </section>}
      {screen === 'home' && <section className="home-screen" data-screen="home">
        <div className="home-hero">
          <div className="home-heading">
            <h1>{save.name ? `${save.name} カイザー` : 'ロボきち'}</h1>
          </div>
          <Stage save={save} reduced={reduced} pose={pose} onPose={doPose}/>
          {picker}
          <div className="stamps">
            <i className="earned" aria-hidden="true">★</i>
            <span>きょうの パトロール <b>{todayRuns}かい クリア！</b></span>
          </div>
        </div>
        <div className="home-actions">
          <Tap className="map-link" onClick={() => go('map', 'いきたい えきを タップ！')}><RouteLabel trip={here}/></Tap>
          <StampCard days={save.stampDays} series={todaySeries(save)}/>
          <Tap className="gold patrol full" onClick={() => start('patrol')}><span className="action-icon">🌈</span>きょうの パトロール！</Tap>
          <div className="menu-grid">
            <Tap className="blue" onClick={() => start('numbers')}><span className="action-icon">⚡</span>かず チャージ</Tap>
            <Tap className="purple" onClick={openLetters}><span className="action-icon">✎</span>もじ レーザー</Tap>
            <Tap onClick={() => go('hangar','ロボの パーツを かえてみよう！')}><span className="action-icon">⚙</span>ロボ かいぞう</Tap>
            <Tap onClick={() => go('book','あつめた なかまたちを みよう！')}><span className="action-icon">📖</span>ずかん</Tap>
          </div>
        </div>
      </section>}
      {screen === 'map' && <RouteMap picker={picker} save={save} start={distance => start('patrol', undefined, false, distance)}/>}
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
      {screen === 'mission' && mission && <BattleMission arena={mission.arena} picked={mission.picked} key={mission.id} question={mission.questions[index]}
        awakenedBoss={awakenedBoss(mission.trip)} index={index} variant={mission.variant} robot={save.robot} stars={equippedStars(save)}
        onSolve={solve} next={advance} finish={finishBattle} voiceAllowed={save.sound && save.voice}
        reduced={reduced}/>}
      {screen === 'capsule' && result && <Capsule preview={<Stage save={save} reduced={reduced} pose={pose} focus={reward?.category}/>} key={capsuleIndex} drop={result.drops[capsuleIndex]}
        index={capsuleIndex} total={result.drops.length}
        owned={[...result.ownedBefore, ...result.drops.slice(0, capsuleIndex).map(drop => drop.key)]} equip={() => equipReward(result.drops[capsuleIndex])}
        next={() => {
          if (capsuleIndex + 1 < result.drops.length) { setPose(0); setCapsuleIndex(capsuleIndex + 1); }
          else go('finish', 'ミッション クリア！');
        }}/>}
      {screen === 'finish' && mission && <section className="finish stack" data-screen="finish">
        <div><p className="eyeline">ミッション クリア！</p><h1>{mission.mode === 'numbers' ? 'カイザー・ヘンシン！' : 'シンカ・ガッタイ！'}</h1></div>
        <div className="finish-stage"><Stage save={save} reduced={reduced} pose={pose} focus={reward?.category}/></div>
        <div className="rewards" role="status">
          <b>⚡ パーツエネルギー ＋{energy.current}</b>
          {result?.card && <span>📖 {result.card} ゲット！</span>}
          {canEquip ? <button className="reward-equip" onClick={() => equipReward(reward)}>🔧 ロボにそうび！ {reward.name}</button>
            : <span>メカカプセルゲージ {save.capsuleGauge} / 8</span>}
          <span>★ きょうの スタンプ {currentStamps}こ</span>
        </div>
        <div className="finish-actions">
          <Tap className="gold finish-replay" onClick={() => {
            const current = saveRef.current;
            if (current.limit !== 0 && current.eyeBreak && !dailyLimitReached(current)) go('break', 'まどの そとの とおくを みて、5 かぞえよう！');
            else start(mission.mode, undefined, true, mission.trip?.enemy === 32 ? -1 : undefined);
          }}>
            <span className="finish-icon" aria-hidden="true">🚀</span>もういっかい！
          </Tap>
          <Tap className="blue" onClick={() => go('hangar', 'ロボの パーツを かえてみよう！')}>
            <span className="finish-icon" aria-hidden="true">🔧</span>ロボ かいぞう
          </Tap>
          <Tap className="purple" onClick={() => {
            go('home', 'きちへ おかえり！');
            sound.effect('spark');
          }}>
            <span className="finish-icon" aria-hidden="true">🏠</span>きちへ もどる
          </Tap>
        </div>
      </section>}
      {screen === 'break' && mission && <EyeBreak next={() => start(mission.mode, undefined, true, mission.trip?.enemy === 32 ? -1 : undefined)}/>}
      {screen === 'dock' && <section className="stack dock" data-screen="dock">
        <div className="dock-charge">
          <h1>おやすみ ドック</h1>
          <div className="dock-bed"><Stage save={save} reduced={reduced}/><span aria-hidden="true">Zzz…</span></div>
          <p>きょうの エネルギー <strong>100%</strong></p>
        </div>
        <div className="dock-next">
          <div className="panel dock-preview">
            <div className="dock-badge" aria-hidden="true">{tomorrow.icon}</div>
            <div><h2>あしたの よこく</h2><p>{tomorrow.name}セットの<br/>スペシャルとっきゅうびん！</p></div>
          </div>
          <Tap className="gold full" onClick={() => go('home')}>きちに かえる ›</Tap>
        </div>
      </section>}
      {screen === 'hangar' && <section className="hangar stack" data-screen="hangar">
        <div className="hangar-preview">
          <Tap className="test-trigger" onClick={() => {
            if (dailyLimitReached(saveRef.current)) { speak('あした パトロールで そうじゅう しよう！'); return; }
            update(previous => {
              const today = withToday(previous);
              return { ...today, tests: today.tests + 1, totalTests: today.totalTests + 1 };
            });
            go('test', 'テスト そうじゅう！', false, stageFor(save,here));
          }}>{dailyLimitReached(save) ? 'あした パトロールで そうじゅう しよう！' : '🕹️ テストそうじゅう'}</Tap>
          <View>
            <Hangar3D reduced={reduced} robot={save.robot} stars={equippedStars(save)} pose={pose} onPose={doPose}/>
          </View>
          <Tap className="gold full theater-trigger" onClick={() => openTheater(true)}>🎬 がったいムービー</Tap>
          {awakened && <p className="awakening-label">✨ {awakenedName(awakened)} かくせい！！</p>}
        </div>
        <div className="hangar-controls">
          <div className="category-grid">{Object.entries(categoryNames).map(([key, title]) =>
            <Tap key={key} selected={category === key} onClick={() => { setCategory(key as typeof category); sound.say(title); }}>
              <span aria-hidden="true">{categoryIcons[key as keyof typeof categoryIcons]}</span>{title}
            </Tap>)}</div>
          <div className="part-grid">
            {(category === 'emblem' ? emblems(save.name) : parts[category]).map((name, partIndex) => {
              const unlocked = category === 'emblem' || owns(save, category, partIndex);
              const stars = category === 'emblem' ? 1 : partStars(save, category, partIndex);
              const equipped = category === 'emblem' ? save.robot.emblem === name : save.robot[category] === partIndex;
              return <Tap key={partIndex} scrollable selected={equipped} disabled={!unlocked}
                onClick={() => {
                  const next = update(previous => ({ ...previous, robot: { ...previous.robot,
                    [category]: category === 'emblem' ? name : partIndex } }));
                  setPose(previous => previous + 1);
                  sound.effect('dock');
                  const complete = awakenedSet(next.robot);
                  sound.say(complete ? `${awakenedName(complete)}、かくせい！` : `${name}、そうび！`);
                }}>{unlocked ? name : `🔒 ${name}`}{unlocked && stars > 1 && <small className="part-stars">{'★'.repeat(stars)}</small>}</Tap>;
            })}
          </div>
          <SetProgress owned={save.owned}/>
        </div>
      </section>}
      {screen === 'book' && <section className="stack" data-screen="book">
        <h1>ロボきち ずかん　{save.collected.length} / {cards.length}</h1>
        <div className="book-grid">{cards.map(([icon, name, detail], i) =>
          <Tap scrollable key={name} className={save.collected.includes(i) && isBoss(i) ? 'book-card medal' : 'book-card'} onClick={() => { setCard(i); speak(save.collected.includes(i) ? `${name}。 ${detail}` : "ひみつだよ！"); }}>
            {save.collected.includes(i) && (isBoss(i) || roster.some(group => group.includes(i)))
              ? <Enemy variant={i}/>
              : <span aria-hidden="true">{save.collected.includes(i) ? icon : '◈'}</span>}
            {save.collected.includes(i) ? name : '？？？'}
          </Tap>)}</div>
        {card !== undefined && <View><Zukan3D card={card} unlocked={save.collected.includes(card)} reduced={reduced}
          close={() => { setCard(undefined); sound.stopVoice(); }}/></View>}
      </section>}
      {screen === 'parent' && <Parent save={save} update={update}/>}
    </main>
  </div>;
}
