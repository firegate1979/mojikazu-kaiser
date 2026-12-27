import { describe, expect, it, vi } from 'vitest';
import { acknowledgeGate, isNightUnlocked, journeyMap, readJourney, readRide, nextWorld, replayGate, sameRide, setJourneyOverride, type JourneyRide, type JourneyV1 } from './journeyV1';
import { newPilotSave, persistPilotSave, pilotSaveKey, readPilotSave, resetPilotSave } from './pilotProfiles';
import { grantPatrol, progression, redeemVoucher, voucherChoices, voucherDrop } from './progressionV91';
import { station } from './routes';
import { completeSugoroku, makeSugorokuRun, questionsForSugoroku, readSave, startJourney,
  syncSugorokuProgress, visualSugorokuBoss, withToday, type Save, type SugorokuRun } from './save';
import { boardReducer, currentBoardChallenge, newBoard, type BoardState } from './sugoroku';
import { readWanted, startPatrol, stepPatrol } from './wanted';
import { arenaFor, legacyWorldOrder, v95WorldOrder, worldFor, worldOrder, worlds, type WorldId } from './worlds';

const reload = (s:Save) => readSave({getItem:()=>JSON.stringify(s)});
const seed = () => .37;
// Drive real legal histories, never a synthetic phase='complete'. All sixes
// cross the final plate with pips left; both last questions must still run.
function drive(s:Save, visit?:(snapshot:Save)=>void):Save {
  const run=s.sugoroku!;
  let b=run.board;
  for (let i=0; i<180 && b.phase!=='complete'; i++) {
    visit?.({...s, sugoroku:{...run,board:b}});
    b=step(b);
  }
  expect(b.phase).toBe('complete');
  return {...s, sugoroku:{...run,board:b}};
}
function step(b:BoardState, value=6, lucky:0|1|2|3=0) {
  switch (b.phase) {
    case 'idle': return boardReducer(b,{type:'roll',value:b.v===3 ? value : 3});
    case 'moving': return boardReducer(b,{type:'step',turn:b.v===1?undefined:b.turn,pos:b.pos,segment:b.v===3?b.events?.segment:undefined});
    case 'event': return boardReducer(b,{type:'event',turn:b.v===3?b.turn:-1,pos:b.pos});
    case 'lucky': return boardReducer(b,{type:'lucky',turn:b.v===3?b.turn:-1,pos:b.pos,value:lucky});
    case 'branch': return boardReducer(b,{type:'choose',branch:'thrill'});
    case 'question': return boardReducer(b,{type:'solve',index:b.solved,slotId:currentBoardChallenge(b)?.slotId});
    default: return boardReducer(b,{type:'resume'});
  }
}
function disk() {
  const data=new Map<string,string>();
  return {data,getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)};
}
const closeReceipt = (s:Save):Save => reload({...s,sugorokuReward:undefined});
const leaveGate = (s:Save) => acknowledgeGate(closeReceipt(s),'ao',s.journeyV1!.pendingGate!);

describe('v9.4 one paid board, one sealed frontier',()=>{
  it('ignores old station, learning override and stamp history when opening the journey',()=>{
    const old:Save={ ...grantPatrol(newPilotSave('ao'),2), journeyV1:undefined, distance:39, plays:63,
      seenStages:['ocean','galaxy','glacier'], progressSettings:{preset:'auto',route:15} };
    const source=disk();
    source.setItem(pilotSaveKey('ao'),JSON.stringify(old));
    const loaded=readPilotSave('ao',source);
    expect(source.getItem(pilotSaveKey('ao'))).toBe(JSON.stringify(old));
    const first=startJourney(loaded,'ao',seed), run=first.sugoroku!;
    expect(run).toMatchObject({atDistance:15,atPlay:63,theme:1,journeyRide:{worldId:'ocean',owner:'ao',serial:1}});
    expect(arenaFor(run)).toBe('ocean'); // not the old odd-distance 'sky'
    expect(questionsForSugoroku(run)).toEqual(questionsForSugoroku({...makeSugorokuRun(loaded,seed),journeyRide:run.journeyRide}));
    const adjusted=syncSugorokuProgress({...first,progressSettings:{preset:'first',route:0}});
    expect(reload(adjusted).sugoroku?.journeyRide).toEqual(run.journeyRide);
    const result=completeSugoroku(drive(adjusted));
    expect(result).toMatchObject({ distance:40, plays:64, sugorokuReward:{atDistance:15,tripDistance:39} });
    expect(result.collected).toContain(station(39).enemy);
    expect(result.collected).not.toContain(worlds.ocean.enemy);
    expect(progression(result)).toMatchObject({patrols:2,xp:8,cores:3});
    expect(nextWorld(result)).toBe('dino');
    expect(visualSugorokuBoss(result.sugorokuReward!).enemy).toBe(worlds.ocean.enemy);
  });

  it('does not pay on crossing plate 38, an invalid replay, a duplicate, or a stale ride',()=>{
    const first=startJourney(newPilotSave('ao'),'ao',seed), seen:string[]=[];
    expect(startJourney(first,'ao',seed)).toBe(first);
    const end=drive(first, snapshot=>{
      const b=snapshot.sugoroku!.board;
      if (b.pos>=38) seen.push(currentBoardChallenge(b)?.slotId ?? b.phase);
      expect(completeSugoroku(snapshot)).toBe(snapshot);
    });
    expect(seen).toContain('moving');
    expect(seen.slice(-2)).toEqual(['final-scan','final-charge']);
    const run=end.sugoroku!, ride=run.journeyRide!;
    expect(run.board).toMatchObject({pos:39,solved:10});
    const forged:Save={...end,sugoroku:{...run,board:{...run.board,solved:4}}};
    expect(completeSugoroku(forged)).toBe(forged);
    for (const patch of [{owner:'riku'},{serial:4},{mode:'revisit'},{worldId:'dino'},{routeVersion:4}] as const) {
      const stale={...end,sugoroku:{...run,journeyRide:{...ride,...patch}}} as Save;
      expect(sameRide(ride,stale.sugoroku?.journeyRide)).toBe(false);
      expect(completeSugoroku(stale)).toBe(stale);
    }
    const paid=completeSugoroku(reload(end)),gate=paid.journeyV1!.pendingGate!;
    expect(gate).toEqual({owner:'ao',serial:1,from:'ocean',to:'dino',kind:'next'});
    expect(completeSugoroku(paid)).toBe(paid);
    expect(acknowledgeGate(paid,'ao',gate)).toBe(paid);
    const interrupted=closeReceipt(paid);
    expect(startJourney(interrupted,'ao')).toBe(interrupted);
    expect(acknowledgeGate(interrupted,'riku',gate)).toBe(interrupted);
    expect(acknowledgeGate(interrupted,'ao',{...gate,serial:2})).toBe(interrupted);
    const ready=acknowledgeGate(interrupted,'ao',gate);
    expect(acknowledgeGate(ready,'ao',gate)).toBe(ready);
    const stale={...ready,sugoroku:run};
    expect(completeSugoroku(stale)).toBe(stale);
    expect(progression(ready)).toEqual(progression(paid));
  });

  it('pins eleven worlds through reloads, shows one finale, then revisits without new gates or bonuses',()=>{
    expect(worldOrder).toEqual(['ocean','dino','volcano','abyss','toy','city','desert','snow','skyrail','space','moon']);
    let s=newPilotSave('ao');
    const random=vi.fn(seed);
    for (let i=0;i<12;i++) {
      const id=worldOrder[i%worldOrder.length];
      expect(nextWorld(s)).toBe(id);
      const first=startJourney(s,'ao',random);
      const run=reload(first).sugoroku!;
      expect(run.journeyRide).toMatchObject({worldId:id,serial:i+1,mode:i<worldOrder.length?'frontier':'revisit'});
      expect(Object.isFrozen(run.journeyRide)).toBe(true);
      expect(worldFor(run)).toBe(id);
      expect(arenaFor(run)).toBe(worlds[id].arena);
      const paid=reload(completeSugoroku(drive(first),random));
      expect(paid.sugorokuReward?.journeyRide).toEqual(run.journeyRide);
      expect(worldFor(paid.sugorokuReward!)).toBe(id);
      expect(arenaFor(paid.sugorokuReward!)).toBe(worlds[id].arena);
      expect(progression(paid)).toMatchObject({patrols:i+1,xp:4*(i+1),cores:0,vouchers:0});
      expect(paid.journeyV1?.daySeals).toEqual(worldOrder.slice(0,i+1));
      const gate=paid.journeyV1?.pendingGate;
      if (i<worldOrder.length-1) expect(gate).toMatchObject({kind:'next',from:id,to:worldOrder[i+1]});
      if (i===worldOrder.length-1) expect(gate).toEqual({kind:'finale',from:'moon',serial:worldOrder.length,owner:'ao'});
      if (i>=worldOrder.length) expect(gate).toBeUndefined();
      s=gate ? leaveGate(paid) : closeReceipt(paid);
    }
    expect(random).toHaveBeenCalledTimes(12); // one seed per patrol, no extra draw for a gate
  });

  it('retains the dinosaur receipt on a Wanted escape; reopening it cannot repay the patrol',()=>{
    const coast=completeSugoroku(drive(startJourney(newPilotSave('ao'),'ao',seed)));
    const dino=completeSugoroku(drive(startJourney(leaveGate(coast),'ao',seed)));
    const reward=dino.sugorokuReward!;
    expect(visualSugorokuBoss(reward).enemy).toBe(9);
    expect(arenaFor(reward)).toBe('dino');
    const pilot=reload({...dino,sugorokuReward:{...reward,phase:'pilot',wantedBossId:1,boost:{charge:1,weakBonus:true}}});
    const resumed=pilot.sugorokuReward!;
    expect(resumed).toMatchObject({phase:'pilot',wantedBossId:1,boost:{charge:1,weakBonus:true}});
    let fight=startPatrol(true,readWanted(pilot.wanted),4,30,resumed.boost,1);
    for (let i=0;i<900 && fight.phase!=='escaped';i++) fight=stepPatrol(fight,40);
    expect(fight).toMatchObject({phase:'escaped',wanted:true,hp:74});
    const escaped=reload({...pilot,wanted:fight.notes,sugorokuReward:{...resumed,phase:'patrol-rewards',receipt:'seen'}});
    expect(escaped.sugorokuReward).toMatchObject({receipt:'seen',journeyRide:{worldId:'dino'}});
    expect(completeSugoroku(escaped)).toBe(escaped);
    expect(progression(escaped)).toMatchObject({bossDefeated:false,xp:8,patrols:2,vouchers:0});
    expect(nextWorld(leaveGate(escaped))).toBe('volcano');
  });

  it('keeps daily limits and twin slots independent, including reset, gate-only restart and storage refusal',()=>{
    const store=disk(), a=newPilotSave('ao'), b=newPilotSave('riku');
    expect(startJourney(a,'riku')).toBe(a);
    const end=drive(startJourney({...a,limit:3,stamps:2},'ao',seed));
    const blockedEnd={...end,stamps:3};
    expect(completeSugoroku(blockedEnd)).toBe(blockedEnd);
    const paid=completeSugoroku(end), gateOnly=closeReceipt(paid);
    expect(persistPilotSave('riku',paid,store)).toBe(false);
    expect(persistPilotSave('ao',gateOnly,store)).toBe(true);
    const riku=startJourney(b,'riku',seed);
    expect(persistPilotSave('riku',riku,store)).toBe(true);
    expect(readPilotSave('riku',store).sugoroku?.journeyRide).toMatchObject({owner:'riku',worldId:'ocean'});
    const restored=readPilotSave('ao',store);
    expect(restored.journeyV1).toEqual(gateOnly.journeyV1);
    const ready=acknowledgeGate(restored,'ao',restored.journeyV1!.pendingGate!);
    expect(startJourney(ready,'ao')).toBe(ready);
    const nextDay=withToday({...ready,day:'old'});
    expect(startJourney(nextDay,'ao').sugoroku?.journeyRide?.worldId).toBe('dino');
    expect(persistPilotSave('ao',ready,{setItem(){throw Error('quota')}})).toBe(false);
    expect(readPilotSave('ao',store).journeyV1).toEqual(gateOnly.journeyV1);
    resetPilotSave('riku',store);
    expect(readPilotSave('ao',store).journeyV1).toEqual(gateOnly.journeyV1);
  });
});

describe('journey compatibility',()=>{
  for (const version of [1,2,3] as const) it('continues an old Board v'+version+' without retroactive seals',()=>{
    const old={...newPilotSave('ao'),journeyV1:undefined,distance:9};
    const run:SugorokuRun={...makeSugorokuRun(old,seed,false,version===3?3:2),
      ...(version===3?{learningVersion:1}:{}), theme:2, board:newBoard(version)};
    const loaded=reload({...old,sugoroku:run});
    expect(arenaFor(loaded.sugoroku!)).toBe('canyon');
    expect(questionsForSugoroku(loaded.sugoroku!)).toEqual(questionsForSugoroku(run));
    expect(startJourney(loaded,'ao')).toBe(loaded);
    const paid=completeSugoroku(reload(drive(loaded)),seed);
    expect(paid.sugorokuReward?.journeyRide).toBeUndefined();
    expect(paid.journeyV1).toBeUndefined();
    const receipt=paid.sugorokuReward!;
    expect(receipt).toMatchObject({qualityTier:0,drops:[]});
    const closed={...receipt,phase:'pilot' as const,wantedBossId:0 as const};
    const restored=reload({...paid,sugorokuReward:closed});
    expect(restored.sugorokuReward).toEqual(closed);
    expect(startJourney(restored,'ao')).toBe(restored);
    expect(startJourney(closeReceipt(restored),'ao').sugoroku?.journeyRide).toMatchObject({worldId:'ocean',serial:1});
  });

  it('does not require claiming or consuming another ticket before closing the gate',()=>{
    const base=grantPatrol(grantPatrol(grantPatrol(newPilotSave('ao'),0),0),0); // a historical voucher
    const earned=completeSugoroku(drive(startJourney(base,'ao',seed)));
    const choice=voucherChoices(earned)[0],drop=voucherDrop(earned,choice)!;
    const claimed=reload({...redeemVoucher(earned,choice),voucherRevealV91:{serial:choice.serial,drop},
      sugorokuReward:{...earned.sugorokuReward!,phase:'patrol-rewards',receipt:'used'}});
    const next=startJourney(leaveGate(claimed),'ao');
    expect(next.voucherRevealV91?.drop.key).toBe(choice.key);
    expect(next.sugoroku?.journeyRide?.worldId).toBe('dino');
    expect(redeemVoucher(next,choice)).toBe(next);
  });

  it('protects the raw slot against future routes, malformed seals, damaged gate-only saves and paid replay',()=>{
    const first=startJourney({...newPilotSave('ao'),numbers:{'3':2}},'ao',seed);
    const end=drive(first), paid=completeSugoroku(end), gateOnly=closeReceipt(paid), j=paid.journeyV1!;
    const store=disk(),key=pilotSaveKey('ao');
    for (const broken of [
      ...[null, {...j,routeVersion:4}, {...j,owner:'riku'}, {...j,daySeals:['city']}, {...j,daySeals:['ocean','dino']},
        {...j,pendingGate:{...j.pendingGate,to:'space'}}, {...j,pendingGate:null}, {...j,ticket:undefined}].map(journeyV1=>({...gateOnly,journeyV1})),
      {...first,sugoroku:{...first.sugoroku,journeyRide:null}},
      {...end,sugoroku:{...end.sugoroku,journeyRide:undefined}},
      {...paid,sugorokuReward:{...paid.sugorokuReward,journeyRide:{...paid.sugorokuReward!.journeyRide,worldId:'moon'}}},
      {...leaveGate(paid),sugoroku:end.sugoroku},
    ]) {
      const raw=JSON.stringify(broken);
      expect(persistPilotSave('ao',broken as Save,store)).toBe(false);
      store.setItem(key,raw);
      const loaded=readPilotSave('ao',store);
      expect(loaded).toMatchObject({journeyReadOnly:true,numbers:{'3':2}});
      expect(startJourney(loaded,'ao')).toBe(loaded);
      expect(completeSugoroku(loaded)).toBe(loaded);
      expect(persistPilotSave('ao',loaded,store)).toBe(false);
      expect(store.getItem(key)).toBe(raw);
    }
  });
});

describe('v9.4.2 event ticket and checkpoint integrity',()=>{
  it('does not retrofit events to a ticket already in flight under the v9.4.1 rules',()=>{
    const fresh=startJourney(newPilotSave('ao'),'ao',seed), run=fresh.sugoroku!;
    const {eventVersion, ...ticket}=run.journeyRide!;
    const oldTicket={...ticket,routeVersion:1 as const};
    expect(eventVersion).toBe(1);
    const old=reload({...fresh,journeyV1:{...fresh.journeyV1!,routeVersion:1,ticket:undefined},
      sugoroku:{...run,journeyRide:oldTicket,board:newBoard(3)}});
    const end=drive(old,snapshot=>{
      const b=snapshot.sugoroku!.board;
      expect(b.v===3 && b.events).toBeUndefined();
      if (b.phase==='moving' && b.pos===12) expect(reload(snapshot).sugoroku?.board).toEqual(b);
    });
    expect(end.sugoroku?.board).toMatchObject({pos:42,solved:10});
    const paid=reload(completeSugoroku(end));
    expect(paid.sugorokuReward?.journeyRide).toEqual(oldTicket);
    expect(paid.sugorokuReward?.rideStar).toBeUndefined();
    expect(startJourney(leaveGate(paid),'ao',seed).sugoroku?.board).toMatchObject({events:{v:1,used:0,high:0}});
  });

  it('round-trips every pip and pending effect in both slots, never crediting the other pilot',()=>{
    const store=disk();
    const receipts:Save[]=[];
    for (const owner of ['ao','riku'] as const) {
      // Same journey, but the mini die lands on 12 without arming the banana.
      const star=owner==='ao', rolls=star ? [3,5,2,5,1,6,2,6,2,4] : [3,5,4,1,6,2,6,2,4];
      let s=startJourney(newPilotSave(owner),owner,seed);
      for (let i=0;i<100;i++) {
        const run=s.sugoroku!, b=run.board;
        if (b.v!==3 || !b.events) throw Error('lost ticket');
        expect(persistPilotSave(owner,s,store)).toBe(true);
        const loaded=readPilotSave(owner,store);
        expect(loaded.sugoroku?.board).toEqual(b);
        if (b.phase==='complete') {
          expect(b.events).toMatchObject({star,high:38,used:star?127:123,mini:star?0:2});
          expect(b.rolls).toEqual(rolls);
          s=loaded;
          break;
        }
        expect(completeSugoroku(loaded)).toBe(loaded);
        s={...loaded,sugoroku:{...loaded.sugoroku!,board:step(b,rolls[b.turn],star?0:2)}};
      }
      const paid=completeSugoroku(s,seed);
      expect(persistPilotSave(owner,paid,store)).toBe(true);
      const receipt=readPilotSave(owner,store);
      expect(receipt.sugorokuReward?.rideStar).toBe(star?true:undefined);
      expect(receipt.journeyV1?.pendingGate).toMatchObject({owner,serial:1});
      expect(completeSugoroku(receipt)).toBe(receipt);
      expect(persistPilotSave(star?'riku':'ao',receipt,store)).toBe(false);
      receipts.push(receipt);
    }
    expect(progression(receipts[0])).toEqual(progression(receipts[1]));
    expect(readPilotSave('ao',store).sugorokuReward?.rideStar).toBe(true);
    expect(readPilotSave('riku',store).sugorokuReward?.rideStar).toBeUndefined();
  });

  it('rejects a stripped or altered rule tag, forged effect, stale latch or out-of-phase star without erasing the slot',()=>{
    const source=startJourney(newPilotSave('ao'),'ao',seed), run=source.sugoroku!, board=run.board;
    if (board.v!==3) throw Error('expected v3');
    const paid=completeSugoroku(drive(source));
    for (const broken of [
      ...[{board:newBoard(3)}, {journeyRide:{...run.journeyRide,eventVersion:undefined}},
        {journeyRide:{...run.journeyRide,eventVersion:2}}, {pending:{index:1,slotId:'power',charge:2,first:true}},
        {board:{...board,phase:'event'}}, {board:{...board,events:{...board.events,star:true}}}]
        .map(patch=>({...source,sugoroku:{...run,...patch}})),
      {...paid,sugorokuReward:{...paid.sugorokuReward,phase:'patrol-rewards',rideStar:true}},
    ]) {
      const raw=JSON.stringify(broken), store=disk(), key=pilotSaveKey('ao');
      store.setItem(key,raw);
      const read=readPilotSave('ao',store);
      expect(read.journeyReadOnly).toBe(true);
      expect(startJourney(read,'ao')).toBe(read);
      expect(persistPilotSave('ao',read,store)).toBe(false);
      expect(store.getItem(key)).toBe(raw);
    }
  });
});

/** Actual v9.4.2 shape, including active events but no route-2 ticket copy.
 * The old v1.0 board with no events is covered separately above. */
function legacySnapshot(settled:number, riding=false):Save {
  const pilot=newPilotSave('ao');
  const journeyV1:JourneyV1={
    v:1,owner:'ao',routeVersion:1,serial:settled+Number(riding),lastSettledSerial:settled,
    daySeals:legacyWorldOrder.slice(0,settled),
  };
  if (!riding) return {...pilot,journeyV1};
  const worldId=legacyWorldOrder[settled%legacyWorldOrder.length];
  const journeyRide:JourneyRide={v:1,owner:'ao',routeVersion:1,eventVersion:1,
    mode:settled<legacyWorldOrder.length?'frontier':'revisit',worldId,serial:settled+1};
  const run=startJourney(pilot,'ao',seed).sugoroku!;
  return {...pilot,journeyV1,sugoroku:{...run,theme:worlds[worldId].theme,journeyRide}};
}

describe('v9.5 verified prefix, fog and one-ride authority',()=>{
  it('migrates each known prefix without writing, dropping history or unlocking across a new gap',()=>{
    const store=disk(), key=pilotSaveKey('ao');
    for (let i=0;i<=10;i++) {
      const raw=JSON.stringify(legacySnapshot(i));
      store.setItem(key,raw);
      const save=readPilotSave('ao',store);
      const prefix=worldOrder.slice(0,Math.min(i,3)), history=legacyWorldOrder.slice(3,i);
      expect(save.journeyV1).toMatchObject({routeVersion:3,serial:i,lastSettledSerial:i,daySeals:prefix});
      expect(save.journeyV1?.historicalSeals??[]).toEqual(history);
      expect(nextWorld(save)).toBe(worldOrder[prefix.length]);
      expect(journeyMap(save)).toEqual(worldOrder.map((worldId,k)=>k===prefix.length
        ? {kind:'frontier',worldId} : [...prefix,...history].includes(worldId)
          ? {kind:'cleared',worldId} : {kind:'cloud'}));
      expect(reload(save).journeyV1).toEqual(save.journeyV1);
      expect(store.getItem(key)).toBe(raw);
      expect(progression(save).patrols).toBe(0);
    }
  });

  it.each([2,3,4,5,6,9])('keeps a v1 ticket, receipt and exact original gate after %i old runs',settled=>{
    const legacy=legacySnapshot(settled,true), ticket=legacy.sugoroku!.journeyRide!;
    const restored=reload(legacy);
    expect(restored.sugoroku?.journeyRide).toEqual(ticket);
    expect(restored.journeyV1?.routeVersion).toBe(1);
    const paid=reload(completeSugoroku(drive(restored),seed));
    expect(paid.sugorokuReward?.journeyRide).toEqual(ticket);
    expect(paid.journeyV1?.routeVersion).toBe(1);
    expect(completeSugoroku(paid)).toBe(paid);
    expect(startJourney(paid,'ao',seed)).toBe(paid);
    expect(setJourneyOverride(paid,'ao',{kind:'once',worldId:'ocean'})).toBe(paid);
    expect(journeyMap(paid)[3]).toEqual({kind:'cloud'});
    const closed=closeReceipt(paid);
    let ready=closed;
    if (ticket.mode==='frontier') {
      const gate=closed.journeyV1!.pendingGate!;
      expect(gate.from).toBe(ticket.worldId);
      expect(gate.to).toBe(legacyWorldOrder[settled+1]);
      expect(gate.kind).toBe(settled===5?'finale':'next');
      expect(closed.journeyV1?.routeVersion).toBe(1);
      expect(startJourney(closed,'ao',seed)).toBe(closed);
      ready=acknowledgeGate(closed,'ao',gate);
      expect(acknowledgeGate(ready,'ao',gate)).toBe(ready);
    } else {
      expect(closed.journeyV1?.pendingGate).toBeUndefined();
    }
    expect(ready.journeyV1).toMatchObject({routeVersion:3,serial:settled+1,daySeals:worldOrder.slice(0,3)});
    expect(ready.journeyV1?.historicalSeals??[]).toEqual(legacyWorldOrder.slice(3,settled+1));
    expect(progression(ready)).toMatchObject({patrols:1,xp:4});
    expect(startJourney(ready,'ao',seed).sugoroku?.journeyRide).toMatchObject({
      routeVersion:3,serial:settled+2,worldId:'abyss',mode:'frontier',eventVersion:1,
    });
  });

  it('allows old stamps to be revisited but never jumps over an inserted world',()=>{
    let s=reload(legacySnapshot(6));
    expect(replayGate(s,'ao','city')).toMatchObject({from:'city',to:'snow',serial:0});
    expect(replayGate(reload(legacySnapshot(4)),'ao','city')).toBeUndefined();
    expect(startJourney(s,'ao',seed,'desert')).toBe(s);
    const revisit=startJourney(s,'ao',seed,'snow');
    expect(revisit.sugoroku?.journeyRide?.mode).toBe('revisit');
    const paid=reload(completeSugoroku(drive(revisit)));
    expect(paid.journeyV1?.pendingGate).toBeUndefined();
    expect(paid.journeyV1?.historicalSeals).toEqual(['city','snow','space']);
    s=closeReceipt(paid);
    for (const id of worldOrder.slice(3)) {
      const index=worldOrder.indexOf(id);
      expect(nextWorld(s)).toBe(id);
      if (id==='city' || id==='snow' || id==='space') {
        expect(journeyMap(s)[index]).toEqual({kind:'frontier',worldId:id,historic:true});
      }
      const first=startJourney(s,'ao',seed,id);
      expect(first.sugoroku?.journeyRide?.mode).toBe('frontier');
      const settled=reload(completeSugoroku(drive(first)));
      expect(settled.journeyV1?.pendingGate?.from).toBe(id);
      expect(settled.journeyV1?.daySeals).toEqual(worldOrder.slice(0,index+1));
      expect(settled.journeyV1?.historicalSeals??[]).not.toContain(id);
      s=leaveGate(settled);
    }
    expect(s.journeyV1?.historicalSeals).toBeUndefined();
    expect(nextWorld(s)).toBe('ocean');
    expect(progression(s)).toMatchObject({patrols:9,xp:36});
  });

  it('sends only opaque clouds to the child, even while the next gate is paid but unseen',()=>{
    const s=newPilotSave('ao'),random=vi.fn(seed);
    for (const id of [...worldOrder.slice(1),'future' as WorldId]) {
      expect(startJourney(s,'ao',random,id)).toBe(s);
      expect(setJourneyOverride(s,'ao',{kind:'once',worldId:id})).toBe(s);
      expect(replayGate(s,'ao',id)).toBeUndefined();
    }
    expect(random).not.toHaveBeenCalled();
    expect(journeyMap(s).slice(1)).toEqual(Array(worldOrder.length-1).fill({kind:'cloud'}));
    const paid=completeSugoroku(drive(startJourney(s,'ao',random)));
    const closed=closeReceipt(paid);
    for (const save of [paid,closed]) {
      expect(journeyMap(save)[1]).toEqual({kind:'cloud'});
      expect(replayGate(save,'ao','ocean')).toBeUndefined();
      expect(startJourney(save,'ao',random,'ocean')).toBe(save);
      expect(setJourneyOverride(save,'ao',{kind:'fixed',worldId:'dino'})).toBe(save);
    }
    const ready=leaveGate(paid), before=JSON.stringify(ready);
    expect(journeyMap(ready)[1]).toEqual({kind:'frontier',worldId:'dino'});
    const gate=replayGate(ready,'ao','ocean')!;
    expect(gate).toEqual({kind:'next',owner:'ao',serial:0,from:'ocean',to:'dino'});
    expect(replayGate(ready,'riku','ocean')).toBeUndefined();
    expect(replayGate(ready,'ao','dino')).toBeUndefined();
    expect(acknowledgeGate(closed,'ao',gate)).toBe(closed);
    expect(JSON.stringify(ready)).toBe(before);
    expect(random).toHaveBeenCalledTimes(1);
  });

  it('reserves a one-shot override for actual allocation, independent of daily caps, quota and the other pilot',()=>{
    const store=disk(), base=leaveGate(completeSugoroku(drive(startJourney(newPilotSave('ao'),'ao',seed))));
    const plan={kind:'once',worldId:'ocean'} as const;
    expect(setJourneyOverride(base,'riku',plan)).toBe(base);
    const planned=setJourneyOverride(base,'ao',plan);
    expect(persistPilotSave('ao',planned,store)).toBe(true);
    const capped:Save={...planned,limit:3,stamps:3};
    expect(startJourney(capped,'ao',seed)).toBe(capped);
    expect(startJourney(planned,'ao',seed,'dino')).toBe(planned);
    expect(startJourney(planned,'riku',seed)).toBe(planned);
    expect(nextWorld(planned)).toBe('ocean');
    const first=startJourney(planned,'ao',seed);
    expect(persistPilotSave('ao',first,{setItem(){throw Error('quota');}})).toBe(false);
    expect(readPilotSave('ao',store).journeyV1?.override).toEqual(plan);
    expect(readPilotSave('riku',store).journeyV1?.override).toBeUndefined();
    expect(persistPilotSave('ao',first,store)).toBe(true);
    const riding=readPilotSave('ao',store);
    expect(riding.journeyV1?.override).toBeUndefined();
    expect(riding.sugoroku?.journeyRide).toMatchObject({source:'once',mode:'revisit',worldId:'ocean'});
    expect(startJourney(riding,'ao',seed,'dino')).toBe(riding);
    const paid=reload(completeSugoroku(drive(riding)));
    expect(paid.sugorokuReward?.journeyRide).toEqual(riding.sugoroku?.journeyRide);
    expect(paid.journeyV1?.pendingGate).toBeUndefined();
    expect(nextWorld(closeReceipt(paid))).toBe('dino');
    expect(progression(paid)).toMatchObject({patrols:2,xp:8});
  });

  it('fixed frontier opens once; later fixed rides pay once each, without moving the frontier',()=>{
    const plan={kind:'fixed',worldId:'ocean'} as const;
    const fixed=reload(setJourneyOverride(newPilotSave('ao'),'ao',plan));
    const first=startJourney(fixed,'ao',seed);
    expect(first.sugoroku?.journeyRide).toMatchObject({mode:'frontier',source:'fixed'});
    const paid=reload(completeSugoroku(drive(first)));
    expect(paid.journeyV1?.pendingGate?.to).toBe('dino');
    let ready=leaveGate(paid);
    for (let c=0;c<3;c++) {
      expect(startJourney(ready,'ao',seed,'dino')).toBe(ready);
      const run=startJourney(ready,'ao',seed);
      expect(run.sugoroku?.journeyRide).toMatchObject({mode:'revisit',source:'fixed',worldId:'ocean'});
      const settled=reload(completeSugoroku(drive(run)));
      expect(settled.journeyV1?.daySeals).toEqual(['ocean']);
      expect(settled.journeyV1?.pendingGate).toBeUndefined();
      expect(completeSugoroku(settled)).toBe(settled);
      ready=closeReceipt(settled);
    }
    expect(progression(ready)).toMatchObject({patrols:4,xp:16,vouchers:0});
    const active=startJourney(ready,'ao',seed);
    const changed=reload(setJourneyOverride(active,'ao'));
    expect(changed.sugoroku?.journeyRide).toEqual(active.sugoroku?.journeyRide);
    expect(nextWorld(closeReceipt(completeSugoroku(drive(changed))))).toBe('dino');
  });

  it('rejects a re-targeted ticket or paid receipt even to another legitimate stamp',()=>{
    const s=reload(legacySnapshot(6)), run=drive(startJourney(s,'ao',seed,'ocean'));
    const ticket=run.sugoroku!.journeyRide!, paid=completeSugoroku(run);
    const tamper={...ticket,worldId:'dino'} as const;
    const store=disk(), key=pilotSaveKey('ao');
    for (const broken of [
      {...run,sugoroku:{...run.sugoroku!,journeyRide:tamper}},
      {...paid,sugorokuReward:{...paid.sugorokuReward!,journeyRide:tamper}},
      {...run,journeyV1:{...run.journeyV1!,ticket:undefined}},
      {...run,journeyV1:{...run.journeyV1!,ticket:tamper}},
      {...run,journeyV1:{...run.journeyV1!,override:{kind:'once',worldId:'toy'}}},
      {...run,journeyV1:{...run.journeyV1!,historicalSeals:['space']}},
      {...run,journeyV1:{...run.journeyV1!,historicalSeals:['city','city']}},
      {...run,journeyV1:{...run.journeyV1!,historicalSeals:['city','desert']}},
      {...run,sugoroku:{...run.sugoroku!,journeyRide:{...ticket,source:'once'}}},
    ] as Save[]) {
      const raw=JSON.stringify(broken);
      store.setItem(key,raw);
      expect(completeSugoroku(broken)).toBe(broken);
      expect(persistPilotSave('ao',broken,store)).toBe(false);
      expect(readPilotSave('ao',store).journeyReadOnly).toBe(true);
      expect(store.getItem(key)).toBe(raw);
    }
  });
});

// Version 2 stored both a ticket and its copy on the board/receipt. Build
// old saves with their published stop order, not the expanded timetable.
function beforeStarlight(n:number,riding=false):Save {
  const pilot=newPilotSave('ao');
  const j:JourneyV1={v:1,owner:'ao',routeVersion:2,daySeals:v95WorldOrder.slice(0,n),
    serial:n+Number(riding),lastSettledSerial:n};
  if (!riding) return {...pilot,journeyV1:j};
  const worldId=v95WorldOrder[n%v95WorldOrder.length];
  const ticket:JourneyRide={v:1,owner:'ao',serial:n+1,routeVersion:2,eventVersion:1,worldId,
    mode:n<v95WorldOrder.length?'frontier':'revisit'};
  const run=startJourney(pilot,'ao',seed).sugoroku!;
  return {...pilot,journeyV1:{...j,ticket},sugoroku:{...run,journeyRide:ticket,theme:worlds[worldId].theme}};
}

function throughDayMoon() {
  let s=newPilotSave('ao');
  for (const id of worldOrder) {
    const paid=completeSugoroku(drive(startJourney(s,'ao',seed,id)));
    if (id==='moon') return closeReceipt(paid);
    s=leaveGate(paid);
  }
  throw Error('missing moon finale');
}
const earnedNight = () => {
  const moon=throughDayMoon();
  return acknowledgeGate(moon,'ao',moon.journeyV1!.pendingGate!);
};

describe('v9.6: migration, moon signal and the optional second tour',()=>{
  it('keeps every old prefix, including historical stamps imported through the nine-world version',()=>{
    for (let n=0;n<=v95WorldOrder.length;n++) {
      const snapshot=beforeStarlight(n);
      const received=reload(snapshot);
      expect(received.journeyV1).toMatchObject({routeVersion:3,lastSettledSerial:n,serial:n,daySeals:worldOrder.slice(0,Math.min(n,8))});
      expect(received.journeyV1?.historicalSeals??[]).toEqual(n===9?['space']:[]);
      expect(isNightUnlocked(received)).toBe(false);
      expect(reload(received).journeyV1).toEqual(received.journeyV1);
    }
    for (let n=3;n<=8;n++) {
      const snapshot=beforeStarlight(n);
      const prefix=snapshot.journeyV1!.daySeals;
      const history=legacyWorldOrder.filter(id=>!prefix.includes(id));
      const serial=legacyWorldOrder.length+n-3;
      const old={...snapshot,journeyV1:{...snapshot.journeyV1!,historicalSeals:history,serial,lastSettledSerial:serial}};
      const migrated=reload(old);
      expect(migrated.journeyV1).toMatchObject({routeVersion:3,daySeals:prefix,historicalSeals:history});
      expect(reload(migrated).journeyV1).toEqual(migrated.journeyV1);
      expect(isNightUnlocked(migrated)).toBe(false);
      expect(journeyMap(migrated)[8].kind).toBe(n===8?'frontier':'cloud');
    }
    const snap=beforeStarlight(8), override={kind:'fixed',worldId:'space'} as const;
    // An old shortcut to a not-yet-visited frontier must not leak space.
    const hidden=reload({...snap,journeyV1:{...snap.journeyV1!,override}});
    expect(hidden.journeyV1?.override).toBeUndefined();
    expect(journeyMap(hidden)[9]).toEqual({kind:'cloud'});
    expect(nextWorld(hidden)).toBe('skyrail');
    const oldDone=beforeStarlight(9);
    const fixed=reload({...oldDone,journeyV1:{...oldDone.journeyV1!,override}});
    expect(fixed.journeyV1?.override).toEqual(override);
    const paid=completeSugoroku(drive(startJourney(fixed,'ao',seed)));
    expect(paid.journeyV1?.pendingGate).toBeUndefined();
    expect(paid.sugorokuReward?.journeyRide?.mode).toBe('revisit');
    expect(nextWorld(setJourneyOverride(closeReceipt(paid),'ao'))).toBe('skyrail');
  });

  it.each([0,3,7,8,9,10])('honors an outstanding route-2 ride at %i stamps, then migrates after its exact gate or receipt',n=>{
    const original=beforeStarlight(n,true);
    const active=reload(original), ride=original.sugoroku!.journeyRide!;
    expect(active.sugoroku?.journeyRide).toEqual(ride);
    expect(active.journeyV1?.ticket).toEqual(ride);
    expect(startJourney(active,'ao',seed,undefined,'night')).toBe(active);
    expect(setJourneyOverride(active,'ao',{kind:'once',worldId:'ocean'})).toBe(active);
    const paid=reload(completeSugoroku(drive(active)));
    expect(paid.sugorokuReward?.journeyRide).toEqual(ride);
    expect(paid.journeyV1?.routeVersion).toBe(2);
    expect(completeSugoroku(paid)).toBe(paid);
    const closed=closeReceipt(paid);
    let ready=closed;
    if (ride.mode==='frontier') {
      const gate=closed.journeyV1!.pendingGate!;
      expect(gate.from).toBe(ride.worldId);
      expect(gate.to).toBe(v95WorldOrder[n+1]);
      expect(gate.kind).toBe(n===8?'finale':'next');
      expect(acknowledgeGate(closed,'ao',{...gate,tour:'night'})).toBe(closed);
      ready=acknowledgeGate(closed,'ao',gate);
    }
    expect(ready.journeyV1).toMatchObject({routeVersion:3,serial:n+1,daySeals:worldOrder.slice(0,Math.min(n+1,8))});
    expect(ready.journeyV1?.historicalSeals??[]).toEqual(n>=8?['space']:[]);
    expect(ready.journeyV1?.ticket).toBeUndefined();
    expect(nextWorld(ready)).toBe(worldOrder[Math.min(n+1,8)]);
    expect(isNightUnlocked(ready)).toBe(false);
    expect(startJourney(ready,'ao',seed,undefined,'night')).toBe(ready);
    expect(progression(ready).patrols).toBe(1);
  });

  it('requires an acknowledged day moon finale, not a paid receipt, replay, old finale or bare serial',()=>{
    const before=throughDayMoon(), gate=before.journeyV1!.pendingGate!, random=vi.fn(seed);
    const store=disk();
    expect(gate).toEqual({kind:'finale',from:'moon',owner:'ao',serial:11});
    expect(isNightUnlocked(before)).toBe(false);
    expect(journeyMap(before,'night')).toEqual(worldOrder.map(()=>({kind:'cloud'})));
    expect(startJourney(before,'ao',random,undefined,'night')).toBe(before);
    expect(setJourneyOverride(before,'ao',{kind:'fixed',worldId:'ocean'},'night')).toBe(before);
    expect(acknowledgeGate(before,'ao',{...gate,serial:0})).toBe(before);
    expect(acknowledgeGate(before,'ao',{...gate,tour:'night'})).toBe(before);
    expect(acknowledgeGate(before,'riku',gate)).toBe(before);
    expect(persistPilotSave('ao',before,store)).toBe(true);
    const ready=acknowledgeGate(before,'ao',gate);
    expect(ready.sugoroku).toBeUndefined();
    expect(isNightUnlocked(ready)).toBe(true);
    expect(ready.journeyV1?.nightSeals).toEqual([]);
    expect(progression(ready)).toEqual(progression(before));
    expect(persistPilotSave('ao',ready,{setItem(){throw Error('quota');}})).toBe(false);
    expect(isNightUnlocked(readPilotSave('ao',store))).toBe(false);
    expect(persistPilotSave('ao',ready,store)).toBe(true);
    expect(isNightUnlocked(readPilotSave('ao',store))).toBe(true);
    const replay=replayGate(ready,'ao','moon')!;
    expect(replay).toEqual({...gate,serial:0});
    expect(acknowledgeGate(ready,'ao',replay)).toBe(ready);
    expect(acknowledgeGate(before,'ao',replay)).toBe(before);
    expect(random).not.toHaveBeenCalled();
    expect(startJourney(ready,'ao',random).sugoroku?.journeyRide).toMatchObject({mode:'revisit',worldId:'ocean'});
    expect(startJourney(ready,'ao',random).sugoroku?.journeyRide?.tour).toBeUndefined();
    expect(isNightUnlocked(readPilotSave('riku',store))).toBe(false);
  });

  it('runs all 11 night stages, interleaves day revisits, and cannot double-pay or skip a crescent',()=>{
    let s=earnedNight();
    for (const [i,id] of worldOrder.entries()) {
      const dayNext=nextWorld(s);
      expect(nextWorld(s,'night')).toBe(id);
      expect(journeyMap(s,'night')[i]).toEqual({worldId:id,kind:'frontier'});
      expect(replayGate(s,'ao',id,'night')).toBeUndefined();
      if (i+1<worldOrder.length) expect(startJourney(s,'ao',seed,worldOrder[i+1],'night')).toBe(s);
      const active=reload(startJourney(s,'ao',seed,id,'night'));
      expect(active.sugoroku?.journeyRide).toMatchObject({worldId:id,routeVersion:3,mode:'frontier',tour:'night',eventVersion:1});
      expect(active.sugoroku?.board).toMatchObject({v:3,events:{used:0,high:0}});
      expect(arenaFor(active.sugoroku!)).toBe(worlds[id].arena);
      const end=drive(active);
      expect(end.sugoroku?.board.solved).toBe(10);
      const paid=reload(completeSugoroku(end));
      expect(paid.sugorokuReward?.journeyRide).toEqual(active.sugoroku?.journeyRide);
      expect(completeSugoroku(paid)).toBe(paid);
      expect(startJourney(paid,'ao',seed,'moon')).toBe(paid);
      expect(paid.journeyV1?.nightSeals).toEqual(worldOrder.slice(0,i+1));
      expect(paid.journeyV1?.daySeals).toEqual(worldOrder);
      const gate=paid.journeyV1!.pendingGate!;
      expect(gate).toMatchObject({tour:'night',from:id,kind:i===10?'finale':'next'});
      expect(gate.to).toBe(worldOrder[i+1]);
      if (i!==10) expect(journeyMap(paid,'night')[i+1]).toEqual({kind:'cloud'});
      const closed=closeReceipt(paid);
      expect(acknowledgeGate(closed,'ao',{...gate,tour:undefined})).toBe(closed);
      s=acknowledgeGate(closed,'ao',gate);
      expect(s.journeyV1?.nightSeals).toEqual(worldOrder.slice(0,i+1));
      expect(nextWorld(s)).toBe(dayNext);
      if (id==='moon') {
        // The night finale must not send Home's day suggestion back to Ocean.
        expect(s.journeyV1?.dayNext).toBe('moon');
        expect(startJourney(reload(s),'ao',seed).sugoroku?.journeyRide?.worldId).toBe('moon');
      }
      expect(journeyMap(s,'night')[i]).toEqual({kind:'cleared',worldId:id});
      expect(replayGate(s,'ao',id,'night')).toEqual({...gate,serial:0});
      const before=nextWorld(s,'night'), day=reload(completeSugoroku(drive(startJourney(s,'ao',seed,id))));
      expect(day.journeyV1?.pendingGate).toBeUndefined();
      expect(day.sugorokuReward?.journeyRide?.tour).toBeUndefined();
      expect(day.journeyV1?.nightSeals).toEqual(s.journeyV1?.nightSeals);
      expect(nextWorld(day,'night')).toBe(before);
      s=closeReceipt(day);
    }
    expect(journeyMap(s,'night').every(stop=>stop.kind==='cleared')).toBe(true);
    expect(nextWorld(s,'night')).toBe('ocean');
    const visit=completeSugoroku(drive(startJourney(s,'ao',seed,'space','night')));
    expect(visit.journeyV1?.pendingGate).toBeUndefined();
    expect(visit.sugorokuReward?.journeyRide).toMatchObject({tour:'night',mode:'revisit',worldId:'space'});
    const after=closeReceipt(visit);
    expect(nextWorld(after,'night')).toBe('moon');
    expect(nextWorld(after,'day')).toBe('ocean');
    expect(progression(visit).patrols).toBe(34);
    const daytime=closeReceipt(completeSugoroku(drive(startJourney(after,'ao',seed,'toy'))));
    expect(daytime.journeyV1).toMatchObject({dayNext:'city',nightNext:'moon',daySeals:worldOrder,nightSeals:worldOrder});
    expect(nextWorld(daytime,'night')).toBe('moon');
    const home=startJourney(daytime,'ao',seed).sugoroku?.journeyRide;
    expect(home).toMatchObject({worldId:'city',mode:'revisit'});
    expect(home?.tour).toBeUndefined();
  });

  it('keeps the automatic frontier after a manually selected, non-adjacent map revisit on either tour',()=>{
    for (const tour of ['day','night'] as const) {
      let s=tour==='day'?newPilotSave('ao'):earnedNight();
      for (const id of worldOrder.slice(0,4)) {
        s=leaveGate(completeSugoroku(drive(startJourney(s,'ao',seed,id,tour))));
      }
      const map=journeyMap(s,tour);
      expect(nextWorld(s,tour)).toBe('toy');
      const revisited=closeReceipt(completeSugoroku(drive(startJourney(s,'ao',seed,'dino',tour))));
      expect(revisited.journeyV1?.pendingGate).toBeUndefined();
      expect(revisited.journeyV1?.dayNext).toBeUndefined();
      expect(revisited.journeyV1?.nightNext).toBeUndefined();
      expect(journeyMap(revisited,tour)).toEqual(map);
      expect(nextWorld(revisited,tour)).toBe('toy');
      expect(startJourney(revisited,'ao',seed,undefined,tour).sugoroku?.journeyRide)
        .toMatchObject({mode:'frontier',worldId:'toy'});
    }
  });

  it('isolates plans by tour and twin, including failed allocation, daily caps, resume and fixed repeats',()=>{
    const store=disk();
    const ready=leaveGate(completeSugoroku(drive(startJourney(earnedNight(),'ao',seed,undefined,'night'))));
    const one={kind:'once',worldId:'ocean'} as const, fixed={kind:'fixed',worldId:'moon'} as const;
    const saved=setJourneyOverride(setJourneyOverride(ready,'ao',fixed),'ao',one,'night');
    expect(setJourneyOverride(saved,'riku',one,'night')).toBe(saved);
    expect(setJourneyOverride(saved,'ao',fixed,'night')).toBe(saved);
    expect(nextWorld(saved)).toBe('moon');
    expect(nextWorld(saved,'night')).toBe('ocean');
    expect(startJourney(saved,'ao',seed,'dino','night')).toBe(saved);
    expect(startJourney(saved,'ao',seed,'ocean','day')).toBe(saved);
    const capped={...saved,limit:3 as const,stamps:3};
    expect(startJourney(capped,'ao',seed,undefined,'night')).toBe(capped);
    expect(persistPilotSave('ao',saved,store)).toBe(true);
    const active=startJourney(saved,'ao',seed,undefined,'night');
    expect(persistPilotSave('riku',active,store)).toBe(false);
    expect(persistPilotSave('ao',active,{setItem(){throw Error('quota');}})).toBe(false);
    expect(readPilotSave('ao',store).journeyV1?.nightOverride).toEqual(one);
    expect(active.journeyV1?.override).toEqual(fixed);
    expect(active.journeyV1?.nightOverride).toBeUndefined();
    expect(active.sugoroku?.journeyRide).toMatchObject({source:'once',tour:'night',mode:'revisit'});
    const reserve=setJourneyOverride(active,'ao',{kind:'fixed',worldId:'dino'},'night');
    expect(reserve.sugoroku?.journeyRide).toEqual(active.sugoroku?.journeyRide);
    const paid=reload(completeSugoroku(drive(reserve)));
    expect(paid.journeyV1?.pendingGate).toBeUndefined();
    expect(paid.journeyV1?.nightSeals).toEqual(['ocean']);
    const fixedDay=closeReceipt(completeSugoroku(drive(startJourney(closeReceipt(paid),'ao',seed))));
    expect(fixedDay.journeyV1?.nightOverride).toEqual({kind:'fixed',worldId:'dino'});
    for (let i=0,s=fixedDay;i<3;i++) {
      const result=completeSugoroku(drive(startJourney(s,'ao',seed,undefined,'night')));
      expect(result.journeyV1?.nightSeals).toEqual(['ocean','dino']);
      expect(!!result.journeyV1?.pendingGate).toBe(i===0);
      s=i===0?leaveGate(result):closeReceipt(result);
      expect(s.journeyV1?.override).toEqual(fixed);
      expect(nextWorld(setJourneyOverride(s,'ao',undefined,'night'),'night')).toBe('volcano');
    }
    expect(readPilotSave('riku',store).journeyV1?.nightSeals).toBeUndefined();
  });

  it('leaves corrupt, mixed-tour, stale and legacy-tagged documents read-only, never silently redrawing a ticket',()=>{
    const day=throughDayMoon(), ready=acknowledgeGate(day,'ao',day.journeyV1!.pendingGate!);
    const active=startJourney(ready,'ao',seed,undefined,'night');
    const paid=completeSugoroku(drive(active));
    const store=disk(), key=pilotSaveKey('ao');
    const ride=active.sugoroku!.journeyRide!, changed={...ride,tour:undefined};
    expect(sameRide(ride,changed)).toBe(false);
    expect(readRide({...ride,routeVersion:2})).toBeUndefined();
    expect(readRide({...changed,worldId:'moon',routeVersion:2})).toBeUndefined();
    expect(readJourney({...beforeStarlight(9).journeyV1!,nightUnlocked:true})).toBeUndefined();
    const wrongTower={...ready.journeyV1!,nightSeals:['ocean','volcano'],serial:13,lastSettledSerial:13};
    const damaged=[
      {...day,journeyV1:{...day.journeyV1!,nightUnlocked:true}},
      {...ready,journeyV1:{...ready.journeyV1!,nightUnlocked:undefined}},
      {...ready,journeyV1:{...ready.journeyV1!,nightSeals:undefined}},
      {...ready,journeyV1:{...ready.journeyV1!,nightOverride:{kind:'once',worldId:'moon'}}},
      {...ready,journeyV1:wrongTower},
      {...active,journeyV1:{...active.journeyV1!,ticket:changed}},
      {...active,sugoroku:{...active.sugoroku!,journeyRide:changed}},
      {...active,sugoroku:{...active.sugoroku!,journeyRide:{...ride,tour:'future'}}},
      {...paid,journeyV1:{...paid.journeyV1!,pendingGate:{...paid.journeyV1!.pendingGate!,tour:undefined}}},
      {...paid,sugorokuReward:{...paid.sugorokuReward!,journeyRide:changed}},
    ] as Save[];
    for (const broken of damaged) {
      const raw=JSON.stringify(broken);
      store.setItem(key,raw);
      expect(persistPilotSave('ao',broken,store)).toBe(false);
      expect(readPilotSave('ao',store).journeyReadOnly).toBe(true);
      expect(store.getItem(key)).toBe(raw);
    }
  });
});
