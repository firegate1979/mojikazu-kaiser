// IDs are part of the family report protocol. Append new topics without renumbering.
const topics = [
  ['動き・色を聞いて絵を選ぶ', 'おもちゃを動かして「たべてるのは どっち？」と聞いてみましょう。'],
  ['「なか・うえ・した・まえ」の聞き分け', '箱とおもちゃで「はこの うえに おいて」と交代で指示を出してみましょう。'],
  ['「だれが だれを」の聞き分け', 'ぬいぐるみを動かして「どっちが おした？」と聞いてみましょう。'],
  ['二つの条件を聞いて選ぶ', '食事の支度で「おおきい スプーンを あおい おさらに」と頼んでみましょう。'],
  ['「だれ・なに・どこ」に答える', '絵本を開いて「だれが？」「なにを？」「どこで？」と一つずつ聞いてみましょう。'],
  ['「かして／いいよ／ありがとう」のやりとり', 'おもちゃを交代で使い、「かして」「いいよ」「ありがとう」と声をかけ合ってみましょう。'],
  ['気持ちやその理由を考える', '絵本の顔を指して「どんな きもち？」「どうしてかな？」と話してみましょう。'],
] as const;

export const kotobaWords = [
  ['いぬ','🐶'], ['いす','🪑'], ['いし','🪨'], ['かさ','☂️'], ['かめ','🐢'], ['かに','🦀'],
  ['くま','🐻'], ['ねこ','🐱'], ['つき','🌙'], ['きつね','🦊'], ['さかな','🐟'], ['くるま','🚗'],
] as const;

export const validKotobaTopic = (id: unknown): id is number =>
  typeof id === 'number' && Number.isInteger(id) && id >= 1 && id <= topics.length + kotobaWords.length;

export function kotobaTopicEntry(id:number) {
  const word = kotobaWords[id - topics.length - 1]?.[0];
  return word ? [`「${word}」のことばよみ`, `紙に「${word}」と書き、絵本やおもちゃで一緒に探してみましょう。`] as const : topics[id - 1];
}

export function kotobaTopicLines(ids: number[] = []) {
  const entries = ids.filter(validKotobaTopic).map(kotobaTopicEntry);
  return entries.length ? [
    '💬 きょうの ことば　' + entries.map(([label]) => label).join('・'),
    '🏠 おうちで1分（会話のタネ）　' + entries.at(-1)![1],
  ] : [];
}
