import { afterEach, describe, expect, it, vi } from 'vitest';
import { newPilotSave, persistPilotSave, pilotSaveKey, pilotSlotSession, readPilotSave } from './pilotProfiles';
import {
  cancelFocus, focusKinds, readFocus, readParentFocus, reserveFocus, settlePracticeFocus,
  withPracticeFocus, type FocusKind,
} from './parentFocusV101';
import {
  advanceCognitive, commitCognitiveAnswer, latchSpatialPractice, makeSugorokuRun, startCognitive, startGridMapPractice,
  startSharePractice, startSpatialPractice, startStoryPractice, startTier2Practice, type Save,
} from './save';
import { readParentAnalytics, recordParentAnalyticsObservation } from './parentAnalyticsV1';

function disk() {
  const data=new Map<string,string>();
  const setItem=vi.fn((key:string,value:string)=>{data.set(key,value);});
  const getItem=vi.fn((key:string)=>data.get(key)??null);
  vi.stubGlobal('localStorage',{getItem,setItem});
  return {data,setItem,getItem};
}
afterEach(()=>vi.unstubAllGlobals());

const reload=(save:Save)=>readPilotSave('ao',{getItem:k=>k===pilotSaveKey('ao') ? JSON.stringify(save) : null});
const observe=(save:Save)=>recordParentAnalyticsObservation(save,'ao',{
  kind:'compose',level:1,lane:'auto',mode:'compose',day:'2026-12-16',outcome:'independent',
  source:'practice',guide:0,fact:'first',session:'one',
});
function open(save:Save,kind:FocusKind) {
  const random=()=>.226;
  return withPracticeFocus(save,'ao',kind,s=>{
    switch(kind) {
      case 'compose': case 'mora': return startCognitive(s,kind,random);
      case 'share': return startSharePractice(s,random);
      case 'story': return startStoryPractice(s,random);
      case 'gridMap': return startGridMapPractice(s,random);
      case 'balance': case 'fold': return startTier2Practice(s,kind,random);
      default: return startSpatialPractice(s,kind,random);
    }
  });
}

describe('one pilot, one new exercise, no Board or Auto mutation',()=>{
  it.each(focusKinds)('reserves %s only on its dedicated route and resumes the exact attempt',kind=>{
    const initial:Save={...newPilotSave('ao'),progressSettings:{preset:'first',route:4}};
    initial.sugoroku=makeSugorokuRun(initial,()=>.35);
    const reserved=reserveFocus(initial,'ao',kind,4);
    expect(reserved.sugoroku).toBe(initial.sugoroku);
    const other=open(reserved,kind==='compose' ? 'mora' : 'compose');
    expect(other.parentFocusV101).toEqual(reserved.parentFocusV101);
    const started=open(other,kind);
    const focused=readFocus(started,'ao');
    const serial=kind==='mora'||kind==='compose' ? '2' : '1'; // shared cognitive serial
    expect(focused).toMatchObject({v:1,owner:'ao',lane:'focus',kind,level:4,attempt:kind+':'+serial});
    expect(started.progressSettings).toBe(initial.progressSettings);
    expect(started.sugoroku).toBe(initial.sugoroku);
    expect(started.journeyV1).toBe(initial.journeyV1);
    expect(started.cognitiveDaily).toBe(0);
    expect(readFocus(started,'riku')).toBeUndefined();
    expect(cancelFocus(started,'ao')).toBe(started);
    expect(reserveFocus(started,'ao','fold',2)).toBe(started);
    const restored=reload(started);
    expect(readFocus(restored,'ao')).toEqual(focused);
    expect(open(restored,kind)).toEqual(restored);
    expect(restored.progressSettings).toEqual({preset:'first',route:4,perTheme:{}});
  });

  it('defers to an unfinished exercise, holds over the day cap and preserves existing settings',()=>{
    const original=startCognitive(newPilotSave('ao'),'compose',()=>.23);
    const reserved=reserveFocus(original,'ao','compose',3);
    const resumed=open(reserved,'compose');
    expect(resumed).toBe(reserved);
    expect(resumed.cognitiveRun).toBe(original.cognitiveRun);
    const accepted=commitCognitiveAnswer(resumed,resumed.cognitiveRun!.id,{first:true});
    const capped={...accepted,limit:3 as const,stamps:3};
    const advance=(s:Save)=>withPracticeFocus(s,'ao','compose',current=>advanceCognitive(current,()=>.9));
    expect(advance(capped)).toBe(capped);
    const started=advance(accepted);
    expect(started.cognitiveRun).toMatchObject({kind:'compose',level:3,forcedLevel:3,mode:'practice'});
    expect(readFocus(started,'ao')?.attempt).toBe(started.cognitiveRun!.id);
    expect(started.progressSettings).toBeUndefined();
    const answered=settlePracticeFocus(started,commitCognitiveAnswer(started,started.cognitiveRun!.id,{first:true}),'ao');
    expect(answered.parentFocusV101).toBeUndefined();
    expect(answered.cognitiveProgress).toEqual(accepted.cognitiveProgress);
    expect(answered.cognitiveDaily).toBe(2);
    expect(advance(answered).cognitiveRun?.level).toBe(1);
  });

  it('keeps a latched reveal across reload and prevents a fifth focus answer promoting legacy Auto',()=>{
    const initial={...newPilotSave('ao'),spatialScores:{bridge:{level:1 as const,seen:4,first:4,recent:[true,true,true,true]}}};
    const started=open(reserveFocus(initial,'ao','bridge',1),'bridge');
    const id=started.parentFocusV101!.attempt!;
    const pending=reload(latchSpatialPractice(started,'bridge',id,true));
    expect(readFocus(pending,'ao')?.attempt).toBe(id);
    const completed=settlePracticeFocus(pending,open(pending,'bridge'),'ao');
    expect(completed.spatialExercises?.bridge?.answered).toBe(true);
    expect(completed.parentFocusV101).toBeUndefined();
    expect(completed.spatialScores).toEqual(initial.spatialScores);
    expect(completed.cognitiveDaily).toBe(1);
  });

  it('validates owner, supported kind, lane, level, saved attempt and cancellation',()=>{
    const a=newPilotSave('ao');
    expect(reserveFocus(a,'riku','compose',2)).toBe(a);
    expect(reserveFocus(a,'ao','compare',2)).toBe(a);
    const s=reserveFocus(a,'ao','compose',2);
    expect(cancelFocus(s,'riku')).toBe(s);
    expect(cancelFocus(s,'ao').parentFocusV101).toBeUndefined();
    const f=s.parentFocusV101!;
    for(const broken of [{owner:'riku'},{kind:'scan'},{v:2},{level:0},{level:5},{lane:'fixed'},{attempt:'mora:1'},{attempt:'compose:hello!'}]){
      expect(readParentFocus({...f,...broken},'ao')).toBeUndefined();
    }
    const lost={...s,parentFocusV101:{...f,attempt:'compose:9'}};
    expect(readFocus(lost,'ao')).toBeUndefined();
    expect(open(lost,'compose').cognitiveRun?.level).toBe(1);
  });
});

describe('strict pilot session CAS and bounded quota recovery',()=>{
  const quota=()=>{throw new DOMException('storage','QuotaExceededError');};
  it.each(['ao','riku'] as const)('a read-only %s peek never arms or rebinds a stale writer',id=>{
    const store=disk(), a=pilotSlotSession(),b=pilotSlotSession();
    const key=pilotSaveKey(id);
    const peeked=a.peek(id);
    expect(a.write(id,peeked)).toBe(false);
    expect(a.reset(id)).toBeUndefined();
    const original=a.read(id);
    expect(b.write(id,{...b.read(id),plays:3})).toBe(true);
    const bytes=store.data.get(key);
    expect(a.peek(id).plays).toBe(3);
    expect(a.commit(id,{...original,voice:false})).toEqual({error:'stale'});
    expect(a.reset(id)).toBeUndefined();
    expect(store.data.get(key)).toBe(bytes);
    expect(store.setItem).toHaveBeenCalledTimes(1);
    // A deliberate re-read yields a fresh editable document.
    expect(a.write(id,{...a.read(id),voice:false})).toBe(true);
    expect(a.peek(id)).toMatchObject({voice:false,plays:3});
    store.getItem.mockImplementationOnce(()=>{throw new Error('blocked');});
    expect(a.write(id,a.read(id))).toBe(false);
    expect(a.peek(id).plays).toBe(3);
  });

  it('rejects foreign analytics and focus before writing; a reset changes only its owner',()=>{
    const store=disk();
    const a=reserveFocus(observe(newPilotSave('ao')),'ao','mora',3);
    const r=newPilotSave('riku');
    expect(persistPilotSave('riku',{...r,parentAnalyticsV1:a.parentAnalyticsV1})).toBe(false);
    expect(persistPilotSave('riku',{...r,parentFocusV101:a.parentFocusV101})).toBe(false);
    expect(store.setItem).not.toHaveBeenCalled();
    expect(persistPilotSave('ao',a)).toBe(true);
    expect(persistPilotSave('riku',{...r,plays:5})).toBe(true);
    const bytes=store.data.get(pilotSaveKey('ao'));
    const client=pilotSlotSession();
    client.read('riku');
    expect(client.reset('riku')?.plays).toBe(0);
    expect(store.data.get(pilotSaveKey('ao'))).toBe(bytes);
  });

  it('uses smaller analytics only on explicit capacity failures and reports the snapshot actually saved',()=>{
    const store=disk(),client=pilotSlotSession();
    const full=observe({...client.read('ao'),plays:7,stamps:3});
    store.setItem.mockImplementationOnce(quota);
    const result=client.commit('ao',full);
    expect(result).toMatchObject({analytics:'trimmed',saved:{plays:7,stamps:3,parentAnalyticsV1:{limited:true,seq:1}}});
    expect(store.setItem).toHaveBeenCalledTimes(2);
    expect(store.setItem.mock.calls[1][1].length).toBeLessThan(store.setItem.mock.calls[0][1].length);
    expect('saved' in result && JSON.stringify(result.saved)).toBe(store.data.get(pilotSaveKey('ao')));
    expect(readParentAnalytics(client.peek('ao').parentAnalyticsV1,'ao')?.seq).toBe(1);
    store.setItem.mockClear().mockImplementationOnce(()=>{throw new Error('unknown');});
    expect(client.commit('ao',full)).toEqual({error:'unavailable'});
    expect(store.setItem).toHaveBeenCalledTimes(1);
  });

  it('preserves the prior branch on the final fallback and does not reapply the stalled observation',()=>{
    const store=disk(),client=pilotSlotSession();
    const prior=observe(client.read('ao'));
    expect(client.write('ao',prior)).toBe(true);
    const next=recordParentAnalyticsObservation({...prior,plays:1},'ao',{
      source:'practice',kind:'mora',level:2,lane:'auto',mode:'last',session:'s',fact:'m',outcome:'independent',
      guide:0,day:'2026-12-17',
    });
    store.setItem.mockClear().mockImplementationOnce(quota).mockImplementationOnce(quota);
    const result=client.commit('ao',next);
    expect(result).toMatchObject({analytics:'paused',saved:{plays:1,parentAnalyticsLimitedV1:true}});
    expect(store.setItem).toHaveBeenCalledTimes(3);
    expect(client.peek('ao').parentAnalyticsV1).toEqual(prior.parentAnalyticsV1);
  });

  it('rechecks the original CAS at quota recovery, not just on the first write',()=>{
    const store=disk(),client=pilotSlotSession();
    const next=observe(client.read('ao'));
    store.setItem.mockImplementationOnce((key)=>{
      store.data.set(key,JSON.stringify({...newPilotSave('ao'),plays:12}));
      return quota();
    });
    expect(client.commit('ao',next)).toEqual({error:'stale'});
    expect(store.setItem).toHaveBeenCalledTimes(1);
    expect(client.peek('ao').plays).toBe(12);
  });
});
