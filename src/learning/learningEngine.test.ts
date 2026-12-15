import { expect, test } from 'vitest';
import {
  learningAttempt, learningFact, learningMode, learningOffer, learningSkill, readLearningEngine,
  recordLearning, storeLearningAttempt, type LearningAttempt, type LearningEngineV1, type LearningEvent,
} from './learningEngine';
import { createCargoQuestion, createTurntableQuestion } from './spatial';
import { createOrder } from './scan';

const base:LearningEvent={owner:'ao',skill:'cargo',id:'one',session:'a',fact:'red',level:3,outcome:'independent'};
const attempt:LearningAttempt={id:base.id,skill:base.skill,misses:1,variant:1,stage:0,assisted:true,
  fact:base.fact,hinting:true,level:3,guide:0};
const persisted=(s:LearningEngineV1)=>readLearningEngine(JSON.parse(JSON.stringify(s)),s.owner)!;
function feed(engine:LearningEngineV1|undefined,rows:Partial<LearningEvent>[]) {
  for (const row of rows) {
    const id=row.id??'slot:'+(engine?.recent.length??0);
    const s=recordLearning(engine,{...base,id,fact:id,...row})!;
    expect(persisted(s)).toEqual(s);
    engine=persisted(s);
  }
  return engine!;
}
const support={outcome:'supported'} as const;
const struggle={outcome:'unresolved'} as const;
const transfer={outcome:'recoveredTransfer'} as const;

test('別の二題で一時的な足場。低い段で二題ずつ成功して薄め、元の段へ戻す',()=>{
  const a=feed(undefined,[support]);
  expect(learningOffer(a,'cargo',1)).toEqual({recommended:3,level:3,guide:0});
  const b=feed(a,[struggle]);
  expect(learningOffer(b,'cargo',1)).toEqual({recommended:3,level:2,guide:2});
  expect(learningOffer(b,'bridge',4)).toEqual({recommended:4,level:4,guide:0});
  const c=feed(b,[{level:2,fact:'c'},{level:2,fact:'c'}]);
  expect(learningOffer(c,'cargo',1).guide).toBe(2);
  const d=feed(c,[{level:2,fact:'d',...transfer}]);
  expect(learningOffer(d,'cargo',1)).toEqual({recommended:3,level:2,guide:1});
  const e=feed(d,[{level:2},{level:2}]);
  expect(learningOffer(e,'cargo',1)).toEqual({recommended:3,level:3,guide:0});
  expect(e.skills.cargo).toMatchObject({supported:1,unresolved:1,recoveredTransfer:1,independent:4});
  expect(e.skills.cargo.window).toHaveLength(2);
  expect(a.skills.cargo.guide).toBe(0);
});

test('固定レベルで自動段は動かさず、同じレベルの支援だけを増減する',()=>{
  const fixed={fixed:true,level:4};
  const a=feed(undefined,[{...fixed,...support},{...fixed,...support}]);
  expect(learningOffer(a,'cargo',2,4)).toEqual({recommended:2,level:4,guide:2});
  expect(learningOffer(a,'cargo',2,3)).toEqual({recommended:2,level:3,guide:0});
  expect(learningOffer(a,'cargo',2)).toEqual({recommended:2,level:2,guide:0});
  const b=feed(a,[fixed,fixed]);
  expect(learningOffer(b,'cargo',2,4).guide).toBe(1);
  const c=feed(b,[fixed,fixed]);
  expect(learningOffer(c,'cargo',2,4).guide).toBe(0);
  expect(c.skills.cargo.window).toEqual([]);
  expect(learningOffer(feed(c,[{level:1,...support},{level:1,...struggle}]),'cargo',4))
    .toEqual({recommended:1,level:1,guide:2});
});

test('一つのセッション・同じ課題の周回・転移だけ・支援だけでは上がらない',()=>{
  const a=feed(undefined,[{},{},{},{},{}]);
  expect(a.skills.cargo.recommended).toBe(3);
  const b=feed(undefined,[{fact:'a'},{fact:'b'},{fact:'a'},{fact:'a'},{fact:'b',session:'b'}]);
  expect(b.skills.cargo.recommended).toBe(3);
  const c=feed(undefined,[transfer,transfer,transfer,transfer,{...transfer,session:'b'}]);
  expect(c.skills.cargo.recommended).toBe(3);
  const d=feed(undefined,[support,support,{...support,session:'b',level:2},{level:2,...support}]);
  expect(d.skills.cargo.recommended).toBe(3);
});

test('複数セッションの自力・転移を分け、直近五題中四題の成功で一段だけ進む',()=>{
  const a=feed(undefined,[{mode:'box'},{mode:'box'},support,transfer]);
  const b=feed(a,[{session:'b'}]);
  expect(b.skills.cargo).toMatchObject({recommended:4,independent:3,recoveredTransfer:1,supported:1,
    byMode:{box:{independent:2}},window:[]});
  const c=feed(b,[{},{},{},{},{session:'c'}]); // pre-generated Lv3 cards
  expect(c.skills.cargo.window).toEqual([]);
  expect(c.skills.cargo.recommended).toBe(4);
  expect(c.skills.cargo.independent).toBe(8);
});

test('一時的な低下だけでは長期推薦を下げず、複数セッションの困難と下位の成功がともに必要',()=>{
  const a=feed(undefined,[support,support,{level:2},{level:2},{level:2},{level:2}]);
  const b=feed(a,[{session:'b',...support},{session:'b',...support}]);
  expect(learningOffer(b,'cargo',4)).toEqual({recommended:3,level:2,guide:2});
  const c=feed(b,[{session:'b',level:2},{session:'b',level:2}]);
  expect(learningOffer(c,'cargo',4)).toEqual({recommended:2,level:2,guide:0});
  expect(c.skills.cargo).toMatchObject({independent:6,supported:4,window:[]});
  const d=feed(a,[support,support,{level:2},{level:2}]);
  expect(learningOffer(d,'cargo',4)).toEqual({recommended:3,level:2,guide:1});
});

test('練習専用は正誤・自力・足場に混ぜない。同じ仕掛けの連打は別問にならない',()=>{
  const a=feed(undefined,[{...support,fact:'A'},{...support,fact:'A'}]);
  expect(a.skills.cargo.guide).toBe(0);
  const pending=storeLearningAttempt(a,'ao',{...attempt,practiceOnly:true});
  const b=recordLearning(pending,{...base,...transfer,fact:'B'})!;
  expect(b.skills.cargo).toMatchObject({practiceOnly:1,independent:0,recoveredTransfer:0,guide:0});
  expect(b.skills.cargo.window).toEqual(a.skills.cargo.window);
  expect(feed(b,[{...support,fact:'B'}]).skills.cargo.guide).toBe(2);
});

test('保存→別モード→再開でも初回ミス・元の問題・支援・レベルを消さず、一度だけ確定',()=>{
  const a=storeLearningAttempt(undefined,'ao',attempt)!;
  expect(storeLearningAttempt(a,'riku',attempt)).toBe(a);
  expect(storeLearningAttempt(a,'ao',{...attempt,variant:0})).toBe(a);
  expect(storeLearningAttempt(a,'ao',{...attempt,misses:0})).toBe(a);
  expect(storeLearningAttempt(a,'ao',{...attempt,skill:'shape'})).toBe(a);
  const b=storeLearningAttempt(a,'ao',{...attempt,assisted:false,level:1,fact:'replaced',hinting:false})!;
  const c=persisted(storeLearningAttempt(b,'ao',{...attempt,id:'two'})!);
  expect(learningAttempt(c,'one')).toEqual({...attempt,hinting:false});
  expect(recordLearning(c,{...base,owner:'riku'})).toBe(c);
  expect(recordLearning(c,{...base,variant:0})).toBe(c);
  expect(recordLearning(c,{...base,level:2})).toBe(c);
  expect(recordLearning(c,{...base,...transfer})!.skills.cargo.lastOutcome).toBe('supported');
  expect(recordLearning(c,base)!.skills.cargo.lastOutcome).toBe('supported');
  const d=persisted(recordLearning(c,{...base,fact:'fresh',...transfer})!);
  expect(d.skills.cargo.lastOutcome).toBe('recoveredTransfer');
  expect(learningAttempt(d,'one')).toBeUndefined();
  expect(learningAttempt(d,'two')).toBeDefined();
  expect(recordLearning(d,base)).toBe(d);
  expect(storeLearningAttempt(d,'ao',attempt)).toBe(d);
  expect(readLearningEngine(d,'riku')).toBeUndefined();
});

test('足場を自力で使う二題は、混同しやすい明示ヒントと別に扱う',()=>{
  let a=feed(undefined,[support,support]);
  for (const id of ['x','y']) {
    a=storeLearningAttempt(a,'ao',{id,skill:'cargo',misses:0,variant:0,stage:2,guide:2,assisted:false,level:2})!;
    a=feed(a,[{id,level:2}]);
  }
  expect(a.skills.cargo).toMatchObject({guide:1,independent:2});
});

test('旧版・破損分岐・不明キー・巨大件数の隔離。戦績は現在のパイロットのものだけ',()=>{
  for (const raw of [undefined,null,[],{v:2,owner:'ao'},{v:1,owner:'other'}]) expect(readLearningEngine(raw)).toBeUndefined();
  const raw={v:1,owner:'riku',skills:{mystery:{},constructor:{},story:{
    recommended:70,guide:42,independent:-4,supported:Infinity,unresolved:1e20,
    fixed:{level:-4},window:[null,{},'x'],byMode:{constructor:{},item:{independent:4}}}},
    recent:Array.from({length:300},(_,i)=>String(i)),
    active:{...attempt,variant:1e5,misses:-2},paused:[{},null,attempt]};
  const read=readLearningEngine(raw,'riku')!;
  expect(Object.keys(read.skills)).toEqual(['story']);
  expect(Object.keys(read.skills.story.byMode)).toEqual(['item']);
  expect(read.skills.story).toMatchObject({recommended:4,independent:0,supported:0,unresolved:99999,window:[]});
  expect(read.recent).toHaveLength(96);
  expect(read.active).toMatchObject({variant:128,misses:0});
  expect(read.paused).toBeUndefined();
  expect(recordLearning(read,{...base,owner:'riku',skill:'constructor'})).toBe(read);
  expect(persisted(read)).toEqual(read);
});

test('選択肢の並べ替え・乱数の末尾は別問としない。基準点が変われば別の課題',()=>{
  const cargo=createCargoQuestion(2,33);
  expect(learningSkill(cargo)).toBe('cargo');
  expect(learningFact({...cargo,choices:[...cargo.choices].reverse()})).toBe(learningFact(cargo));
  const turn=createTurntableQuestion(2,33);
  expect(learningFact({...turn,id:turn.id.split(':').slice(0,3).join(':')+':new'})).toBe(learningFact(turn));
  const order=createOrder(1,()=>0);
  expect(learningMode(order)).toBe(order.from);
  expect(learningFact({...order,nth:order.nth+1})).not.toBe(learningFact(order));
});

test('同じ文字でも見本と聞き取り、記憶課題でも耳と目の観察は分ける',()=>{
  const read={kind:'read' as const,prompt:'',voice:'',value:'か',options:['か','き'],support:true};
  const heard={...read,support:false};
  expect(learningMode(read)).toBe('visual');
  expect(learningMode(heard)).toBe('auditory');
  const a=feed(undefined,[{skill:'read',mode:learningMode(read)},
    {skill:'read',mode:learningMode(heard),outcome:'practiceOnly'},
    {skill:'memory',mode:'place'},{skill:'memory',mode:'heard',...transfer}]);
  expect(a.skills.read.byMode).toMatchObject({visual:{independent:1},auditory:{independent:0,practiceOnly:1}});
  expect(a.skills.memory.byMode).toMatchObject({place:{independent:1},heard:{recoveredTransfer:1}});
});

test('転移成功は記録しつつ、何度も試した末の正答は自力の昇段根拠にしない',()=>{
  let s:LearningEngineV1|undefined;
  for (const id of ['a','b']) {
    s=storeLearningAttempt(s,'ao',{...attempt,id,fact:id,variant:2,misses:2,hinting:false});
    s=feed(s,[{id,fact:'fresh',...transfer}]);
  }
  expect(s!.skills.cargo).toMatchObject({recoveredTransfer:2,supported:0,independent:0,guide:2,
    window:[{fact:'a',outcome:'supported'},{fact:'b',outcome:'supported'}]});
  const once=storeLearningAttempt(undefined,'ao',{...attempt,hinting:false});
  const fresh=feed(once,[{id:attempt.id,fact:'new',...transfer}]);
  expect(fresh.skills.cargo.window[0].outcome).toBe('recoveredTransfer');
});
