import { it, expect } from 'vitest';
import { Mesh, Object3D, Vector3 } from 'three';
import { attacks } from '../anim/moves';
import { partCatalog, categories, parts, partKey, paint, styleSlots,
  robotLook, loadoutKey, visualKey, type Category, type Robot } from '../game/parts';
import { newPilotSave, pilotSaveKey, readPilotSave } from '../game/pilotProfiles';
import { battleStats } from '../game/progressionV91';
import { equippedStars } from '../game/save';
import { shortParts, categoryNames } from '../ui/labels';
import { Robot3D, buildTrain, P, morph } from './Robot3D';
import { disposeTree } from './geometry';

const latest:Robot = {head:12,wing:12,weapon:13,shield:12,color:10,
  shoulder:5,aura:5,nose:5,livery:5,emblem:'★'};

it('v10: all saved ids are unique, labelled, paintable and have an animation',()=>{
  expect(partCatalog).toHaveLength(88);
  expect(new Set(partCatalog.map(p=>p.key)).size).toBe(partCatalog.length);
  expect(paint).toHaveLength(parts.color.length);
  expect(new Set(paint.map(c=>c.join())).size).toBe(parts.color.length);
  expect(attacks).toHaveLength(parts.weapon.length);
  expect(attacks.slice(8).map(a=>a.sound)).toEqual(['slash','thrust','drill','cannon','heavy','heavy']);
  for(const slot of categories) {
    expect(categoryNames[slot]).toBeTruthy();
    expect(shortParts[slot]).toHaveLength(parts[slot].length);
    const items=partCatalog.filter(item=>item.category===slot);
    expect(items.map(p=>p.name)).toEqual([...parts[slot]]);
    expect(new Set(items.map(p=>p.rarity))).toEqual(new Set(['silver','gold','rainbow']));
    expect(items.every(p=>p.key===partKey(slot,p.index))).toBe(true);
    expect(latest[slot]).toBe(parts[slot].length-1);
  }
});

it('v9.6.1 pilots retain valid gear, never inherit a sibling, forged shine or locked slots',()=>{
  const v96={head:8,wing:8,shield:8,weapon:7,color:6,emblem:'★'};
  const ao=newPilotSave('ao');
  const entries=Object.entries(v96).filter(([slot])=>slot!=='emblem').map(([slot,i])=>slot+':'+i);
  const disk={getItem:(k:string)=>k===pilotSaveKey('ao') ? JSON.stringify({
    ...ao,owned:entries,stars:{'wing:8':4,'nose:5':4},robot:{...v96,nose:5,aura:-4,shine:{head:4}},
  }): null};
  const a=readPilotSave('ao',disk);
  const r=readPilotSave('riku',disk);
  expect(loadoutKey(a.robot)).toBe(loadoutKey(v96));
  expect(a.robot.shine).toBeUndefined();
  expect(robotLook(a).shine).toEqual({wing:4});
  expect(robotLook(r).shine).toBeUndefined();
  for(const k of styleSlots) {
    expect(a.robot[k]).toBe(0);
    expect(a.owned).toContain(k+':0');
    expect(a.owned).not.toContain(k+':5');
  }
});

// Deliberately ignore name, userData, color and materials. Test actual shapes,
// including mounted transforms, not just the existence of a catalogue row.
function shape(o:Object3D) {
  o.updateWorldMatrix(true,true);
  const sample=new Vector3();
  const values:number[]=[];
  o.traverseVisible(child=>{
    if(!(child instanceof Mesh)) return;
    const a=child.geometry.attributes.position;
    values.push(a.count);
    for(let i=0;i<a.count;i+=Math.max(1,Math.floor(a.count/32))) {
      sample.fromBufferAttribute(a,i).applyMatrix4(child.matrixWorld);
      values.push(Math.round(sample.x*1000),Math.round(sample.y*1000),Math.round(sample.z*1000));
    }
  });
  if (!values.length || !values.every(Number.isFinite)) throw Error('Empty or non-finite '+o.name);
  return values.join(',');
}

function mounted(slot:Category,rig:ReturnType<typeof Robot3D>) {
  switch(slot){
    case 'head': return rig.J.head;
    case 'wing': return rig.J.wingL;
    case 'shield': return rig.J.shieldMt;
    case 'weapon': return rig.J.weapon;
    case 'shoulder': return rig.J.arL;
    case 'color': return rig.J.chest;
    default: return rig.fx.garment[slot];
  }
}

it('v10: the new lines differ in solid geometry on hero AND in folded rail mode',()=>{
  for(const slot of categories) {
    if(slot==='color') continue;
    const start={head:9,wing:9,weapon:8,shield:9,shoulder:0,aura:0,nose:0,livery:0}[slot];
    const seen=new Set<string>(), folded=new Set<string>();
    for(let i=start;i<parts[slot].length;i++){
      const look={...latest,[slot]:i};
      const rig=Robot3D(look);
      const train=buildTrain(rig.loadout);
      rig.update(.31,.2,P.idle);
      expect(rig.root.userData.visualKey).toBe(visualKey(look));
      expect(train.group.userData.visualKey).toBe(visualKey(look));
      seen.add(shape(mounted(slot,rig)));
      for(const k of [0,.3,.67,1]) morph(rig,train,k);
      folded.add(shape(train.group));
      rig.dispose();
      disposeTree(train.group);
    }
    expect(seen.size,slot).toBe(parts[slot].length-start);
    expect(folded.size,slot).toBe(parts[slot].length-start);
  }
},60000);

it('a 4-star wing cannot mask a 2→3-star duplicate on the train or the robot',()=>{
  const seed=newPilotSave('ao');
  function simulate(level:2|3){
    const s={...seed,robot:latest,owned:partCatalog.map(p=>p.key),
      stars:{'wing:12':4 as const,'nose:5':level}};
    expect(equippedStars(s)).toBe(4);
    const look=robotLook(s);
    const rig=Robot3D(look,equippedStars(s));
    const train=buildTrain(rig.loadout);
    const snapshot={hero:shape(rig.fx.garment.nose), key:visualKey(look), rail:shape(train.group), stats:battleStats(s)};
    rig.dispose();
    disposeTree(train.group);
    return snapshot;
  }
  const a=simulate(2), b=simulate(3);
  expect(b.key).not.toBe(a.key);
  expect(b.hero!==a.hero && b.rail!==a.rail).toBe(true);
  expect(b.stats.ap).toBe(a.stats.ap);
  expect(latest.shine).toBeUndefined();
});
