import {expect,it} from 'vitest';
import { comboMove, finishers, setFinishers, weaponStyles } from '../anim/fightStyles';
import { chargeGiantQuestion, chargeGiantSugorokuComplete, grantGiantTicket, giantTicketState } from './giantTicket';
import { fightAssist, fightShield, fightTap, rescueAwakening, startFight, stepFight } from './fight';
import { newGiant, stepGiant } from './giantFight';
import { newPilotSave } from './pilotProfiles';
import { counterForm, markTitan, readTitan, titanBarriers, titanIds, titanUnlocked } from './titan';
import { kaiserRules } from '../cloud/kaiserCloud';
import { merge3 } from '../cloud/merge3';

it('keeps all 14 IDs, four contacts per direction and twelve distinct specials',()=>{
  expect(weaponStyles).toEqual(['saber','lance','drill','cannon','beam','saber','cannon','cross','saber','lance','drill','cannon','hammer','thunder']);
  expect(new Set(weaponStyles).size).toBe(8);
  for (const style of new Set(weaponStyles)) for (const height of ['high','mid','low'] as const) {
    const chain = [0,1,2,3].map(stage=>comboMove(style,height,stage));
    expect(new Set(chain.map(move=>move.label)).size).toBe(4);
    expect(chain[3].duration).toBeGreaterThan(chain[2].hits[0]);
    expect(chain.reduce((sum,move)=>sum+move.weight,0)).toBeCloseTo(2);
  }
  const moves = [...Object.values(finishers),...Object.values(setFinishers)];
  expect(new Set(moves.map(move=>JSON.stringify(move))).size).toBe(12);
});

it('guards across the whole heavy warning and weakens damage by shield rank',()=>{
  const starting = startFight(false,undefined,4,60,undefined,undefined,false,0,false,false,{bossStation:true,shieldRank:3});
  const tele = {...starting,cycle:2,foe:'tele' as const};
  const early = stepFight(fightShield(tele),3300);
  const late = stepFight(fightShield(stepFight(tele,3299)),1);
  expect(early.robotHp).toBeCloseTo(100-42*.35*.7);
  expect(late.robotHp).toBe(early.robotHp);
  expect(early.hero?.kind).toBe('counter');
  expect(stepFight(early,420).reflections).toBe(1);
  expect(stepFight(tele,3300).robotHp).toBeCloseTo(100-42*.7);
  expect(stepFight(fightAssist(tele,'slow'),3300).robotHp).toBeCloseTo(100-42*.7*.4);
});

it('offers a ticket at low HP and after retreat, preserves the foe damage and allows giant losses only for titans',()=>{
  const start=startFight(false,undefined,8,90,undefined,undefined,false,0,false,false,{titan:1,barriers:2});
  const wounded={...start,hp:85,exactHp:85,robotHp:29,cycle:3,foe:'tele' as const};
  expect(rescueAwakening(wounded,1)).toBe('ticket');
  expect(rescueAwakening(wounded,0)).toBeUndefined();
  const lost = stepFight(wounded,3600);
  expect(lost).toMatchObject({phase:'lost',hp:85,robotHp:0});
  expect(rescueAwakening(lost,1)).toBe('ticket');
  const giant=newGiant(2,{ap:lost.power,fraction:lost.hp/lost.max,titan:lost.titan,barriers:lost.barriers});
  expect(giant.foeHp).toBeCloseTo(600*85/165);
  expect(giant).toMatchObject({ap:8,barriers:2});
  expect(stepGiant(giant,150000).phase).toBe('lost');
  expect(stepGiant(newGiant(2),150000)).toMatchObject({phase:'fight',hp:8});
});

it.each(titanIds)('blocks a maxed robot on encounter %s and unlocks the counter form from either level',id=>{
  let battle=startFight(false,undefined,11,60,{charge:2,weakBonus:true},undefined,true,12,false,false,
    {titan:id,barriers:3,counterForm:true,shieldRank:3});
  while (battle.phase === 'fight') battle=stepFight(fightTap(fightShield(battle),battle.charge===5?'special':'mid'),310);
  expect(battle.phase).not.toBe('won');
  expect(battle.exactHp).toBeGreaterThanOrEqual(.45*battle.max);
  expect(counterForm(id,{mechLv:2,weaponLv:1})).toBeUndefined();
  expect(counterForm(id,{mechLv:3,weaponLv:1})).toBe(counterForm(id,{mechLv:1,weaponLv:2}));
});

it('waits for a first loss before counting questions, board completion or parent grants',()=>{
  const save = grantGiantTicket(newPilotSave('ao'));
  const lost = markTitan(markTitan(save,1,'met'),1,'lost');
  expect(lost.titanV1!.from[1]).toBe(10);
  expect(titanBarriers(lost,1)).toBe(3);
  const nine=Array.from({length:9}).reduce<typeof lost>(s=>chargeGiantQuestion(s),lost);
  expect(titanBarriers(nine,1)).toBe(3);
  const board=chargeGiantSugorokuComplete(nine,9);
  expect(titanBarriers(board,1)).toBe(2);
  expect(titanBarriers(grantGiantTicket(board),1)).toBe(1);
  expect(titanBarriers(grantGiantTicket(grantGiantTicket(board)),1)).toBe(0);
  expect(giantTicketState(lost)).toEqual(giantTicketState(save));
  expect(titanUnlocked(lost,2)).toBe(false);
  expect(titanUnlocked(markTitan(lost,1,'won'),2)).toBe(true);
});

it('merges concurrent encounters and preserves the earliest learning baseline',()=>{
  const base = newPilotSave('ao');
  const local = markTitan(markTitan(base,1,'met'),1,'lost');
  const remote = markTitan(markTitan(grantGiantTicket(base),1,'met'),1,'lost');
  const merged = merge3(base,local,remote,{rules:kaiserRules,preferLocal:false});
  expect(readTitan(merged.titanV1)).toEqual({v:1,met:{1:2},lost:{1:2},won:{},from:{1:0}});
  expect(titanBarriers(merged,1)).toBe(2);
});

it('keeps one-tap-per-second fights approachable across all 14 weapons',()=>{
  let wins=0;
  let seed=42;
  const chance=()=> (seed=(1664525*seed+1013904223)>>>0)/2**32;
  for (let trial=0;trial<300;trial++) {
    let battle=startFight(false,undefined,4,60,undefined,undefined,false,trial%14);
    let cycle=0;
    while (battle.phase === 'fight') {
      if (cycle!==battle.cycle) {
        cycle=battle.cycle;
        if (chance()<.25) battle=fightShield(battle);
      }
      battle=stepFight(fightTap(battle,battle.charge===5?'special':'mid'),780+chance()*440);
    }
    wins+=Number(battle.phase==='won');
  }
  expect(wins).toBeGreaterThanOrEqual(285);
});
