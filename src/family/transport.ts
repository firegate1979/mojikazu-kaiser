import type { Failure, Link } from './store';

export function configuredOrigin(input:unknown) {
  if (typeof input!=='string' || !input) return;
  try {
    const url=new URL(input);
    if (url.protocol==='https:' && (input===url.origin || input===url.origin+'/')) return url.origin;
  } catch { /* no fallback target */ }
}
export class SyncError extends Error {
  constructor(readonly failure:Failure|'revoked') { super(failure); }
}
const utf8=new TextEncoder();
function base64url(bytes:Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export async function fingerprint(text:string) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(text))));
}

export async function signedHeaders(path:string,body:string,key:CryptoKey) {
  const timestamp=String(Math.floor(Date.now()/1000));
  const nonce=base64url(crypto.getRandomValues(new Uint8Array(18)));
  const canonical=['POST',path,timestamp,nonce,body].join('\n');
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,utf8.encode(canonical));
  if (signature.byteLength!==64) throw new SyncError('auth');
  return {'X-Sync-Timestamp':timestamp,'X-Sync-Nonce':nonce,'X-Sync-Signature':base64url(new Uint8Array(signature))};
}

type Route='pair/start'|'pair/status'|'pair/revoke'|'snapshots';
type Reply=Record<string,unknown>;
export async function send(origin:string,route:Route,body:string,link?:Link,
  fresh?:()=>Promise<boolean>,signal?:AbortSignal):Promise<Reply> {
  if (configuredOrigin(origin)!==origin || (link && link.origin!==origin) ||
      (!link && route!=='pair/start')) throw new SyncError('auth');
  const path='/sync/v1/'+route;
  const headers=link ? await signedHeaders(path,body,link.key) : {};
  const controller=new AbortController();
  const abort=()=>controller.abort();
  if ((fresh && !await fresh()) || signal?.aborted) throw new SyncError('local');
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,12000);
  try {
    const response=await fetch(origin+path,{
      method:'POST',body,headers:{'Content-Type':'application/json',...headers},signal:controller.signal,
      cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    });
    if (!response.ok) {
      const status=response.status;
      throw new SyncError(status===403&&link?'revoked':status===401?'auth':status===409?'conflict':
        [400,413,422].includes(status)?'schema':'service');
    }
    const result:unknown=await response.json();
    if (!result || typeof result!=='object' || Array.isArray(result)) throw new SyncError('service');
    return result as Reply;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
  }
}
