import type {CogForm,ProbeDomain} from '../../../../src/cog/protocol';

// Matches the fixed tasks in the picnic PWA. The legacy Phase 2 anchors remain readable.
const anchors = {
  wordPicture:['Gc',27,0.25,'聞いてえらぶ・絵カード4枚'],
  wordPhrase:['Gc',35,0.25,'二つのことばを組み合わせる'],
  breadPlate:['Gq',30,0.33,'数を聞いてお皿をえらぶ'],
  breadSign:['Gq',47,0.33,'数字の看板とパンの数'],
  matchOne:['Gv/Gf',28,0.33,'色や形が同じもの'],
  matchPair:['Gv/Gf',38,0.25,'色と形を両方合わせる'],
  matchShelf:['Gv/Gf',46,0.25,'2×2の棚で同じ場所'],
  peek1:['Gwm',29,0.33,'隠れたなかまを探す'],
  peek2:['Gwm',35,0.33,'移動した隠れ場所を追う'],
} as const satisfies Record<string,readonly [ProbeDomain,number,number,string]>;

export function ioProbeAnchor(form:CogForm,id:string) {
  if (!id.startsWith(form+'.')) return;
  const key=id.slice(2);
  if (!Object.hasOwn(anchors,key)) return;
  const [domain,anchorMonths,guess,label]=anchors[key as keyof typeof anchors];
  return {domain,anchorMonths,guess,label};
}

export const ioErrorNotes = {
  extraTaps:['ちょうどの数を渡したあとにもう一度触る場面','お皿がいっぱいになったら、手をひらいて「おしまい」と一緒に伝えてみましょう。'],
  twoWordPartial:['二つのことばの片方を手がかりにする場面','色と名前を一つずつ指さしてから、二つをつなげて言ってみましょう。'],
  preSwapTap:['移動する前の場所を探す場面','入れ物が動くとき、指でゆっくり一緒に追ってみましょう。'],
  crossDimSlide:['色か形・種類のどちらかを手がかりにする場面','まず色を見て、次に形や絵を一緒に確かめてみましょう。'],
} as const;
