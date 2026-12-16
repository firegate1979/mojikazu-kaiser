import { describe, expect, it, vi } from 'vitest';
import { consistentGacha, grantJourneyV100, openPatrolCapsule } from './autoGachaV100';
import { grantPatrol, progression, type QualityTier } from './progressionV91';
import { newPilotSave, pilotSlotSession, readPilotSave, persistPilotSave, type PilotId } from './pilotProfiles';
import { partCatalog, robotLook } from './parts';
import { readSave, type Save } from './save';

const reload=(save:Save)=>readSave({getItem:()=>JSON.stringify(save)});
function battle(save:Save,qualityTier:QualityTier=0):Save {
  return {...grantJourneyV100(save,qualityTier),sugorokuReward:{
    v:1,theme:1,phase:'pilot',atDistance:0,tripDistance:0,qualityTier,capsuleIndex:0,
    fullMovie:false,drops:[],ownedBefore:save.owned,card:null}};
}
function disk() {
  const data=new Map<string,string>();
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}};
}

describe('one v10 grant per completed Board, not per render',()=>{
  it.each([[0,'silver'],[1,'gold'],[2,'rainbow']] as const)('is deterministic across retry at tier %i (%s)',(tier,name)=>{
    for(const id of ['ao','riku'] as PilotId[]) {
      const start=battle(newPilotSave(id),tier);
      const first=openPatrolCapsule(start,id);
      expect(first.sugorokuReward).toMatchObject({phase:'capsule',capsuleIndex:0,qualityTier:tier});
      expect(first.sugorokuReward?.drops).toHaveLength(1);
      const d=first.sugorokuReward!.drops[0];
      expect(d).toMatchObject({category:'weapon',isNew:true,rarity:name});
      expect(openPatrolCapsule(reload(start),id).sugorokuReward?.drops).toEqual([d]);
      expect(first.autoGachaV100).toMatchObject({count:1,owner:id,lastKey:d.key});
      expect(openPatrolCapsule(first,id)).toBe(first);
      const resumed=reload(first);
      expect(resumed.journeyReadOnly).toBeUndefined();
      expect(resumed.sugorokuReward).toEqual(first.sugorokuReward);
      expect(openPatrolCapsule(resumed,id)).toBe(resumed);
      const stale={...first,sugorokuReward:start.sugorokuReward};
      expect(openPatrolCapsule(stale,id)).toBe(stale);
      expect(reload(stale).journeyReadOnly).toBe(true);
      const closed={...first,sugorokuReward:undefined};
      expect(openPatrolCapsule(closed,id)).toBe(closed);
      expect(openPatrolCapsule(battle(closed,tier),id).sugorokuReward?.drops[0].category).toBe('nose');
    }
  });

  it('pays neither a preview nor a different slot; an old voucher is not consumed or multiplied',()=>{
    const s=grantPatrol(grantPatrol(grantPatrol(newPilotSave('ao'),0),0),0);
    expect(openPatrolCapsule(s,'ao')).toBe(s);
    const pilot=battle(s);
    const theater={...pilot,sugorokuReward:{...pilot.sugorokuReward!,phase:'theater' as const}};
    expect(openPatrolCapsule(theater,'ao')).toBe(theater);
    expect(openPatrolCapsule(pilot,'riku')).toBe(pilot);
    const granted=openPatrolCapsule(pilot,'ao');
    expect(progression(granted)).toMatchObject({vouchers:1,cores:3,stamps:0,patrols:4,xp:16});
    const store=disk();
    expect(persistPilotSave('ao',granted,store)).toBe(true);
    expect(persistPilotSave('riku',granted,store)).toBe(false);
    expect(readPilotSave('riku',store).autoGachaV100).toBeUndefined();
    const conflict={...granted,autoGachaV100:{...granted.autoGachaV100!,lastKey:'head:0'}};
    expect(persistPilotSave('ao',conflict,store)).toBe(false);
    expect(reload(conflict).journeyReadOnly).toBe(true);
  });

  it('retains a promoted silver shape on reload, including when only one shape is missing',()=>{
    const before={...newPilotSave('ao'),owned:partCatalog.map(p=>p.key).filter(k=>k!=='nose:1')};
    const paid=openPatrolCapsule(battle(before,2),'ao');
    expect(paid.sugorokuReward?.drops[0]).toMatchObject({key:'nose:1',rarity:'rainbow',isNew:true,stars:3});
    expect(reload(paid).sugorokuReward).toEqual(paid.sugorokuReward);
    expect(reload(paid).journeyReadOnly).toBeUndefined();
  });

  it('grows duplicate weapon luster and real levels, preserving earlier workshop growth',()=>{
    const initial=newPilotSave('ao'),owned=partCatalog.map(p=>p.key);
    const stars:Save['stars']=Object.fromEntries(owned.map(key=>[key,key==='weapon:0'?1:4]));
    const pre={...initial,owned,stars};
    const p=progression(pre);
    const start=battle({...pre,progressionV91:{...p,cores:5,
      weaponCores:{...p.weaponCores,'weapon:0':2},weaponLevels:{...p.weaponLevels,'weapon:0':3}}});
    const paid=openPatrolCapsule(start,'ao');
    expect(paid.sugorokuReward?.drops[0]).toMatchObject({key:'weapon:0',stars:2,upgraded:true,isNew:false});
    expect(progression(reload(paid))).toMatchObject({cores:7,weaponCores:{'weapon:0':0},weaponLevels:{'weapon:0':4}});
    expect(robotLook(reload(paid)).shine?.weapon).toBe(2);
    expect(reload({...paid,robot:{...paid.robot,shine:{weapon:4}}}).robot.shine).toBeUndefined();
  });

  it('does not strand less rare shapes at high quality, even after the whole catalog caps',()=>{
    let current=newPilotSave('riku');
    const floor=['silver','gold','rainbow'];
    const turns=partCatalog.length*4+10;
    for(let i=0;i<turns;i++) {
      const tier=i<100?2:(i%3) as QualityTier;
      const paid=openPatrolCapsule(battle(current,tier),'riku');
      const d=paid.sugorokuReward!.drops[0];
      expect(paid.autoGachaV100?.count).toBe(i+1);
      expect(floor.indexOf(d.rarity)).toBeGreaterThanOrEqual(tier);
      expect(consistentGacha(paid)).toBe(true);
      expect(consistentGacha(reload(paid))).toBe(true);
      expect(d.stars).toBeLessThanOrEqual(4);
      current={...paid,sugorokuReward:undefined};
    }
    expect(new Set(current.owned).size).toBe(partCatalog.length);
    expect(partCatalog.every(p=>current.stars[p.key]===4)).toBe(true);
    expect(progression(current)).toMatchObject({patrols:turns,vouchers:0,stamps:0,cores:0});
  });

  it('stops a stale tab from rolling back a newer grant, or clearing a newer receipt',()=>{
    const store=disk();
    vi.stubGlobal('localStorage',store);
    try {
      const a=pilotSlotSession(),b=pilotSlotSession();
      const first=battle(a.read('ao'));
      expect(a.write('ao',first)).toBe(true);
      const stale=b.read('ao');
      const paid=openPatrolCapsule(first,'ao');
      expect(a.write('ao',paid)).toBe(true);
      expect(b.write('ao',stale)).toBe(false);
      expect(b.reset('ao')).toBeUndefined();
      expect(b.read('ao').autoGachaV100).toEqual(paid.autoGachaV100);
      expect(a.write('ao',{...paid,sugorokuReward:undefined})).toBe(true);
      expect(b.write('ao',paid)).toBe(false);
      expect(readPilotSave('ao').sugorokuReward).toBeUndefined();
    } finally {vi.unstubAllGlobals();}
  });
});
