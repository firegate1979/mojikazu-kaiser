import { awakenedName, sets } from './sets';

export const lineTabs = ['🚄 ひかり','⚡ ５のせ','🌋 だくてん','🌌 うちゅう'];
export const lines = [
  { icon:'🚄', name:'ひかりライン', color:'#5df4cb', stops:'はじまり はかた こくら やまぐち ひろしま くらしき おかやま ひめじ こうべ おおさか' },
  { icon:'⚡', name:'ごにのせライン', color:'#ffe580', stops:'きょうと びわこ ぎふ なごや はままつ しずおか ふじさん はこね よこはま とうきょう' },
  { icon:'🌋', name:'だくてんトンネル', color:'#ff987a', stops:'うえの おおみや うつのみや ふくしま せんだい もりおか あおもり はこだて さっぽろ ほっきょく' },
  { icon:'🌌', name:'うちゅうステーション', color:'#dfa3ff', stops:'つき かせい もくせい どせい すいせい ほくと すばる オリオン あまのがわ ぎんが' },
];

// The eight original IDs stay in their original order for v1–3 collections.
export const cards: readonly (readonly [string,string,string])[] = [
  ['🤖','モジカズ・カイザー','コアの光で へんしんする、きみの ロボ！'],
  ['🚄','シンカトレイン','もじの 車両を つないで、しゅっぱつ！'],
  ['👾','モヤモン','もやもやの けむりを だす、さみしがりや。'],
  ['🛸','ピコット','ロボきちで ミッションを あんないするよ。'],
  ['🦕','キラゴン','きらきらの コアを あつめるのが だいすき。'],
  ['🚅','ゴールドライナー','金の コアを はこぶ 超特急。'],
  ['🐲','フワドラ','光を あびると、ふわふわの 雲に なるよ。'],
  ['🦸','ウルトラカイザー','にじの 光線で まちを まもるよ。'],
  ['🫧','アワリン','ぷくぷく あわで せんろを あらうよ。'],
  ['🌱','メバエル','あしあとから はなが さくよ！'],
  ['🍥','グルモヤ','ぐるぐる まわると かぜに なるよ！'],
  ['👑','モヤモン大王','おおきな くもで こどもを のせて はしるよ。'],
  ['🚆','ひかりスター','はじめの ひかりを おいかけて はしるよ。'],
  ['🍡','ダンゴロ','いつつの おだんごを くるりと まわすよ。'],
  ['⚡','ピカボルト','しっぽを ふって でんきを おこすよ。'],
  ['🧲','マグネッタ','じしゃくの てで れっしゃを つなぐよ。'],
  ['🎭','シャドウ・ツインメカ','かげと いっしょに おどるのが とくい！'],
  ['🚈','サンダーファイブ','ごりょうずつ つながる かみなり とっきゅう！'],
  ['🪨','ポコロック','いわの ドラムで ぽこぽこ えんそう！'],
  ['🔥','ボウボウ','あったかい ほのおで おいもを やくよ。'],
  ['🦇','バサバサン','くらい トンネルでも おとで みちが わかるよ。'],
  ['🐉','ガタゴト岩竜','かたい いわを くだいて トンネルを ほるよ。'],
  ['🚇','マグマドリル','じめんの したにも えきを つくるよ。'],
  ['🪐','ワッカロン','わっかで ほしを くるくる まわすよ。'],
  ['🌠','ホシフリ','くしゃみを すると ながれぼしが とぶよ。'],
  ['☄️','コメットン','ほうきの しっぽで うちゅうを おそうじ！'],
  ['🌌','銀河大怪獣ギャラクシオン','ぎんがを つつむ おおきな てで ほしを まもるよ！'],
  ['🚀','ギャラクシーエクスプレス','にじの レールで ぎんがを ひとっとび！'],
  ...sets.map(s => [s.icon, awakenedName(s), 'よっつの パーツで かくせい！ ひっさつ、' + s.move] as const),
  ['⚡','ダークカイザー','くろい つばさと むらさきの ひかり。きみの ライバルだ！'],
];

export const roster = [[2,8,9],[4,13,14],[6,18,19],[23,24]];
export const bossCard = (line: number, final: boolean) => 10 + line * 5 + Number(final);
export const isBoss = (id: number) => id === 32 || id >= 10 && id < 28 && id % 5 < 2;
export function station(distance: number) {
  const line = Math.floor(distance / 10) % 4;
  const stop = distance % 10 + 1;
  const boss = stop % 5 === 0;
  const enemy = boss ? bossCard(line, stop === 10) : roster[line][(stop - 1) % roster[line].length];
  return { distance, line, stop, boss, enemy, lap: Math.floor(distance / 40) + 1,
    name: lines[line].stops.split(' ')[stop - 1], remaining: (5 - stop % 5) % 5 };
}
export type Station = ReturnType<typeof station>;

export const rivalUnlocked = (save: { distance: number; rival?: boolean }) => save.distance >= 40 || save.rival === true;
export const rivalStage: Station = { ...station(39), distance: -1, enemy: 32, name: 'ライバル決戦' };
export const awakenedBoss = (trip?: Station) => !!trip && trip.lap >= 2 && trip.stop === 10 && trip.enemy !== 32;
