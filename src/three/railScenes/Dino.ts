import * as THREE from 'three';
import { makeRailRoute } from '../RailRoute';
import { buildFamily } from './DinoFamily';
import { fork } from './DinoFork';
import { ruins } from './DinoRuins';
import { forest } from './DinoForest';
import type { RailScene } from '../RailScene';

const route = makeRailRoute({
  main: [
    [-21,4.65,17.2],[-15.7,4.65,16.1],[-8.7,4.65,16.44],[-1.6,4.65,18.75],
    [6.75,4.65,19.4],[14.1,4.65,14.65],[15,4.65,8.65],[15,4.65,2.1],
    [14.1,4.65,-4.15],[9.1,4.65,-7.66],[2.65,4.65,-7.82],[-3.4,4.65,-5.14],
    [-10.12,4.65,-3.78],[-16.75,4.65,-6.9],[-19.2,4.65,-13.7],
    [-16.4,4.65,-20.65],[-9.5,4.65,-22.8],[-2.7,4.65,-22.8],[3.55,4.65,-22.8],
  ],
  reward:[[20.39,4.65,8.54],[20.53,4.65,1.72]],
  thrill:[[10.47,4.65,8.61],[10.32,4.65,2.18]],
  ballast:0x62616a, steel:0xffedc9, sleeper:0xa86136,
});

export const dino:RailScene = {
  route,
  background:'#a8e6db', title:'きょうりゅうの もり', startLabel:'しだのたにえき',endLabel:'いせきのもんえき',
  scenery(root,roof) {
    forest(root,route);
    ruins(root,roof??root,route);
    const step=buildFamily(root), spray=fork(root);
    return (time,motion)=>{
      const t=motion?.reduced?0:time;
      step(t,motion);
      spray(t,motion);
    };
  },
  landmarks(knot) {
    const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
    if(knot<3.2) return [v(Math.min(.5,-12.15+.51*(route.point(knot).x+21)),9.26,8.65)];
    if(knot>=4.1&&knot<=6.5) return [v(13.3,9,5.25),v(23.9,5.8,5.35)];
    if(knot>=12.7&&knot<=15.5) return [v(-19.25,11.5,-15.22)];
    return [];
  },
};
