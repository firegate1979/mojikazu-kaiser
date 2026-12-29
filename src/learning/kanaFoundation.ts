import {strokes} from './strokes';
import {isKanaLetter, kanaLetters, type KanaLetter} from './kanaDictionary';
import {kotobaWords} from './kotobaTopics';

export const kanaClusters = ['あおぬめむす','われね','さきちら','はほまよにけ','るろそゆみ','いりこうと','しつくへてひのん'] as const;
const similar = (a: KanaLetter, b: KanaLetter) => kanaClusters.some(group => group.includes(a) && group.includes(b));
const rows = ['あいうえお','かきくけこ','さしすせそ','たちつてと','なにぬねの','はひふへほ','まみむめも','や ゆ よ','らりるれろ','わ   を','ん'];
const soundPosition = (char: KanaLetter) => {
  const row = rows.findIndex(group => group.includes(char));
  return [row, char === 'ん' ? -1 : rows[row].indexOf(char)];
};
export function earlyKanaDistractor(answer: KanaLetter, choice: KanaLetter) {
  const [answerRow, answerVowel] = soundPosition(answer);
  const [choiceRow, choiceVowel] = soundPosition(choice);
  // を and お are homophones. The row/vowel rule also keeps them apart.
  return !similar(answer, choice) && answerRow !== choiceRow && answerVowel !== choiceVowel &&
    strokes[answer].length !== strokes[choice].length;
}

export type KanaStage = 'K0'|'K1'|'K2'|'K3';
export type KanaPlan = {kind:'kana'; stage:KanaStage; letter:KanaLetter; choices:KanaLetter[]; level:number; comparison?:true};
export type KanaAttempt = {helped?:true; wrong?:KanaLetter};
export const kanaResults = ['kana-explored','kana-independent','kana-supported','kana-unavailable','kana-compared'] as const;
export type KanaResult = typeof kanaResults[number];
export const isKanaResult = (value:unknown): value is KanaResult => kanaResults.some(result=>result===value);

type Progress = {level:number; slips?:1; session?:string};
export type KanaProgress = {
  letters: Partial<Record<KanaLetter,Progress>>;
  priority: KanaLetter[];
  turn: number;
  recent: KanaLetter[];
  lastReview?: KanaLetter;
};
export const kanaStart: KanaProgress = {letters:{}, priority:[], turn:0, recent:[]};
const stages = ['K0','K1','K1','K2','K2','K2','K2','K2','K3'] as const;
export const kanaStage = (level:number) => stages[level] ?? 'K0';
export const kanaTitles = {K0:'きいて さわる',K1:'さわって きいて きめる',K2:'みほんを へらす・みくらべる',K3:'おとだけで えらぶ'};
export const familiarKana = (state:KanaProgress) => kanaLetters.filter(c=>(state.letters[c]?.level ?? 0)>=7);

export function readKana(value:unknown):KanaProgress {
  if (!value || typeof value !== 'object') return kanaStart;
  const raw = value as Partial<KanaProgress>;
  const letters:KanaProgress['letters'] = {};
  for (const letter of kanaLetters) {
    const record = raw.letters?.[letter];
    if (record && Number.isInteger(record.level) && record.level>=1 && record.level<=8)
      letters[letter] = {level:record.level, ...(record.slips===1?{slips:1}:{}),
        ...(record.level===6 && typeof record.session==='string' && record.session.length<=128?{session:record.session}:{})};
  }
  return {letters, priority:Array.isArray(raw.priority)?[...new Set(raw.priority.filter(isKanaLetter))].slice(0,2):[],
    turn:typeof raw.turn==='number' && Number.isInteger(raw.turn) && raw.turn>=0 && raw.turn<10?raw.turn:0,
    recent:Array.isArray(raw.recent)?raw.recent.filter(isKanaLetter).slice(-5):[],
    lastReview:isKanaLetter(raw.lastReview)?raw.lastReview:undefined};
}

export function validKanaPlan(plan:KanaPlan):boolean {
  if (!isKanaLetter(plan.letter) || !Number.isInteger(plan.level) || !stages[plan.level] || plan.stage!==stages[plan.level] ||
      !Array.isArray(plan.choices) || !plan.choices.every(isKanaLetter) || new Set(plan.choices).size!==plan.choices.length) return false;
  if (plan.level===0 || plan.comparison) return plan.choices.length===0 && (!plan.comparison || plan.level===7);
  if (plan.level===7 || plan.choices.length!==(plan.level===1?2:plan.level===8?4:3) || !plan.choices.includes(plan.letter)) return false;
  return plan.stage!=='K1' || plan.choices.every(choice=>choice===plan.letter || earlyKanaDistractor(plan.letter,choice));
}

export function readKanaAttempt(value:KanaAttempt|undefined,plan:KanaPlan):KanaAttempt|undefined {
  if (!value) return;
  const wrong = value.wrong && value.wrong!==plan.letter && plan.choices.includes(value.wrong) ? value.wrong : undefined;
  if (value.helped===true || wrong) return {helped:true,wrong};
}

// The initial twenty are a presentation order only. Letters beyond this
// group are offered in pairs as the initial and subsequent groups settle.
const firstLetters = [...new Set([...('あお'+kotobaWords.map(([word])=>word).join(''))].filter(isKanaLetter))];
const starter = [...firstLetters,...kanaLetters.filter(letter=>!firstLetters.includes(letter))].slice(0,20);
// Smaller review budgets keep their turns spaced within the same cycle.
const reviewOrder = [0,1,4,0,6,2,0,5,3,7];
const reviewBudget = [0,2,3,5,6,7];

export function planKana(state:KanaProgress, policy:'auto'|'on', next:()=>number, session?:string, check?:KanaLetter|null):KanaPlan {
  const skilled = familiarKana(state);
  const extras = kanaLetters.filter(letter=>!starter.includes(letter));
  const open = skilled.filter(letter=>starter.includes(letter)).length>=16
    ? 2 + 2*Math.floor(skilled.filter(letter=>extras.includes(letter)).length/2) : 0;
  const allowed = [...new Set([...state.priority,...starter,...extras.slice(0,open),...extras.filter(letter=>state.letters[letter])])];
  const rank = (letter:KanaLetter) => state.letters[letter]?.level ?? 0;
  const developing = allowed.filter(letter=>rank(letter)>0 && rank(letter)<7);
  const awaiting = developing.filter(letter=>rank(letter)===6 && session!==undefined && state.letters[letter]?.session===session);
  const newLetters = allowed.filter(letter=>rank(letter)===0).slice(0,Math.max(0,2-developing.length));
  const ready = [...developing.filter(letter=>!awaiting.includes(letter)),...newLetters];
  const reviews = skilled.filter(letter=>allowed.includes(letter));
  // A child who has heard the audio-only probe today can keep practising
  // other letters. A second session is still needed for that letter.
  const review = reviewOrder[state.turn];
  let pool = review && review<=reviewBudget[Math.min(skilled.length,5)] ? reviews : ready;
  if (!pool.length) pool = ready.length?ready:reviews.length?reviews:developing;
  const order = (letter:KanaLetter) => state.recent.lastIndexOf(letter);
  const reviewIndex = state.lastReview ? reviews.indexOf(state.lastReview) : -1;
  const scheduled = pool===reviews ? reviews[(reviewIndex+1)%reviews.length]
    : [...pool].sort((a,b)=>order(a)-order(b) || allowed.indexOf(a)-allowed.indexOf(b))[0] ?? allowed[0];
  const letter = check && !awaiting.includes(check) ? check : scheduled;
  const level = policy==='on' ? Math.min(rank(letter),2) : rank(letter);
  const stage = kanaStage(level);
  if (level===0 || level===7) return {kind:'kana',stage,letter,level,choices:[],...(level===7?{comparison:true}:{})};
  const bank = kanaLetters.filter(choice=>choice!==letter);
  const pick = (options:KanaLetter[]) => options[Math.floor(next()*options.length)];
  const same = bank.filter(choice=>similar(letter,choice));
  const choices = [letter];
  if (level===8 && same.length) choices.push(pick(same));
  const safe = bank.filter(choice=>stage==='K1' ? earlyKanaDistractor(letter,choice) : !similar(letter,choice) &&
    !(letter==='お'&&choice==='を'||letter==='を'&&choice==='お'));
  while (choices.length < (level===1?2:level===8?4:3)) {
    const eligible = safe.filter(choice=>!choices.includes(choice));
    const seen = eligible.filter(choice=>rank(choice)>0);
    choices.push(pick(seen.length?seen:eligible));
  }
  for (let i=choices.length-1;i>0;i--) {
    const j=Math.floor(next()*(i+1));
    [choices[i],choices[j]]=[choices[j],choices[i]];
  }
  return {kind:'kana',stage,letter,choices,level};
}

export function recordKana(state:KanaProgress, plan:KanaPlan, session:string, result:KanaResult, policy:'auto'|'on'|'off'):KanaProgress {
  const {letter,level}=plan;
  const prior = state.letters[letter];
  const next = {...state, turn:(state.turn+1)%reviewOrder.length, recent:[...state.recent,letter].slice(-5),
    lastReview:(prior?.level??0)>=7 ? letter : state.lastReview};
  // Preserve newer progress when a different lane had a question frozen at
  // the previous level, or when ON keeps displaying the visible model.
  if (result==='kana-unavailable' || (prior?.level??0)!==level || policy==='off') return next;
  let progress:Progress;
  if (result==='kana-supported') {
    progress = prior?.slips ? {level:1} : {...prior,level,slips:1};
  } else if (result==='kana-explored' && level===0 || result==='kana-compared' && level===7) {
    progress = {level:level+1};
  } else if (result==='kana-independent' && !plan.comparison && level>0) {
    if (level===5) progress = {level:6,session};
    else if (level===6) progress = !prior?.session ? {level,session} : prior.session===session ? {level,session} : {level:7};
    else progress = {level:policy==='on' ? Math.min(level+1,2) : Math.min(level+1,8)};
  } else return next;
  return {...next,letters:{...state.letters,[letter]:progress}};
}

// Path excerpts share the same coordinate system as the trace glyphs.
// Only the distinctive stroke segment is coloured in each comparison.
const comparisons = [
  {letters:['ぬ','め'], paths:['M76 45 C96 64 62 99 58 76 Q57 62 87 83','M83 54 Q90 77 68 85'], labels:['くるりん','そのまま']},
  {letters:['わ','れ'], paths:['M83 49 Q93 71 64 80','M72 38 C72 62 61 89 88 73'], labels:['まるく','はねる']},
  {letters:['さ','き'], paths:['M22 34 Q51 33 78 25','M23 28 L74 22 M22 45 L79 37'], labels:['よこ ひとつ','よこ ふたつ']},
  {letters:['は','ほ'], paths:['M42 38 L83 31','M39 26 L83 20 M39 43 L84 36'], labels:['よこ ひとつ','よこ ふたつ']},
  {letters:['る','ろ'], paths:['M69 80 C47 94 28 76 43 70 Q57 63 64 82','M39 48 C92 32 92 87 43 83'], labels:['くるりん','そのまま']},
  {letters:['い','り'], paths:['M67 30 Q83 41 85 62','M66 19 C72 59 58 77 46 85'], labels:['みじかい','ながい']},
  {letters:['し','つ'], paths:['M38 17 C36 40 30 72 44 80','M17 38 C44 29 72 27 79 43'], labels:['たてから','よこから']},
] as const;

export function kanaComparison(letter:KanaLetter) {
  const cluster = kanaClusters.findIndex(group=>group.includes(letter));
  return comparisons[cluster<0?0:cluster];
}
