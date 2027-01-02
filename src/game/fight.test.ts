import { expect, it } from 'vitest';
import { initialRobot } from './save';
import { sets, setIndex, setSlots } from './sets';
import { specialName } from '../anim/moves';
import { voiceManifest } from '../audio/voiceManifest';
import { styles, finishers, SUPER_CONTACT, SUPER_DURATION } from '../anim/fightStyles';
import { awakeningFor, BUFFER_MS, DIRECT_HP, FIGHT_SECONDS, fightPower, fightAssist, fightFlick, fightHold, fightRelease, fightShield, fightTap, flick, heightBands, hitHeight, startFight, stepFight, studyEnergy, type Height } from './fight';
import { readWanted } from './wanted';
import { styleAdvantage } from './titan';

it('starts on input, buffers one latest height for 350ms, and cancels after contact', () => {
  let s = fightTap(startFight(false,undefined), 'mid');
  expect(s).toMatchObject({ combo:1, action:'attack', hp:DIRECT_HP });
  s = fightTap(fightTap(stepFight(s,20),'high'),'low');
  expect(s.buffer).toEqual({ height:'low', expires:20+BUFFER_MS });
  expect(stepFight(s,104).exactHp).toBe(DIRECT_HP);
  expect(stepFight(s,105).exactHp).toBeLessThan(DIRECT_HP);
  expect(stepFight(s,164).combo).toBe(1);
  expect(stepFight(s,165)).toMatchObject({ combo:2, buffer:null, hero:{height:'low'} });

  let n = startFight(false,undefined,4,45,{charge:2,weakBonus:false},undefined,true);
  for(let i=0;i<3;i++) n=stepFight(fightTap(n,'mid'),550);
  n=fightTap(n,'special');
  n=fightTap(n,'high');
  expect(stepFight(n,SUPER_DURATION)).toMatchObject({ buffer:null, hero:null, combo:3 });
});

it('keeps a wide projected middle and every height on the stage deals damage', () => {
  const bands=heightBands(.38,.45,.73);
  expect(bands.bottom-bands.top).toBeCloseTo(.34);
  expect([0,bands.top,.5,bands.bottom,1].map(y=>hitHeight(y,bands))).toEqual(['high','mid','mid','mid','low']);
  for(const y of [0,bands.top,.5,bands.bottom,1]) {
    const s=stepFight(fightTap(startFight(true,undefined),hitHeight(y,bands)),530);
    expect(s.exactHp).toBeLessThan(74);
  }
});

function bot(hz:number, assist:'normal'|'slow', heights:Height[], boss = 1 as 1|2|3) {
  const progress = boss===3 ? readWanted({
    bossId:3,hp:104,completed:[{bossId:1,hp:0,defeated:true},{bossId:2,hp:0,defeated:true}],
  }) : undefined;
  let s=fightAssist(startFight(true,progress,boss===1?5:8),assist);
  const dt=Math.round(1000/hz);
  for(let i=0;s.phase==='fight';i++) s=stepFight(fightTap(s,heights[i%heights.length]),dt);
  return s;
}

it.each<Height[][]>([[['mid']], [['high']], [['low']], [['mid','high','low','mid']]])(
  'wears down all three plates and can defeat the boss with %j', heights=>{
    const s=bot(4,'normal',heights);
    expect(s).toMatchObject({ phase:'won', hp:0, notes:{ hp:0, defeated:true, partBreakBits:7 } });
  },
);

it.each([0,1,2,3] as const)('calibrates foe %i at 1.2, 1.5, 2 and 4 taps/sec', boss=>{
  const completed = ([1,2] as const).filter(id=>id<boss).map(bossId=>({bossId,hp:0,defeated:true}));
  const ap = [4,5,6,8][boss];
  for (const rate of [1.2,1.5,2,4]) {
    let s = fightAssist(startFight(!!boss,boss ? {bossId:boss,completed} : undefined,ap,45,
      {charge:0,weakBonus:false}),rate <= 1.5 ? 'slow' : 'normal');
    const cadence = 1000/rate;
    while (s.phase === 'fight') {
      s = stepFight(fightTap(s.foe === 'tele' && boss ? fightShield(s) : s,s.charge === 5 ? 'special' : 'mid'),cadence);
    }
    expect(s.phase, `foe ${boss}, ${rate} taps/sec`).toBe('won');
    expect(s.now).toBeGreaterThanOrEqual(boss ? 13000 : 15000);
    expect(s.now).toBeLessThanOrEqual(boss ? 63000 : 45000);
    expect(s.superCount).toBeGreaterThanOrEqual(1);
    expect(s.superCount).toBeLessThanOrEqual(3);
    if (boss) {
      expect(s.notes.partBreakBits).toBe(7);
      expect(s.reflections).toBeGreaterThanOrEqual(1);
    }
  }
});

it.each([4,5,7,9,11])('AP %i never skips the fight, even with a full study boost', ap => {
  for (const boss of [0,1,2,3] as const) for (const reward of [undefined,{charge:0,weakBonus:false},{charge:2,weakBonus:true}] as const) {
    const completed = ([1,2] as const).filter(id=>id<boss).map(bossId=>({bossId,hp:0,defeated:true}));
    for (const rate of [2,3]) {
      let s = startFight(!!boss,boss ? {bossId:boss,completed} : undefined,ap,FIGHT_SECONDS,reward,undefined,reward?.charge === 2);
      while (s.phase === 'fight') s = stepFight(fightTap(s.foe === 'tele' && boss ? fightShield(s) : s,s.charge === 5 ? 'special' : 'mid'),1000/rate);
      const label = `foe ${boss}, AP ${ap}, tier ${reward?.charge}, ${rate} taps/sec: ${s.now}`;
      expect(s.phase,label).toBe('won');
      expect(s.now,label).toBeGreaterThanOrEqual(boss ? 12000 : 14000);
      expect(s.now,label).toBeLessThanOrEqual(boss ? 65000 : 44000);
      expect(s.superCount,label).toBeGreaterThanOrEqual(1);
      if (boss) expect(s.notes.partBreakBits,label).toBe(7);
    }
  }
});

it('awakens for skill first, for a ticket second, and never before the win', () => {
  const boss = {...startFight(true,undefined),phase:'won' as const,superCount:1};
  const plates = (partBreakBits:number) => ({...boss.notes,partBreakBits});
  expect(awakeningFor({...boss,notes:plates(7)},0)).toBe('perfect');
  expect(awakeningFor({...boss,notes:plates(7)},3)).toBe('perfect');
  expect(awakeningFor({...boss,notes:plates(7),superCount:0,reflections:1},0)).toBe('perfect');
  expect(awakeningFor({...boss,notes:plates(7),superCount:0},0)).toBeUndefined();
  expect(awakeningFor({...boss,notes:plates(3)},0)).toBeUndefined();
  expect(awakeningFor({...boss,notes:plates(3)},1)).toBe('ticket');
  for (const phase of ['fight','escaped'] as const) expect(awakeningFor({...boss,phase,notes:plates(7)},5)).toBeUndefined();
  // Everyday rivals wear no plates, and the boss notes they carry do not count.
  const plain = {...startFight(false,{partBreakBits:7}),phase:'won' as const};
  expect(awakeningFor({...plain,superCount:1},0)).toBeUndefined();
  expect(awakeningFor({...plain,superCount:1,reflections:1},0)).toBe('perfect');
  expect(awakeningFor(plain,1)).toBe('ticket');
});

it('takes damage on an unguarded contact and carries integer plate and HP progress through a timeout', () => {
  const start=startFight(true,readWanted({hp:22,partBreakBits:1,breached:true,reflected:true}),4);
  const contact=stepFight(start,4700);
  expect(contact).toMatchObject({hp:22,foe:'strike',robotHp:91,notes:{partBreakBits:1}});
  const before=stepFight(fightTap(contact,'mid'),250);
  expect(before.exactHp).toBeLessThan(22);
  const end=stepFight(fightAssist(before,'together'),75000);
  expect(end).toMatchObject({phase:'escaped',now:75000});
  expect(end.notes.hp).toBe(before.notes.hp);
  expect(startFight(true,end.notes).hp).toBe(before.hp);
  expect(startFight(true,end.notes).notes.partBreakBits).toBe(1);
});

it('resolves frame drops identically and discards queued attacks on a knockout', () => {
  const s=fightTap(fightTap({...startFight(true,readWanted({hp:1}),11),exactHp:.5},'high'),'mid');
  const one=stepFight(s,45000);
  let chunks=s;
  for(let i=0;i<50;i++) chunks=stepFight(chunks,17);
  expect(one).toEqual(chunks);
  expect(one).toMatchObject({now:220,phase:'won',buffer:null,follow:null,hp:0});
});

it.each([0,1,2,12,7,3])('keeps a complete four-tap cycle balanced at the same AP with weapon %i', weapon => {
  let s = startFight(false,undefined,5,45,undefined,undefined,false,weapon);
  for (let i=0; i<4; i++) s=stepFight(fightTap(s,'mid'),570);
  expect(s.combo).toBe(4);
  expect(DIRECT_HP-s.exactHp).toBeCloseTo(2*(fightPower(5)-1)*.58);
  expect(s.gauge).toBeCloseTo(1.04);
});

it('upgrades at 400ms, fires once on release or at 1050ms, and can cancel', () => {
  const start = fightHold(fightTap(startFight(false,undefined),'mid'));
  expect(stepFight(start,399).action).not.toBe('charge');
  const charging = stepFight(start,400);
  expect(charging.action).toBe('charge');
  expect(stepFight(fightRelease(charging,false),1200).impact).toBe(1);
  const released=stepFight(fightRelease(charging),520);
  expect(released).toMatchObject({impact:2,charge:0});
  expect(stepFight(start,1049).action).toBe('charge');
  const full=stepFight(start,1050);
  expect(full.hero).toMatchObject({kind:'shot',scale:1});
  expect(stepFight(full,1500).impact).toBe(2);
});

it('upgrades any cancellable windup into a forward rush and classifies short and lateral movement', () => {
  expect(flick(0,-27,0,-100,390)).toBeNull();
  expect(flick(0,-39,0,-100,390)).toBe('rush');
  expect(flick(80,0,0,-100,390)).toBe('dodge');
  expect(flick(0,39,0,-100,390)).toBe('dodge');
  const mid=stepFight(fightHold(fightTap(startFight(true,undefined),'mid')),30);
  const rush=fightFlick(mid,'rush');
  expect(rush).toMatchObject({action:'ram',holdAt:null,hero:{kind:'rush'}});
  const hit=stepFight(rush,260);
  expect(hit).toMatchObject({impact:1,plates:{1:2},stagger:3});
});

it('allows a dodge and a one-plate counter inside 1.7 seconds', () => {
  const tele=stepFight(startFight(true,undefined),4500);
  const dodge=fightFlick(tele,'dodge');
  expect(dodge).toMatchObject({foe:'idle',action:'dash',counterUntil:6200,hp:74});
  const committed=fightTap(stepFight(dodge,1650),'mid');
  expect(stepFight(committed,250)).toMatchObject({reflections:1,notes:{partBreakBits:4}});
  expect(fightTap(stepFight(dodge,1700),'mid').hero?.kind).toBe('tap');
});

it.each(['normal','slow','together'] as const)('%s shield holds throughout the telegraph and lands its counter automatically', mode => {
  const start=fightAssist(startFight(true,undefined),mode);
  const ready=fightShield(stepFight(start,2800));
  expect(ready).toMatchObject({foe:'tele',shieldRaised:true});
  expect(stepFight(ready,1899)).toMatchObject({shieldRaised:true,robotHp:100});
  const contact=stepFight(ready,1900);
  expect(contact).toMatchObject({shieldRaised:false,robotHp:100,hero:{kind:'counter'}});
  expect(stepFight(contact,310)).toMatchObject({reflections:1,notes:{partBreakBits:4}});
});

it('staggers with three lows, launches with a high and follows up at 1.3×', () => {
  let s=startFight(false,undefined,4);
  for (let i=0;i<3;i++) s=stepFight(fightTap(s,'low'),350);
  expect(s).toMatchObject({foe:'down',stagger:0});
  s=stepFight(fightTap(s,'high'),440);
  expect(s.airborneUntil).toBeGreaterThan(s.now);
  const before=s.exactHp;
  s=stepFight(fightTap(s,'high'),245);
  expect(s.hero?.air).toBe(true);
  expect(before-s.exactHp).toBeCloseTo(3*.65*1.3*.58);
});


it.each([
  [0,false,2,1,1], [1,false,3,1.15,1.04], [2,false,4,1.3,1.08], [2,true,5,1.3,1.12],
] as const)('links tier %i and star=%s without changing AP', (charge,star,initial,gain,tempo)=>{
  const reward = {charge,weakBonus:charge===2};
  const energy = studyEnergy(reward,star);
  expect(energy).toMatchObject({initial,star});
  expect(energy.gain).toBeCloseTo(gain);
  expect(energy.tempo).toBeCloseTo(tempo);
  const s = startFight(false,undefined,5,45,reward,undefined,star);
  const attack = fightTap(s,'mid');
  expect(attack.hero!.move.hits[0]).toBeCloseTo(styles.saber.mid[0].hits[0]/tempo);
  expect(stepFight(attack,300).gauge).toBeCloseTo(Math.min(5,initial+.26*gain));
  expect(s.power).toBe(5);
  expect(s.boost).toEqual(reward);
});

it.each([0,1,2,3,4,7,12,13])('resolves weapon %i exactly once at contact and suspends the countdown', weapon=>{
  const start = startFight(true,undefined,5,45,{charge:2,weakBonus:true},undefined,true,weapon);
  const s = fightTap({...start,now:start.limit-1,foeNext:start.limit+8000},'special');
  expect(s.hero?.move).toBe(finishers[s.style]);
  expect(fightTap(s,'low')).toBe(s);
  expect(fightFlick(s,'rush')).toBe(s);
  expect(stepFight(s,SUPER_CONTACT-1).exactHp).toBe(start.hp);
  const hit = stepFight(s,SUPER_CONTACT);
  expect(hit).toMatchObject({foe:'down',notes:{partBreakBits:4},impact:1,charge:0,bonusHit:true});
  const advantage = styleAdvantage(s.style,{flyer:false,major:false,armored:true});
  expect(hit.exactHp).toBeCloseTo(start.hp-(fightPower(5)*2+1)*(advantage ? 1.3 : 1));
  expect(hit.stopUntil-hit.now).toBe(120);
  const restored = stepFight(hit,SUPER_DURATION-SUPER_CONTACT);
  expect(restored).toMatchObject({hero:null,now:start.limit-1+SUPER_DURATION,pausedMs:SUPER_DURATION,impact:1});
  expect(stepFight(restored,1).phase).toBe('escaped');
  expect(voiceManifest).toHaveProperty(specialName({...initialRobot,weapon}));
});

it.each(sets)('uses the recorded name of the $id awakening', series=>{
  const robot = {...initialRobot};
  for (const slot of setSlots) robot[slot] = setIndex(series,slot);
  expect(specialName(robot)).toBe(series.move);
  expect(voiceManifest).toHaveProperty(series.move);
});

it('together mode fires on the last contact of the fourth move',()=>{
  let s = fightAssist(startFight(false,undefined,4,45,{charge:2,weakBonus:false},undefined,true),'together');
  s = stepFight(fightTap(s,'mid'),560);
  expect(s.combo).toBe(2);
  s = stepFight(fightTap(s,'mid'),650);
  expect(s).toMatchObject({combo:4,superCount:1,hero:{kind:'special'}});
});

it('leaves time to fire if a powerful early attack would otherwise win before full charge',()=>{
  let s = {...startFight(true,{hp:1},11,45,{charge:0,weakBonus:false}),exactHp:.5};
  s = stepFight(fightTap(s,'high'),500);
  expect(s).toMatchObject({phase:'fight',hp:1,charge:5});
  const hit = stepFight(fightTap(s,'special'),SUPER_CONTACT);
  expect(hit).toMatchObject({phase:'fight',hp:0});
  expect(stepFight(hit,SUPER_DURATION-SUPER_CONTACT).phase).toBe('won');
});
