/** Family cognitive reports v1. IDs identify fixed tasks, never stimuli or free text. */
export type CogApp = 'kaiser'|'kake'|'io';
export type CogForm = 'A'|'B'|'C';
export const cogForms = ['A','B','C'] as const;
export type ProbeDomain = 'Gv'|'Gf'|'Gq'|'Gwm'|'Gc/Ga'|'Gc'|'Gv/Gf'|'Gf-RQ'|'Gwm-num'|'Gr/Gs-N';
type Anchor = [ProbeDomain, number, number, string];
const kaiser = {
  mem2:['Gwm',42,0.10,'ひかりの順番・2個'],mem3:['Gwm',62,0.10,'ひかりの順番・3個'],
  mem4:['Gwm',74,0.10,'ひかりの順番・4個'],mem5:['Gwm',86,0.10,'ひかりの順番・5個'],
  rule1:['Gf',54,0.33,'並びのきまり'],rule2:['Gf',68,0.33,'つり合いの推理'],
  space1:['Gv',58,0.25,'横から見た形'],space2:['Gv',72,0.25,'回転と鏡映'],
  number1:['Gq',49,0.25,'一瞬の数'],number2:['Gq',59,0.25,'かくれ補数'],
  sound1:['Gc/Ga',54,0.33,'語頭音'],sound2:['Gc/Ga',62,0.33,'語末音'],
  visual1:['Gv',54,0.33,'目で見て形を合わせる'],visual2:['Gv',61,0.33,'目で見て模様を合わせる'],
} as const;
const kake = {
  figure1:['Gf',84,0.33,'図形の規則'],figure2:['Gf',102,0.33,'図形の類推'],
  spatial1:['Gv',90,0.25,'図形の回転'],spatial2:['Gv',108,0.25,'空間の折り返し'],
  span3:['Gwm',68,0.10,'順序スパン・3個'],span4:['Gwm',83,0.10,'順序スパン・4個'],
  span5:['Gwm',100,0.10,'順序スパン・5個'],span6:['Gwm',118,0.10,'順序スパン・6個'],
  inverse1:['Gf-RQ',100,0.33,'乗除の逆算'],inverse2:['Gf-RQ',108,0.33,'余りの推理'],
  quantity1:['Gq',89,0.33,'数の構成'],quantity2:['Gq',104,0.33,'演算の選択'],
  mental1:['Gwm-num',94,0.33,'途中の数を保持'],mental2:['Gwm-num',112,0.33,'中間積を保持'],
  retrieval1:['Gr/Gs-N',94,0.33,'九九の検索'],retrieval2:['Gr/Gs-N',110,0.33,'乗除の検索'],
} as const;
const io = {
  word1:['Gc',24,0.33,'聞いてえらぶ'],word2:['Gc',35,0.25,'ことばを組み合わせる'],
  count1:['Gq',30,0.10,'2個をとる'],count2:['Gq',45,0.10,'5枠をうめる'],
  peek1:['Gwm',23,0.33,'隠れた位置'],peek2:['Gwm',35,0.33,'入れ替えた位置'],
  sort1:['Gv/Gf',28,0.33,'色と形'],sort2:['Gv/Gf',43,0.10,'大きさの順番'],
} as const;
const probes = {kaiser,kake,io};
export type KaiserProbeKey = keyof typeof kaiser;

export function probeAnchor(app:CogApp,form:CogForm,id:string) {
  const prefix = form+'.';
  if (!id.startsWith(prefix)) return;
  const key = id.slice(prefix.length);
  const catalog = probes[app] as Readonly<Record<string,readonly [...Anchor]>>;
  if (!Object.hasOwn(catalog,key)) return;
  const [domain,anchorMonths,guess,label] = catalog[key];
  return {domain,anchorMonths,guess,label};
}
export const errorIds = {
  kaiser:['storyReversed','conservationLengthBias','mirrorConfusion','egocentricViewErr','kanaClusterSlip','kotobaRoleReversal'],
  kake:['carryOmitted','inverseOperation','remainderConfusion','mirrorConfusion'],
  io:['quantityOverfill','swapOriginalLocation','singleAttribute','positionOrder'],
} as const;
export type KaiserError = typeof errorIds.kaiser[number];
export const rtIds = {
  kaiser:['spatial','maze','construction'], kake:['arithmetic','figure','memory'], io:['touch','choice','placement'],
} as const;
export type KaiserRt = typeof rtIds.kaiser[number];
export type CogItem = {id:string;domain:ProbeDomain;anchorMonths:number;guess:number;ind:0|1;firstMs?:number;solveMs?:number};
export type CogProbe = {sessionId:string;day:string;form:CogForm;motorMs:number|null;items:CogItem[]};
export type CogCell = {n:number;ind:number;scaffold?:number;novelN?:number;novelInd?:number};
export type CogError = {n:number;opp?:number};
export type CogRt = {n:number;logSum:number;logSqSum:number;planN?:number;planLogSum?:number;motorMs?:number};
export type CogTelemetry = {seq:number;cells?:Record<string,CogCell>;errors?:Record<string,CogError>;rt?:Record<string,CogRt>};
export type CogReport = {slot:string;resetEpoch:number;probe?:CogProbe;telemetry?:CogTelemetry};
export const cogReportPath='/sync/v2/cog/report';
