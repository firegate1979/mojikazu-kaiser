import type { PilotId } from '../game/pilotProfiles';

export type Failure = 'offline'|'auth'|'conflict'|'schema'|'local'|'storage'|'service';
export type Link = {
  slot:PilotId; origin:string; deviceId:string; key:CryptoKey;
  state:'pending'|'active'|'revoking'; code?:string; expiresAt?:number;
  pairEpoch:number; resetEpoch:number; revision:number;
  /** Signature is minted at each dispatch, not stored: nonce and time expire.
   * The exact body and version stay stable across lost ACKs. */
  outbox?:{body:string;revision:number};
  emptySource?:boolean; digest?:string; receivedAt?:number; failure?:Failure; attempts?:number; retryAt?:number;
};
type Change=(current:Link|undefined)=>Link|undefined;

const database='mojikazu-family-v1';
const bucket='devices';
/** One bounded outbox per child, in the same transaction as the revision,
 * consent state and non-extractable CryptoKey (structured clone). The latest
 * complete projection supersedes queued snapshots, not individual events.
 * Only synchronous comparisons inside the read/write transaction: never
 * await Web Crypto or network IO while an IndexedDB transaction is open. */
export function device(slot:PilotId,change?:Change):Promise<Link|undefined> {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open(database,1);
    let blocked=false;
    const fail=()=>reject(Error('Family storage unavailable'));
    open.onupgradeneeded=()=>open.result.createObjectStore(bucket);
    open.onblocked=()=>{blocked=true;fail();};
    open.onerror=fail;
    open.onsuccess=()=>{
      const db=open.result;
      db.onversionchange=()=>db.close();
      if (blocked) { db.close();return; }
      try {
        const tx=db.transaction(bucket,change?'readwrite':'readonly');
        const store=tx.objectStore(bucket);
        let next:Link|undefined;
        tx.oncomplete=()=>{db.close();resolve(next);};
        tx.onabort=()=>{db.close();fail();};
        const get=store.get(slot);
        get.onsuccess=()=>{
          try {
            const before:Link|undefined=get.result;
            if (before && before.slot!==slot) throw Error('Different pilot');
            next=change ? change(before) : before;
            if (next===before) return;
            if (next) {
              if (next.slot!==slot) throw Error('Different pilot');
              store.put(next,slot);
            } else store.delete(slot);
          } catch { tx.abort(); }
        };
      } catch { db.close();fail(); }
    };
  });
}
