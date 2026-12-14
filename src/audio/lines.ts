// Every spoken sentence that contains a variable is built here, so the voice pack
// generator (voiceLines.ts) can enumerate exactly what the app will say.
export const numberNames = ['ぜろ','いち','に','さん','よん','ご','ろく','なな','はち','きゅう','じゅう'];

export const lines = {
  dock: (setName: string) =>
    `きょうの エネルギー 100パーセント！ あしたは『${setName}セット』の スペシャルとっきゅうびんが くるよ！ おやすみ〜！`,
  trace: (glyph: string) => `ビームで「${glyph}」を なぞろう！`,
  boss: (name: string, voice: string) => `ボス！ ${name}！ ${voice}`,
  replay: (voice: string) => `よし！ つぎの パトロール、はっしん！ ${voice}`,
  awaken: (name: string) => `${name}、かくせい！`,
  launch: (weapon: string) => `${weapon}、はっしん！`,
  equip: (part: string) => `${part}、そうび！`,
  place: (place: string) => `${place}！`,
  card: (name: string, detail: string) => `${name}。 ${detail}`,
  numberFeedback: (n: number) =>
    n > 5 ? `ご と ${numberNames[n - 5]} で、${numberNames[n]}！` : `${numberNames[n]}こ！`,
  nextCar: (char: string) => `つぎは「${char}」だよ！`,
  lowerRow: (n: number) => `おしい！ うえは 5こ、したは ${n}こ だよ！`,
  findLetter: (char: string) => `おしい！「${char}」を さがそう！`,
  more: (n: number) => `あと ${n}こ！`,
  fewer: (n: number) => `${n}こ けそう！`,
  special: (awakened: string | undefined, move: string) => awakened ? `${awakened}、かくせい！ ${move}` : move,
  capsule: (name: string, message: string, legend: boolean, bonusColor: boolean) =>
    `${legend ? '7こ スタンプ！ レジェンド！ ' : ''}${name}！ ${message}${bonusColor ? ' とくべつないろも ゲット！' : ''}`,
  arrive: (color: string) => `モジカズ・カイザー、${color}、さんじょう！`,
  awakenTitle: (name: string) => `${name} かくせい！！`,
  nextStroke: (n: number) => `いいね！ つぎは ${n}ばん！`,
  complement: (have: number) => `いま ${have}こ！ あと いくつで 10？`,
  pods: (n: number) => `${n}こ の ポッドは どれ？`,
  load: (n: number) => `コアを ${n}こ いれよう！`,
  counted: (n: number, prompt: string) => `${numberNames[n]}！ ${prompt}`,
  read: (char: string, clue: string) => `「${char}」！ ${clue}の「${char}」は どれかな？`,
  word: (word: string) => `「${word}」を れんけつ しよう！`,
  // ひらめき (brain) questions.
  rhythm: (names: readonly string[]) => `${names.join('、')}！`,
  bossScan: (voice: string) => `ボス かいせき！ ${voice}`,
  label: (label: string) => `${label}！`,
};

// Fixed ひらめき sentences. Every value is recorded (see voiceLines.ts).
export const brainLines = {
  menu: 'ひらめきラボ！ すきな あそびを えらぼう！',
  silhouette: 'ぴったり あう パーツは どれ？',
  composeTriangle: 'さんかく ふたつで どれに なる？',
  composeHalf: 'まる はんぶん ふたつで どれに なる？',
  composeSquare: 'しかく ふたつで どれに なる？',
  rotate: 'くるっと まわすと ぴったり はまるのは どれ？',
  mirror: 'のこりの はんぶんは どれ？',
  corners: 'おしい！ かどの かずを みてみよう！',
  round: 'おしい！ かどが ない まるだよ！',
  join: 'おしい！ ふたつを くっつけて みるよ！',
  spin: 'おしい！ くるっと まわして みるよ！',
  flip: 'おしい！ ぱたんと うらがえして みるよ！',
  shapeWin: 'ガシャン！ そうちゃく かんりょう！',
  next: 'つぎに つながる しゃりょうは どれ？',
  hole: 'あいている ところに はいるのは どれ？',
  trace: 'おしい！ ゆびで なぞって いっしょに いおう！',
  grow: 'おしい！ だんだん おおきく なるね！',
  turn: 'おしい！ くるくる まわって いるよ！',
  patternWin: 'ガチャン！ れんけつ かんりょう！ はっしゃ オーライ！',
  glow: 'ひかっている ものを タッチ！',
  // Reward battle (Pilot).
  ready: 'いまだ！ ビームで とどめだ！',
  last: 'ラストチャンス！',
} as const;
