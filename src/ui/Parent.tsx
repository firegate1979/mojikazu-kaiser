import { useState } from 'react';
import { withToday, type Save, updateName } from '../game/save';
import { digits, kana, voiced, type LevelMap, type Profile } from '../learning/curriculum';

const focusOptions: Record<Profile['focus'], string> = {
  patrol: 'ぜんぶおまかせパトロール', numbers: 'かず中心', read: 'もじ読み中心', trace: 'もじ書き中心',
};

function Map({ label, items, levels }: { label: string; items: string[]; levels: LevelMap }) {
  return <section className="level-map">
    <h3>{label}</h3>
    <div>{items.map(char => {
      const level = levels[char] ?? 0;
      return <span key={char} data-level={level} aria-label={`${char}、定着 ${level} / 2`}>{char}<small>{level}</small></span>;
    })}</div>
  </section>;
}
export function Parent({ save, update }: { save: Save; update: (fn: (previous: Save) => Save) => void }) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState(false);
  const [[left, right]] = useState(() => [3 + Math.floor(Math.random() * 5), 4 + Math.floor(Math.random() * 5)]);
  const today = withToday(save);
  if (!open) return <section className="stack parent" data-screen="gate">
    <h1>おうちのひと</h1>
    <form className="panel gate" onSubmit={event => {
      event.preventDefault();
      if (Number(answer.normalize('NFKC')) === left * right) setOpen(true);
      else setHint(true);
    }}>
      <label htmlFor="gate-answer">{left} × {right} ＝ ？</label>
      <input id="gate-answer" value={answer} onChange={event => setAnswer(event.target.value)} inputMode="numeric" autoComplete="off"/>
      <button type="submit" className="tap gold">ひらく</button>
      {hint && <p role="status">もう一度お試しください。</p>}
    </form>
  </section>;
  return <section className="stack parent" data-screen="settings">
    <h1>おうちのひと</h1>
    {save.distance < 40 && <button className="utility" aria-pressed={!!save.rival}
      onClick={() => update(prev => ({ ...prev, rival: !prev.rival }))}>
      ⚡ ダークカイザー決戦を解放　{save.rival ? 'ON' : 'OFF'}
    </button>}
    <div className="panel settings">
      <h2>学習の記録</h2>
      <p>今日 {today.stamps}回（約{today.stamps * 2}分） ／ 累計 {save.plays}回（約{save.plays * 2}分）</p>
      <p>学習1回を2分として推定。テスト操縦は別に今日{today.tests}回、累計{save.totalTests}回。</p>
      <h3>⚡ パッと見 フルチャージ率</h3>
      <p>数量と数字を選ぶ問題で、初回に正解した速さの目安です。1〜4は2.5秒以内、5〜10は3.5秒以内。集計開始後の成功数／解答数を表示します。</p>
      <div className="quick-grid">{digits.slice(1).map(n => {
        const { fast, seen } = save.quick[n] ?? { fast: 0, seen: 0 };
        return <span key={n}><b>{n}</b> {seen ? Math.round(100 * fast / seen) + '%' : '—'}
          <progress max={seen || 1} value={fast}/><small>{fast} / {seen}</small></span>;
      })}</div>
    </div>
    <div className="panel settings">
      <h2>おなまえヒーロー</h2>
      <label>おなまえ（ひらがな）<input autoComplete="off" key="name" defaultValue={save.name} maxLength={24}
        onBlur={event => {
          update(previous => updateName(previous, event.target.value));
          event.target.value = updateName(save, event.target.value).name;
        }}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur(); }}/></label>
      <p>名前の文字が優先して出題されます。頭文字は格納庫で胸のエンブレムにできます。</p>
      <label>伸ばしたいモード
        <select value={save.focus} onChange={event => update(previous => ({ ...previous, focus: event.target.value as Profile['focus'] }))}>
          {Object.entries(focusOptions).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select>
      </label>
      <h3>得意な文字</h3>
      <p>最初は五十音の先頭20文字を選んであります。お子さまに合わせて選び直せます。</p>
      <div className="known-grid">{kana.map(char =>
        <button type="button" key={char} aria-pressed={save.known.includes(char)}
          onClick={() => update(previous => ({ ...previous, known: previous.known.includes(char)
            ? previous.known.filter(item => item !== char) : [...previous.known, char] }))}>{char}</button>)}</div>
    </div>
    <div className="panel settings">
      <h2>音と遊ぶ時間</h2>
      {([['bgmOn','BGM'], ['seOn','こうかおん'], ['voice','こえ（よみあげ）']] as const).map(([key,label]) =>
        <label className="toggle-row" key={key}>{label} {save[key] ? 'ON' : 'OFF'}
          <input type="checkbox" checked={save[key]} onChange={event =>
            update(previous => ({ ...previous, [key]: event.target.checked }))}/>
        </label>)}
      <label>BGM音量 <input type="range" min="0" max="1" step=".05" value={save.bgm} onChange={event =>
        update(previous => ({ ...previous, bgm: Number(event.target.value) }))}/></label>
      <label>効果音の音量 <input type="range" min="0" max="1" step=".05" value={save.se} onChange={event =>
        update(previous => ({ ...previous, se: Number(event.target.value) }))}/></label>
      <label className="toggle-row">エフェクトひかえめ<input type="checkbox" checked={save.reducedFx} onChange={event =>
        update(previous => ({ ...previous, reducedFx: event.target.checked }))}/></label>
      <label>1日のミッション上限<select value={save.limit} onChange={event =>
        update(previous => ({ ...previous, limit: Number(event.target.value) as Save['limit'] }))}>
        <option value="0">せいげんなし（なんどでも）</option><option value="3">3かい</option>
        <option value="5">5かい</option><option value="10">10かい</option></select></label>
      <label className="toggle-row">目の休憩（10秒）<input type="checkbox" disabled={save.limit === 0}
        checked={save.limit !== 0 && save.eyeBreak} onChange={event =>
        update(previous => ({ ...previous, eyeBreak: event.target.checked }))}/></label>
      <p>目安は、かず・もじ・パトロール・テスト操縦の合計です。ごほうび操縦の追加消費はありません。ボス初勝利はセット部品確定。スタンプ7日ごとにレジェンドが届きます。通常は銀65％、金28％、虹7％。初回の特急便は金70％、虹30％です。新しいパーツが4回続けて出なかったときは次の通常カプセルで未所持が出ます（通常排出の全パーツ所持後を除く）。セットが3/4のまま5個開けると、次は最後のパーツが優先されます。同時に複数のセットが対象になった場合は順番に届きます。</p>
    </div>
    <div className="panel">
      <h2>定着マップ</h2><p>0 これから ／ 1 練習済み ／ 2 定着</p>
      <Map label="数字と数の感覚" items={Array.from({length:21}, (_,i)=>String(i))} levels={save.numbers}/>
      <Map label="もじ読み" items={[...kana, ...voiced]} levels={save.read}/>
      <Map label="もじ書き・数字書き" items={[...kana, ...digits]} levels={save.trace}/>
    </div>
  </section>;
}
