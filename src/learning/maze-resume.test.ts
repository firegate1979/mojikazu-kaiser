import { describe,expect,it } from 'vitest';
import { createMaze,mazeArrow,mazeAt,mazeLocked,mazePath,mazeStart,mazeStep,readMazeProgress,
  type MazeProgress,type MazeQuestion,type MazeState } from './maze';

const puzzle=(level:1|2|3,seed:number)=>createMaze(level,()=> (seed-1+.21)/100000);
const snapshot=(q:MazeQuestion,state:MazeState,assisted=false):MazeProgress=>({v:1,level:q.level,seed:q.seed,state,assisted});
function travel(q:MazeQuestion,state:MazeState,to:number) {
  const path=mazePath(q,mazeAt(state),to)!;
  return path.slice(1).reduce((s,next)=>mazeStep(q,s,next).state,state);
}

describe('めいろの中断を検証して復元',()=>{
  it('通ったレールと星を復元し、引き返しても星は保たれる',()=>{
    const q=puzzle(1,15), star=q.path.find(c=>q.items[c]?.t==='star')!;
    const atStar=travel(q,mazeStart(q),star), rewind=travel(q,atStar,q.start);
    expect(atStar.stars).toEqual([star]);
    expect(rewind).toMatchObject({trail:[q.start],stars:[star]});
    const saved=JSON.parse(JSON.stringify(snapshot(q,rewind,true)));
    expect(readMazeProgress(q,saved)).toEqual(saved);
    expect(readMazeProgress(q,saved)?.state.trail).not.toBe(saved.state.trail);
  });

  it('コア・番号駅・行き止まりのやり直しを正しく検証し、ゴールだけは保存対象外',()=>{
    const core=puzzle(3,17), coreCell=+Object.keys(core.items).find(c=>core.items[+c].t==='core')!;
    const state=travel(core,travel(core,mazeStart(core),coreCell),core.start);
    expect(state.core).toBe(true);
    expect(readMazeProgress(core,snapshot(core,state))?.state.core).toBe(true);
    expect(mazeLocked(core,state)).toBe(false);
    expect(readMazeProgress(core,snapshot(core,travel(core,state,core.goal)))).toBeUndefined();

    const order=puzzle(3,18);
    let ordered=mazeStart(order);
    for(let n=1;n<=3;n++) ordered=travel(order,ordered,+Object.keys(order.items).find(c=>order.items[+c].n===n)!);
    expect(readMazeProgress(order,snapshot(order,ordered))?.state.nextNum).toBe(4);

    const q=puzzle(1,27), dead=travel(q,mazeStart(q),q.dead[0]);
    expect(readMazeProgress(q,snapshot(q,dead))?.state.bumps).toBe(1);
    expect(readMazeProgress(q,snapshot(q,{...dead,bumps:0}))).toBeUndefined();
  });

  it('異なるシード、輪、壁、偽の収集順、無効な数値を受け付けない',()=>{
    const q=puzzle(1,21), fresh=mazeStart(q);
    const adjacent=q.adj[q.start][0];
    const secondStar=q.path.filter(c=>q.items[c]?.t==='star')[1];
    const atFirst=travel(q,fresh,q.path.find(c=>q.items[c]?.t==='star')!);
    for(const value of [
      {...snapshot(q,fresh),seed:q.seed+1},
      snapshot(q,{...fresh,trail:[q.start,adjacent,q.start]}),
      snapshot(q,{...fresh,trail:[q.start,q.goal]}),
      snapshot(q,{...fresh,trail:[q.start,q.adj.length]}),
      snapshot(q,{...fresh,stars:[secondStar]}),
      snapshot(q,{...atFirst,stars:[]}),
      snapshot(q,{...fresh,core:true}),
      snapshot(q,{...fresh,nextNum:2}),
      snapshot(q,{...fresh,bumps:Infinity}),
      snapshot(q,{...fresh,won:true}),
    ]) expect(readMazeProgress(q,value)).toBeUndefined();
  });

  it('矢印方向は盤上で合法な道だけを採用し、左右をラップしない',()=>{
    const q=puzzle(2,82);
    for(const [cell,adj] of q.adj.entries()) {
      for(const [key,delta] of [
        ['ArrowLeft',-1],['ArrowRight',1],['ArrowUp',-q.cols],['ArrowDown',q.cols],
      ] as const) {
        const expected=adj.includes(cell+delta) ? cell+delta : undefined;
        expect(mazeArrow(q,cell,key)).toBe(expected);
      }
    }
    expect(mazeArrow(q,q.start,'Enter')).toBeUndefined();
  });
});
