import { kotobaTopicEntry } from '../../../../src/learning/kotobaTopics';
import { ioCatalog } from './io-catalog';
import { ioDestinations, ioGames, ioTrips } from './io-schema';
import type { Card, IoCard, IoCard2, KakeCard, KaiserCard, SlotId } from './report';

type Bridge = readonly [question: string, observe: string];
const reverse: Bridge = ['「イチゴを2こ食べたら5こ残ったよ。最初はいくつ？」', '残りに食べた分を戻して考えるか。'];
const position: Bridge = ['「隊長、橋の上と下に何台ずつ置く？」とミニカーの置き場所を指示してもらう。', '場所と台数を一緒に伝えられるか。'];
const numberOrder: Bridge = ['「隊長、車を何台出す？ 数字の札を選んで教えて」', '選んだ数字と同じ台数を指示できるか。'];
const rikuTips: Record<string, Bridge> = {
  compose: reverse, complement: reverse,
  teens: ['「ストローが10本の束とばら4本。全部で何本？」', '10の束をほどかずに考えるか。'],
  bridge: ['「この積み木の橋、真上から見たらどんな形？」', '見る場所を変える前に予想を話せるか。'],
  camera: ['「この積み木、後ろから見ると何が隠れる？」', '見に行く前に理由を話せるか。'],
  turntable: ['「積み木を半回転させると赤い面はどっち？」', '回す前に向きを予想できるか。'],
  memory: ['「コップを置いた順番、最後から教えて」', '置いた場所を手がかりに順番を逆にできるか。'],
  pattern: ['「スプーン・フォーク・スプーン・スプーン。どこを直す？」', '入れ替える場所と並びのきまりを言えるか。'],
  word: ['「3文字のことばだけでしりとり。『さかな』の次は？」', '語頭と文字数の条件を両方使えるか。'],
  count: reverse, pods: reverse, load: reverse, mora: ['「『りんご』の最初と最後を逆にするとどう聞こえる？」', '音を分けて並べ替えられるか。'],
  read: ['紙に「かさ」と書き、「このことばに合う物、どこにある？」', '文字を読んで実物に結びつけるか。'],
  cargo: ['「下に3こ、上に2この箱。上の段を隠したら、隠れたのは何こ？」', '全体と見える数を使って予想するか。'],
  share: ['「2人に3こずつ渡したよ。最初は何こあった？」', '同じ数のまとまりを二つ作れるか。'],
  balance: ['「右のお皿が重いよ。左のお皿をどうしたらつり合う？」', '重さを変える方法を説明できるか。'],
  fold: ['「紙を折って丸を描いたよ。開いたら丸はどこ？」', '開く前に位置を予想するか。'],
  gridMap: ['「右に2マス、上に1マスで到着。帰り道は？」', '進んだ向きを逆にできるか。'],
};
const aoTips: Record<string, Bridge> = {
  bridge: position,
  camera: ['「隊長、前と後ろのどっちから何枚撮る？」と積み木の撮影を任せる。', '見る向きと枚数を伝えられるか。'],
  turntable: ['「隊長、車を右と左のどっちに何回まわす？」', '向きと回数を伝えられるか。'],
  complement: ['「隊長、空いたお皿はどこ？ あと何こ置く？」', '空いた場所と個数を伝えられるか。'],
  dots: ['「隊長、どの点からどっちの点へ線を引く？」', '始めと終わりの場所を伝えられるか。'],
  memory: ['「隊長、どのコップの下に車を隠した？ 取り方を教えて」', '場所をことばで示せるか。'],
  cargo: ['「隊長、積み木を上と下に何こずつ積む？」', '段と個数を一緒に伝えられるか。'],
  count: numberOrder, pods: numberOrder, load: numberOrder, compose: numberOrder,
  gridMap: ['「隊長、車をどっちに何マス進める？」と紙のマスで遊ぶ。', '向きとマスの数を組み合わせて指示できるか。'],
  maze: ['「隊長、この分かれ道はどっちに行く？」と指で道をたどる。', '左右や目印をことばで伝えられるか。'],
  trace: ['「隊長、線はどこからどこまで描く？」と紙とクレヨンを出す。', '線の始まりと終わりを指やことばで伝えられるか。'],
};
const hasTip = (tips: Record<string, Bridge>, skills: string[]) =>
  skills.find(skill => Object.hasOwn(tips, skill));

function kaiserBridge(c: KaiserCard, ao: boolean): Bridge {
  const f = c.foundation;
  const topic = f?.topics?.at(-1);
  if (topic) return [kotobaTopicEntry(topic)[1], '聞いたことばを、絵や動きや自分のことばで返せるか。'];
  if (ao && f?.numerals.some(n => n >= 6 && n <= 9)) return [
    '時計で「下に丸いおなかがあるのは6と9のどっち？」', '数字の上下を手がかりに探せるか。',
  ];
  if (ao && f?.letters.length) return [
    '絵本で「隊長、『' + f.letters.at(-1) + '』で始まる絵はどこ？ 教えて」', '字の音と絵を結びつけるか。',
  ];
  if (ao && f?.fills.length) return aoTips.complement;
  const tips = ao ? aoTips : rikuTips;
  const skill = hasTip(tips, [...c.weak, ...c.strong]);
  return skill ? tips[skill] : ao ? position : [
    '「今日の問題を一つ、家にある物で作って出してくれる？」', '問題のきまりを自分のことばで説明できるか。',
  ];
}

function kakeBridge(c: KakeCard): Bridge {
  const fact = c.weak[0] ?? c.strong[0];
  const op = fact?.[0] ?? (['mul','div','add','sub'] as const).find(key => c.ops[key]?.[0]);
  if (op === 'div') {
    const [a,b] = fact && fact[2] >= 2 && fact[1] % fact[2] === 0 ? [fact[1],fact[2]] : [12,3];
    return ['「お皿' + b + '枚に' + a + 'こを同じ数ずつ分けると1枚いくつ？」', '配った後、かけ算で全部の数に戻せるか。'];
  }
  if (op === 'add') return ['「' + (fact?.[1] ?? 8) + 'と' + (fact?.[2] ?? 5) + 'を足すとき、10のまとまりはどう作る？」', '片方を分ける作戦をことばにできるか。'];
  if (op === 'sub') return ['「' + (fact?.[1] ?? 13) + 'こから' + (fact?.[2] ?? 5) + 'こ取ったら？ 取った分を戻すと？」', '足し算で確かめられるか。'];
  const a = (fact?.[1] ?? c.clears.at(-1) ?? c.dan) || 7;
  const b = fact?.[2] ?? 8;
  const split = b > 10 ? 10 : b > 5 ? 5 : Math.floor(b / 2);
  return b >= 2 ? ['「' + a + '×' + b + '、' + a + '×' + split + 'と、あと何に分ける？」', '分けた式を合わせる理由を話せるか。'] :
    ['「' + a + 'こ入りの袋が1つ。もう1袋来ると何こ？ 式にすると？」', '袋の数と1袋の個数を区別できるか。'];
}

const ioTips = {
  feed: ['「パンふたつ、どうぞ」と食卓で頼む。', '2こでぴたっと止まれるか。'],
  word: ['「コップ、どこかな？」と実物を探す。', '指差しや声に「そう、コップだね」と返す。'],
  match: ['「くるまはこっち、どうぶつはあっち」と2箱に分ける。', '同じ仲間を選んで入れるか。'],
  wash: ['「洗ったコップはこっち、お皿はあっち」と片付ける。', '置き場所を聞き分けて切り替えるか。'],
  bake: ['「パンをこねて、おさらにどうぞ」とまねっこする。', '二つの動作を順にまねるか。'],
  ride: ['「電車が止まったよ。次はどこに行こう？」と箱を駅にする。', '行き先を指差しや声で選ぶか。'],
  peek: ['「コップの下にかくれたよ。どこかな？」とおもちゃを隠す。', '動きを目で追って、待ってから探すか。'],
} satisfies Record<typeof ioGames[number], Bridge>;

function ioBridge(c: IoCard | IoCard2): Bridge {
  const counts: Partial<IoCard2['dom']> = c.v === 2 ? c.dom : {feed:c.feed, word:c.word, peek:c.peek};
  const game = [...ioGames].sort((a,b) => (counts[b] ?? 0)-(counts[a] ?? 0))[0];
  if (c.v === 2 && game === 'word' && c.top.length) {
    const word = ioCatalog[c.top.at(-1)!][2];
    return ['「' + word + '、どこかな？」と実物や絵本で探す。', '指差しや声に「そう、' + word + 'だね」と返す。'];
  }
  if (c.v === 2 && (game === 'ride' || game === 'bake')) {
    const destination = ioTrips.filter(k => c.trips[k]).sort((a,b) => (c.trips[b] ?? 0)-(c.trips[a] ?? 0))[0];
    if (destination) return ['「パンを' + ioDestinations[destination] + 'まで届けてくれる？」と箱を駅にして遊ぶ。', '行き先にパンを渡せるか。'];
  }
  return ioTips[game];
}

export function homeBridge(slot: SlotId, card: Card) {
  const [question, observe] = slot === 'kake' ? kakeBridge(card as KakeCard) : slot === 'io' ? ioBridge(card as IoCard|IoCard2)
    : kaiserBridge(card as KaiserCard, slot === 'ao');
  return {question, observe};
}
