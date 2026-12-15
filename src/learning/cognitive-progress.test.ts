import { expect, test } from 'vitest';
import {
  cleanCognitiveProgress, cognitiveGames, progressFor, recordCognitive,
  type CognitiveProgress,
} from './cognitive';
import type { Lv4 } from './brainTypes';

const compose=(level:Lv4)=>cognitiveGames.compose.create(level,()=>.3);

test('4/5を満たす前は進級せず、新レベルの窓は空から始まる',()=>{
  let p:CognitiveProgress={};
  const record=(first:boolean,qualified=true)=>{p=recordCognitive(p,compose(1),{first,qualified});};
  for(let i=0;i<4;i++) record(true);
  expect(progressFor(p,'compose')).toMatchObject({level:1,sample:4,successes:4,percent:100});
  record(true,false);
  expect(progressFor(p,'compose')).toMatchObject({level:2,sample:0,successes:0,seen:5,first:4,percent:80});
  expect(progressFor(p,'mora')).toMatchObject({level:1,seen:0,percent:null,exposed:false});
  // A pre-existing board can still finish a question held on Lv1, without
  // promoting Lv2 based on easier questions.
  for(let i=0;i<5;i++) record(true);
  expect(progressFor(p,'compose')).toMatchObject({level:2,sample:0,seen:10,first:9,percent:90});
});

test('ヒントと誤答は成功から外す。5問を超えると最も古い1問だけが窓から外れる',()=>{
  let p:CognitiveProgress={};
  for(const [first,assisted] of [[false,false],[true,false],[true,true],[true,false],[true,false],[true,false]]) {
    p=recordCognitive(p,compose(1),{first},assisted);
    if(p.compose!.seen===5) expect(progressFor(p,'compose')).toMatchObject({level:1,sample:5,successes:3});
  }
  expect(progressFor(p,'compose')).toMatchObject({level:2,seen:6,first:4,sample:0,percent:67});
});

test('L4も初回ヒントなし4/5で修了。あとで失敗しても降格なし',()=>{
  let p:CognitiveProgress={};
  for(const l of [1,2,3,4] as const) {
    for(let i=0;i<5;i++) p=recordCognitive(p,compose(l),{first:i<4});
    expect(cleanCognitiveProgress(p)).toEqual(p);
  }
  expect(progressFor(p,'compose')).toMatchObject({level:4,mastered:true,sample:5,successes:4,seen:20,first:16,percent:80});
  for(let i=0;i<5;i++) p=recordCognitive(p,compose(4),{first:false});
  expect(progressFor(p,'compose')).toMatchObject({level:4,mastered:true,sample:5,successes:0});
  expect(cleanCognitiveProgress(p)).toEqual(p);
});

test('聞けない場合の練習は経験の有無のみ保存、計測に混ぜない',()=>{
  const q=cognitiveGames.mora.create(1,()=>.2);
  const p=recordCognitive(undefined,q,{first:true});
  expect(recordCognitive(p,q,{first:true,eligible:false})).toBe(p);
  expect(progressFor(p,'mora')).toMatchObject({level:1,exposed:true,seen:0,first:0,sample:0,percent:null});
  expect(progressFor(recordCognitive(p,q,{first:true,eligible:true}),'mora')).toMatchObject({seen:1,first:1,percent:100});
});

test('破損データの新規フィールドだけを狭める、あり得ない進級や率を表示しない',()=>{
  const p=cleanCognitiveProgress({
    compose:{level:4,seen:0,first:100,window:[true,true,true,true,true],mastered:true},
    mora:{level:2,seen:5,first:7,window:['n',null,true],exposed:false},constructor:{},
  });
  expect(Object.keys(p)).toEqual(['compose','mora']);
  expect(progressFor(p,'compose')).toMatchObject({level:1,seen:0,first:0,sample:0,mastered:false});
  expect(progressFor(p,'mora')).toMatchObject({level:2,seen:5,first:5,sample:0});
});
