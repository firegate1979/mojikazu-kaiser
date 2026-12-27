import { expect, it } from 'vitest';
import { createMission, digits, ranks, voiced, isBrain } from '../learning/curriculum';
import { collect, completeMission, newSave, persist, readSave, saveKey } from './save';
import { spawn, awake } from './enemyAI';
import { cards, station, isBoss, rivalStage, rivalUnlocked, awakenedBoss } from './routes';
import { setIndex, setParts, sets } from './sets';

it.each([1,2,3])('v%i の名前・パーツ・★・スタンプ・履歴・ずかんをv4へ移す', v=>{
  const key = 'mojikazu-kaiser:'+v;
  const old = { name:'とも', known:['と','も'], stamps:2, plays:11, stampDays:7, day:newSave().day,
    read:{と:1}, numbers:{7:2}, trace:{も:2}, owned:[...newSave().owned,'head:3','color:5'],
    stars:{'color:5':4,'head:3':2}, robot:{...newSave().robot, head:3,color:5,emblem:'と'}, cardCount:6 };
  const data = new Map([[key,JSON.stringify(old)]]);
  const disk = {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,s:string)=>data.set(k,s)};
  const save = readSave(disk);
  expect(save).toMatchObject(old);
  expect(save.collected).toEqual([0,1,2,3,4,5]);
  persist(save,disk);
  expect(saveKey).toBe('mojikazu-kaiser:4');
  expect(data.get(key)).toBe(JSON.stringify(old));
  expect(readSave(disk)).toEqual(save);
});

it('v3で覚醒したまま終了した場合も、最初の表示から覚醒カードがある',()=>{
  const old = { owned:setParts(sets[0]).map(p=>p.key), cardCount:8,
    robot:{...newSave().robot,head:5,wing:5,weapon:4,shield:5} };
  const save=readSave({getItem:k=>k==='mojikazu-kaiser:3'?JSON.stringify(old):null});
  expect(save.collected).toEqual([0,1,2,3,4,5,6,7,28]);
  expect(save.cardCount).toBe(9);
});

it('全40駅、初回限定のボス報酬、周回、再挑戦、覚醒で全33種がそろう', ()=>{
  let save = newSave();
  for (let i=0;i<80;i++) {
    const trip = station(save.distance);
    expect(trip.line).toBe(Math.floor(i/10)%4);
    expect(trip.stop).toBe(i%10+1);
    expect(trip.boss).toBe((i+1)%5===0);
    expect(isBoss(trip.enemy)).toBe(trip.boss);
    expect(trip.lap).toBe(i<40?1:2);
    const result=completeMission(save,5,()=>.2,save.day,trip);
    expect(result.drops[0].kind==='boss').toBe(trip.boss && i<40);
    if (i===4) expect(setParts(sets[0]).map(p=>p.key)).toContain(result.drops[0].key);
    save=result.save;
    expect(save.collected).toContain(trip.enemy);
    expect(save.distance).toBe(i+1);
  }
  expect(completeMission(save,5,()=>0,save.day,station(4)).save.distance).toBe(80);
  for (const series of sets) {
    const robot = { ...save.robot, head:setIndex(series,'head'), wing:setIndex(series,'wing'),
      weapon:setIndex(series,'weapon'),shield:setIndex(series,'shield') };
    save=collect({...save,robot});
  }
  expect(cards).toHaveLength(33);
  expect(save.collected).not.toContain(32);
  save=completeMission(save,5,()=>0,save.day,rivalStage).save;
  expect(save.distance).toBe(80);
  expect([...save.collected].sort((a,b)=>a-b)).toEqual(cards.map((_,i)=>i));
});

it('路線ごとの新出テーマと復習・ボス5問', ()=>{
  const s=newSave();
  for (let i=0;i<4;i++) {
    const asked=createMission('patrol',s,1,()=>.8,i,true);
    expect(asked).toHaveLength(5);
    // The second patrol opens at its second station.
    const qs=[asked[3],...asked.slice(0,3),asked[4]];
    if (i===0) expect(qs[0].value).toBeLessThanOrEqual(5);
    if (i===1) expect(qs[0].value).toBeGreaterThan(5);
    if (i===2) {
      expect(qs[0]).toMatchObject({constellation:true});
      expect(voiced).toContain(qs[2].value);
    }
    expect(String(createMission('word',s,1,()=>.8,i)[0].value)).toHaveLength(Math.max(2,i+1));
    expect([...ranks[i], ...digits]).toContain(createMission('trace',s,1,()=>.8,i)[0].value);
    // ひらめき in the fourth slot, and the boss scan as the fifth (a different game).
    const [spark, scan] = [qs[3], qs[4]];
    if (!isBrain(spark) || !isBrain(scan)) throw Error('ひらめき枠');
    expect(scan.kind).not.toBe(spark.kind);
    expect(scan.voice.startsWith('ボス かいせき！ ')).toBe(true);
  }
});
it('あといくつと10＋バラの全解答に重複のない3択を出す', ()=>{
  const s = newSave();
  for (let i=0;i<10;i++) {
    const [a,b]=createMission('numbers',s,i,()=>.6,3);
    if (a.kind!=='complement'||b.kind!=='teens') throw Error('宇宙の問題');
    for (const q of [a,b]) {
      expect(q.options).toContain(q.value);
      expect(new Set(q.options).size).toBe(3);
    }
    expect(a.prompt).toContain((10-a.value)+'こ');
    s.numbers['to10-'+a.value]=2;
    s.numbers[b.value]=2;
  }
  for (let n=11;n<=20;n++) expect(s.numbers[n]).toBe(2);
  for (let n=1;n<=9;n++) expect(s.numbers['to10-'+n]).toBe(2);
});

it('keeps legacy cards and station progress on rival replays', () => {
  for (const version of [4,5]) {
    const collected=Array.from({length:32},(_,i)=>i);
    const save=readSave({getItem:key=>key==='mojikazu-kaiser:'+version ? JSON.stringify({...newSave(),distance:39,collected}) : null});
    expect(save.collected).toEqual(collected);
    expect(rivalUnlocked(save)).toBe(false);
    expect(rivalUnlocked({...save,rival:true})).toBe(true);
    expect(rivalUnlocked(completeMission(save,5,()=>0,save.day,station(39)).save)).toBe(true);
    expect(completeMission(save,5,()=>0,save.day,rivalStage).save.distance).toBe(39);
  }
  for (let d=0;d<120;d++) {
    const trip=station(d);
    expect(awake({...spawn(trip.enemy),awakened:awakenedBoss(trip)})).toBe(d>=40 && d%10===9);
  }
});
