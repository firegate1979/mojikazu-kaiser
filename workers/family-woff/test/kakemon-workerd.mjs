// Optional integration check against a LOCAL Miniflare/workerd D1. No remote
// account, network provider, real keys, identifiers or persistent storage.
import {createRequire} from 'node:module';
// After npm run build:family-worker, make local miniflare resolvable, then: node workers/family-woff/test/kakemon-workerd.mjs [path-to-kakemon-checkout]
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const {Miniflare,convertV4MiniflareOptions}=createRequire(import.meta.url)('miniflare');
const load=name=>readFile(new URL(name,import.meta.url),'utf8');
const origin='https://kake.invalid',base='https://parent.invalid',twins='https://twins.invalid';
const blob=n=>randomBytes(n).toString('base64url'), dayMs=86400000;
const digest=s=>createHash('sha256').update(s).digest('base64url');
const bindings={KAKE_PWA_ORIGIN:origin,PWA_ORIGIN:twins,WOFF_ID:'app',WOFF_CLIENT_ID:'client',
  WOFF_TENANT_ID:'tenant',WOFF_SECRET:blob(32),ALLOWED_PARENT_USER_IDS:'one,two',DIGEST_ENABLED:'false'};
const opts={modules:true,script:await load('../dist/index.js'),compatibilityDate:'2026-06-01',bindings,
  d1Databases:['DB'],d1Persist:false,host:'127.0.0.1',port:0,
  outboundService:()=>new Response(null,{status:403})};
const mf=new Miniflare(convertV4MiniflareOptions?convertV4MiniflareOptions(opts):opts);
try{
  const db=await mf.getD1Database('DB');
  // The two schema files have comments but no embedded semicolon literals/triggers.
  const sql=async file=>{const text=(await load(file)).replace(/^\s*--.*$/gm,'');for(const stmt of text.split(';').map(x=>x.trim()).filter(Boolean))await db.prepare(stmt).run();};
  await sql('../schema.sql');
  const twinsBefore=JSON.stringify((await db.prepare('SELECT * FROM family_slots ORDER BY slot').all()).results);
  await sql('../migrations/0002_kakemon.sql');
  await sql('../migrations/0002_kakemon.sql');
  const grant=blob(32), binding=digest(JSON.stringify([base,'app','client','tenant',['one','two'],bindings.WOFF_SECRET]));
  await db.prepare('INSERT INTO auth_state(key,value,expires_at) VALUES (?,?,?)')
    .bind('session:'+digest(grant),digest('session:'+binding+':'+grant),Math.floor(Date.now()/1000)+300).run();
  const req=(path,init)=>mf.dispatchFetch(base+path,init);
  const parent=(action,data)=>req('/parent-api/v1/kake/'+action,{method:data?'POST':'GET',
    headers:{Origin:base,Authorization:'Bearer '+grant,'Content-Type':'application/json'},body:data?JSON.stringify({slot:'kake',...data}):undefined});
  const result=async r=>{const response=await r; assert.equal(response.status,200);return await response.json();};
  const status=async(r,code)=>assert.equal((await r).status,code);
  await status(req('/parent-api/v1/kake/dashboard',{}),401);
  // Optionally exercise the real sibling checkout (no deployment/network). Pass its directory as argv[2].
  const clientCheckout=process.argv[2];
  if (clientCheckout) {
  // Run the actual other repository's bundled FamilySync, projector,
  // transport, safe boundary and durable game-store mutation against workerd.
  globalThis.window=new EventTarget(); globalThis.document=new EventTarget();globalThis.document.hidden=false;
  const memory=new Map();
  globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  const {IDBFactory}=createRequire(import.meta.url)('fake-indexeddb');globalThis.indexedDB=new IDBFactory();
  Object.defineProperty(navigator,'locks',{value:{request:async(k,opts,fn)=>fn({})}});Object.defineProperty(navigator,'onLine',{value:true});
  const entry=path=>JSON.stringify(resolve(clientCheckout,path));
  const {build}=createRequire(import.meta.url)('esbuild');
  const bundle=await build({stdin:{resolveDir:resolve(clientCheckout),contents:'export {FamilySync} from '+entry('src/family/sync.ts')+'; export {useGame} from '+entry('src/store/gameStore.ts')+';',loader:'ts'},
    platform:'node',target:'node24',bundle:true,format:'esm',write:false,define:{'import.meta.env':'{}'}});
  const {FamilySync,useGame}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  useGame.getState().choosePartner('fire');
  useGame.getState().finishIntro();
  const current=useGame.getState().save.currentDan, other=current===1?2:1;
  const save=useGame.getState().save;
  useGame.setState({screen:'home',save:{...save,stages:{...save.stages,[other]:{...save.stages[other],unlocked:true}}}});
  const calls=[];
  // In a browser, CORS generates Origin itself. Emulate only that header, not transport/signing.
  globalThis.fetch=(url,options)=>{const hdr=new Headers(options.headers);hdr.set('origin',origin);
    calls.push([String(url).split('/').slice(-2).join('/'),options.credentials]);
    return mf.dispatchFetch(url,{...options,headers:hdr});};
  const client=new FamilySync(base);
  const stop=client.listen();
  try{
    await client.start('kake');
    const initial=await client.status('kake');assert.equal(initial.state,'pending');
    await result(parent('pair/approve',{code:initial.code,pairEpoch:0}));
    await client.confirm('kake');
    const first=await client.status('kake');assert.equal(first.state,'active');assert.ok(first.receivedAt);
    const view=await result(parent('dashboard'));assert.equal(view.revision,1);assert.equal(view.snapshot.heatmap.length,171);
    const scope={pairEpoch:1,resetEpoch:0};
    await result(parent('resume/set',{...scope,revision:1,commandEpoch:view.commandEpoch,dan:other}));
    await client.sync('kake');
    const after=await result(parent('dashboard'));
    assert.equal(after.command.state,'acked');
    assert.equal(useGame.getState().save.currentDan,other);
    assert.equal(JSON.parse(localStorage.getItem('kakemon-phase0-save')).state.save.islandCommandReceipts.length,1);
    useGame.getState().go('home');await client.sync('kake');
    assert.equal(JSON.parse(localStorage.getItem('kakemon-phase0-save')).state.save.islandCommandReceipts.length,1);
    assert.ok(calls.every(c=>c[1]==='omit'));
    console.log('PASS real integrated client→workerd/D1, first upload WITHOUT subsequent play, 171 cells, unlocked destination applied once and durably ACKed.');
  }finally{stop();}
  } else {
  const api='/sync/v1/kake/';
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const post=(path,body,extra={})=>req(path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...extra},body});
  const device=await result(post(api+'pair/start',JSON.stringify({slot:'kake',publicKey:await crypto.subtle.exportKey('jwk',pair.publicKey)})));
  await result(parent('pair/approve',{code:device.code,pairEpoch:0}));
  const signed=async(action,payload)=>{
    const path=api+action,raw=JSON.stringify({slot:'kake',deviceId:device.deviceId,...payload});
    const ts=String(Math.floor(Date.now()/1000)),nonce=blob(18);
    const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,new TextEncoder().encode(['POST',path,ts,nonce,raw].join('\n')));
    return post(path,raw,{'x-sync-timestamp':ts,'x-sync-nonce':nonce,'x-sync-signature':Buffer.from(sig).toString('base64url')});
  };
  const scope={pairEpoch:1,resetEpoch:0};
  assert.equal((await result(signed('pair/status',{}))).state,'active');
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10), midnight=Date.parse(today+'T00:00:00Z');
  const snapshot={version:1,asOf:today,currentDan:5,
    islands:Array.from({length:19},(_,i)=>({dan:i+1,unlocked:i<5,cleared:false})),
    heatmap:Array.from({length:171},(_,i)=>({dan:1+Math.floor(i/9),factor:i%9+1,level:0,firstTry:0,observed:0})),
    ops:['add','sub','mul','div'].map(op=>({op,level:0,strengths:[],gaps:[]})),
    days:Array.from({length:14},(_,i)=>({day:new Date(midnight+(i-13)*dayMs).toISOString().slice(0,10),independent:null,supported:null,observed:null}))};
  await result(signed('snapshots',{...scope,revision:1,snapshot}));
  const view=await result(parent('dashboard'));
  assert.equal(view.paired,true);assert.equal(view.snapshot.heatmap.length,171);
  await result(parent('resume/set',{...scope,revision:1,commandEpoch:view.commandEpoch,dan:5}));
  const {command}=await result(signed('resume/claim',scope));
  assert.equal(command.dan,5);
  await result(signed('resume/ack',{...scope,id:command.id,lease:command.lease}));
  assert.equal((await result(signed('resume/claim',scope))).command,null);
  }
  await result(parent('pair/revoke',{pairEpoch:1}));
  assert.deepEqual((await result(parent('dashboard'))).snapshot,null);
  assert.equal(JSON.stringify((await db.prepare('SELECT * FROM family_slots ORDER BY slot').all()).results),twinsBefore);
  console.log('PASS: local workerd/D1 migration ×2, scoped auth, signed first snapshot, 171 cells, single resume/ACK, revoke, unchanged twin rows.');
}finally{await mf.dispose();}
