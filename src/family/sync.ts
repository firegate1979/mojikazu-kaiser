import { committedPilot, isPilotId, newPilotSave, pilotIds, pilotSaveKey, type PilotId } from '../game/pilotProfiles';
import { isSnapshot, type Snapshot } from '../familyProjection';
import { projectFamily } from './project';
import { device, type Link, type Failure } from './store';
import { configuredOrigin, fingerprint, send, SyncError } from './transport';

type Timer=ReturnType<typeof setTimeout>;
export type FamilyStatus={
  state:'disabled'|'unlinked'|'unsupported'|Link['state'];
  binding?:string; code?:string; expiresAt?:number; receivedAt?:number; pending?:boolean; issue?:Failure|'revoked';
};
const counter=(x:unknown):x is number=>typeof x==='number' && Number.isSafeInteger(x) && x>=0;
const same=(a:Link,b:Link|undefined):b is Link=>!!b && a.deviceId===b.deviceId && a.origin===b.origin &&
  a.slot===b.slot && a.state===b.state && a.pairEpoch===b.pairEpoch;
const current=(a:Link,b:Link|undefined):b is Link=>same(a,b) && a.revision===b.revision && a.resetEpoch===b.resetEpoch;
function envelope({deviceId,slot,pairEpoch,resetEpoch,revision}:Link,snapshot:Snapshot) {
  return JSON.stringify({deviceId,slot,pairEpoch,resetEpoch,revision,snapshot});
}
async function db(...args:Parameters<typeof device>) {
  try { return await device(...args); }
  catch { throw new SyncError('storage'); }
}

/** All network calls are opt-in and bound to a single, configured HTTPS
 * origin. IDB holds consent, key and a replaceable snapshot for each slot.
 * No service-worker delivery assumptions: iOS may suspend a closed PWA. */
export class FamilySync {
  readonly origin:string|undefined;
  private updates=new Set<(slot:PilotId)=>void>();
  private issues=new Map<PilotId,FamilyStatus['issue']>();
  private dirty=new Map<PilotId,Timer>();
  private retry=new Map<PilotId,Timer>();
  private polling=new Map<PilotId,Timer>();
  private checking=new Map<PilotId,{link:Link;work:Promise<void>}>();
  private sending=new Map<PilotId,Promise<void>>();
  private abort=new Map<PilotId,AbortController>();
  private listening=false;

  constructor(binding:unknown) { this.origin=configuredOrigin(binding); }
  get enabled() {
    return !!this.origin && !!globalThis.crypto?.subtle && typeof indexedDB!=='undefined' &&
      globalThis.isSecureContext!==false;
  }
  subscribe(fn:(slot:PilotId)=>void) {
    this.updates.add(fn);
    return ()=>{this.updates.delete(fn);};
  }
  private notify(slot:PilotId) { this.updates.forEach(fn=>fn(slot)); }

  async status(slot:PilotId):Promise<FamilyStatus> {
    if (!this.origin) return {state:'disabled'};
    try {
      if (!this.enabled) return {state:'unsupported'};
      const row=await db(slot);
      const issue=this.issues.get(slot);
      if (!row) return {state:'unlinked',issue};
      if (row.origin!==this.origin) return {state:'unsupported',issue:'auth'};
      return {state:row.state,binding:row.deviceId,code:row.code,expiresAt:row.expiresAt,receivedAt:row.receivedAt,
        pending:!!row.outbox,issue:issue??row.failure};
    } catch { return {state:'unsupported',issue:'storage'}; }
  }

  private async run(slot:PilotId,work:()=>Promise<void>) {
    if (!isPilotId(slot) || !this.origin) return;
    this.issues.delete(slot);
    try {
      if (!this.enabled) throw new SyncError('storage');
      await work();
    } catch (error) {
      this.issues.set(slot,error instanceof SyncError?error.failure:'service');
    } finally { this.notify(slot); }
  }

  /** A short-lived code is issued only in response to the parent's button.
   * No private key export, localStorage key, bearer credential or Save. */
  start(slot:PilotId) {
    return this.run(slot,async()=>{
      if (await db(slot)) return;
      const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
      const {kty,crv,x,y}=await crypto.subtle.exportKey('jwk',keys.publicKey);
      const origin=this.origin!;
      const {deviceId,code,expiresAt}=await send(origin,'pair/start',JSON.stringify({slot,publicKey:{kty,crv,x,y}}));
      if (typeof deviceId!=='string'||!/^[\w-]{24}$/.test(deviceId)||
          typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{8}$/.test(code)||
          !counter(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+10*60*1000)
        throw new SyncError('auth');
      const link=await db(slot,existing=>existing??{slot,origin,deviceId,code,expiresAt,key:keys.privateKey,
        state:'pending',pairEpoch:0,revision:0,resetEpoch:0});
      if (link?.state==='pending') this.watch(link);
    });
  }

  private async remote(link:Link) {
    const {slot,deviceId}=link;
    const result=await send(this.origin!,'pair/status',JSON.stringify({deviceId,slot}),link,
      async()=>same(link,await db(slot)));
    const {state,pairEpoch,resetEpoch,revision}=result;
    if (state==='revoked') throw new SyncError('revoked');
    if ((state!=='active'&&state!=='pending') || !counter(pairEpoch) || !counter(resetEpoch) ||
        !counter(revision) || (state==='active')!==(pairEpoch>0)) throw new SyncError('service');
    return {state,pairEpoch,resetEpoch,revision};
  }
  private async dropped(link:Link,error:unknown) {
    if (!(error instanceof SyncError) || error.failure!=='revoked') throw error;
    const retained=await db(link.slot,row=>same(link,row)?undefined:row);
    if (!retained) this.issues.set(link.slot,'revoked');
  }

  /** A pending code is already opt-in. Watch in the foreground even after
   * closing Settings or switching pilots. Stop at the local code deadline;
   * on return check once even past it (approval may have preceded expiry). */
  private watch(link:Link,delay=2000) {
    const {slot,expiresAt}=link;
    if (!this.listening || document.hidden || link.origin!==this.origin ||
        !expiresAt || expiresAt<=Date.now() || globalThis.navigator?.onLine===false) return;
    clearTimeout(this.polling.get(slot));
    this.polling.set(slot,setTimeout(()=>{
      this.polling.delete(slot);
      if (this.listening && !document.hidden) void this.confirm(slot);
    },Math.min(delay,expiresAt-Date.now()+100)));
  }

  confirm(slot:PilotId) {
    return this.run(slot,async()=>{
      const pending=await db(slot);
      if (pending?.state==='pending') await this.check(pending);
    });
  }

  private async check(link:Link) {
    const {slot}=link;
    const checking=this.checking.get(slot);
    if (checking && same(link,checking.link)) return checking.work;
    if (link.origin!==this.origin) throw new SyncError('auth');
    clearTimeout(this.polling.get(slot));this.polling.delete(slot);
    if (globalThis.navigator?.onLine===false) throw new SyncError('offline');
    const work=this.approval(link);
    this.checking.set(slot,{link,work});
    try { await work; }
    finally { if (this.checking.get(slot)?.work===work) this.checking.delete(slot); }
  }
  private async approval(link:Link) {
    const {slot}=link;
    let remote;
    try { remote=await this.remote(link); }
    catch (error) {
      if (!same(link,await db(slot))) return;
      if (!(error instanceof SyncError) || ['offline','service'].includes(error.failure)) this.watch(link,5000);
      return this.dropped(link,error);
    }
    if (!same(link,await db(slot))) return;
    if (remote.state!=='active') { this.watch(link);return; }
    if (remote.revision!==0 || remote.resetEpoch!==0) throw new SyncError('conflict');
    const approved=await db(slot,row=>!same(link,row)?row:{
      ...row,state:'active',pairEpoch:remote.pairEpoch,code:undefined,expiresAt:undefined,
    });
    if (approved?.state==='active' && approved.deviceId===link.deviceId &&
        approved.pairEpoch===remote.pairEpoch && !approved.revision) {
      this.notify(slot);
      // No further gameplay or save is needed. If the PWA closes between
      // this durable approval and staging, the next resume repairs it.
      await this.stage(approved,false);
    }
  }

  /** Stop local delivery first. A failed server unlink remains visibly
   * pending; retrying it does not silently resume child-data uploads. */
  unlink(slot:PilotId,displayed?:string) {
    return this.run(slot,async()=>{
      // Another tab may have replaced the link since the review opened.
      const link=await db(slot,row=>{
        if (!row || row.origin!==this.origin || (displayed && row.deviceId!==displayed)) return row;
        return {...row,state:'revoking',outbox:undefined,code:undefined,expiresAt:undefined,
          digest:undefined,failure:undefined};
      });
      if (!link || link.state!=='revoking' || link.origin!==this.origin ||
          (displayed && link.deviceId!==displayed)) return;
      this.cancelTimers(slot);
      this.abort.get(slot)?.abort();
      this.notify(slot);
      try {
        // Approval could have raced with cancellation while the card was closed.
        const {pairEpoch}=await this.remote(link);
        const result=await send(this.origin!,'pair/revoke',
          JSON.stringify({slot,deviceId:link.deviceId,pairEpoch}),link,async()=>same(link,await db(slot)));
        if (result.ok!==true) throw new SyncError('service');
      } catch(error) {
        if (!(error instanceof SyncError) || error.failure!=='revoked') throw error;
      }
      await db(slot,row=>same(link,row)?undefined:row);
    });
  }

  /** Repair the small localStorage-to-IDB crash window by re-projecting only
   * the latest confirmed local slot. In-memory games, peeks, failed saves,
   * future schema and broken/missing records never replace prior progress. */
  sync(slot:PilotId,manual=false) {
    return this.syncSlot(slot,manual?'manual':'resume');
  }
  private syncSlot(slot:PilotId,reason:'resume'|'manual'|'commit') {
    const manual=reason==='manual';
    return this.run(slot,async()=>{
      const link=await db(slot);
      if (link?.state==='pending' && (manual || (reason==='resume' && this.listening && !document.hidden)))
        return this.check(link);
      if (!link || link.state!=='active') return;
      if (link.origin!==this.origin) throw new SyncError('auth');
      if (manual) {
        try {
          const status=await this.remote(link);
          const now=await db(slot);
          if (!same(link,now)) return;
          if (status.state!=='active' || status.pairEpoch!==link.pairEpoch ||
              status.revision>now.revision || status.resetEpoch>now.resetEpoch)
            throw new SyncError('conflict');
        } catch(error) { return this.dropped(link,error); }
      }
      await this.stage(link,manual);
    });
  }

  private async stage(link:Link,force:boolean) {
    const {slot}=link;
    if (link.state!=='active' || link.origin!==this.origin) return;
    let raw:string|null, snapshot:Snapshot, resetEpoch:number;
    try {
      raw=localStorage.getItem(pilotSaveKey(slot));
      // A brand-new pilot may pair before the first game. Never let an
      // absent/deleted slot masquerade as an intentional later reset.
      if (raw===null && link.revision>0 && !link.emptySource) throw Error();
      const save=raw===null ? newPilotSave(slot) : committedPilot(slot,raw);
      resetEpoch=save.familyResetV102??0;
      if (!counter(resetEpoch) || resetEpoch<link.resetEpoch) throw Error();
      snapshot=projectFamily(save,slot);
    } catch { throw new SyncError('local'); }
    const digest=await fingerprint(JSON.stringify(snapshot));
    const row=await db(slot,prior=>{
      if (!same(link,prior) || prior.resetEpoch>resetEpoch ||
          localStorage.getItem(pilotSaveKey(slot))!==raw) return prior;
      if (prior.digest===digest && resetEpoch===prior.resetEpoch && (prior.outbox || (!force && prior.receivedAt))) {
        return prior.emptySource && raw!==null ? {...prior,emptySource:false} : prior;
      }
      const revision=prior.revision+1;
      if (!counter(revision)) throw Error('Revision overflow');
      const next={...prior,revision,resetEpoch,digest,emptySource:raw===null};
      return {...next,outbox:{body:envelope(next,snapshot),revision}};
    });
    if (!same(link,row) || !row.outbox) return;
    this.notify(slot);
    // Serialise only network delivery; new commits still reach IDB while
    // the previous fetch is stalled. Other tabs use the same IDB CAS.
    const work=(this.sending.get(slot)??Promise.resolve()).catch(()=>{}).then(()=>this.dispatch(row,force));
    this.sending.set(slot,work);
    try { await work; }
    finally { if (this.sending.get(slot)===work) this.sending.delete(slot); }
  }

  private async dispatch(link:Link,force:boolean) {
    const {slot,outbox}=link;
    const unacked=(row?:Link)=>current(link,row) && !!row.outbox && row.outbox.body===outbox?.body;
    const row=await db(slot);
    if (!row || !outbox || !unacked(row)) return;
    if (!force && row.failure && !['offline','service'].includes(row.failure)) return;
    if (!force && row.retryAt && row.retryAt>Date.now() && !(row.failure==='offline' && globalThis.navigator?.onLine===true)) { this.schedule(slot,row.retryAt);return; }
    const controller=new AbortController();
    this.abort.set(slot,controller);
    try {
      // Revalidate the persisted outbox before handing bytes to Web Crypto.
      const {snapshot}=JSON.parse(outbox.body);
      if (!isSnapshot(snapshot) || outbox.revision!==link.revision || envelope(link,snapshot)!==outbox.body)
        throw new SyncError('schema');
      if (globalThis.navigator?.onLine===false) throw new SyncError('offline');
      const reply=await send(this.origin!,'snapshots',outbox.body,link,async()=>{
        if (!unacked(await db(slot))) return false;
        const raw=localStorage.getItem(pilotSaveKey(slot));
        if (raw===null) return !!link.emptySource;
        const save=committedPilot(slot,raw);
        return (save.familyResetV102??0)===link.resetEpoch;
      },controller.signal);
      const receivedAt=reply.receivedAt;
      if (reply.accepted!==true || reply.revision!==link.revision || !counter(receivedAt) || !receivedAt)
        throw new SyncError('service');
      await db(slot,latest=>unacked(latest) && latest ? {...latest,receivedAt,outbox:undefined,
        failure:undefined,attempts:0,retryAt:undefined} : latest);
    } catch(error) {
      if (controller.signal.aborted) return;
      const failure=error instanceof SyncError?error.failure:'service';
      if (failure==='revoked') return this.dropped(link,error);
      const attempts=Math.min((row.attempts??0)+1,8);
      const transient=failure==='offline'||failure==='service';
      const retryAt=transient?Date.now()+Math.min(300000,2000*2**attempts)+Math.floor(1000*Math.random()):undefined;
      const latest=await db(slot,stored=>unacked(stored) && stored ? {...stored,failure,attempts,retryAt} : stored);
      if (latest?.retryAt) this.schedule(slot,latest.retryAt);
    } finally { this.abort.delete(slot); }
  }

  private schedule(slot:PilotId,time:number) {
    if (!this.listening) return;
    clearTimeout(this.retry.get(slot));
    this.retry.set(slot,setTimeout(()=>{
      this.retry.delete(slot);
      if (!document.hidden) void this.sync(slot);
    },Math.max(0,time-Date.now())));
  }
  private cancelTimers(slot:PilotId) {
    clearTimeout(this.dirty.get(slot));this.dirty.delete(slot);
    clearTimeout(this.retry.get(slot));this.retry.delete(slot);
    clearTimeout(this.polling.get(slot));this.polling.delete(slot);
  }
  committed=(slot:PilotId)=>{
    if (!this.origin || this.dirty.has(slot)) return;
    this.dirty.set(slot,setTimeout(()=>{
      this.dirty.delete(slot);
      void this.syncSlot(slot,'commit');
    },300));
  };

  listen() {
    if (!this.origin || typeof window==='undefined') return;
    this.listening=true;
    const refresh=()=>{
      if (!document.hidden) {
        for (const slot of pilotIds) void this.sync(slot);
      } else {
        for (const slot of this.dirty.keys()) {
          this.cancelTimers(slot);
          void this.syncSlot(slot,'commit');
        }
      }
    };
    const changed=(e:StorageEvent)=>{
      for (const slot of pilotIds) if (e.key===pilotSaveKey(slot)) this.committed(slot);
    };
    refresh();
    window.addEventListener('online',refresh);
    window.addEventListener('pageshow',refresh);
    window.addEventListener('storage',changed);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      this.listening=false;
      for (const slot of pilotIds) this.cancelTimers(slot);
      window.removeEventListener('online',refresh);
      window.removeEventListener('pageshow',refresh);
      window.removeEventListener('storage',changed);
      document.removeEventListener('visibilitychange',refresh);
    };
  }
}

export const familySync=new FamilySync(import.meta.env?.VITE_FAMILY_SYNC_ORIGIN);
