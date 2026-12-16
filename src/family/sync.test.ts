import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSnapshot } from '../familyProjection';
import { newPilotSave, pilotSaveKey, pilotSlotSession, type PilotId } from '../game/pilotProfiles';
import { recordParentAnalyticsCompletion, recordParentAnalyticsObservation } from '../game/parentAnalyticsV1';
import { dayKey, type Save } from '../game/save';
import { recordLearning } from '../learning/learningEngine';
import { selectParentDashboard } from '../learning/parentDashboardV101';
import { projectFamily } from './project';
import { device } from './store';
import { FamilySync } from './sync';
import { configuredOrigin } from './transport';

const origin='https://family.test';
const id='X'.repeat(24);
const final=(revision:number)=>Response.json({accepted:true,receivedAt:Date.now(),revision});
const stored=new Map<string,string>();
const disk={
  getItem:(key:string)=>stored.get(key)??null,
  setItem:(key:string,value:string)=>{stored.set(key,value);},
};
const save=(slot:PilotId,s:Save)=>disk.setItem(pilotSaveKey(slot),JSON.stringify(s));
const board=(s=newPilotSave('ao'))=>recordParentAnalyticsCompletion(s,'ao',dayKey(),'board');
let calls:{route:string;raw:string;headers:Headers}[]=[];
const snapshots=()=>calls.filter(c=>c.route==='snapshots');
let active=false, revoked=false;
let snapshotReply:(revision:number)=>Promise<Response>;
let sync:FamilySync;

beforeEach(()=>{
  stored.clear();calls=[];active=false;revoked=false;
  sync=new FamilySync(origin);
  snapshotReply=async revision=>final(revision);
  vi.stubGlobal('indexedDB',new IDBFactory());
  vi.stubGlobal('localStorage',disk);
  vi.stubGlobal('navigator',{onLine:true});
  vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{
    const route=url.slice((origin+'/sync/v1/').length);
    const raw=String(init.body),headers=new Headers(init.headers);
    calls.push({route,raw,headers});
    if (revoked) return new Response(null,{status:403});
    if (route==='pair/start') return Response.json({deviceId:id,code:'ABCD2345',expiresAt:Date.now()+300000});
    if (route==='pair/status') return Response.json({
      state:active?'active':'pending',pairEpoch:active?1:0,resetEpoch:0,revision:0,
    });
    if (route==='pair/revoke') return Response.json({ok:true});
    if (route==='snapshots') return snapshotReply(JSON.parse(raw).revision);
    throw Error('Unexpected route');
  }));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
async function pair(slot:PilotId='ao') {
  await sync.start(slot);
  active=true;
  await sync.confirm(slot);
}

describe('family dashboard wire projection',()=>{
  it('uses six exact views, preserves unknown/partial data and strips local details even from milestones',()=>{
    const today='2028-03-01',yesterday='2028-02-29';
    let s:Save={...newPilotSave('ao'),name:'ひみつ',parentPilotLabel:'PRIVATE_LABEL'};
    for (let i=0;i<9;i++) {
      s=recordParentAnalyticsObservation(s,'ao',{
        kind:'count',level:2,mode:'count',source:'practice',lane:i===7?'fixed':i===8?'focus':'auto',
        outcome:'independent',guide:0,day:i<3?yesterday:today,
        fact:'PRIVATE_FACT_'+i,session:'PRIVATE_SESSION_'+(i%2),
      });
    }
    s=recordParentAnalyticsCompletion(s,'ao',today,'board');
    const original=JSON.stringify(s);
    const result=projectFamily(s,'ao',today);
    expect(result.views).toHaveLength(6);
    expect(result.boardToday).toBe(1);
    expect(isSnapshot(result)).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE|ひみつ|fact|session|reasons|examples|label|owned|emblem|parentAnalyticsV1|robot|journeyRide/);
    expect(JSON.stringify(s)).toEqual(original);
    for (const view of result.views) {
      const real=selectParentDashboard(s,'ao',view.period,view.lane,today);
      expect(view.domains.map(d=>d.rate)).toEqual(real.domains.map(d=>d.rate));
      expect(view.days.map(d=>d.counts?.i)).toEqual(real.days.map(d=>d.counts?.i));
      expect(view.skills.flatMap(k=>k.cells.map(c=>c.status))).toEqual(real.skills.flatMap(k=>k.cells.map(c=>c.status)));
      expect(view.skills.flatMap(k=>k.cells)).toHaveLength(112);
      expect(view.days[0]).toMatchObject({counts:null,plays:null,practice:null,status:'unknown'});
      expect(view.totals.i).toBe(view.lane==='auto'?7:1);
    }
    expect(result.views[0].strengths).toContainEqual({kind:'count',level:2});
    expect(projectFamily({...s,parentAnalyticsLimitedV1:true},'ao',today).views.every(v=>v.status==='partial')).toBe(true);
  });

  it('keeps pre-pair lifetime grades outside the calendar without adding overlapping counters or private data',()=>{
    const today='2026-04-12';
    let s:Save={...newPilotSave('ao'),plays:9,learningEngineV1:recordLearning(undefined,{
      owner:'ao',skill:'read',id:'PRIVATE_ID',session:'PRIVATE_SESSION',fact:'PRIVATE_FACT',level:2,outcome:'independent',
    })};
    for (const mode of ['visual','auditory']) {
      s=recordParentAnalyticsObservation(s,'ao',{kind:'read',level:2,mode,source:'board',lane:'auto',
        outcome:mode==='visual'?'independent':'supported',day:'2026-01-01',fact:'PRIVATE_FACT',session:'PRIVATE_SESSION'});
    }
    s=recordParentAnalyticsObservation(s,'ao',{kind:'read',level:0,mode:'unknown',source:'practice',lane:'focus',
      outcome:'practiceOnly',day:'2026-01-02',fact:'PRIVATE_FACT',session:'PRIVATE_SESSION'});
    s=recordParentAnalyticsCompletion(s,'ao',today,'board');
    const result=projectFamily(s,'ao',today);
    expect(result.views.every(v=>v.totals.i===0 && v.totals.s===0 && v.totals.p===0)).toBe(true);
    expect(result.cumulative).toEqual({plays:9,engine:[{kind:'read',i:1,t:0,s:0,u:0,p:0}],
      history:[{kind:'read',level:2,lane:'auto',i:1,t:0,s:1,u:0,p:0},
        {kind:'read',level:0,lane:'focus',i:0,t:0,s:0,u:0,p:1}]});
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
    const {cumulative:totals,...old}=result;
    expect(isSnapshot(old)).toBe(true);
    const row=totals!.history[0];
    for (const history of [[row,row],[{...row,lane:'other'}],[{...row,level:5}],[{...row,i:-1}],
      [{...row,fact:'PRIVATE'}],[{...row,kind:'nickname'}],[{...row,i:0.5}]]) {
      expect(isSnapshot({...old,cumulative:{...totals,history}})).toBe(false);
    }
    expect(isSnapshot({...old,cumulative:{...totals,engine:[row]}})).toBe(false);
  });

  it('fails closed for other owners, read-only journeys and future analytics',()=>{
    const s=board();
    expect(()=>projectFamily(s,'riku')).toThrow();
    expect(()=>projectFamily({...s,journeyReadOnly:true},'ao')).toThrow();
    expect(()=>projectFamily({...s,parentAnalyticsV1:{owner:'ao',v:2}},'ao')).toThrow();
    expect(()=>projectFamily({...s,parentAnalyticsV1:{owner:'riku',v:1}},'ao')).toThrow();
    expect(projectFamily({...s,journeyV1:undefined},'ao').version).toBe(1);
  });
});

describe('parent consent, durable outbox and real P-256 signing',()=>{
  it('rejects credentials, paths and non-HTTPS; even a configured build sends nothing when unpaired',async()=>{
    for (const candidate of ['http://family.test','https://x@family.test','https://family.test/other',
      'https://family.test/?token=abc','https://family.test/#',undefined]) expect(configuredOrigin(candidate)).toBeUndefined();
    expect(configuredOrigin(origin+'/')).toBe(origin);
    await new FamilySync(undefined).start('ao');
    await sync.sync('ao');await sync.sync('riku',true);await sync.confirm('ao');await sync.unlink('ao');
    expect(calls).toEqual([]);
    expect((await sync.status('ao')).state).toBe('unlinked');
  });

  it('only observes successful CAS, never peeks, stale, quota, or temporary records',async()=>{
    const seen=vi.fn();
    const a=pilotSlotSession(seen),b=pilotSlotSession();
    a.peek('riku');
    expect(a.commit('riku',newPilotSave('riku'))).toEqual({error:'unavailable'});
    const current=a.read('ao');b.read('ao');
    b.commit('ao',board());
    expect(a.commit('ao',current)).toEqual({error:'stale'});
    a.read('ao');
    vi.spyOn(disk,'setItem').mockImplementationOnce(()=>{throw new DOMException('full','QuotaExceededError');});
    expect(a.commit('ao',current)).toEqual({error:'quota'});
    await Promise.resolve();
    expect(seen).not.toHaveBeenCalled();
    expect(a.commit('ao',current)).toHaveProperty('saved');
    await Promise.resolve();
    expect(seen).toHaveBeenCalledExactlyOnceWith('ao');
    expect(a.resetCommit('ao')).toHaveProperty('saved.familyResetV102',1);
    expect(a.resetCommit('ao')).toHaveProperty('saved.familyResetV102',2);
    expect(stored.has(pilotSaveKey('riku'))).toBe(false);
  });

  it('publishes only after signed approval; private key stays non-extractable and signatures cover raw bytes',async()=>{
    save('ao',board());
    await sync.start('ao');
    await sync.confirm('ao');await sync.sync('ao');await sync.sync('riku');
    expect(calls.map(c=>c.route)).toEqual(['pair/start','pair/status']);
    const pending=await device('ao');
    expect(pending?.key.extractable).toBe(false);
    expect((await sync.status('ao')).code).toBe('ABCD2345');
    await expect(crypto.subtle.exportKey('jwk',pending!.key)).rejects.toThrow();
    const {publicKey}=JSON.parse(calls[0].raw);
    expect(Object.keys(publicKey).sort()).toEqual(['crv','kty','x','y']);
    const verify=await crypto.subtle.importKey('jwk',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    active=true;
    await sync.confirm('ao');
    expect(await sync.status('ao')).toMatchObject({state:'active',pending:false,receivedAt:expect.any(Number)});
    const {raw,headers}=snapshots()[0];
    const data=['POST','/sync/v1/snapshots',headers.get('X-Sync-Timestamp'),headers.get('X-Sync-Nonce'),raw].join('\n');
    const bytes=Uint8Array.from(atob(headers.get('X-Sync-Signature')!.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    expect(bytes.length).toBe(64);
    for (const value of [data,data+' ']) {
      expect(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},verify,bytes,new TextEncoder().encode(value)))
        .toBe(value===data);
    }
    await sync.sync('riku');
    save('ao',{...board(),sound:false,parentPilotLabel:'家庭内だけ'});
    await sync.sync('ao');
    expect(snapshots()).toHaveLength(1);
    expect(stored.has(pilotSaveKey('riku'))).toBe(false);
  });

  it('recovers approval after relaunch, offline and expiry on foreground without Settings or another commit',async()=>{
    save('ao',board());save('riku',newPilotSave('riku'));
    await sync.start('ao');
    await device('ao',row=>({...row!,expiresAt:Date.now()-1}));
    const win=new EventTarget(), doc=Object.assign(new EventTarget(),{hidden:true});
    vi.stubGlobal('window',win);vi.stubGlobal('document',doc);
    vi.stubGlobal('navigator',{onLine:false});
    active=true; // approved before the code expired while the PWA was suspended
    const app=new FamilySync(origin),stop=app.listen();
    try {
      doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
      await vi.waitFor(async()=>expect(await app.status('ao')).toMatchObject({state:'pending',issue:'offline'}));
      expect(calls.map(c=>c.route)).toEqual(['pair/start']);
      vi.stubGlobal('navigator',{onLine:true});
      win.dispatchEvent(new Event('online'));win.dispatchEvent(new Event('pageshow'));
      doc.dispatchEvent(new Event('visibilitychange'));
      await vi.waitFor(async()=>expect(await app.status('ao')).toMatchObject({state:'active',pending:false,receivedAt:expect.any(Number)}));
      expect(calls.map(c=>c.route)).toEqual(['pair/start','pair/status','snapshots']);
      expect(JSON.parse(snapshots()[0].raw)).toMatchObject({slot:'ao',revision:1,snapshot:{boardToday:1,views:expect.any(Array)}});
      expect((await app.status('riku')).state).toBe('unlinked');
    } finally {stop?.();}
  });

  it('repairs an existing approval with no first receipt and does not send again on resume',async()=>{
    save('ao',board());
    await pair();
    await device('ao',row=>({...row!,receivedAt:undefined}));
    const restored=new FamilySync(origin);
    await restored.sync('ao');await restored.sync('ao');
    expect(snapshots()).toHaveLength(2);
    expect(JSON.parse(snapshots()[1].raw)).toMatchObject({slot:'ao',revision:2,snapshot:{boardToday:1}});
    expect((await restored.status('ao')).receivedAt).toBeTruthy();
  });

  it('ignores an approval arriving after cancellation and never fetches for a different pending origin',async()=>{
    save('ao',board());await sync.start('ao');
    await new FamilySync('https://other.test').confirm('ao');
    expect(calls.map(c=>c.route)).toEqual(['pair/start']);
    let release!:(result:Response)=>void;
    vi.mocked(fetch).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
    const old=sync.confirm('ao');
    await vi.waitFor(()=>expect(release).toBeDefined());
    await sync.unlink('ao');
    release(Response.json({state:'active',pairEpoch:1,revision:0,resetEpoch:0}));
    await old;
    expect(snapshots()).toHaveLength(0);
    expect((await sync.status('ao')).state).toBe('unlinked');
  });

  it('retains the exact body and mints a fresh nonce on ACK loss and foreground retry',async()=>{
    save('ao',board());
    snapshotReply=async r=>final(r+1);
    await pair();
    expect((await sync.status('ao')).pending).toBe(true);
    snapshotReply=async r=>final(r);
    const restored=new FamilySync(origin);
    await restored.sync('ao',true);
    expect(snapshots()).toHaveLength(2);
    const [a,b]=snapshots();
    expect(a.raw).toBe(b.raw);
    expect(a.headers.get('X-Sync-Nonce')).not.toBe(b.headers.get('X-Sync-Nonce'));
    expect((await restored.status('ao')).pending).toBe(false);
  });

  it('a delayed old ACK cannot clear a newer offline reset, even across relaunch',async()=>{
    save('ao',board());
    let release!:(response:Response)=>void;
    vi.stubGlobal('navigator',{onLine:true});
    snapshotReply=async()=>new Promise<Response>(resolve=>{release=resolve;});
    const old=pair();
    await vi.waitFor(()=>expect(snapshots()).toHaveLength(1));
    const session=pilotSlotSession();
    session.read('ao');
    session.reset('ao');
    vi.stubGlobal('navigator',{onLine:false});
    const next=sync.sync('ao');
    await vi.waitFor(async()=>expect((await device('ao'))?.revision).toBe(2));
    release(final(1));
    await old;await next;
    const pending=await device('ao');
    expect(pending?.resetEpoch).toBe(1);
    expect(pending?.outbox?.revision).toBe(2);
    expect(pending?.receivedAt).toBeUndefined();
    expect(JSON.parse(pending!.outbox!.body).snapshot.boardToday).toBeNull();
    vi.stubGlobal('navigator',{onLine:true});
    snapshotReply=async r=>final(r);
    await new FamilySync(origin).sync('ao');
    expect((await device('ao'))?.outbox).toBeUndefined();
    expect(JSON.parse(snapshots()[1].raw)).toMatchObject({pairEpoch:1,resetEpoch:1,revision:2});
  });

  it('rejects wrong-owner and missing local records without erasing the last ACK',async()=>{
    save('ao',board());
    await pair();
    const receipt=(await device('ao'))?.receivedAt;
    for (const raw of [null,'{',JSON.stringify(newPilotSave('riku')),JSON.stringify({...board(),journeyReadOnly:true})]) {
      if (raw===null) stored.clear(); else stored.set(pilotSaveKey('ao'),raw);
      await sync.sync('ao');
      expect(await sync.status('ao')).toMatchObject({issue:'local',receivedAt:receipt});
    }
    expect(snapshots()).toHaveLength(1);
    vi.stubGlobal('indexedDB',undefined);
    await sync.sync('ao');
    expect((await sync.status('ao')).state).toBe('unsupported');
    expect(snapshots()).toHaveLength(1);
  });

  it('never sends to a changed origin, and remote revocation or local unlink cannot clear sibling data',async()=>{
    save('ao',board());save('riku',newPilotSave('riku'));
    await pair();await pair('riku');
    const diskBefore=[...stored];
    const count=calls.length;
    await new FamilySync('https://other.test').sync('ao',true);
    await sync.unlink('ao','superseded-binding');
    expect((await sync.status('ao')).state).toBe('active');
    expect(calls).toHaveLength(count);
    revoked=true;
    await sync.sync('ao',true);
    expect((await sync.status('ao')).state).toBe('unlinked');
    expect((await sync.status('riku')).state).toBe('active');
    revoked=false;
    await sync.unlink('riku');
    expect((await sync.status('riku')).state).toBe('unlinked');
    expect([...stored]).toEqual(diskBefore);
    expect(calls.at(-1)?.route).toBe('pair/revoke');
  });
});
