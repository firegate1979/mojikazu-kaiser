import { describe,expect,it } from 'vitest';
import { BOARD_SLOT_IDS } from '../game/sugoroku';
import { createForcedBrain } from './brain';
import { createBoardV3Deck, createMission, createSugorokuDeck, isBrain, ranks, starterKana, voiced, type Profile, type Question } from './curriculum';
import { parsePart } from './shapes';
import { mazeDistances } from './maze';
import { misleadingEnds } from './scan';
import type { CognitiveDeck } from './cognitive';
import type { ProgressSettings } from '../game/progressSettings';

const rng=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const profile:Profile={
  name:'',known:starterKana,focus:'patrol',numbers:{9:2},read:{か:2},trace:{し:2},
  brain:{'dots:1':2,'tangram:1':2,'maze:1':2,'maze:2':2},dotsProgress:{},tangramProgress:{},
};
const deckOptions:CognitiveDeck={v:1,compose:1,mora:1,voice:true};
const adjusted=(perTheme:ProgressSettings['perTheme']):Profile=>({...profile,progressSettings:{preset:'auto',perTheme}});
type Traditional = ReturnType<typeof createMission>[number];
const numeric = (q:Traditional):q is Extract<Traditional,{kind:'count'|'load'|'pods'}>=>
  q.kind==='count'||q.kind==='load'||q.kind==='pods';

describe('保護者が選んだ難易度が、実際の問題にだけ反映される',()=>{
  it('かず：路線とは独立して1〜4から始め、最上級は10の補数と10台を出す',()=>{
    for(let seed=0;seed<32;seed++) {
      const low=createMission('numbers',adjusted({numbers:1}),seed,rng(seed),3);
      expect(low.every(q=>numeric(q) && q.value>=1 && q.value<=4)).toBe(true);
      const mid=createMission('numbers',adjusted({numbers:2}),seed,rng(seed),2);
      expect(mid.every(q=>numeric(q) && q.value>=1 && q.value<=6)).toBe(true);
      const high=createMission('numbers',adjusted({numbers:3}),seed,rng(seed),0);
      expect(high.every(q=>numeric(q) && (q.value>=5 || q.kind!=='load' && q.value===0) && q.value<=10)).toBe(true);
      const top=createMission('numbers',adjusted({numbers:4}),seed,rng(seed),0);
      expect(top[0]).toMatchObject({kind:'complement'});
      expect(top[1]).toMatchObject({kind:'teens'});
      for(const q of top) {
        if(q.kind==='complement'||q.kind==='teens'||numeric(q)) {
          expect(q.options.filter(n=>n===q.value)).toHaveLength(1);
        }
      }
    }
  });

  it('もじ：かなの見本、聞き取り、ことばの長さと運筆の範囲を切り替える',()=>{
    for(const level of [1,2,3,4] as const) {
      const p=adjusted({letters:level});
      const levels=createMission('letters',p,7,rng(81),3-level%4);
      const read=levels.find(q=>q.kind==='read'), word=levels.find(q=>q.kind==='word'), trace=levels.find(q=>q.kind==='trace');
      expect(read?.support).toBe(level<=2);
      expect(read?.options).toHaveLength(level===1?3:4);
      expect(read?.options).toContain(read?.value);
      if (level===1) expect(starterKana).toContain(read?.value);
      if (level===4) expect(voiced).toContain(read?.value);
      expect(word?.value.length).toBe(Math.max(2,level));
      expect(word?.options.length).toBeLessThanOrEqual(5);
      for(const glyph of word?.value ?? '') expect(word?.options).toContain(glyph);
      expect(ranks[level-1]).toContain(trace?.value);
      expect(trace?.value).toMatch(/^[ぁ-ゖ]$/);
    }
  });

  it('ひらめき：明示指定は自動の解放・昇級と無関係、設定だけで既存の学習記録を変えない',()=>{
    const p=adjusted({dots:1,tangram:4,memory:4,maze:4,scan:2});
    const before=JSON.stringify(p);
    expect(createMission('dots',p,3,rng(12),3).map(q=>isBrain(q)&&q.level)).toEqual([1,1,1,1]);
    expect(createMission('tangram',p,3,rng(13),0).map(q=>isBrain(q)&&q.level)).toEqual([4,4,4,4]);
    expect(createMission('maze',p,3,rng(19),0).map(q=>isBrain(q)&&q.level)).toEqual([3,3,3,3]);
    expect(createMission('scan',p,3,rng(10),0).map(q=>isBrain(q)&&q.level)).toEqual([2,2,2,2]);
    for(const q of createMission('memory',p,3,rng(17),0)) {
      expect(q).toMatchObject({kind:'memory',task:'order',grid:9,ordered:true});
      if(q.kind==='memory') expect(new Set(q.lit).size).toBe(4);
    }
    expect(JSON.stringify(p)).toBe(before);
  });

  it('4指定の迷路は番号を順に回る。スキャンは同じ操作をさらに難しくする',()=>{
    for(let seed=0;seed<36;seed++) {
      const maze=createForcedBrain('maze',4,rng(seed),new Set(),{});
      if(maze.kind!=='maze') throw new Error('wrong maze question');
      expect(maze).toMatchObject({level:3,requestedLevel:4,mission:'order',rings:'soft'});
      expect(maze.seed%2).toBe(0);
      const numbers=Object.entries(maze.items).filter(([,item])=>item.t==='num');
      expect(numbers.map(([,item])=>item.n).sort()).toEqual([1,2,3]);
      expect(numbers.every(([cell])=>mazeDistances(maze,maze.start).dist[Number(cell)]>=0)).toBe(true);
      expect(createForcedBrain('maze',4,rng(seed),new Set([`maze:3:${maze.seed}`]),{})).not.toEqual(maze);
      const compare=createForcedBrain('compare',4,rng(seed),new Set(),{});
      if(compare.kind!=='compare') throw new Error('wrong compare question');
      expect(compare.options).toHaveLength(4);
      expect(misleadingEnds(compare.sizes,compare.offsets,compare.axis)).toBe(true);
      expect(compare.sizes[Number(compare.value)]).toBe(compare.axis==='long'?5:2);
      const order=createForcedBrain('order',4,rng(seed),new Set(),{});
      if(order.kind!=='order') throw new Error('wrong order question');
      expect(order.from).toBe('front');
      expect(new Set(order.items).size).toBe(5);
      expect(order.value).toBe(String(order.count[order.nth-1]));
      const odd=createForcedBrain('odd',4,rng(seed),new Set(),{});
      if(odd.kind!=='odd') throw new Error('wrong odd question');
      const matched=odd.items.filter((_,i)=>i!==Number(odd.value));
      expect(new Set(matched).size).toBe(1);
      expect(Math.abs(Number(odd.items[Number(odd.value)].slice(6))-Number(matched[0].slice(6)))%180).toBe(90);
    }
  });

  it('4指定のかたち・パターンは、別の操作に変えずに本当に難しくする',()=>{
    for(let seed=0;seed<36;seed++) {
      const shape=createForcedBrain('shape',4,rng(seed),new Set(),{});
      if(shape.kind!=='shape') throw new Error('wrong shape question');
      expect(shape.task).toBe('rotate');
      expect([135,225,270,315]).toContain(parsePart(shape.target).turn);
      const fixed=createForcedBrain('shape',4,rng(seed),new Set(),{},true);
      if(fixed.kind!=='shape') throw new Error('wrong shape question');
      expect(parsePart(fixed.target).turn).toBe(270); // the old Board's four-position dial
      expect(shape.options).toContain(shape.value);
      const pattern=createForcedBrain('pattern',4,rng(seed),new Set(),{});
      if(pattern.kind!=='pattern') throw new Error('wrong pattern question');
      const hole=pattern.sequence.indexOf(null);
      expect(hole).toBeGreaterThanOrEqual(pattern.unit);
      expect(pattern.sequence.at(-1)).not.toBeNull();
      expect(pattern.value).toBe(pattern.sequence[hole%pattern.unit]);
      expect(new Set(pattern.options).size).toBe(3);
      expect(pattern.options.filter(value=>value===pattern.value)).toHaveLength(1);
    }
  });
});

describe('すごろくの難易度と空間問題の固定スロット',()=>{
  it('v1/v2は設定を渡しても公開v7.8の出題を変えず、新v3の自動は旧v3と一致する',()=>{
    for(let seed=0;seed<24;seed++) {
      const manual=adjusted({letters:4,numbers:1,shape:4,maze:4,bridge:4,camera:4});
      for(const version of [1,2] as const) {
        expect(createSugorokuDeck(manual,seed,rng(seed),seed%4,version,deckOptions))
          .toEqual(createSugorokuDeck(profile,seed,rng(seed),seed%4,version,deckOptions));
      }
      const auto={...profile,progressSettings:{preset:'auto'} as const};
      expect(createBoardV3Deck(auto,seed,rng(seed),seed%4,deckOptions,false,{bridge:4,camera:4}))
        .toEqual(createBoardV3Deck(profile,seed,rng(seed),seed%4,deckOptions));
    }
  });

  it('新規のマーカーがある盤の2駅だけ差し替え、明示＞自動＞Lv1',()=>{
    const orig=createBoardV3Deck(profile,1,rng(9),2,deckOptions);
    const initial=createBoardV3Deck(profile,1,rng(9),2,deckOptions,true);
    const auto=createBoardV3Deck(profile,1,rng(9),2,deckOptions,true,{bridge:2,camera:3});
    const forced=createBoardV3Deck(adjusted({bridge:4,camera:1}),1,rng(9),2,deckOptions,true,{bridge:2,camera:3});
    expect(initial['middle-link']).toMatchObject({kind:'bridge',level:1});
    expect(initial['final-scan']).toMatchObject({kind:'camera',level:1});
    expect(auto['middle-link']).toMatchObject({kind:'bridge',level:2});
    expect(auto['final-scan']).toMatchObject({kind:'camera',level:3});
    expect(forced['middle-link']).toMatchObject({kind:'bridge',level:4});
    expect(forced['final-scan']).toMatchObject({kind:'camera',level:1});
    for(const slot of BOARD_SLOT_IDS) if(slot!=='middle-link' && slot!=='final-scan') {
      if(slot!=='power' && slot!=='rescue') expect(initial[slot]).toEqual(orig[slot]);
      expect(forced[slot]).toEqual(initial[slot]);
    }
    expect(BOARD_SLOT_IDS).toHaveLength(13);
  });

  it('空間問題を追加した盤にも、タングラム・かたち・スキャンが出て明示レベルが効く',()=>{
    const power=new Set<string>(), rescue=new Set<string>();
    const scan=new Set(['compare','order','odd']);
    for(let seed=0;seed<96;seed++) {
      const random=(p:Profile)=>createBoardV3Deck(p,0,rng(seed),seed%4,deckOptions,true);
      const general=random(profile);
      power.add(general.power.kind);
      rescue.add(general.rescue.kind);
      expect(random(adjusted({letters:1})).power.kind).toBe('trace');
      const tangram=random(adjusted({tangram:4,shape:4}));
      expect(tangram.power).toMatchObject({kind:'tangram',level:4});
      expect(tangram.rescue).toMatchObject({kind:'shape',requestedLevel:4});
      const scanner=random(adjusted({scan:4}));
      expect(scan.has(scanner.rescue.kind)).toBe(true);
      expect(scanner.rescue).toMatchObject({requestedLevel:4});
      for(const slot of BOARD_SLOT_IDS) if(slot!=='power' && slot!=='rescue') {
        expect(tangram[slot]).toEqual(general[slot]);
        expect(scanner[slot]).toEqual(general[slot]);
      }
    }
    expect(power).toEqual(new Set(['trace','tangram']));
    expect(rescue).toEqual(new Set(['compose','shape',...scan]));
  });

  it('新盤の任意駅をすべて通る／すべて飛ばす場合も、同じ種類の操作を続けない',()=>{
    const operation=(q:Question)=>{
      switch(q.kind) {
        case 'bridge': case 'tangram': return 'assemble';
        case 'compose': case 'mora': case 'read': case 'compare': case 'order': case 'odd':
        case 'pattern': case 'complement': return 'choose';
        case 'trace': case 'dots': return 'draw';
        case 'load': case 'word': return 'sequence';
        case 'shape': return 'shape';
        case 'camera': return 'projection';
        case 'maze': return 'navigate';
        case 'memory': return 'recall';
        default: return q.kind;
      }
    };
    for(let seed=0;seed<32;seed++) {
      const d=createBoardV3Deck(profile,0,rng(seed),seed%4,{...deckOptions,voice:seed%2===0},true);
      for(let mask=0;mask<8;mask++) {
        const slots=[
          d.departure,d.power,...(mask&1?[d['detour-first']]:[]),d.switch,d.maze,
          ...(mask&2?[d['detour-second']]:[]),d['middle-scan'],d['middle-link'],d.rescue,
          ...(mask&4?[d['detour-third']]:[]),d.outfit,d['final-scan'],d['final-charge'],
        ];
        const operations=slots.map(operation);
        expect(operations.every((op,i)=>i===0 || op!==operations[i-1])).toBe(true);
        expect(slots.length).toBeGreaterThanOrEqual(10);
        expect(slots.length).toBeLessThanOrEqual(13);
      }
    }
  });

  it('各駅の指定レベルが効き、必須の迷路・補数と消音時の絵かなは残る',()=>{
    const p=adjusted({letters:1,compose:4,mora:3,maze:2,memory:3,dots:4,numbers:1});
    const d=createBoardV3Deck(p,4,rng(14),3,deckOptions,true);
    expect(d.departure).toMatchObject({kind:'compose',level:4});
    if(d.rescue.kind==='compose') expect(d.rescue.level).toBe(4);
    expect(d.switch).toMatchObject({kind:'mora',level:3});
    expect(d.maze).toMatchObject({kind:'maze',level:2});
    expect(d['middle-scan']).toMatchObject({kind:'memory',level:3,task:'order'});
    expect(d.outfit).toMatchObject({kind:'dots',level:4});
    expect(d['final-charge']).toMatchObject({kind:'complement'});
    if(d['final-charge'].kind==='complement') expect(d['final-charge'].value).toBeLessThanOrEqual(4);
    expect(starterKana).toContain(d.power.kind==='trace' ? d.power.value : '');
    const quiet=createBoardV3Deck(p,4,rng(14),3,{...deckOptions,voice:false},true);
    expect(quiet.switch).toMatchObject({kind:'read',support:true});
    for(const slot of BOARD_SLOT_IDS) if(slot!=='switch') expect(quiet[slot]).toEqual(d[slot]);
  });
});
