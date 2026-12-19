// Each row supplies the target character, picture, spoken word and its morae.
const rows = [
  ['あ','🐜','あり',['あ','り']], ['い','🪨','いし',['い','し']],
  ['う','🌊','うみ',['う','み']], ['え','🦐','えび',['え','び']], ['お','👹','おに',['お','に']],
  ['か','🦀','かに',['か','に']], ['き','🦊','きつね',['き','つ','ね']],
  ['く','🐻','くま',['く','ま']], ['け','🐛','けむし',['け','む','し']],
  ['こ','🐨','こあら',['こ','あ','ら']], ['さ','🐟','さかな',['さ','か','な']],
  ['し','🦌','しか',['し','か']], ['す','🍣','すし',['す','し']],
  ['せ','🪲','せみ',['せ','み']], ['そ','🌤️','そら',['そ','ら']],
  ['た','🐙','たこ',['た','こ']], ['ち','🗺️','ちず',['ち','ず']],
  ['つ','🌙','つき',['つ','き']], ['て','💌','てがみ',['て','が','み']],
  ['と','🐦','とり',['と','り']], ['な','🍆','なす',['な','す']],
  ['に','🌈','にじ',['に','じ']], ['ぬ','🧵','ぬの',['ぬ','の']],
  ['ね','🐱','ねこ',['ね','こ']], ['の','🍙','のり',['の','り']],
  ['は','🌷','はな',['は','な']], ['ひ','🐤','ひよこ',['ひ','よ','こ']],
  ['ふ','🚢','ふね',['ふ','ね']], ['へ','🚁','へり',['へ','り']],
  ['ほ','⭐','ほし',['ほ','し']], ['ま','🫛','まめ',['ま','め']],
  ['み','🍊','みかん',['み','か','ん']], ['む','🐞','むし',['む','し']],
  ['め','👓','めがね',['め','が','ね']], ['も','🍑','もも',['も','も']],
  ['や','⛰️','やま',['や','ま']], ['ゆ','⛄','ゆき',['ゆ','き']],
  ['よ','🌃','よる',['よ','る']], ['ら','🐪','らくだ',['ら','く','だ']],
  ['り','🍎','りんご',['り','ん','ご']], ['る','🏠','るす',['る','す']],
  ['れ','🍋','れもん',['れ','も','ん']], ['ろ','🫏','ろば',['ろ','ば']],
  ['わ','🐊','わに',['わ','に']], ['を','🎈','ふうせんを',['ふ','う','せ','ん','を'],4],
  ['ん','🍞','ぱん',['ぱ','ん'],1],
] as const;

export type KanaLetter = typeof rows[number][0];
export const kanaLetters = rows.map(row => row[0]);
export const isKanaLetter = (value: unknown): value is KanaLetter => kanaLetters.some(letter => letter === value);

export const kanaMoraVoice = (mora: string) => `「${mora}」！`;
export const kanaLines = {
  explore: 'えに さわって、おとを きこう！',
  choose: 'さわって きいて、もういちど おしてね！',
  match: 'おなじ おとの もじは どれ？',
  compare: 'ちがう ところを みくらべよう！',
  word: 'おとを きいて、れんけつ！',
};

function entry([letter, picture, word, morae, position]: typeof rows[number]) {
  const target: number = position ?? 0;
  const linked = target === 0 ? `${word}の「${letter}」だね！` : `${word}の さいごは「${letter}」だね！`;
  return {letter, picture, word, morae, target, voice: {
    word: word + '。', morae: morae.map(kanaMoraVoice),
    tile: kanaMoraVoice(letter) + ' ' + linked,
    correction: `それは「${letter}」。 ${linked}`,
    here: `「${letter}」は こっち！`,
  }};
}
export const kanaDictionary = Object.fromEntries(rows.map(row => [row[0],entry(row)])) as Record<KanaLetter, ReturnType<typeof entry>>;
export const kanaVoices = () => [...Object.values(kanaLines), ...Object.values(kanaDictionary).flatMap(({voice}) =>
  [voice.word, ...voice.morae, voice.tile, voice.correction, voice.here])];
