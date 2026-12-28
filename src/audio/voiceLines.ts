// Enumerates every sentence the app can speak. Used by the voice pack generator
// and by tests that prove each one has a recorded clip.
import { brainLines, diceTexts, foundationLines, quantityLines, numeralLines, lines, pilotTexts, sugorokuLines } from './lines';
import { numeralDigits } from '../learning/numeralFoundation';
import { splitSpeech } from './voiceText';
import { diceClipTexts, eventCalls } from './diceClips';
import { createMission, digits, kana, picture, ranks, voiced, vocabulary } from '../learning/curriculum';
import { strokes } from '../learning/strokes';
import {kotobaVoiceLines} from '../learning/kotoba';
import { cards, isBoss, lineTabs } from '../game/routes';
import { parts } from '../game/parts';
import { sets, awakenedName } from '../game/sets';
import { places } from '../game/stages';
import { categoryNames } from '../ui/labels';
import { specialName } from '../anim/moves';
import { brainLabel, brainMenu, brainMenuIds } from '../learning/brain';
import { carColors, colorIds, rhythmUnits, sizeNames } from '../learning/patterns';
import { dotsVoices } from '../learning/dots';
import { tangramVoices } from '../learning/tangram';
import { composeVoices } from '../learning/compose';
import { kanaVoices, kanaMoraVoice } from '../learning/kanaDictionary';
import { moraVoices } from '../learning/mora';
import { spatialVoices } from '../learning/spatial';
import { storyVoices } from '../learning/story';
import { gridMapVoices } from '../learning/gridMap';
import { shareVoices } from '../learning/share';
import { balanceVoices } from '../learning/balance';
import { foldVoices } from '../learning/fold';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
// Any hiragana a parent can type into the name field may appear in read questions and emblems.
export const nameKana = range(0x3041, 0x3096).map(code => String.fromCharCode(code));
export const readChars = [...new Set([...kana, ...voiced, ...nameKana])];
export const traceChars = [...new Set([...ranks.flat(), ...digits, ...Object.keys(strokes)])].filter(char => strokes[char]);
const maxStrokes = Math.max(...Object.values(strokes).map(paths => paths.length));

// Literal sentences written directly at call sites (also cross-checked by a source scan test).
export const fixedLines = [
  'かわした！', 'おしかち！', 'ころんだ！ チャンス！',
  'つぎは、きょうりゅうの もりだ！',
  'つぎは、かざんと ダムだ！',
  'つぎは、しんかいトンネルだ！',
  'つぎは、おもちゃこうじょうだ！',
  'つぎは、さくらまちだ！',
  'つぎは、さばくのピラミッドだ！',
  'ぼうけん ちず！',
  'つぎは、くものうえのてっきょうだ！',
  'つぎは、つきのきちだ！',
  'ほしぞらごう！',
  'ほしぞらごうの きっぷだよ！',
  'ほしぞらを たびしたよ！',
  'とびらが ひらいたよ！',
  'つぎは、ゆきやまと オーロラだ！',
  'つぎは、ほしの わっかだ！',
  'ぜんぶの せかいを たびしたよ！',
  'つみきを ゆびで はこんで、みほんと おなじ はしを つくろう！',
  'みほんと おなじに まわそう！',
  'どっちの でんしゃ？ まわして あわせよう！',
  'ひかりよ！ カイザーに とどけ！',
  'ロボが つよく なったよ！',
  'ほしが そろったよ！ ガチャを まわそう！',
  'ひらめきコア！',
  'ひらめきコアが ふたつ！',
  'どれに する？',
  'コアが ふたつ！',
  'ぶきを つよく しよう！',
  'ぶきが つよく なったよ！',
  'きょうは ここまで、また あそぼうね！',
  'つばさガードだ！',
  'ほしぞらキングだ！',
  'ためしぎり！',
  'まとに あたったよ！',
  'こうてつアームだ！', 'わっかを みてね！', 'いま！ まもる！', 'ほしを タッチ！', 'よろいが はずれた！', 'つぎは ここから！', 'パトロール おつかれさま！', 'やったね！', 'ゆっくり いこう！', 'いっしょに やろう！', 'そうじゅう スタート！',
  'おうちのひとが ながおし！', 'パーツを そうび したぞ！', 'おと オン！', 'あした パトロールで そうじゅう しよう！',
  'もじレーザー！ すきな あそびを えらぼう！', 'ボスに とどめだ！ ひっさつ こうせん！', 'そうじゅう スタート！ そらを タップで ジャンプ！',
  'ロケットで しゅつどう！', 'えきを タップ！', 'パーツを えらぼう！', 'なかまを タップ！', 'もじを えらぼう！',
  'ミッション クリア！', 'まどの そとの とおくを みて、5 かぞえよう！', 'きちへ おかえり！', 'テスト そうじゅう！', 'ひみつだよ！',
  'れんだ！', 'イッパツ・フルチャージ！', 'あいている ところを かぞえよう！', 'きんの 10 に あおを たそう！',
  'おしい！ ひかる コアを もういちど みよう！', 'シールドで はねかえせ！', 'キラーン！', 'だいしょうり！',
  'ちょうとっきゅう カイザーライナー、しゅつげき！', 'シンカ・ガッタイ！', 'ナイス ガッタイ！', 'ひかる コアは いくつ？', '10 と バラで いくつ？',
  'いまだ！ ビームで とどめだ！', 'ラストチャンス！',
];

export function spokenTexts(): string[] {
  const out: string[] = [...fixedLines, ...Object.values(sugorokuLines), ...pilotTexts];
  const add = (...texts: string[]) => out.push(...texts);
  // The same prompts, hints and confirmations in free play and Board v3.
  add(...storyVoices(), ...balanceVoices(), ...foldVoices());
  // Short board beats, plus the legacy stop, throw, and full-length step recordings.
  add(...Object.values(foundationLines).filter((line): line is string => typeof line === 'string'));
  add(...kotobaVoiceLines());
  for (let n = 1; n <= 9; n++) add(foundationLines.count(n), foundationLines.spare(n), foundationLines.done(n));
  add(...kanaVoices(), ...vocabulary.flatMap(([word]) => [...word].map(kanaMoraVoice)));
  add(quantityLines.compare, quantityLines.listenForNumber, numeralLines.touch, numeralLines.explore, quantityLines.name(0));
  add(...range(0, 10).map(numeralLines.wrong), ...numeralDigits.map(numeralLines.guide));
  for (let n = 1; n <= 20; n++) add(quantityLines.name(n), quantityLines.count(n), quantityLines.total(n), quantityLines.group(n));
  add(...Object.values(eventCalls), ...diceClipTexts, ...diceTexts, ...composeVoices(), ...moraVoices(), ...spatialVoices(), ...shareVoices(), ...gridMapVoices());
  const awakened = sets.map(awakenedName);
  for (const series of sets) add(lines.dock(series.name));
  for (const name of awakened) add(lines.awaken(name), lines.awakenTitle(name));
  // The shipped voice pack covers the original equipment names. New artwork uses
  // the same action cues, never a guessed name or synthesized audio.
  const recordedWeapons = [...parts.weapon.slice(0,8), ...parts.weapon.slice(12)];
  const recordedParts = [
    ...parts.head.slice(0,9), ...parts.wing.slice(0,9), ...recordedWeapons,
    ...parts.shield.slice(0,9), ...parts.color.slice(0,7),
  ];
  for (const weapon of recordedWeapons) add(lines.launch(weapon));
  for (const part of recordedParts) add(lines.equip(part));
  for (const emblem of ['★', ...range(0, 10).map(String), ...nameKana]) add(lines.equip(emblem));
  for (const place of Object.values(places)) add(lines.place(place[1]));
  for (const [, name, detail] of cards) add(lines.card(name, detail));
  for (const id of cards.keys()) if (isBoss(id)) add(lines.boss(cards[id][1], 'ひかる コアは いくつ？'));
  add(categoryNames.head, categoryNames.wing, categoryNames.weapon, categoryNames.shield,
    categoryNames.color, categoryNames.emblem, ...lineTabs.map(label => label.split(' ')[1]));
  for (const n of range(0, 10)) add(lines.numberFeedback(n), lines.counted(n, lines.pods(n)), lines.counted(n, lines.load(n)));
  for (const n of range(1, 10)) add(lines.more(n), lines.fewer(n), lines.complement(n));
  for (const n of range(1, 5)) add(lines.lowerRow(n));
  for (const n of range(2, maxStrokes)) add(lines.nextStroke(n));
  for (const char of readChars) add(lines.read(char, picture(char)[1]), lines.findLetter(char));
  for (const char of traceChars) add(lines.trace(char), lines.findLetter(char));
  for (const [word] of vocabulary) add(lines.word(word), ...[...word].map(lines.nextCar));
  const moves = new Set<string>(sets.map(series => series.move));
  for (let head = 0; head < parts.head.length; head++) for (let wing = 0; wing < parts.wing.length; wing++)
    for (let weapon = 0; weapon < parts.weapon.length; weapon++)
      moves.add(specialName({ head, wing, weapon, shield: 0, color: 0, emblem: '★' }));
  for (const move of moves) add(lines.special(undefined, move));
  for (const series of sets) add(lines.special(awakenedName(series), series.move));
  const messages = ['いっきに パワーアップ！', 'あたらしい パーツ！', '★ パワーアップ！！', '★ さいこう パワー！'];
  for (const part of recordedParts) for (const message of messages)
    add(lines.capsule(part, message, true, true));
  for (const color of parts.color.slice(0,7)) add(lines.arrive(color));
  add(lines.replay('ひかる コアは いくつ？'));
  // ひらめき: questions, hints, mecha shouts, menu labels and every rhythm a hint can read.
  add(...Object.values(brainLines), lines.label(brainLabel), lines.bossScan(brainLines.next));
  for (const id of brainMenuIds) add(lines.label(brainMenu[id].label));
  // 📡 なんばんめ: まえ／うえ から 1〜4ばんめ, the pointing count and its answer call.
  for (const from of ['まえ', 'うえ'] as const) {
    add(lines.countFrom(from));
    for (const n of range(1, 4)) add(lines.nth(from, n));
  }
  for (const n of range(1, 4)) add(lines.counting(n), lines.nthWin(n));
  // ⚡ きいて おぼえる: every ordered pair of the four panel colours.
  for (const a of colorIds) for (const b of colorIds) if (a !== b) add(lines.heard(carColors[a].name, carColors[b].name));
  // 🌀 めいろ: ①②③ stops.
  for (const n of range(1, 3)) add(lines.mazeFirst(n), lines.mazeCleared(n));
  // ⭐ てんつなぎ (1→20, あ→と, every figure) and 🧩 タングラム (every silhouette) — v6.8–6.9.
  add(...dotsVoices(), ...tangramVoices());
  for (const unit of rhythmUnits()) add(lines.rhythm(unit));
  add(lines.rhythm(Object.values(sizeNames)));
  return out;
}

export const voiceSentences = () => [...new Set(spokenTexts().flatMap(splitSpeech))].sort();
