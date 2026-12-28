// 文献暫定アンカー v1. Design §2.3 and Carbon tables A–C.
// Game-task estimates for parent reflection; these are not norms from licensed tests.
export const domains = {
  Gv: ['かたちと空間', '同じ積み木を横から見ると、どんな形に見えるかな？'],
  Gf: ['きまりと推理', '色を変えても同じきまりで続きを作れるかな？'],
  Gq: ['かずの概念', 'お皿に同じ数ずつ置いて、残りを一緒に数えよう。'],
  Gwm: ['おぼえて使う', '二つのおもちゃを順番に隠し、同じ順で出してみよう。'],
  'Gc/Ga': ['ことば・音韻', '「かめ」の最後の音から始まることばを探そう。'],
  Gc: ['聞く・ことば理解', '絵本で「赤い車はどれ？」と聞いて、指さしを待とう。'],
  'Gv/Gf': ['かたち・分類', '身近なものを色で分けたら、今度は形で分けてみよう。'],
  'Gf-RQ': ['数理構造・逆算推理', '答えを先に見せて、どんな式なら作れるか話してみよう。'],
  'Gwm-num': ['多段階暗算メモリ', '途中で覚えておく数を声に出してから、次の計算をしよう。'],
  'Gr/Gs-N': ['演算検索の流暢性', '急がず、思い出しやすい式から唱えてみよう。'],
} as const;
export type Domain = keyof typeof domains;

export type Task = {
  domain: Domain;
  label: string;
  months: readonly number[];
  guess: number | readonly number[];
};

export const kaiserTasks: Readonly<Record<string, Task>> = {
  shape: {domain:'Gv', label:'形の見分け・回転', months:[42,54,66,75], guess:0.25},
  tangram: {domain:'Gv', label:'タングラム', months:[42,54,66,75], guess:0.10},
  bridge: {domain:'Gv', label:'積み木の橋', months:[46,54,63,74], guess:0.10},
  turntable: {domain:'Gv', label:'立体の回転・鏡像', months:[52,58,68,78], guess:0.25},
  camera: {domain:'Gv', label:'視点と見える形', months:[52,58,68,78], guess:0.25},
  cargo: {domain:'Gv', label:'隠れた積み木', months:[45,56,64,74], guess:0.25},
  fold: {domain:'Gv', label:'重ね・鏡・折り紙穴', months:[56,64,72,78], guess:0.33},
  order: {domain:'Gv', label:'位置と順序', months:[46,55,64,74], guess:0.33},
  gridMap: {domain:'Gv', label:'方眼と道順', months:[46,55,64,74], guess:0.33},
  maze: {domain:'Gv', label:'道順の予測', months:[46,55,64,74], guess:0.10},
  pattern: {domain:'Gf', label:'並びのきまり', months:[46,54,63,72], guess:0.33},
  balance: {domain:'Gf', label:'つり合いと重さ', months:[45,56,68,76], guess:[0.50,0.33,0.33,0.33]},
  compare: {domain:'Gf', label:'長さと大きさの比較', months:[42,48,54,62], guess:0.50},
  odd: {domain:'Gf', label:'仲間分け', months:[42,49,56,64], guess:0.33},
  count: {domain:'Gq', label:'数える', months:[40,44,48,52], guess:0.33},
  pods: {domain:'Gq', label:'数字と個数', months:[42,46,50,54], guess:0.33},
  load: {domain:'Gq', label:'ぴったりの数', months:[42,46,50,56], guess:0.10},
  complement: {domain:'Gq', label:'空き枠・補数', months:[46,54,60,64], guess:0.33},
  teens: {domain:'Gq', label:'十といくつ', months:[52,56,60,66], guess:0.33},
  compose: {domain:'Gq', label:'合成・分解', months:[48,52,59,68], guess:0.33},
  share: {domain:'Gq', label:'一対一対応・数の保存・等分', months:[46,52,62,70], guess:[0.10,0.33,0.33,0.10]},
  memory: {domain:'Gwm', label:'場所と順番の記憶（Lv3 は3個の順序）', months:[42,52,62], guess:0.10},
  story: {domain:'Gwm', label:'お話の聞き取りと順序', months:[40,50,60,70], guess:[0.33,0.33,0.10,0.10]},
  read: {domain:'Gc/Ga', label:'音と文字をつなぐ', months:[44,52,58,66], guess:0.25},
  word: {domain:'Gc/Ga', label:'ことばを作る', months:[46,52,60,66], guess:0.10},
  mora: {domain:'Gc/Ga', label:'語頭・語末の音としりとり', months:[54,60,66,68], guess:[0.50,0.33,0.10,0.10]},
};
// Trace and dots reflect motor practice. They do not supply these five T2 domains.

export type IoGame = keyof typeof ioTasks;
export const ioTasks = {
  word: {domain:'Gc', label:'ことばタッチ', min:0, cloudMax:3, months:[17,20,24,30,35,42], guess:[0.50,0.50,0.33,0.25,0.25,0.10]},
  feed: {domain:'Gq', label:'ごはんあげ', min:1, cloudMax:4, months:[0,24,30,36,40,45,47], guess:[0,0.10,0.10,0.33,0.10,0.10,0.33]},
  peek: {domain:'Gwm', label:'かくれんぼ', min:0, cloudMax:3, months:[16,18,23,29,35,44], guess:[0.50,0.50,0.33,0.33,0.33,0.33]},
  match: {domain:'Gv/Gf', label:'ぴったりマッチ', min:1, cloudMax:4, months:[0,24,28,32,38,43,46], guess:[0,0.50,0.33,0.25,0.25,0.10,0.10]},
  wash: {domain:'Gv/Gf', label:'おかたづけ', min:0, cloudMax:4, months:[18,23,28,33,39,46], guess:[0.50,0.50,0.33,0.25,0.25,0.10]},
  bake: {domain:'Gv/Gf', label:'パンづくり・順序', min:0, cloudMax:4, months:[18,24,29,34,40,46], guess:0.10},
  ride: {domain:'Gwm', label:'のりもの・手順', min:0, cloudMax:4, months:[18,23,28,33,39,45], guess:0.10},
} as const satisfies Record<string, Task & {min:number; cloudMax:number}>;

export const arithmeticMonths = [70,80,86,90,98,106] as const;
export const arithmeticLabels = ['10の補数・基本加減','繰り上がり・繰り下がり','何十の加減','2桁の加減','繰り上がりのある2桁','100をまたぐ加減・おつり'] as const;
export const earlyMultiplication = [1,2,5,10];
export const multiplicationMonths = (dan: number) => dan > 10 ? 114 : earlyMultiplication.includes(dan) ? 89 : 98;
export const divisionMonths = 102;
export const inverseMonths = 104;
