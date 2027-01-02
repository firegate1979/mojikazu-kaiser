import { partCatalog } from '../../../src/game/parts';
// @vitest-environment node
// v2 cloud save, device login, migration safety and the "played days only"
// 21:00 report. Real SQLite, real ECDSA/RSA signatures; LINE WORKS is mocked.
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { settleFoundation } from '../../../src/game/foundationSlots';
import { parentAnalyticsDayNumber } from '../../../src/game/parentAnalyticsV1';
import { fileURLToPath } from 'node:url';
import { kaiserCard as projectKaiserCard } from '../../../src/cloud/kaiserCloud';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { kaiserAdapter } from '../../../src/cloud/kaiserCloud';
import { newPilotSave,pilotSaveKey,readPilotSave } from '../../../src/game/pilotProfiles';
import { newTier2Exercise,tier2QuestionFor } from '../../../src/game/tier2Practice';
import { newSpatialExercise,spatialQuestionFor } from '../../../src/game/spatialPractice';
import { commitStudy } from '../../../src/game/studyV90';
import { prepareBoardStudy,startJourney,upgradeSugorokuDeck } from '../../../src/game/save';
import { boardReducer } from '../../../src/game/sugoroku';
import { newFoundation } from '../../../src/learning/foundation';
import {planKotoba,type KotobaV1} from '../../../src/learning/kotoba';
import {kanaStart} from '../../../src/learning/kanaFoundation';
import { recordParentAnalyticsObservation } from '../../../src/game/parentAnalyticsV1';
import { runDailyReport, sendReportNow } from '../src/v2/digest2';
import { ioCatalog } from '../src/v2/io-catalog';
import { ALT_TEXT, buildReport, flexMessage, FLEX_LIMIT, readCard, type Pending } from '../src/v2/report';
import { homeBridge } from '../src/v2/home-bridge';
import type { Env } from '../src/types';
import { createTestDb, migration } from './sqlite';
import { cogReportPath, probeAnchor } from '../../../src/cog/protocol';
import {probeDefinition} from '../src/v2/cog-report';

const base = 'https://family.invalid';
const pwa = 'https://pwa.invalid'; // the three PWAs share one GitHub Pages origin
const iss = 'https://auth.worksmobile.com';
const enc = new TextEncoder();
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const digest = (s: string) => createHash('sha256').update(s).digest('base64url');
let db: ReturnType<typeof createTestDb>;
let env: Env;
let time: number;
let syncWorker: typeof worker;
const today = '2028-03-10';
const noonJst = Date.parse(today + 'T12:00:00+09:00');

beforeEach(() => {
  db = createTestDb({v2: true});
  time = noonJst;
  syncWorker = worker;
  vi.spyOn(Date, 'now').mockImplementation(() => time);
  vi.stubGlobal('fetch', vi.fn(async () => { throw Error('no network in tests'); }));
  env = {
    DB: db, PWA_ORIGIN: pwa, KAKE_PWA_ORIGIN: pwa, IO_PWA_ORIGIN: pwa,
    WOFF_ID: 'test-woff', WOFF_CLIENT_ID: 'test-app', WOFF_TENANT_ID: 'test-tenant', WOFF_SECRET: 'w'.repeat(40),
    ALLOWED_PARENT_USER_IDS: 'first,second', ALLOWED_CHANNEL_ID: 'room', ALLOWED_DOMAIN_ID: '31', BOT_ID: '42',
    BOT_CLIENT_ID: 'bot', BOT_CLIENT_SECRET: 'bot-secret', BOT_SERVICE_ACCOUNT: 'bot@example.invalid', BOT_PRIVATE_KEY: '',
    DIGEST_ENABLED: 'false',
  };
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); db.close(); });

type Key = {priv: CryptoKey; pub: JsonWebKey};
async function newKey(): Promise<Key> {
  const k = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify']);
  const {kty, crv, x, y} = await crypto.subtle.exportKey('jwk', k.publicKey);
  return {priv: k.privateKey, pub: {kty, crv, x, y}};
}
async function signedPost(path: string, body: object, key: Key, origin = pwa) {
  const raw = JSON.stringify(body);
  const stamp = String(Math.floor(Date.now() / 1000)), nonce = b64(randomBytes(18));
  const sig = new Uint8Array(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key.priv,
    enc.encode(['POST', path, stamp, nonce, raw].join('\n'))));
  return syncWorker.fetch(new Request(base + path, {method: 'POST', body: raw, headers: {
    'Content-Type': 'application/json', Origin: origin, 'User-Agent': 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)',
    'X-Sync-Timestamp': stamp, 'X-Sync-Nonce': nonce, 'X-Sync-Signature': b64(sig),
  }}), env);
}
function grant() {
  const token = b64(randomBytes(32));
  const binding = digest(JSON.stringify([base, env.WOFF_ID, env.WOFF_CLIENT_ID, env.WOFF_TENANT_ID, ['first', 'second'], env.WOFF_SECRET]));
  db.raw.prepare('INSERT INTO auth_state(key,value,expires_at) VALUES (?,?,?)')
    .run('session:' + digest(token), digest('session:' + binding + ':' + token), Math.floor(time / 1000) + 300);
  return token;
}
const parent = (path: string, token: string|null, body?: object) => worker.fetch(new Request(base + '/parent-api/v2/' + path, {
  method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
  headers: {Origin: base, 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})},
}), env);

type Dev = {key: Key; app: string; deviceId: string};
async function login(app: 'kaiser'|'kake'|'io', token = grant()): Promise<Dev> {
  const key = await newKey();
  const start = await signedPost('/sync/v2/login/start', {app, publicKey: key.pub}, key);
  expect(start.status).toBe(200);
  const s = await start.json() as {requestId: string; code: string; loginUrl: string};
  expect(s.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  expect(s.loginUrl).toBe(base + '/device-login/start?r=' + s.requestId);
  const pending = await (await signedPost('/sync/v2/login/status', {app, requestId: s.requestId}, key)).json();
  expect(pending).toEqual({state: 'pending'});
  const ok = await parent('login/approve', token, {requestId: s.requestId});
  expect(ok.status).toBe(200);
  const st = await (await signedPost('/sync/v2/login/status', {app, requestId: s.requestId}, key)).json() as {state: string; deviceId: string};
  expect(st.state).toBe('approved');
  return {key, app, deviceId: st.deviceId};
}
const pull = (d: Dev, slot: string, have = {resetEpoch: 0, revision: 0}, schemaV?:number) =>
  signedPost('/sync/v2/save/pull', {app: d.app, deviceId: d.deviceId, slot, have, schemaV}, d.key);
let seq = 0;
function push(d: Dev, slot: string, baseRev: number, doc: object, manifest: Record<string, number>, extra: Partial<{resetEpoch: number; baseEpoch: number; cards: unknown[]; view: unknown; schemaV:number}> = {}) {
  return signedPost('/sync/v2/save/push', {app: d.app, deviceId: d.deviceId, slot,
    base: {resetEpoch: extra.baseEpoch ?? 0, revision: baseRev}, opSeq: ++seq, resetEpoch: extra.resetEpoch ?? 0, schemaV: extra.schemaV ?? 1,
    doc, manifest, cards: extra.cards ?? [], view: extra.view ?? null}, d.key);
}
it('round-trips an optional titan ledger via two clients using the original manifest', async () => {
  const first = await login('kaiser');
  const second = await login('kaiser');
  const old = newPilotSave('ao');
  const titanV1 = {v:1 as const,met:{1:2},lost:{1:1},won:{},from:{1:0}};
  const app = kaiserAdapter({safe:()=>true,apply:()=>true},{getItem:()=>JSON.stringify(old)},pwa);
  const {doc} = app.read('ao');
  const manifest = app.manifest(doc!);
  expect(Object.keys(manifest).sort()).toEqual(['distance','plays','totalTests']);
  expect((await push(first,'ao',0,{...doc,titanV1},manifest)).status).toBe(200);
  const remote = await (await pull(second,'ao')).json();
  expect(remote.doc.titanV1).toEqual(titanV1);
  // The v13.3 reader spreads unknown top-level fields through its save.
  expect((await push(second,'ao',remote.revision,{...remote.doc,plays:1},{...manifest,plays:1})).status).toBe(200);
  const roundTrip = await (await pull(first,'ao')).json();
  expect(roundTrip.doc.titanV1).toEqual(titanV1);
  expect(roundTrip.doc.plays).toBe(1);
});

it('accepts numeral 0 and 10 progress and the v1 day card through actual push and pull', async () => {
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(noonJst);
  try {
    const dev = await login('kaiser');
    const local = ([10,0] as const).reduce((save,digit)=>settleFoundation(save,'ao',{
      id:'numeral:'+digit,source:'practice',plan:{kind:'numeral',digit,level:0,choices:[]},
    },'test','numeral-explored'),newPilotSave('ao'));
    const app = kaiserAdapter({safe:()=>true,apply:()=>true},
      {getItem:key=>key===pilotSaveKey('ao')?JSON.stringify(local):null},pwa);
    const {doc} = app.read('ao');
    expect(doc).not.toBeNull();
    const cards = app.cards('ao',doc!);
    expect(cards).toEqual([expect.objectContaining({foundation:{
      events:2,numerals:[10],fills:[],independent:[],letters:[],
    }})]);
    expect((await push(dev,'ao',0,doc!,app.manifest(doc!),{cards,view:app.view('ao',doc!)})).status).toBe(200);
    const cloud = await (await pull(dev,'ao')).json();
    expect(cloud.doc.foundationV1.numerals.digits).toEqual({0:{level:1},10:{level:1}});
  } finally {
    vi.useRealTimers();
  }
});

const kakeCard = (day: string, events: number, ind = events) => ({v: 1, day, events, ind, ops: {mul: [events, ind]}, dan: 7, clears: [],
  strong: [['mul', 7, 8], ['mul', 6, 7]], weak: events > ind ? [['mul', 8, 7, events - ind]] : []});

it('旧5キー、新6キー、再び旧5キーのカードを受理し、新しい話題を維持する',async()=>{
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(noonJst);
  try {
    const token=grant(),dev=await login('kaiser',token);
    const old=settleFoundation(newPilotSave('ao'),'ao',{
      id:'numeral',source:'menu',plan:{kind:'numeral',digit:2,level:0,choices:[]},
    },'old','numeral-explored');
    const local=settleFoundation(old,'ao',{id:'kotoba',source:'menu',plan:planKotoba(undefined,'reading',1)},'new','kotoba-independent');
    const app=kaiserAdapter({safe:()=>true,apply:()=>true},{getItem:()=>JSON.stringify(local)},pwa);
    const oldCards=app.cards('ao',old);
    const cards=app.cards('ao',local);
    expect(oldCards[0]).not.toHaveProperty('foundation.topics');
    expect(cards[0]).toHaveProperty('foundation.topics',[8]);
    expect((await push(dev,'ao',0,old,app.manifest(old),{cards:oldCards})).status).toBe(200);
    expect((await push(dev,'ao',1,local,app.manifest(local),{cards})).status).toBe(200);
    expect((await push(dev,'ao',2,old,app.manifest(local),{cards:oldCards})).status).toBe(200);
    const cloud=await (await pull(dev,'ao')).json();
    expect(cloud.doc.kotobaV1).toEqual(local.kotobaV1);
    expect(cloud.doc.foundationV1.days[today].topics).toEqual([8]);
    expect(await (await parent('overview',token)).json()).toMatchObject({foundation:{ao:{kotobaToday:[expect.stringContaining('きょうの ことば'),
      expect.stringContaining('おうちで1分')]}}});
    const report=buildReport(today,[{slot:'ao',day:today,events:2,notified:0,
      card:cards[0] as Pending['card'],notifiedCard:null}],()=>true);
    const flex=flexMessage(report,'demo');
    expect(flex).toContain('「いぬ」のことばよみ');
    expect(flex).toContain('おうちで1分');
    expect(enc.encode(flex).byteLength).toBeLessThan(FLEX_LIMIT);
    expect((await push(dev,'ao',3,local,app.manifest(local),{cards:[
      {...cards[0],foundation:{...local.foundationV1!.days![today],topics:[200]}},
    ]})).status).toBe(400);
  } finally {
    vi.useRealTimers();
  }
});
const kaiserCard = (day: string, events: number) => ({v: 1, day, events, plays: 2, i: events - 3, t: 1, s: 1, u: 1, p: 0,
  strong: ['count'], weak: ['mora'], marks: ['independent']});
const ioCard = (day: string, events: number) => ({v: 1, day, events, sessions: 2, word: 4, feed: 3, peek: 1, words: 9,
  cats: {animal: 5, food: 3}, feedMax: 2, feedSmooth: 2, prizes: 1, found: 2, repeats: 2});

it('accepts the v10.6 document, view and daily cards and preserves foundations on a v10.5 write', async () => {
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(noonJst);
  try {
    const dev=await login('kaiser');
    for (const id of ['ao','riku'] as const) {
      const local=recordParentAnalyticsObservation({...newPilotSave(id),foundationV1:newFoundation(id)},id,{
        kind:'count',outcome:'independent',day:today,source:'mission',level:1,lane:'auto',mode:'count',fact:'three',session:'s',
      });
      const raw=JSON.stringify(local);
      let restored:typeof local|undefined;
      const app=kaiserAdapter({safe:()=>true,apply:(_,s)=>{restored=s;return true;}},
        {getItem:k=>k===pilotSaveKey(id)?raw:null},pwa);
      const {doc,token}=app.read(id);
      expect(doc).not.toBeNull();
      expect(doc).toHaveProperty('foundationV1');
      const cards=app.cards(id,doc!);
      expect(cards).toHaveLength(1);
      const receipt=await push(dev,id,0,doc!,app.manifest(doc!),{cards,view:app.view(id,doc!)});
      expect(receipt.status).toBe(200);
      const cloud=await (await pull(dev,id)).json() as {doc:NonNullable<typeof doc>};
      expect(cloud.doc).toHaveProperty('foundationV1');
      expect(app.write(id,cloud.doc,token)).toBe(true);
      expect(restored?.foundationV1).toEqual(local.foundationV1);
      const {foundationV1,...legacy}=cloud.doc;
      expect((await push(dev,id,1,legacy,app.manifest(legacy),{cards,view:app.view(id,legacy)})).status).toBe(200);
      expect((await (await pull(dev,id)).json() as {doc:object}).doc).toHaveProperty('foundationV1',foundationV1);
    }
  } finally {
    vi.useRealTimers();
  }
});

it('accepts a calibrated save with a rotating Board in progress, unchanged and without E_SCHEMA', async () => {
  const dev=await login('kaiser');
  for (const id of ['ao','riku'] as const) {
    const track={recommended:4,autoInitialized:true,guide:2,independent:12,recoveredTransfer:0,supported:8,unresolved:0,practiceOnly:0,byMode:{},window:[]};
    const old={...newPilotSave(id),learningEngineV1:{v:1,owner:id,recent:[],skills:{memory:track}}};
    const row={getItem:(k:string)=>k===pilotSaveKey(id)?JSON.stringify(old):null};
    const started=startJourney(readPilotSave(id,row),id,()=>.37);
    // One fresh ride, and one policy 6 ride moved to the shuffled deck half-way.
    const local=prepareBoardStudy(id==='ao'?started:upgradeSugorokuDeck({...started,sugoroku:{...started.sugoroku!,spatialVersion:6,
      board:boardReducer(started.sugoroku!.board,{type:'solve',index:0,slotId:'departure'})}}));
    expect(local.sugoroku?.carried).toEqual(id==='ao'?undefined:['compose']);
    expect(local.sugoroku?.spatialVersion).toBe(id==='ao'?9:8);
    let restored:typeof local|undefined;
    const app=kaiserAdapter({safe:()=>true,apply:(_,s)=>{restored=s;return true;}},{getItem:k=>k===pilotSaveKey(id)?JSON.stringify(local):null},pwa);
    const {doc,token}=app.read(id);
    expect(Object.keys(doc!).filter(k=>!(k in local))).toEqual([]);
    const receipt=await push(dev,id,0,doc!,app.manifest(doc!),{cards:app.cards(id,doc!),view:app.view(id,doc!)});
    expect(receipt.status).toBe(200);
    expect(await receipt.json()).not.toHaveProperty('code');
    const cloud=await (await pull(dev,id)).json() as {doc:NonNullable<typeof doc>};
    expect(cloud.doc).toEqual(doc);
    expect(app.write(id,cloud.doc,token)).toBe(true);
    expect(restored?.learningEngineV1).toEqual(local.learningEngineV1);
    expect(restored?.learningEngineV1?.skills.memory).toMatchObject({recommended:3,guide:0});
  }
});

it('round-trips a v13.3 save and view against the existing schema',async()=>{
  const release=process.env.MOJIKAZU_RELEASE_WORKER;
  if(release)syncWorker=(await import(/* @vite-ignore */ release)).default;
  const dev=await login('kaiser');
  const owner='ao';
  const start=commitStudy(newPilotSave(owner),owner,'old','ride:old',
    {kind:'teens',value:17,options:[15,17,19],prompt:'',voice:''},true,true,3);
  const migrated=readPilotSave(owner,{getItem:()=>JSON.stringify(start)});
  expect(migrated.learningEngineV1?.skills.teens.byMode).toHaveProperty('zpd:teens1');
  const foldExercise=newTier2Exercise('fold',undefined,2,2,()=>.32);
  const turntable=newSpatialExercise('turntable',undefined,3,3,()=>.32);
  const fold=tier2QuestionFor('fold',foldExercise);
  const train=spatialQuestionFor('turntable',turntable);
  let local=prepareBoardStudy(startJourney({...migrated,foldExercise:{...foldExercise,progress:{id:fold.id,assisted:true}},
    spatialExercises:{turntable:{...turntable,progress:{id:train.id,rotor:{angle:90,bay:1,moved:true}}}}},owner,()=>.37));
  for(const [kind,level,mode] of [['fold',1,'overlap'],['fold',2,'mirror'],['fold',3,'unfold'],['teens',1,'teens']] as const)
    local=recordParentAnalyticsObservation(local,owner,{kind,mode,level,day:today,lane:'auto',
      outcome:'independent',source:'practice',fact:mode,session:'practice'});
  let restored:typeof local|undefined;
  const adapter=kaiserAdapter({safe:()=>true,apply:(_,s)=>{restored=s;return true;}},{getItem:()=>JSON.stringify(local)},pwa);
  const {doc,token}=adapter.read(owner);
  expect(doc?.sugoroku?.smallStepV133).toBe(true);
  const receipt=await push(dev,owner,0,doc!,adapter.manifest(doc!),{view:adapter.view(owner,doc!)});
  expect(receipt.status).toBe(200);
  const response=await pull(dev,owner);
  expect(response.status).toBe(200);
  const cloud=await response.json();
  expect(cloud.schemaV).toBe(1);
  expect(cloud.doc).toEqual(doc);
  expect(adapter.write(owner,cloud.doc,token)).toBe(true);
  expect(restored?.foldExercise).toEqual(local.foldExercise);
  expect(restored?.spatialExercises).toEqual(local.spatialExercises);
  expect(restored?.parentAnalyticsV1).toEqual(local.parentAnalyticsV1);
});

it('round-trips v12.5 R2 and phrase reading with schema 1 and existing FoundationDay keys', async () => {
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(noonJst);
  try {
    const dev=await login('kaiser');
    // Can also run against an esbuild bundle of the deployed 6035b914 Worker.
    const release=process.env.MOJIKAZU_RELEASE_WORKER;
    if (release) syncWorker=(await import(/* @vite-ignore */ release)).default;
    const original=newPilotSave('riku');
    const first=planKotoba(undefined,'reading',23,undefined,undefined,{advanced:true});
    const word=settleFoundation(original,'riku',{id:'session:word',source:'menu',plan:first},'session','kotoba-independent');
    const r4={...word,kotobaV1:{v:1 as const,domains:{reading:{stage:3,count:0,window:[]}}}};
    const phrase=planKotoba(r4.kotobaV1,'reading',27);
    const local=settleFoundation(r4,'riku',{id:'session:phrase',source:'menu',plan:phrase},'session','kotoba-independent');
    const adapter=kaiserAdapter({safe:()=>true,apply:()=>true},{getItem:()=>JSON.stringify(local)},pwa);
    for (const [baseRev,doc] of [original,word,local].entries()) {
      const cards=adapter.cards('riku',doc);
      for(const c of cards) expect(readCard('riku',c)).toEqual(c);
      const receipt=await push(dev,'riku',baseRev,doc,adapter.manifest(doc),{cards,view:adapter.view('riku',doc)});
      expect(receipt.status).toBe(200);
    }
    const result=await pull(dev,'riku');
    expect(result.status).toBe(200);
    const cloud=await result.json();
    expect(cloud.schemaV).toBe(1);
    expect(cloud.doc.kotobaV1.domains.reading.stage).toBe(3);
    expect(cloud.doc.foundationV1.days[today]).toEqual({events:2,independent:[],fills:[],numerals:[],letters:[],topics:[8]});
  } finally {
    vi.useRealTimers();
  }
});

it('round-trips a kana-clamped R1 attempt and unchanged R2 progress through schema 1', async () => {
  const release=process.env.MOJIKAZU_RELEASE_WORKER;
  if (release) syncWorker=(await import(/* @vite-ignore */ release)).default;
  const dev=await login('kaiser');
  const kotobaV1:KotobaV1={v:1,domains:{reading:{stage:1,count:0,window:[]}}};
  const kanaProgress={...kanaStart,letters:{あ:{level:8},お:{level:8},い:{level:2}}};
  const initial={...newPilotSave('ao'),kotobaV1,foundationV1:{...newFoundation('ao'),kanaProgress}};
  const plan=planKotoba(kotobaV1,'reading',19,kanaProgress,undefined,{kanaEnabled:true});
  expect(plan.stage).toBe(0);
  const local=settleFoundation(initial,'ao',{id:'menu:1',source:'menu',plan},'session','kotoba-independent');
  const adapter=kaiserAdapter({safe:()=>true,apply:()=>true},{getItem:()=>JSON.stringify(local)},pwa);
  const {doc}=adapter.read('ao');
  if(!doc)throw Error('Kaiser document is missing');
  const cards=adapter.cards('ao',doc), view=adapter.view('ao',doc);
  expect((await push(dev,'ao',0,doc,adapter.manifest(doc),{cards,view})).status).toBe(200);
  const pulled=await pull(dev,'ao');
  expect(pulled.status).toBe(200);
  expect(await pulled.json()).toMatchObject({schemaV:1,doc:{kotobaV1,foundationV1:{kanaProgress}}});
});

it('round-trips the original schema followed by a full v11.1 catalog through the Kaiser Worker', async () => {
  const first = await login('kaiser');
  const second = await login('kaiser');
  const initial = newPilotSave('ao');
  const all = partCatalog.map(part => part.key);
  let local = initial;
  let restored: typeof local | undefined;
  const adapter = kaiserAdapter({safe:()=>true,apply:(_,save)=>{restored=save;return true;}},
    {getItem:()=>JSON.stringify(local)},pwa);
  for (const [revision,weapon] of [0,12,13].entries()) {
    local = revision ? {...initial,owned:all,stars:{'weapon:12':3,'weapon:13':4},
      robot:{...initial.robot,weapon}} : initial;
    const {doc,token} = adapter.read('ao');
    if (!doc) throw Error('Kaiser document is missing');
    const receipt = await push(first,'ao',revision,doc,adapter.manifest(doc),
      {cards:adapter.cards('ao',doc),view:adapter.view('ao',doc)});
    expect(receipt.status).toBe(200);
    expect(await receipt.json()).not.toHaveProperty('code','E_SCHEMA');
    const cloud = await (await pull(second,'ao')).json() as {doc:typeof doc;schemaV:number};
    expect(cloud.schemaV).toBe(1);
    expect(adapter.write('ao',cloud.doc,token)).toBe(true);
    expect(restored?.robot.weapon).toBe(weapon);
    expect(restored?.owned).toHaveLength(local.owned.length);
    expect(restored?.owned).toEqual(expect.arrayContaining(local.owned));
    if (revision) expect(restored?.stars).toMatchObject(local.stars);
  }
});

// The production adapter lives in the sibling repository. Enable this test
// automatically when that checkout is present. No Worker schema fixture.
const ioSource = '../../../../iokun-panyasan/src/';
it.skipIf(!existsSync(new URL(ioSource+'cloud/ioCloud.ts',import.meta.url)))('runs the io v2.0A adapter through production save, WOFF and Flex, with a legacy client interleaved', async () => {
  const load = (file: string) => import(/* @vite-ignore */ fileURLToPath(new URL(ioSource+file,import.meta.url)).replaceAll('\\','/'));
  const {ioAdapter,ioCard:projectCard,ioView,toDoc} = await load('cloud/ioCloud.ts');
  const {CloudSave} = await load('cloud/client.ts');
  const {WORDS,CATEGORIES} = await load('logic/catalog.ts');
  const {dayKey,freshSave,noteWord,noteCount,noteRound,rollDay,sanitizeSave,SAVE_KEY,KINDS} = await load('logic/save.ts');

  const day = dayKey(new Date(time));
  let current = freshSave(dayKey(new Date(time-14*86400000)));
  for (let back = 14; back >= 0; back--) {
    current = rollDay(current,dayKey(new Date(time-back*86400000)));
    for (const word of WORDS) current = noteWord(current,word.id);
    for (const kind of KINDS) current = noteRound(current,kind,true,1);
    current = noteCount(current,3);
  }
  current.today = {...current.today,visits:{plaza:2,forest:4,harbor:3},trips:{forest:2,harbor:1},usedSec:1080};
  current.opened = 36;
  current.v2Opened = 25;
  // The adapter sanitizes the stored save, including the one-time ZPD migration.
  const doc = toDoc(sanitizeSave(current,day),2), snapshot = ioView(doc,day), activity = projectCard(doc,day);
  expect(Object.keys(snapshot.words)).toHaveLength(120);
  expect(Object.keys(activity.cats)).toEqual(expect.arrayContaining(CATEGORIES));
  expect(activity).toMatchObject({v:2, trips:{forest:2,harbor:1,camp:0}, minutes:18});
  expect(snapshot.days.at(-1)).toMatchObject({day,visits:{plaza:2,forest:4,harbor:3},minutes:18});
  expect(doc.days[day].rounds).toMatchObject({match:1,wash:1,bake:1,ride:1});

  const token = grant(), legacy = await login('io',token);
  expect(await (await pull(legacy,'io')).json()).toMatchObject({schemaV:1,capabilities:{ioSchema:2}});
  const ls = new Map<string,string>([[SAVE_KEY, JSON.stringify(current)]]);
  const storage = {getItem:(k:string) => ls.get(k) ?? null, setItem:(k:string,v:string) => ls.set(k,v)};
  const wire: Record<string,unknown>[] = [];
  const localFetch = async (url:string,init:RequestInit) => {
    const headers = new Headers(init.headers);
    headers.set('origin',pwa);
    if (url.endsWith('/push')) wire.push(JSON.parse(String(init.body)));
    return worker.fetch(new Request(url,{...init,headers}),env);
  };
  let receipt: unknown;
  const adapter = ioAdapter({safe:() => true,applied:(s:unknown) => {receipt=s;}},storage);
  const a = new CloudSave(adapter,base,{indexedDB:new IDBFactory(),fetch:localFetch});
  await a.login();
  const pending = await a.status();
  expect((await parent('login/approve',token,{requestId:new URL(pending.loginUrl).searchParams.get('r')})).status).toBe(200);
  expect(await a.checkLogin()).toBe(true);
  // ioAdapter computes date-based projections at the client's clock.
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(time);
  try {
    expect((await a.sync('io')).state).toBe('synced');
    expect(wire).toHaveLength(1);
    expect(wire[0]).toMatchObject({schemaV:2,doc,view:snapshot,cards:expect.arrayContaining([activity])});
    const canonical = await (await pull(legacy,'io',undefined,2)).json() as {doc:typeof doc};
    expect(canonical.doc).toEqual(doc);
    const old = await (await pull(legacy,'io')).json() as {doc:typeof doc;schemaV:number};
    expect(old.schemaV).toBe(1);
    expect(Object.keys(old.doc.stats.words)).toHaveLength(40);
    expect(old.doc.days[day]).not.toHaveProperty('visits');
    old.doc.days[day].rounds.word++;
    old.doc.stats.kinds.word++;
    old.doc.stats.rounds++;
    const {ioManifest} = await load('cloud/ioCloud.ts');
    expect((await push(legacy,'io',1,old.doc,ioManifest(old.doc),{cards:[projectCard(old.doc,day)],view:ioView(old.doc,day)})).status).toBe(200);
    expect((await a.sync('io')).state).toBe('synced');
    expect(receipt).toMatchObject({today:{rounds:{word:2,match:1},usedSec:1080}});
    const overview = await (await parent('overview',token)).json() as {io:{snapshot:typeof snapshot; today:{story:string}}};
    expect(overview.io.snapshot).toMatchObject({version:2,days:expect.arrayContaining([expect.objectContaining({day,minutes:18})])});
    expect(overview.io.today.story).toContain('森のえき・うみべのみなとへ届けて');
    const report = buildReport(day,await import('../src/v2/digest2').then(m=>m.readPending(env,day)),() => true);
    const flex = flexMessage(report,'test-woff');
    expect(flex).toContain('ぴったんこ');
    expect(flex).toContain('うみべのみなと');
    expect(flex).not.toMatch(/18 ふん|あそび時間|minutes/);
    expect(enc.encode(flex).byteLength).toBeLessThan(FLEX_LIMIT);

    const full = await (await pull(legacy,'io',undefined,2)).json() as {doc:typeof doc;revision:number};
    const boundary = full.doc;
    const size = () => enc.encode(JSON.stringify(boundary)).byteLength;
    for (const d of Object.values(boundary.days) as {words:string[]}[]) d.words = [];
    let active: {words:string[]}|undefined;
    const max = 48*1024;
    fill: for (const d of Object.values(boundary.days) as {words:string[]}[]) {
      active = d;
      for (let i = 0; i < 120; i++) {
        d.words.push('w_extra_'+i+'x'.repeat(20));
        if (size() > max) {
          d.words.pop();
          break fill;
        }
      }
    }
    const remainder = max-size();
    if (remainder >= 6) active!.words.push('w_z'+'z'.repeat(remainder-6));
    else if (remainder) boundary.stats.repeats = 10**remainder;
    expect(size()).toBe(max);
    expect((await push(legacy,'io',full.revision,boundary,ioManifest(boundary),{schemaV:2})).status).toBe(200);
    boundary.days[day].usedSec = 10000;
    expect(size()).toBe(max+1);
    expect((await push(legacy,'io',full.revision+1,boundary,ioManifest(boundary),{schemaV:2})).status).toBe(413);
  } finally {
    vi.useRealTimers();
  }
});

it('queues independent foundation modes with parent origin and auth, then acknowledges the applied mode', async () => {
  const token = grant(), dev = await login('kaiser',token);
  const command = {slot:'ao',domain:'numbers',mode:'on'};
  expect((await parent('kaiser/foundation',null,command)).status).toBe(401);
  const foreign = await worker.fetch(new Request(base+'/parent-api/v2/kaiser/foundation',{
    method:'POST',body:JSON.stringify(command),headers:{Origin:pwa,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  }),env);
  expect(foreign.status).toBe(403);
  expect((await parent('kaiser/foundation',token,command)).status).toBe(200);
  expect((await parent('kaiser/foundation',token,{slot:'ao',domain:'kana',mode:'off'})).status).toBe(200);
  const overview = async () => (await parent('overview',token)).json();
  expect(await overview()).toMatchObject({foundation:{ao:{controls:{numbers:{status:'pending'},kana:{status:'pending'}}}}});
  const res = await (await pull(dev,'ao')).json() as {foundation:unknown};
  expect(res.foundation).toEqual({numbers:{mode:'on',revision:1},kana:{mode:'off',revision:2}});
  expect(await (await pull(dev,'riku')).json()).toMatchObject({foundation:{}});
  const saved = newPilotSave('ao');
  const app = kaiserAdapter({safe:() => true,apply:() => true},{getItem:() => JSON.stringify(saved)},pwa);
  const doc = app.applyPull!('ao',null,res.foundation)!;
  expect((await push(dev,'ao',0,doc,app.manifest(doc))).status).toBe(200);
  expect(await overview()).toMatchObject({foundation:{ao:{controls:{
    numbers:{mode:'on',status:'applied'},kana:{mode:'off',status:'applied'},
  }}}});
});

it('renders foundation-only play with concrete kana and a dated two-day follow-up', () => {
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(time);
  try {
    let save = newPilotSave('ao');
    for (const letter of ['あ','お','り'] as const) save = settleFoundation(save,'ao',
      {id:letter,source:'board',plan:{kind:'kana',letter,level:0,stage:'K0',choices:[]}},'session','kana-explored');
    save = settleFoundation(save,'ao',{id:'fill',source:'board',plan:{kind:'fill',stage:'A',total:5,held:3,choices:[],dots:2}},
      'session','filled');
    const card = projectKaiserCard(save,'ao',parentAnalyticsDayNumber(new Date())!)!;
    expect(card.events).toBe(4);
    const older = {...card,day:'2028-03-08'};
    const report = buildReport(today,[card,older].map(c => ({slot:'ao',day:c.day,events:c.events,
      notified:0,card:c as never,notifiedCard:null})),() => true);
    const flex = flexMessage(report,'test-woff');
    expect(flex).toContain('あ・お・り');
    expect(flex).toContain('あと2こ');
    expect(flex).toContain('3/8 の夜のぶん');
    expect(flex).not.toContain('きのう（3/8）');
  } finally {
    vi.useRealTimers();
  }
});

describe('migration 0003 is additive', () => {
  it('keeps every existing row of 0001/0002 tables byte-identical and is idempotent', () => {
    const raw = new DatabaseSync(':memory:');
    raw.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
    raw.exec(migration('0002_kakemon'));
    raw.exec(`INSERT INTO pair_devices(id,slot,public_key) VALUES ('aaaaaaaaaaaaaaaaaaaaaaaa','ao','{"k":1}'),('bbbbbbbbbbbbbbbbbbbbbbbb','riku','{"k":2}');
      UPDATE family_slots SET device_id=CASE slot WHEN 'ao' THEN 'aaaaaaaaaaaaaaaaaaaaaaaa' ELSE 'bbbbbbbbbbbbbbbbbbbbbbbb' END,pair_epoch=3,revision=9,snapshot='{"x":1}',received_at=5;
      INSERT INTO kake_devices(id,public_key) VALUES ('cccccccccccccccccccccccc','{"k":3}');
      UPDATE kake_slot SET device_id='cccccccccccccccccccccccc',pair_epoch=2,revision=4,snapshot='{"y":2}';
      INSERT INTO daily_digest VALUES ('2028-01-01','sent','o',1,2);
      INSERT INTO auth_state VALUES ('k','v',99);
      INSERT INTO sync_nonce VALUES ('d','n',1); INSERT INTO kake_nonces VALUES ('d','n',1);`);
    const tables = ['pair_devices','family_slots','sync_nonce','auth_state','daily_digest','kake_devices','kake_slot','kake_nonces'];
    const snapshot = () => tables.map(t => JSON.stringify(raw.prepare('SELECT * FROM ' + t + ' ORDER BY 1').all()));
    const schema = () => JSON.stringify(raw.prepare("SELECT name,sql FROM sqlite_master WHERE name IN (" + tables.map(() => '?').join() + ") ORDER BY name").all(...tables));
    const before = snapshot(), beforeSchema = schema();
    raw.exec(migration('0003_cloud_save_and_iokun'));
    raw.exec(migration('0003_cloud_save_and_iokun'));
    expect(snapshot()).toEqual(before);
    expect(schema()).toBe(beforeSchema);
    expect(raw.prepare('SELECT slot,app,revision FROM save_slots ORDER BY slot').all())
      .toEqual([{slot: 'ao', app: 'kaiser', revision: 0}, {slot: 'io', app: 'io', revision: 0}, {slot: 'kake', app: 'kake', revision: 0}, {slot: 'riku', app: 'kaiser', revision: 0}]);
    const text = migration('0003_cloud_save_and_iokun').replace(/--.*$/gm, '');
    expect(text).not.toMatch(/\b(ALTER|UPDATE|DELETE|DROP|REPLACE)\b/i);
    for (const stmt of text.split(';').map(s => s.trim()).filter(Boolean))
      expect(stmt).toMatch(/^(CREATE TABLE IF NOT EXISTS|INSERT OR IGNORE INTO)/);
    raw.close();
  });
  it('answers 404 on v2 routes before 0003 (old database) so PWAs fall back silently', async () => {
    db.close();
    db = createTestDb();
    env.DB = db;
    const key = await newKey();
    expect((await signedPost('/sync/v2/login/start', {app: 'kake', publicKey: key.pub}, key)).status).toBe(404);
    expect((await signedPost('/sync/v2/save/pull', {}, key)).status).toBe(404);
    env.DB = db = (db.close(), createTestDb({v2: true}));
    env.CLOUD_SAVE_ENABLED = 'false';
    expect((await signedPost('/sync/v2/save/pull', {}, key)).status).toBe(404);
  });
});

describe('device login through the registered WOFF endpoint', () => {
  it('redirects the PWA hand-off to the existing WOFF URL only (no new redirect URI)', async () => {
    const id = 'A'.repeat(24);
    const r = await worker.fetch(new Request(base + '/device-login/start?r=' + id), env);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('https://woff.worksmobile.com/woff/test-woff?dl=' + id);
    expect((await worker.fetch(new Request(base + '/device-login/start?r=bad'), env)).status).toBe(400);
    expect((await worker.fetch(new Request(base + '/device-login/start?r=' + id + '&x=1'), env)).status).toBe(400);
  });
  it('registers only after an allowlisted parent approves; third parties cannot', async () => {
    const key = await newKey();
    const s = await (await signedPost('/sync/v2/login/start', {app: 'kake', publicKey: key.pub}, key)).json() as {requestId: string};
    // No session → 401; forged bearer → 401. Nothing registered.
    expect((await parent('login/approve', null, {requestId: s.requestId})).status).toBe(401);
    expect((await parent('login/approve', b64(randomBytes(32)), {requestId: s.requestId})).status).toBe(401);
    // A LINE WORKS user outside ALLOWED_PARENT_USER_IDS cannot obtain a session at all.
    const rsa = generateKeyPairSync('rsa', {modulusLength: 2048});
    const certs = iss + '/oauth2/v2.0/certs/test-tenant';
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === iss + '/test-tenant/.well-known/openid-configuration')
        return Response.json({issuer: iss, jwks_uri: certs, userinfo_endpoint: iss + '/oauth2/v2.0/userinfo', id_token_signing_alg_values_supported: ['RS256']});
      if (url === certs) return Response.json({keys: [{...rsa.publicKey.export({format: 'jwk'}), kid: 'k', use: 'sig', alg: 'RS256'}]});
      throw Error('unexpected');
    }));
    const idToken = (sub: string) => {
      const e = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const now = Math.floor(time / 1000);
      const data = e({alg: 'RS256', kid: 'k', typ: 'JWT'}) + '.' + e({iss, aud: 'test-app', sub, iat: now - 1, exp: now + 600});
      return data + '.' + sign('RSA-SHA256', Buffer.from(data), rsa.privateKey).toString('base64url');
    };
    const session = (sub: string) => worker.fetch(new Request(base + '/parent-api/v1/session', {method: 'POST',
      headers: {Origin: base, 'Content-Type': 'application/json'}, body: JSON.stringify({idToken: idToken(sub)})}), env);
    const stranger = await session('stranger');
    expect(stranger.status).toBe(403);
    expect(await stranger.json()).toEqual({code: 'E_ALLOWLIST'});
    const ok = await session('second');
    expect(ok.status).toBe(200);
    const {session: token} = await ok.json() as {session: string};
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM sync_devices').get()).toEqual({n: 0});
    expect((await parent('login/approve', token, {requestId: s.requestId})).status).toBe(200);
    const st = await (await signedPost('/sync/v2/login/status', {app: 'kake', requestId: s.requestId}, key)).json() as {deviceId: string};
    expect(st.deviceId).toMatch(/^[\w-]{24}$/);
    // Wrong key cannot poll somebody else's request.
    const other = await newKey();
    expect((await signedPost('/sync/v2/login/status', {app: 'kake', requestId: s.requestId}, other)).status).toBe(401);
  });
  it('accepts the 8-character code fallback and rejects a start not signed by its own key', async () => {
    const key = await newKey(), wrong = await newKey();
    expect((await signedPost('/sync/v2/login/start', {app: 'io', publicKey: key.pub}, wrong)).status).toBe(401);
    const s = await (await signedPost('/sync/v2/login/start', {app: 'io', publicKey: key.pub}, key)).json() as {requestId: string; code: string};
    const token = grant();
    const overview = await (await parent('overview', token)).json() as {logins: {requestId: string; hint: string; label: string}[]};
    expect(overview.logins).toEqual([expect.objectContaining({requestId: s.requestId, hint: s.code.slice(-3), label: 'ipad'})]);
    expect((await parent('login/approve', token, {code: s.code})).status).toBe(200);
    expect((await parent('login/approve', token, {code: s.code})).status).toBe(409);
  });
  it('keeps 16 devices per app side by side; a 17th is refused without touching the others', async () => {
    const token = grant();
    const devices: Dev[] = [];
    for (let i = 0; i < 16; i++) devices.push(await login('kaiser', token));
    expect((await push(devices[0], 'ao', 0, {plays: 1}, {plays: 1})).status).toBe(200);
    const key = await newKey();
    const s = await (await signedPost('/sync/v2/login/start', {app: 'kaiser', publicKey: key.pub}, key)).json() as {requestId: string};
    const full = await parent('login/approve', token, {requestId: s.requestId});
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({code: 'E_FULL'});
    for (const d of devices) {
      const r = await (await pull(d, 'ao')).json() as {revision: number; doc: unknown};
      expect(r).toMatchObject({revision: 1, doc: {plays: 1}});
    }
    // Revoking one frees a seat and leaves the other 15 and the save intact.
    expect((await parent('device/revoke', token, {deviceId: devices[3].deviceId})).status).toBe(200);
    expect((await pull(devices[3], 'ao')).status).toBe(403);
    expect((await parent('login/approve', token, {requestId: s.requestId})).status).toBe(200);
    expect((await pull(devices[4], 'ao')).status).toBe(200);
    // Devices are per app and per slot set: a kaiser device cannot touch kake/io.
    expect((await pull(devices[0], 'kake')).status).toBe(403);
  });
  it('upgrades an already paired v1 device without a new login, never clearing v1 data', async () => {
    const key = await newKey();
    db.raw.prepare('INSERT INTO pair_devices(id,slot,public_key) VALUES (?,?,?)').run('v'.repeat(24), 'riku', JSON.stringify(key.pub));
    db.raw.exec(`UPDATE family_slots SET device_id='${'v'.repeat(24)}',pair_epoch=1,revision=5,snapshot='{"keep":1}',received_at=1 WHERE slot='riku'`);
    const before = JSON.stringify(db.raw.prepare('SELECT * FROM family_slots').all());
    const up = await signedPost('/sync/v2/upgrade', {app: 'kaiser', legacyDeviceId: 'v'.repeat(24), legacySlot: 'riku'}, key);
    expect(await up.json()).toEqual({deviceId: 'v'.repeat(24)});
    const again = await signedPost('/sync/v2/upgrade', {app: 'kaiser', legacyDeviceId: 'v'.repeat(24), legacySlot: 'riku'}, key);
    expect(again.status).toBe(200);
    const dev = {key, app: 'kaiser', deviceId: 'v'.repeat(24)};
    expect((await pull(dev, 'ao')).status).toBe(200); // v2 devices serve both twins
    expect(JSON.stringify(db.raw.prepare('SELECT * FROM family_slots').all())).toBe(before);
    const stranger = await newKey();
    expect((await signedPost('/sync/v2/upgrade', {app: 'kaiser', legacyDeviceId: 'v'.repeat(24), legacySlot: 'riku'}, stranger)).status).toBe(401);
    expect((await signedPost('/sync/v2/upgrade', {app: 'kake', legacyDeviceId: 'v'.repeat(24), legacySlot: 'kake'}, key)).status).toBe(403);
  });
  it('refuses a device request from another origin', async () => {
    const d = await login('io');
    expect((await signedPost('/sync/v2/save/pull', {app: 'io', deviceId: d.deviceId, slot: 'io', have: {resetEpoch: 0, revision: 0}}, d.key, 'https://evil.invalid')).status).toBe(403);
  });
});

describe('save CAS, regression guard and history', () => {
  it('serializes two devices: the CAS loser has zero side effects', async () => {
    const token = grant();
    const a = await login('kake', token), b = await login('kake', token);
    expect((await push(a, 'kake', 0, {medals: 3}, {totalMedals: 3}, {cards: [kakeCard(today, 3)]})).status).toBe(200);
    const snapshot = () => JSON.stringify(['save_slots','save_parts','save_history','activity_days','slot_views']
      .map(t => db.raw.prepare('SELECT * FROM ' + t + ' ORDER BY 1').all()));
    const before = snapshot();
    const lost = await push(b, 'kake', 0, {medals: 9}, {totalMedals: 9}, {cards: [kakeCard(today, 9)]});
    expect(lost.status).toBe(409);
    expect(await lost.json()).toEqual({code: 'E_CONFLICT'});
    expect(snapshot()).toBe(before);
    const r = await (await pull(b, 'kake')).json() as {revision: number; doc: {medals: number}; applied: number};
    expect(r.revision).toBe(1);
    expect(r.doc.medals).toBe(3);
    expect(r.applied).toBe(0); // b's opSeq never landed
    const ra = await (await pull(a, 'kake')).json() as {applied: number};
    expect(ra.applied).toBeGreaterThan(0); // a can detect its own landed push after a lost ACK
    expect((await push(b, 'kake', 1, {medals: 12}, {totalMedals: 12})).status).toBe(200);
    expect(db.raw.prepare("SELECT revision,reason FROM save_history WHERE slot='kake'").all()).toEqual([{revision: 1, reason: 'push'}]);
  });
  it('rejects a decreasing monotone metric (E_REGRESS) but accepts a parent reset epoch', async () => {
    const d = await login('io');
    expect((await push(d, 'io', 0, {opened: 5}, {opened: 5, sessions: 9})).status).toBe(200);
    const bad = await push(d, 'io', 1, {opened: 4}, {opened: 4, sessions: 9});
    expect(bad.status).toBe(409);
    expect(await bad.json()).toEqual({code: 'E_REGRESS'});
    expect((await push(d, 'io', 1, {opened: 5}, {sessions: 9})).status).toBe(409); // missing key counts as 0
    const reset = await push(d, 'io', 1, {opened: 0}, {opened: 0}, {resetEpoch: 1});
    expect(reset.status).toBe(200);
    expect(db.raw.prepare("SELECT reason FROM save_history WHERE slot='io'").all()).toEqual([{reason: 'pre-reset'}]);
    // An older generation can no longer write.
    expect(await (await push(d, 'io', 2, {opened: 9}, {opened: 9}, {baseEpoch: 1, resetEpoch: 0})).json()).toEqual({code: 'E_EPOCH'});
  });
  it('validates cards and views strictly; never stores photos or free text', async () => {
    const d = await login('io');
    const badCard = {...ioCard(today, 4), nickname: 'x'};
    expect((await push(d, 'io', 0, {opened: 1}, {}, {cards: [badCard]})).status).toBe(400);
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(30 * 1024);
    expect((await push(d, 'io', 0, {photo}, {})).status).toBe(413);
    const view = {version: 1, asOf: today, opened: 3, words: {w_dog: 2, w_photo: 1}, feed: {1: 1, 2: 0, 3: 0, 4: 0},
      levels: {word: 1, feed: 1, peek: 1}, kinds: {word: 1, feed: 1, peek: 0}, days: []};
    expect((await push(d, 'io', 0, {opened: 3}, {}, {view})).status).toBe(400);
    const {w_photo: _, ...words} = view.words;
    expect((await push(d, 'io', 0, {opened: 3}, {}, {view: {...view, words}, cards: [ioCard(today, 4)]})).status).toBe(200);
    expect(db.raw.prepare("SELECT events FROM activity_days WHERE slot='io'").get()).toEqual({events: 4});
  });
});

describe('21:00 JST report (played days only)', () => {
  let pem: string;
  beforeAll(async () => {
    const pair = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1])}, true, ['sign', 'verify']);
    pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----';
  });
  const cronAt = (day: string, minute = 0) => Date.parse(day + 'T12:' + String(minute).padStart(2, '0') + ':00Z');
  const room = 'https://www.worksapis.com/v1.0/bots/42/channels/room';
  function provider() {
    const calls: string[] = [], posted: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push(url);
      if (url === 'https://auth.worksmobile.com/oauth2/v2.0/token') return Response.json({token_type: 'Bearer', access_token: 'mock+/='.repeat(10), scope: 'bot.message'});
      if (url === room) return Response.json({channelId: 'room', domainId: 31, channelType: {type: 'MULTI_USERS'}});
      if (url.startsWith(room + '/members?')) return Response.json({members: ['first', 'second']});
      if (url === room + '/messages') { posted.push(String(init.body)); return Response.json({messageId: 'm1'}, {status: 201}); }
      throw Error('unexpected');
    }));
    return {calls, posted};
  }
  const card = (slot: string, day: string, c: object, events: number) => db.raw.prepare(`INSERT INTO activity_days
    (slot,day,device_id,reset_epoch,events,notified_events,card,first_at,updated_at) VALUES (?,?,'merged',0,?,0,?,1,1)
    ON CONFLICT(slot,day,device_id) DO UPDATE SET events=excluded.events,card=excluded.card`).run(slot, day, events, JSON.stringify(c));
  beforeEach(() => { env.DIGEST_ENABLED = 'true'; env.BOT_PRIVATE_KEY = pem; });

  it('makes zero LINE WORKS requests (fetch 0 times) and no digest row when nobody played', async () => {
    const {calls} = provider();
    time = cronAt(today);
    expect(await runDailyReport(env, cronAt(today))).toBe('nothing');
    for (const m of [10, 20]) { time = cronAt(today, m); expect(await runDailyReport(env, cronAt(today, m))).toBe('nothing'); }
    expect(calls).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(0);
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM daily_digest').get()).toEqual({n: 0});
    // Also through the scheduled entry point (all three cron minutes).
    const waits: Promise<unknown>[] = [];
    for (const m of [0, 10, 20]) {
      time = cronAt(today, m);
      worker.scheduled({cron: '0,10,20 12 * * *', scheduledTime: cronAt(today, m)}, env, {waitUntil: p => waits.push(p)});
    }
    await Promise.all(waits);
    expect(fetch).toHaveBeenCalledTimes(0);
  });
  it('runs at 21:00 / 21:10 / 21:20 JST (12:00 / 12:10 / 12:20 UTC) and never at the old 20:00 JST slot', async () => {
    const {posted} = provider();
    expect(cronAt(today)).toBe(Date.parse(today + 'T21:00:00+09:00'));
    // the old 11:00 UTC (20:00 JST) cron: rejected by the entry point and outside the window
    const old = Date.parse(today + 'T11:00:00Z');
    expect(await runDailyReport(env, old)).toBe('outside-window');
    const waits: Promise<unknown>[] = [];
    time = old;
    worker.scheduled({cron: '0,10,20 11 * * *', scheduledTime: old}, env, {waitUntil: p => waits.push(p)});
    expect(waits).toHaveLength(0);
    // other minutes of the 12 UTC hour are outside the window, too
    expect(await runDailyReport(env, cronAt(today, 5))).toBe('outside-window');
    // a 21:00 JST fire delivered 31 minutes late is outside the time window
    card('io', today, ioCard(today, 8), 8);
    time = cronAt(today) + 31 * 60_000;
    expect(await runDailyReport(env, cronAt(today))).toBe('outside-window');
    expect(posted).toHaveLength(0);
    // the 21:00 JST fire through the scheduled entry point sends
    time = cronAt(today) + 2 * 60_000;
    worker.scheduled({cron: '0,10,20 12 * * *', scheduledTime: cronAt(today)}, env, {waitUntil: p => waits.push(p)});
    await Promise.all(waits);
    expect(posted).toHaveLength(1);
  });
  it('sends one Flex with only the children who played (neutral altText, ≤12KB)', async () => {
    const {posted} = provider();
    card('io', today, ioCard(today, 8), 8);
    time = cronAt(today);
    expect(await runDailyReport(env, cronAt(today))).toBe('sent');
    expect(posted).toHaveLength(1);
    const msg = JSON.parse(posted[0]);
    expect(msg.content.altText).toBe(ALT_TEXT);
    expect(enc.encode(posted[0]).byteLength).toBeLessThanOrEqual(FLEX_LIMIT);
    const text = JSON.stringify(msg);
    expect(text).toContain('いおくん');
    expect(text).not.toContain('お姉ちゃん');
    expect(text).not.toContain('あお（');
    expect(text).toContain('📈 きょうの進度');
    expect(text).toContain('🌟');
    expect(text).toContain('🌱 のびしろ（これから）');
    expect(text).not.toMatch(/不得意|まちがい/);
    expect(msg.content.contents.footer.contents[0].action).toEqual({type: 'uri',
      label: '📊 まなびの車窓を開く', uri: 'https://woff.worksmobile.com/woff/test-woff'});
    // Idempotent: the 20:10 / 20:20 triggers never post again.
    time = cronAt(today, 10);
    expect(await runDailyReport(env, cronAt(today, 10))).toBe('nothing');
    expect(posted).toHaveLength(1);
  });
  it('lists all four in fixed order with progress, strengths and growth', async () => {
    const {posted} = provider();
    card('io', today, ioCard(today, 8), 8);
    card('riku', today, kaiserCard(today, 12), 12);
    card('ao', today, {...kaiserCard(today, 10),foundation:{
      events:3,fills:[],independent:[],numerals:[],letters:[],topics:[3,6,19],
    }}, 10);
    card('kake', today, kakeCard(today, 36, 32), 36);
    time = cronAt(today);
    expect(await runDailyReport(env, cronAt(today))).toBe('sent');
    const body = JSON.parse(posted[0]);
    const texts: string[] = body.content.contents.body.contents.filter((c: {type: string}) => c.type === 'text').map((c: {text: string}) => c.text);
    const titles = texts.filter(t => /（(かけモン|モジカズ・カイザー|いおくんのパンやさん)）$/.test(t));
    expect(titles).toEqual(['🗡️ お姉ちゃん（かけモン）', '🚀 あお（モジカズ・カイザー）', '🚀 りく（モジカズ・カイザー）', '🍞 いおくん（いおくんのパンやさん）']);
    expect(texts[1]).toBe('きょうは お姉ちゃん・あお・りく・いおくん が がんばりました！');
    expect(texts.join('\n')).toContain('36問（自力 89%）');
    expect(texts.join('\n')).toContain('8×7（4回つまずき）');
    expect(texts.join('\n')).toContain('💬 きょうの ことば');
    expect(texts.join('\n')).toContain('🏠 あした聞く1問（おうちで1分）');
    const bridges = texts.filter(t => t.startsWith('🏠'));
    expect(bridges).toHaveLength(4);
    expect(bridges[0]).toContain('8×7');
    expect(bridges[1]).toContain('くるま');
    for (const text of bridges) {
      expect(text).toContain('見るポイント');
      expect(text.split('\n').every(line => line.trim().length > 0)).toBe(true);
      expect(text).not.toMatch(/羅針盤|発達年齢|偏差|きょうだい/);
    }
    expect(enc.encode(posted[0]).byteLength).toBeLessThanOrEqual(FLEX_LIMIT);
    const overview=await(await parent('overview',grant())).json();
    Object.values(overview.bridges as Record<string,{question:string;observe:string}>).forEach(({question,observe})=>{
      expect(bridges.some(text=>text.includes(question)&&text.includes(observe))).toBe(true);
    });
    expect(Object.keys(overview.bridges).sort()).toEqual(['ao','io','kake','riku']);
  });
  it('puts 20:30 play into the next day as a dated night line, never mixing numbers', async () => {
    const {posted} = provider();
    card('kake', today, kakeCard(today, 20, 18), 20);
    time = cronAt(today);
    expect(await runDailyReport(env, cronAt(today))).toBe('sent');
    // 20:30 JST the same evening: 10 more answers, 9 independent.
    card('kake', today, kakeCard(today, 30, 27), 30);
    const next = '2028-03-11';
    time = cronAt(next);
    expect(await runDailyReport(env, cronAt(next))).toBe('sent');
    const second = JSON.stringify(JSON.parse(posted[1]));
    expect(second).toContain('🌙 きのう（3/10）の夜のぶん：＋10問（自力 9）');
    expect(second).not.toContain('📈 きょうの進度');
    expect(second).toContain('きのうの夜の ぶんを おとどけします。');
    // Next day with both: today's numbers stay separate from the night line.
    card('kake', next, kakeCard(next, 12, 12), 12);
    card('kake', today, kakeCard(today, 31, 28), 31);
    const third = '2028-03-12';
    time = cronAt(third);
    card('kake', third, kakeCard(third, 5, 5), 5);
    expect(await runDailyReport(env, cronAt(third))).toBe('sent');
    const t = JSON.stringify(JSON.parse(posted[2]));
    expect(t).toContain('📈 きょうの進度：5問（自力 100%）');
    expect(t).toContain('🌙 きのう（3/11）の夜のぶん：＋12問');
    expect(t).toContain('🌙 3/10 の夜のぶん：＋1問');
  });
  it('retries at 20:10 only after a pre-POST transient failure', async () => {
    card('ao', today, kaiserCard(today, 10), 10);
    const {posted} = provider();
    const ok = fetch;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, {status: 503})));
    time = cronAt(today);
    expect(await runDailyReport(env, cronAt(today))).toBe('deferred');
    vi.stubGlobal('fetch', ok);
    time = cronAt(today, 10) + 120_000;
    expect(await runDailyReport(env, cronAt(today, 10))).toBe('sent');
    expect(posted).toHaveLength(1);
  });
  it('does not send when the room has a third member', async () => {
    card('ao', today, kaiserCard(today, 10), 10);
    const {posted} = provider();
    const base0 = fetch as unknown as (u: string, i: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) =>
      url.startsWith(room + '/members?') ? Response.json({members: ['first', 'second', 'third']}) : base0(url, init)));
    time = cronAt(today);
    expect(await runDailyReport(env, cronAt(today))).toBe('blocked');
    expect(posted).toHaveLength(0);
  });
  it('keeps the serialized Flex under 12KB even with very long sections', () => {
    const many: Pending[] = [];
    for (const slot of ['kake', 'ao', 'riku', 'io'] as const)
      for (const day of [today, '2028-03-09', '2028-03-08'])
        many.push({slot, day, events: 50, notified: day === today ? 0 : 10,
          card: slot === 'kake' ? kakeCard(day,50,30) as never : slot === 'io' ? {
            v:2, day, events:50, dom:{word:10,feed:4,peek:3,match:8,wash:7,bake:9,ride:9}, words:80,
            cats:{animal:10,food:10,work:10}, trips:{forest:4,harbor:3,camp:2}, share:15, prizes:10, top:[62,79], minutes:18,
          } : {...kaiserCard(day,50),foundation:{events:8,fills:[2,3,4],independent:[2,3],numerals:[1,2,3,4,5],
            letters:['あ','お','り','そ','は']}}, notifiedCard: null});
    const body = flexMessage(buildReport(today, many, () => true), 'test-woff');
    expect(enc.encode(body).byteLength).toBeLessThan(FLEX_LIMIT);
    expect(body).toContain('ひらがな「あ・お・り・そ・は」');
    expect(body).toContain('ほしぞらキャンプ');
    expect(body).not.toContain('18 ふん');
    expect(JSON.parse(body).content.altText).toBe(ALT_TEXT);
  });
});

describe('production LINE WORKS response shapes + manual send', () => {
  let pem: string;
  beforeAll(async () => {
    const pair = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1])}, true, ['sign', 'verify']);
    pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----';
  });
  const room = 'https://www.worksapis.com/v1.0/bots/42/channels/room';
  const accessToken = ('Ab1+/c2=.d3').repeat(60).slice(0, 482);
  function real(opts: {members?: string[]} = {}) {
    const posted: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url === 'https://auth.worksmobile.com/oauth2/v2.0/token') return Response.json({access_token: accessToken,
        refresh_token: 'r'.repeat(64), expires_in: 86400, scope: 'bot.message', token_type: 'Bearer'});
      if (url === room) return Response.json({channelId: 'room', channelType: {type: 'MULTI_USERS'}, domainId: 31, title: 'family'});
      if (url.startsWith(room + '/members?')) return Response.json({members: opts.members ?? ['first', 'second'], responseMetaData: {nextCursor: null}});
      if (url === room + '/messages') { posted.push(String(init.body)); return new Response(null, {status: 201, headers: {'Content-Length': '0'}}); }
      throw Error('unexpected ' + url);
    }));
    return posted;
  }
  const put = (slot: string, c: object & {events: number}) => db.raw.prepare(`INSERT INTO activity_days
    (slot,day,device_id,reset_epoch,events,notified_events,card,first_at,updated_at) VALUES (?,?,'merged',0,?,0,?,1,1)`)
    .run(slot, today, c.events, JSON.stringify(c));
  const io2 = (events: number) => ({v: 2, day: today, events, dom: {word: 20, feed: 10, peek: 5, match: 10, wash: 10, bake: 10, ride: 10},
    words: 40, cats: {animal: 10, creature: 10}, trips: {forest: 3, harbor: 2, camp: 1}, share: 3, prizes: 1, top: [100, 119], minutes: 9});
  const seed = () => { put('ao', kaiserCard(today, 105)); put('riku', kaiserCard(today, 104)); put('io', io2(75)); put('kake', kakeCard(today, 58, 50)); };
  const notified = () => Object.fromEntries((db.raw.prepare("SELECT slot,events,notified_events FROM activity_days ORDER BY slot").all() as {slot: string; events: number; notified_events: number}[])
    .map(r => [r.slot, r.events === r.notified_events]));
  const manualState = () => (db.raw.prepare('SELECT state FROM daily_digest WHERE day=?').get('manual:' + today) as {state: string}|undefined)?.state;
  const stateOf = () => (db.raw.prepare('SELECT state FROM daily_digest WHERE day=?').get(today) as {state: string}|undefined)?.state;
  beforeEach(() => { env.DIGEST_ENABLED = 'true'; env.BOT_PRIVATE_KEY = pem; });

  it('sends four children in one go with real response shapes (482-char token, nextCursor null, empty 201)', async () => {
    const posted = real();
    seed();
    time = Date.parse(today + 'T21:00:00+09:00');
    expect(await runDailyReport(env, time)).toBe('sent');
    expect(stateOf()).toBe('sent');
    expect(notified()).toEqual({ao: true, io: true, kake: true, riku: true});
    expect(posted).toHaveLength(1);
    expect(enc.encode(posted[0]).byteLength).toBeLessThan(FLEX_LIMIT);
    const text = posted[0];
    for (const w of [ioCatalog[100][2], ioCatalog[119][2]]) expect(text).toContain(w);
    for (const who of ['お姉ちゃん', 'あお', 'りく', 'いおくん']) expect(text).toContain(who);
  });
  it('accepts a 200/201 POST with a JSON body lacking messageId', async () => {
    const {receiptState} = await import('../src/digest');
    expect(await receiptState(Response.json({}, {status: 201}))).toBe('sent');
    expect(await receiptState(new Response('', {status: 200}))).toBe('sent');
    expect(await receiptState(new Response(null, {status: 500}))).toBe('uncertain');
  });
  it('re-sends a blocked day through the manual trigger exactly once', async () => {
    seed();
    time = Date.parse(today + 'T21:00:00+09:00');
    real({members: ['first', 'second', 'third']});
    expect(await runDailyReport(env, time)).toBe('blocked');
    expect(stateOf()).toBe('blocked');
    time = Date.parse(today + 'T21:18:00+09:00');
    const posted = real();
    expect(await sendReportNow(env, time)).toBe('sent');
    expect(posted).toHaveLength(1);
    expect(manualState()).toBe('sent');
    expect(notified()).toEqual({ao: true, io: true, kake: true, riku: true});
    expect(await sendReportNow(env, time)).toBe('nothing');
    // New play after a sent day never re-sends.
    db.raw.prepare("UPDATE activity_days SET events=events+3 WHERE slot='ao'").run();
    expect(await sendReportNow(env, time)).toBe('skipped');
    expect(posted).toHaveLength(1);
  });
  it('never double-sends uncertain / posting days', async () => {
    seed();
    time = Date.parse(today + 'T21:18:00+09:00');
    const posted = real();
    for (const st of ['uncertain', 'posting', 'sent']) {
      db.raw.prepare('DELETE FROM daily_digest').run();
      db.raw.prepare("INSERT INTO daily_digest(day,state,owner,lease_until,updated_at) VALUES (?,?,'x',0,0)").run('manual:' + today, st);
      expect(await sendReportNow(env, time)).toBe('skipped');
    }
    expect(posted).toHaveLength(0);
  });
  it('serves POST /parent-api/v2/digest/send to authenticated parents on the same origin only', async () => {
    seed();
    time = Date.parse(today + 'T21:18:00+09:00');
    const posted = real();
    expect((await parent('digest/send', null, {})).status).toBeGreaterThanOrEqual(401);
    const bad = await worker.fetch(new Request(base + '/parent-api/v2/digest/send', {method: 'POST', body: '{}',
      headers: {Origin: 'https://evil.invalid', Authorization: 'Bearer ' + grant()}}), env);
    expect(bad.status).toBe(403);
    expect(posted).toHaveLength(0);
    const ok = await parent('digest/send', grant(), {});
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({result: 'sent'});
    expect(posted).toHaveLength(1);
    expect(await (await parent('digest/send', grant(), {})).json()).toEqual({result: 'nothing'});
  });
  function postStatus(status: number) {
    const posted: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url === 'https://auth.worksmobile.com/oauth2/v2.0/token') return Response.json({access_token: accessToken,
        refresh_token: 'r'.repeat(64), expires_in: 86400, scope: 'bot.message', token_type: 'Bearer'});
      if (url === room) return Response.json({channelId: 'room', channelType: {type: 'MULTI_USERS'}, domainId: 31, title: 'family'});
      if (url.startsWith(room + '/members?')) return Response.json({members: ['first', 'second'], responseMetaData: {nextCursor: null}});
      if (url === room + '/messages') { posted.push(String(init.body)); return new Response('{"code":"BAD"}', {status}); }
      throw Error('unexpected ' + url);
    }));
    return posted;
  }
  const watermarks = () => (db.raw.prepare("SELECT slot,notified_events n FROM activity_days ORDER BY slot").all() as {slot: string; n: number}[]).map(r => r.n);
  it('HTTP 400 on POST is a definite rejection: watermark restored, blocked + numeric status only', async () => {
    seed();
    time = Date.parse(today + 'T21:00:00+09:00');
    postStatus(400);
    expect(await runDailyReport(env, time)).toBe('blocked:400');
    expect(stateOf()).toBe('blocked');
    expect(watermarks()).toEqual([0, 0, 0, 0]);
    expect((db.raw.prepare('SELECT COUNT(*) c FROM digest_items').get() as {c: number}).c).toBe(0);
    for (const st of [401, 403, 404, 422]) {
      db.raw.prepare('DELETE FROM daily_digest').run();
      postStatus(st);
      expect(await runDailyReport(env, time)).toBe('blocked:' + st);
      expect(watermarks()).toEqual([0, 0, 0, 0]);
    }
    // 5xx / 429 stay uncertain and keep the watermark consumed (never re-sent).
    for (const st of [500, 502, 503]) {
      db.raw.prepare('DELETE FROM daily_digest').run();
      postStatus(st);
      expect(await runDailyReport(env, time)).toBe('uncertain');
      expect(notified()).toEqual({ao: true, io: true, kake: true, riku: true});
      db.raw.prepare("UPDATE activity_days SET notified_events=0").run();
    }
  });
  it('after a 400 the manual retry sends once with 201', async () => {
    seed();
    time = Date.parse(today + 'T21:00:00+09:00');
    postStatus(400);
    expect(await sendReportNow(env, time)).toBe('blocked:400');
    const posted = real();
    expect(await sendReportNow(env, time)).toBe('sent');
    expect(posted).toHaveLength(1);
    expect(stateOf()).toBeUndefined(); // cron slot untouched
  });
  it('a morning manual send never blocks the 21:00 JST cron, which sends only the new play', async () => {
    const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
    db.raw.prepare(`INSERT INTO activity_days(slot,day,device_id,reset_epoch,events,notified_events,card,first_at,updated_at)
      VALUES ('ao',?,'merged',0,105,0,?,1,1)`).run(yesterday, JSON.stringify(kaiserCard(yesterday, 105)));
    time = Date.parse(today + 'T04:47:00+09:00');
    let posted = real();
    expect(await sendReportNow(env, time)).toBe('sent');
    expect(posted).toHaveLength(1);
    expect(stateOf()).toBeUndefined();
    put('riku', kaiserCard(today, 104));
    time = Date.parse(today + 'T21:00:00+09:00');
    expect(await runDailyReport(env, time)).toBe('sent');
    expect(posted).toHaveLength(2);
    expect(stateOf()).toBe('sent');
    expect(posted[1]).not.toContain('"ao"');
  });
  it('forceDay re-sends a consumed earlier day once and frees an uncertain cron slot', async () => {
    const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
    db.raw.prepare(`INSERT INTO activity_days(slot,day,device_id,reset_epoch,events,notified_events,card,first_at,updated_at)
      VALUES ('ao',?,'merged',0,105,105,?,1,1)`).run(yesterday, JSON.stringify(kaiserCard(yesterday, 105)));
    db.raw.prepare("INSERT INTO daily_digest(day,state,owner,lease_until,updated_at) VALUES (?,'uncertain','x',0,0)").run(today);
    db.raw.prepare("INSERT INTO digest_items(digest_day,slot,card_day,device_id,events_upto) VALUES (?,'ao',?,'merged',105)").run(today, yesterday);
    time = Date.parse(today + 'T09:00:00+09:00');
    const posted = real();
    expect(await sendReportNow(env, time, 'bad')).toBe('invalid-day');
    expect(await sendReportNow(env, time, today)).toBe('invalid-day');
    expect(await sendReportNow(env, time, yesterday)).toBe('sent');
    expect(posted).toHaveLength(1);
    expect(stateOf()).toBeUndefined();
    expect(await sendReportNow(env, time, yesterday)).toBe('skipped');
    expect(posted).toHaveLength(1);
  });
  it('Flex lint: labels 1-20 chars, non-empty texts, #RRGGBB only, <12KB, no unsupported props', () => {
    const many: Pending[] = [
      {slot: 'ao', day: today, events: 105, notified: 0, card: {...kaiserCard(today, 105),foundation:{
        events:30,fills:[3,5],independent:[3],numerals:[2,4],letters:['あ','お'],topics:[3,6,19],
      }}, notifiedCard: null},
      {slot: 'riku', day: today, events: 104, notified: 0, card: kaiserCard(today, 104), notifiedCard: null},
      {slot: 'kake', day: today, events: 58, notified: 0, card: kakeCard(today, 58, 50), notifiedCard: null},
      {slot: 'io', day: today, events: 8, notified: 0, card: ioCard(today, 8), notifiedCard: null},
    ];
    for (const report of [buildReport(today, many, () => true), buildReport(today, [], () => true)]) {
      const json = flexMessage(report, 'test-woff');
      expect(enc.encode(json).byteLength).toBeLessThan(FLEX_LIMIT);
      const msg = JSON.parse(json);
      expect(Object.keys(msg)).toEqual(['content']);
      expect(msg.content.type).toBe('flex');
      expect([...msg.content.altText].length).toBeGreaterThan(0);
      expect([...msg.content.altText].length).toBeLessThanOrEqual(400);
      const walk = (n: any) => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!n || typeof n !== 'object') return;
        if (n.type === 'text') { expect(typeof n.text).toBe('string'); expect(n.text.trim().length).toBeGreaterThan(0); }
        if (n.action) {
          expect([...n.action.label].length).toBeGreaterThanOrEqual(1);
          expect([...n.action.label].length).toBeLessThanOrEqual(20);
          expect(n.action.uri).toMatch(/^https:\/\//);
        }
        for (const k of ['color', 'backgroundColor']) if (k in n) expect(n[k]).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(['bubble', 'box', 'text', 'separator', 'button', 'uri']).toContain(n.type);
        expect('size' in n && n.type === 'bubble').toBe(false);
        Object.values(n).forEach(walk);
      };
      walk(msg.content.contents);
      expect(json).not.toMatch(/#[0-9a-fA-F]{8}\b/);
      expect(json).not.toContain('"text":""');
    }
  });
  it('resolves all 120 io words', () => {
    expect(ioCatalog).toHaveLength(120);
    expect(new Set(ioCatalog.map(w => w[0])).size).toBe(120);
    expect(ioCatalog.every(w => w[2] && w[3])).toBe(true);
  });
  it('links existing cards to the observed operation, skill, numeral, vocabulary or delivery', () => {
    const bridge=(slot:Pending['slot'],raw:unknown)=>{
      const card=readCard(slot,raw);
      expect(card).not.toBeNull();
      return homeBridge(slot,card!).question;
    };
    expect(bridge('riku',{...kaiserCard(today,5),weak:['pattern']})).toContain('フォーク');
    expect(bridge('riku',{...kaiserCard(today,5),weak:[],strong:['teens']})).toContain('10本の束');
    expect(bridge('ao',{...kaiserCard(today,5),weak:['camera']})).toContain('何枚撮る');
    expect(bridge('ao',{...kaiserCard(today,5),foundation:{events:1,numerals:[6],fills:[],independent:[],letters:[]}})).toContain('6と9');
    expect(bridge('kake',{...kakeCard(today,5),weak:[['div',12,3,2]]})).toContain('お皿3枚に12こ');
    expect(bridge('io',{...ioCard(today,8),feed:8})).toContain('パンふたつ');
    const io={v:2,day:today,events:8,dom:{word:8,feed:0,peek:0,match:0,wash:0,bake:0,ride:0},words:1,cats:{},
      top:[0],trips:{harbor:0,forest:0,camp:0},share:0,prizes:0,minutes:2};
    for (const [id,[,,word]] of ioCatalog.entries()) expect(bridge('io',{...io,top:[id]})).toContain(word+'、どこかな');
    expect(bridge('io',{...io,dom:{...io.dom,ride:10},trips:{...io.trips,harbor:3}})).toContain('うみべのみなと');
  });
});

describe('WOFF overview', () => {
  it('shows five tabs worth of data: devices, logins, saves, io view and tonight\'s report', async () => {
    const token = grant();
    const io = await login('io', token);
    const view = {version: 1, asOf: today, opened: 4, words: {w_dog: 5, w_car: 1}, feed: {1: 3, 2: 2, 3: 0, 4: 0},
      levels: {word: 1, feed: 2, peek: 1}, kinds: {word: 3, feed: 2, peek: 1},
      days: [{day: today, sessions: 2, word: 3, feed: 2, peek: 1, words: 2, asleep: false}]};
    expect((await push(io, 'io', 0, {opened: 4}, {opened: 4}, {view, cards: [ioCard(today, 8)]})).status).toBe(200);
    const o = await (await parent('overview', token)).json() as {devices: unknown[]; io: {snapshot: unknown}; report: {state: string; report: {sections: {slot: string}[]}}};
    expect(o.devices).toHaveLength(1);
    expect(o.io.snapshot).toEqual(view);
    expect(o.report.state).toBe('scheduled');
    expect(o.report.report.sections.map(s => s.slot)).toEqual(['io']);
    const page = await worker.fetch(new Request(base + '/parent/'), env);
    const html = await page.text();
    expect(html).toContain('"いお"'.slice(1, -1));
    expect(html).toMatch(/,true,true\);<\/script>/);
  });
});

it('receives reports in every slot with the existing device credentials and leaves cloud saves alone',async()=>{
  db.raw.exec(migration('0004_cognitive_profile'));
  const originalSchema=db.raw.prepare('SELECT name,sql FROM sqlite_schema ORDER BY name').all();
  db.raw.exec(migration('0005_cognitive_phase2'));
  const originalNames=new Set(originalSchema.map(r=>r.name));
  expect(db.raw.prepare('SELECT name,sql FROM sqlite_schema ORDER BY name').all().filter(r=>originalNames.has(r.name)))
    .toEqual(originalSchema);
  const core=db.raw.prepare('SELECT * FROM save_parts').all();
  const slots=db.raw.prepare('SELECT * FROM save_slots').all();
  const token=grant();
  const rows=[['kaiser','ao','mem3','memory.3'],['kaiser','riku','mem3','memory.3'],
    ['kake','kake','figure1','mul:5.2'],['io','io','count2','feed.6']] as const;
  let firstDevice:Dev|undefined;
  for(const [app,slot,key,cell] of rows){
    const dev=await login(app,token);
    firstDevice??=dev;
    const id='A.'+key;
    const {label,...anchor}=probeAnchor(app,'A',id)!;
    const probe={sessionId:randomBytes(16).toString('hex'),day:today,form:'A',motorMs:430,
      items:[{id,...anchor,ind:1,firstMs:1000,solveMs:1600}]};
    const core={app,deviceId:dev.deviceId,slot,resetEpoch:0};
    const report=(body:object,origin=pwa)=>signedPost(cogReportPath,{...core,...body},dev.key,origin);
    const telemetry={seq:2,cells:{[cell]:{n:12,ind:9,scaffold:2,novelN:5,novelInd:4}}};
    expect((await report({probe,telemetry})).status).toBe(200);
    expect((await report({probe,telemetry})).status).toBe(200);
    if(slot==='ao')expect((await report({probe:{...probe,sessionId:randomBytes(16).toString('hex')}})).status).toBe(200);
    expect((await report({telemetry:{...telemetry,seq:1}})).status).toBe(200);
    expect((await report({probe:{...probe,items:[{...probe.items[0],anchorMonths:200}]}})).status).toBe(400);
    expect((await report({telemetry:{seq:3,errors:{'free-text':{n:1}}}})).status).toBe(400);
    expect((await report({telemetry:{seq:3,cells:{[cell]:{n:3,ind:2,scaffold:2}}}})).status).toBe(400);
    expect((await report({telemetry},'https://another.invalid')).status).toBe(403);
    expect((await report({telemetry,slot:app==='kaiser'?'kake':'ao'})).status).toBe(403);
    expect((await report({telemetry,app:app==='kaiser'?'io':'kaiser'})).status).toBe(403);
  }
  expect(db.raw.prepare('SELECT seq FROM cog_device_telemetry').all()).toEqual(Array.from({length:4},()=>({seq:2})));
  expect(db.raw.prepare('SELECT count(*) AS n FROM cog_probes').get()).toEqual({n:5});
  expect(db.raw.prepare('SELECT * FROM save_parts').all()).toEqual(core);
  expect(db.raw.prepare('SELECT * FROM save_slots').all()).toEqual(slots);
  expect((await parent('cog',null)).status).toBe(401);
  const overview=await (await parent('cog',token)).json();
  expect(overview.profiles[0].areas.find((r:{domain:string})=>r.domain==='Gwm')).toMatchObject({novelN:1});
  expect(overview.profiles.find((r:{slot:string})=>r.slot==='kake').areas).toEqual(expect.arrayContaining([
    expect.objectContaining({domain:'Gf',novelN:1,tier:'B-',band:expect.any(Object)}),
  ]));
  expect(overview.profiles.find((r:{slot:string})=>r.slot==='io').areas).toEqual(expect.arrayContaining([
    expect.objectContaining({domain:'Gq',trials:13}),
  ]));
  const report=(epoch:number,seq:number)=>signedPost(cogReportPath,{app:'kaiser',deviceId:firstDevice!.deviceId,
    slot:'ao',resetEpoch:epoch,telemetry:{seq,errors:{mirrorConfusion:{n:2,opp:4}}}},firstDevice!.key);
  db.raw.prepare("UPDATE save_slots SET reset_epoch=1 WHERE slot='ao'").run();
  expect(await (await report(0,9)).json()).toMatchObject({state:'superseded'});
  expect(await (await report(2,1)).json()).toMatchObject({state:'waiting'});
  expect(await (await report(1,1)).json()).toMatchObject({state:'accepted'});
  const updated=await (await parent('cog',token)).json();
  expect(updated.profiles[0]).toMatchObject({source:'passive',resetEpoch:1,notes:[{count:2,opportunities:4}]});
  expect(updated.profiles[0].areas.every((r:{novelN:number})=>r.novelN===0)).toBe(true);
  env.COG_PROFILE_ENABLED='false';
  expect(await (await report(1,2)).json()).toMatchObject({state:'disabled'});
  expect(db.raw.prepare("SELECT seq FROM cog_device_telemetry WHERE slot='ao'").get()).toEqual({seq:1});
  db.raw.prepare('UPDATE sync_devices SET revoked_at=? WHERE id=?').run(time,firstDevice!.deviceId);
  expect((await report(1,2)).status).toBe(403);
});

it('fits all three Kake nonverbal axes and combines signed per-device timing and error totals',async()=>{
  db.raw.exec(migration('0004_cognitive_profile'));
  db.raw.exec(migration('0005_cognitive_phase2'));
  const token=grant();
  const before=await (await parent('cog',token)).json();
  expect(before.profiles.find((p:{slot:string})=>p.slot==='kake').planned).toHaveLength(2);
  const deviceA=await login('kake',token), deviceB=await login('kake',token);
  const report=(dev:Dev,value:object)=>signedPost(cogReportPath,{app:'kake',slot:'kake',deviceId:dev.deviceId,resetEpoch:0,...value},dev.key);
  const keys=['inverseAdd','mentalStep','recallAdd','matrix1','fold2','reverse3','reverse4','reverse5'];
  const items=keys.map(key=>{
    const {label,...measure}=probeDefinition('kake','A','A.'+key)!;
    return {id:'A.'+key,...measure,ind:1,firstMs:1400,solveMs:2500};
  });
  const probe={sessionId:randomBytes(16).toString('hex'),day:today,form:'A',motorMs:420,items};
  const timing=(n:number,ms:number)=>({n,logSum:n*Math.log(ms),logSqSum:n*Math.log(ms)**2});
  for(const [index,dev] of [deviceA,deviceB].entries()){
    const telemetry={seq:1,rt:{kukuSmall:timing(6,index?2250:1000),kukuLarge:timing(6,index?4500:2000)},
      errors:{regroupCarry10:{n:1,opp:5},offByOne:{n:1,opp:5},tableNeighbor:{n:1,opp:5},partialStepDrop:{n:1,opp:5},opOrRemainderErr:{n:1,opp:5}}};
    expect((await report(dev,index?{telemetry}:{probe,telemetry})).status).toBe(200);
    expect((await report(dev,{telemetry})).status).toBe(200);
  }
  expect((await report(deviceA,{probe:{...probe,items:[{...items[3],guess:.33}]}})).status).toBe(400);
  const overview=await (await parent('cog',token)).json();
  const kake=overview.profiles.find((p:{slot:string})=>p.slot==='kake');
  expect(kake.planned).toEqual([]);
  for(const domain of ['Gf','Gv','Gwm']){
    expect(kake.areas.find((area:{domain:string})=>area.domain===domain)).toMatchObject({
      tier:'B-',novelN:expect.any(Number),band:{lowMonths:expect.any(Number),highMonths:expect.any(Number)},
    });
  }
  expect(kake.notes).toEqual(Array.from({length:5},()=>expect.objectContaining({count:2,opportunities:10})));
  expect(kake.kakeTiming.groups).toMatchObject([{key:'kukuSmall',n:12,meanMs:1500},{key:'kukuLarge',n:12,meanMs:3000}]);
  expect(kake.kakeTiming.sizeRatio).toBeCloseTo(2);
});

it('combines Io picnic forms and all seven exact-level cells with private error notes',async()=>{
  db.raw.exec(migration('0004_cognitive_profile'));
  db.raw.exec(migration('0005_cognitive_phase2'));
  const token=grant();
  const dev=await login('io',token);
  const before=db.raw.prepare('SELECT * FROM save_parts').all();
  const report=(payload:object)=>signedPost(cogReportPath,{app:'io',slot:'io',deviceId:dev.deviceId,resetEpoch:0,...payload},dev.key);
  const levels=['word.5','feed.4','feed.5','feed.6','peek.5','match.6','wash.5','bake.5','ride.5'];
  const cells=Object.fromEntries(levels.map((key,i)=>[key,{n:14,ind:4+i}]));
  const keys=['extraTaps','twoWordPartial','preSwapTap','crossDimSlide'];
  const errors=Object.fromEntries(keys.map(key=>[key,{n:3,opp:14}]));
  for(const [i,form] of (['A','B','C'] as const).entries()){
    const items=['wordPhrase','wordPicture','breadSign','matchShelf','peek2'].map(key=>{
      const id=form+'.'+key;
      const {label,...anchor}=probeDefinition('io',form,id)!;
      return {id,...anchor,ind:i===1?0:1,firstMs:820};
    });
    const probe={sessionId:randomBytes(16).toString('hex'),day:today,form,motorMs:310,items};
    expect(await (await report({probe,telemetry:{seq:i+1,cells,errors}})).json()).toMatchObject({state:'accepted'});
    expect((await report({probe:{...probe,items:[{...items[0],guess:0.33}]}})).status).toBe(400);
  }
  expect((await report({telemetry:{seq:9,errors:{extraTaps:{n:1,opp:0}}}})).status).toBe(400);
  expect((await report({telemetry:{seq:9,cells:{'word.6':{n:10,ind:0}}}})).status).toBe(400);
  expect((await parent('cog',null)).status).toBe(401);
  const io=(await (await parent('cog',token)).json()).profiles.find((p:{slot:string})=>p.slot==='io');
  expect(io.source).toBe('combined');
  expect(io.areas).toHaveLength(4);
  for(const area of io.areas){
    expect(area.novelN).toBeGreaterThanOrEqual(3);
    expect(area.band).toEqual(expect.objectContaining({midMonths:expect.any(Number)}));
  }
  const quant=io.areas.find((area:{domain:string})=>area.domain==='Gq');
  expect(quant.facts.filter((r:{exactLevel?:boolean})=>r.exactLevel).map((r:{level:string})=>r.level)).toEqual(['L4','L5','L6']);
  expect(io.areas.flatMap((area:{facts:{exactLevel?:boolean}[]})=>area.facts.filter(r=>r.exactLevel))).toHaveLength(9);
  expect(io.notes).toEqual(Array.from({length:4},()=>expect.objectContaining({count:3,opportunities:14,tip:expect.any(String)})));
  const woff=await worker.fetch(new Request(base+'/parent/'),env);
  expect(await woff.text()).toContain('（あそんだレベル）');
  expect(db.raw.prepare('SELECT * FROM save_parts').all()).toEqual(before);
});
