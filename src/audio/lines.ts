// Every spoken sentence that contains a variable is built here, so the voice pack
// generator (voiceLines.ts) can enumerate exactly what the app will say.
export const numberNames = ['ぜろ','いち','に','さん','よん','ご','ろく','なな','はち','きゅう','じゅう'];

const counters = ['','いっこ','にこ','さんこ','よんこ','ごこ','ろっこ','ななこ','はっこ','きゅうこ','じゅっこ'];
export const foundationLines = {
  insert: 'ここに、いれて！',
  predict: 'あと いくつで まんたん？',
  hidden: 'あと いくつ？',
  exact: 'ぴったり！',
  open: 'ここ、あいてるよ',
  findNumeral: 'いくつ あるかな？',
  findQuantity: 'この かずは どれ？',
  again: 'もういちど えらぼう！',
  count: (n: number) => ['','いーち！','にー！','さーん！'][n] ?? numberNames[n] + '！',
  spare: (n: number) => n === 1 ? 'ひとつ あまったね' : counters[n] + ' あまったね',
  done: (n: number) => counters[n] + ' いれたら まんたん！ あと ' + counters[n] + ' だったね',
};

const teenNames = ['じゅういち','じゅうに','じゅうさん','じゅうよん','じゅうご','じゅうろく','じゅうなな','じゅうはち','じゅうきゅう','にじゅう'];
const namesToTwenty = [...numberNames, ...teenNames];
const quantityCounter = (n: number) => counters[n] || (n === 20 ? 'にじゅっこ' : 'じゅう' + counters[n - 10]);

export const quantityLines = {
  compare: 'ならべて くらべよう！',
  listenForNumber: 'きこえた かずを えらぼう！',
  name: (n: number) => namesToTwenty[n] + '！',
  count: (n: number) => n <= 3 ? foundationLines.count(n) : n === 4 ? 'よーん！' : namesToTwenty[n] + '！',
  total: (n: number) => 'ぜんぶで ' + quantityCounter(n) + '！',
  group: (n: number): string => n <= 10 ? lines.numberFeedback(n)
    : n === 20 ? 'じゅう と じゅう で、にじゅう！' : 'じゅう と ' + numberNames[n - 10] + ' で、' + namesToTwenty[n] + '！',
};

export const numeralLines = {
  explore: 'すうじを タッチ！',
  touch: 'さわって きいて、もういちど おしてね！',
  wrong: (n: number) => `それは「${n}」。`,
  guide: (n: number) => `「${n}」は こっち！`,
  feedback: (n: number) => n > 5 ? quantityLines.group(n) : quantityLines.name(n),
};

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
  // 📡 スキャン / ⚡ メモリー (v6.5).
  nth: (from: 'まえ' | 'うえ', n: number) => `${from}から ${n}ばんめは どれ？`,
  countFrom: (from: 'まえ' | 'うえ') => `${from}から かぞえよう！`,
  counting: (n: number) => `${numberNames.slice(1, n + 1).join('、')}！`,
  nthWin: (n: number) => `${n}ばんめ！`,
  heard: (a: string, b: string) => `${a}と ${b}を おしてね！`,
  // 🌀 めいろ (v6.7): numbered stops ①②③.
  mazeFirst: (n: number) => `さきに ${n} だよ！`,
  mazeCleared: (n: number) => `${n}、クリア！`,
  // ⭐ てんつなぎ (v6.8): numbers 1–20 are plain, kana are quoted like the letter games.
  dotStart: (label: string) => `${/^\d+$/.test(label) ? label : `「${label}」`}から じゅんばんに つなごう！`,
  dotNext: (label: string) => /^\d+$/.test(label) ? `つぎは ${label} だよ！` : `つぎは「${label}」だよ！`,
  dotWin: (name: string) => `${name} かんせい！ ピカーン！`,
  // 🧩 タングラム (v6.9).
  tangramLeft: (n: number) => `あと ${n}まい！`,
  tangramWin: (name: string) => `ガシャーン！ ${name} かんせい！`,
};

// Fixed ひらめき sentences. Every value is recorded (see voiceLines.ts).
export const brainLines = {
  menu: 'ひらめきラボ！ すきな あそびを えらぼう！',
  silhouette: 'ぴったり あう パーツは どれ？',
  composeTriangle: 'さんかく ふたつで どれに なる？',
  composeHalf: 'まる はんぶん ふたつで どれに なる？',
  composeSquare: 'しかく ふたつで どれに なる？',
  composeRobo: 'あたまと からだを がったい！ どれに なる？',
  composeTrain: 'しゃりょうを れんけつ！ どれに なる？',
  mirrored: 'おしい！ それは かがみに うつした かたち だよ！',
  rotate: 'くるっと まわすと ぴったり はまるのは どれ？',
  mirror: 'のこりの はんぶんは どれ？',
  corners: 'おしい！ かどの かずを みてみよう！',
  round: 'おしい！ かどが ない まるだよ！',
  join: 'おしい！ ふたつを くっつけて みるよ！',
  spin: 'おしい！ くるっと まわして みるよ！',
  flip: 'おしい！ ぱたんと うらがえして みるよ！',
  foldBack: 'ぱたんと うらがえして みるよ！',
  shapeWin: 'ガシャン！ そうちゃく かんりょう！',
  next: 'つぎに つながる しゃりょうは どれ？',
  hole: 'あいている ところに はいるのは どれ？',
  trace: 'おしい！ ゆびで なぞって いっしょに いおう！',
  grow: 'おしい！ だんだん おおきく なるね！',
  turn: 'おしい！ くるくる まわって いるよ！',
  patternWin: 'ガチャン！ れんけつ かんりょう！ はっしゃ オーライ！',
  glow: 'ひかっている ものを タッチ！',
  miss: 'おしい！',
  // 📡 スキャン: くらべる / なんばんめ / なかまはずれ.
  long: 'いちばん ながいのは どれ？',
  short: 'いちばん みじかいのは どれ？',
  tall: 'いちばん たかいのは どれ？',
  big: 'いちばん おおきいのは どれ？',
  small: 'いちばん ちいさいのは どれ？',
  heavy: 'おもいのは どっち？',
  align: 'おしい！ はしを そろえて くらべよう！',
  tops: 'おしい！ てっぺんを くらべて みよう！',
  sizes: 'おしい！ よく みて くらべよう！',
  seesaw: 'おしい！ したに さがった ほうが おもいよ！',
  nextTo: 'カイザーの となりは どれ？',
  beside: 'おしい！ カイザーの すぐ よこだよ！',
  rightOf: 'カイザーの みぎに いるのは どれ？',
  redHand: 'おしい！ あかい てが ある ほうが みぎだよ！',
  odd: 'ひとつだけ ちがうのは どれ？',
  family: 'おしい！ おなじ なかまが ジャンプするよ！',
  scanWin: 'スキャン かんりょう！',
  // ⚡ メモリー.
  watch: 'よく みててね！',
  tapLit: 'ひかった ところを おしてね！',
  tapOrder: 'ひかった じゅんばんに おしてね！',
  again: 'おしい！ もういちど ひかるよ！',
  sayAgain: 'おしい！ もういちど いうよ！',
  memoryWin: 'バリア かいじょ！',
  // 🌀 シンカレール・めいろ (v6.7).
  maze: 'しんかんせんに ゆびを おいて、みちを なぞってね！',
  mazeTraps: 'かいじゅうと こうじちゅうを よけて ゴールへ！',
  mazeCore: 'コアを とってから ゴールへ いこう！',
  mazeOrder: '1、2、3の じゅんばんに とおって ゴール！',
  mazeDead: 'おっと いきどまり！ もどってみよう！',
  mazeResume: 'ここから つづきを はしろう！',
  mazeRing: 'わかれみちで とまるよ！ ひかる わっかを タップしてね！',
  mazeIdle: 'ひかる わっかの ほうへ すすもう！',
  mazeStar: 'スター ゲット！',
  mazeCoreGot: 'コア ゲット！ ゲートが ひらいたよ！',
  mazeLocked: 'さきに コアを とってこよう！',
  mazeAllStops: 'ぜんぶ とおった！ ゴールへ いこう！',
  mazeWin: 'ガッタイ・ゲート つうか！ しゅっぱつ しんこう！',
  mazePerfect: 'イッパツ・ルート！',
  // ⭐ シンカ・メカ点つなぎ (v6.8).
  dotsWhat: 'なにが できるかな？',
  dotsPerfect: 'イッパツ・レーザー かんせい！',
  dotsLess: 'つぎは ガイド すくなめで いってみよう！',
  // 🧩 カイザー・メカ・タングラム (v6.9).
  tangram: 'かげに ぴったり はめよう！',
  tangramTap: 'ピースを タップすると クルッと まわるよ！',
  tangramShadow: 'せんが きえた かげだよ！',
  tangramSnap: 'カチャッ！ ピッタリ！',
  tangramTurn: 'おしい！ クルッと まわしてみよう！',
  tangramHint1: 'ひかった ところに はまる ピースを さがそう！',
  tangramHint2: 'この むきで はまるよ！',
  tangramHint3: 'いっしょに はめたよ！',
  tangramPick: 'かげを タップすると とんでいくよ！',
  tangramNoGuide: 'つぎは ガイドなしで ちょうせん！',
  tangramPerfect: 'ノーヒント クリア！',
  // Reward battle (Pilot).
  ready: 'いまだ！ ビームで とどめだ！',
  last: 'ラストチャンス！',
} as const;

// Board announcements are recorded sentence by sentence.
export const sugorokuLines = {
  launch: 'てつどう ぱとろーる！',
  roll: 'さいころを ふろう！',
  branch: 'どっちの せんろへ いく？',
  rock: 'いわだ！ ちょっと もどろう！',
  repair: 'いわを かたづけたよ！',
  mist: 'もやだよ。 ゆっくり すすもう！',
  monster: 'かいじゅうだ！ へんしん！',
  deploy: 'カイザー、へんけい！',
  turntable: 'おなじ むきに まわして、わくに はめよう！',
  lock: 'ふたつ といて、せんろを あけよう！',
  final: 'さいごの えきだ！',
  complete: 'じゅんび できた！ がったい しよう！',
} as const;

// v7.1: each pip is a separate clip. Express can extend a roll by two steps.
function diceCount(step: number): string {
  return Number.isInteger(step) && step >= 1 && step <= 6 ? `${numberNames[step]}！` : '';
}
const stopHere = 'ここで とまるよ！';
function diceLanding(face: number, steps: number, willResume = false): string {
  if (face === 0 && steps === 0) return stopHere;
  const call = diceCount(face);
  if (!call || face > 3 || !Number.isInteger(steps) || steps < 0 || steps > face) return '';
  if (steps === face) return `${call} ${numberNames[steps]} ます すすむよ！`;
  const guide = steps === 0 ? stopHere
    : `${willResume ? 'まず' : 'ここは'} ${numberNames[steps]} ます すすむよ！`;
  return `${call} ${guide}`;
}

const diceFaces = [1, 2, 3, 4, 5, 6] as const;
function diceResult(face: number): string {
  if (!Number.isInteger(face) || face < 1 || face > 6) return '';
  const number = numberNames[face];
  return `${number} が でた！ ${number} ます！`;
}

export const diceLines = { landing: diceLanding, count: diceCount, result: diceResult };
export const diceResultTexts = diceFaces.map(diceResult);
// Include both standalone step counts and full landing announcements.
export const diceTexts = [...new Set([
  ...diceFaces.map(diceCount), ...diceResultTexts, stopHere,
  ...[1, 2, 3].flatMap(face => Array.from({ length: face + 1 }, (_, steps) =>
    [diceLanding(face, steps), diceLanding(face, steps, true)]).flat()),
])];


// Child-facing labels shared by the menus and the dedicated activities.
export const cognitiveLabels = {
  compose: 'れんけつ・しゃこ',
  mora: 'えきめい・しりとり',
} as const;


const pilotNames = { ao:'あお', riku:'りく' } as const;
type VoicePilot = keyof typeof pilotNames;
export const pilotLines = {
  switch: (id:VoicePilot) => `パイロット こうたい！ ${pilotNames[id]}！`,
  launch: (id:VoicePilot) => `${pilotNames[id]}、しゅつどう！`,
};
export const pilotTexts = (Object.keys(pilotNames) as VoicePilot[])
  .flatMap(id => [pilotLines.switch(id),pilotLines.launch(id)]);
