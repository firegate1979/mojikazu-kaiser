import * as THREE from 'three';
import type { Arena } from '../../game/stages';
import type { WorldId } from '../../game/worlds';
import { nightPalette } from '../railScenes/NightPalette';
import type { particles } from '../particles';
import { V, grp } from '../geometry';
import { themes } from './themes.js';
import { skyUniforms, skyDome, rng, puffs, columns, shards, ribbonRail } from './core.js';

const nightWorld:Partial<Record<Arena,WorldId>>={ocean:'ocean',dino:'dino',volcano:'volcano',abyss:'abyss',toy:'toy',city:'city',desert:'desert',glacier:'snow',skyrail:'skyrail',galaxy:'space',moon:'moon'};

/** Arenas can be saved and picked; 'town' is a set for the giant battle only. */
export type StageSet = Arena | 'town';
export function buildStage(id: StageSet, scene: THREE.Scene, quality: 'lite'|'movie'|'full', reduced: boolean, fx?: ReturnType<typeof particles>, night=false, home=false) {
  const def = themes[id];
  const root = grp(scene);
  const lite = quality === 'lite';
  // The quiz and the movie face the hero from the opposite side of the arena.
  if (quality !== 'full') root.rotation.y = Math.PI;
  const world=id === 'town' ? undefined : nightWorld[id];
  const colors=night && world ? nightPalette[world] : undefined;
  const U = skyUniforms(colors ? {...def.sky, top:colors.sky,hor:'#233759',bot:'#0c1434',stars:1.17,sunCol:'#dcecff',glowCol:colors.accent} : home && id === 'ocean' ? {...def.sky, top:'#2378c8', hor:'#3895c5', bot:'#275e9c', glow:.02} : def.sky);
  if (quality !== 'full') {
    U.uSunDir.value.x *= -1;
    U.uSunDir.value.z *= -1;
  }
  root.add(skyDome(U));
  const seed = [...id].reduce((n,ch) => (n*31+ch.charCodeAt(0)) >>> 0, 7);
  const foam = !lite && puffs(scene);
  const debris = quality === 'full' && shards(scene);
  const jets = quality === 'full' && !reduced && (id === 'ocean' || id === 'volcano') && columns(scene);
  if (debris) {
    if (id === 'glacier') debris.look('ice','#bff4ff','#3ad8ff',.8);
    else if (id === 'dino') debris.look('rock','#ac7843');
    else if (id === 'moon') debris.look('rock','#afbedb','#8cfaff',.38);
    else if (id === 'desert') debris.look('rock','#b26942','#ffe19a',.45);
    else if (id === 'abyss') debris.look('plate','#9ceee8','#40dffe',.52);
    else if (id === 'toy') debris.look('plate','#ffb674','#ffe36c',.46);
    else if (id === 'canyon') debris.look('rock','#9a5634');
    else if (id === 'volcano') debris.look('rock','#2a1d1a','#ff5a1f',.8);
    else debris.look('plate','#b8c2d8','#7a5cff',.4);
  }
  const count = (n: number) => reduced ? Math.ceil(n/4) : n;
  const api = def.build({
    root, scene, U, lite, reduced, compact: reduced || quality !== 'full', dark: id === 'dark-orbit', rnd: rng(seed),
    fx: fx && {...fx, emit: (p: THREE.Vector3,n: number,...opts: [string[],object]) => fx.emit(p,count(n),...opts)},
    puffs: foam && {emit: (p: THREE.Vector3,n: number,colors: string[],opts: object) => foam.emit(p,count(n),colors,opts)},
    shards: debris && {emit: (p: THREE.Vector3,n: number,opts: object) => debris.emit(p,count(n),opts)},
    columns: jets || {fire() {}},
  });
  const floorY = id === 'ocean' ? .45 : def.alt;
  const absent = V(500,0,500);
  return {
    floorY,
    altitude(t: number) { return def.alt + (reduced ? 0 : def.bob*Math.sin(t*1.6)); },
    rail(from: THREE.Vector3, to: THREE.Vector3) {
      const y = floorY + (id === 'ocean' ? .15 : 0);
      from.setY(y);
      to.setY(y);
      const bend = from.x > 0 ? -3.5 : 3.5;
      const curve = new THREE.CatmullRomCurve3([from,
        from.clone().lerp(to,.33).add(V(bend,def.railArc*.8,0)),
        from.clone().lerp(to,.66).add(V(-bend,def.railArc,0)), to]);
      return ribbonRail(scene,curve,def.rail,id === 'sky' ? 2.4 : 1.7);
    },
    update(t: number, dt: number, height: number, fov: number, kaiser: THREE.Vector3, kaiju = absent) {
      const clock = reduced ? 0 : t;
      U.uTime.value = reduced && id === 'ocean' ? t * .25 : clock;
      api.update(clock, reduced ? 0 : dt, {kaiser,kaiju});
      if (foam) foam.update(dt,height,fov);
      if (debris) debris.update(dt);
      if (jets) jets.update(dt,t);
    },
    wake(p: THREE.Vector3) { api.wake?.(p); },
    impact(p: THREE.Vector3, power: number, kind: 'land'|'fall') {
      const at = p.clone();
      if (id !== 'sky' || kind === 'land') at.y = floorY;
      return api.impact?.(at,power,kind)?.split(' ')[0] ?? '';
    },
  };
}
