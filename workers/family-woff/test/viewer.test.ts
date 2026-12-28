import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { viewerHtml } from '../src/viewer';
import { cogSlots, estimateProfile } from '../src/v2/cog-estimator';
import { projectFamily } from '../../../src/family/project';
import { dashboardDomains, dashboardThemes } from '../../../src/learning/parentDashboardV101';
import { newPilotSave } from '../../../src/game/pilotProfiles';
import { recordParentAnalyticsObservation, recordParentAnalyticsCompletion } from '../../../src/game/parentAnalyticsV1';
import {kotobaTopicLines} from '../../../src/learning/kotobaTopics';

const prefix='/parent-api/v1/';
const today='2026-10-18';
const fixture=()=>{
  let save=newPilotSave('ao');
  for(const [day,kind] of [['2026-10-15','count'],['2026-10-16','read'],[today,'pattern']] as const){
    for(let i=0;i<5;i++)save=recordParentAnalyticsObservation(save,'ao',{
      source:'mission',day,kind,mode:kind,lane:'auto',level:2,guide:0,
      session:'private-run',fact:'private-'+i,outcome:i===4?'recoveredTransfer':'independent',
    });
    save=recordParentAnalyticsCompletion(save,'ao',day,'mission');
  }
  const row={pairEpoch:3,paired:true,receivedAt:Date.now()};
  return {
    ao:{...row,snapshot:projectFamily(save,'ao',today)},
    riku:{...row,snapshot:projectFamily(newPilotSave('riku'),'riku',today)},
  };
};
const shells:JSDOM[]=[];
afterEach(()=>{for(const dom of shells.splice(0))dom.window.close()});

type Options={
  client?:boolean;status?:number;expired?:boolean;missing?:boolean;conflict?:boolean;
  noAccess?:boolean;diagnostic?:string;callback?:boolean;signedLaunch?:boolean;initFailure?:boolean;interrupt?:boolean;
  serverSkew?:number;freshPair?:boolean;legacy?:boolean;kake?:boolean;cog?:boolean;
  os?:string;loggedIn?:boolean;scanDisabled?:boolean;idThrows?:boolean;accessThrows?:boolean;invalidId?:boolean;emptyAccess?:boolean;kotoba?:boolean;
};
async function launch(options:Options={}){
  const html=await viewerHtml('demo',options.kake,{v2:!!options.kotoba,io:!!options.cog,cog:options.cog}).text();
  const data=fixture();
  if(options.legacy)delete data.ao.snapshot.cumulative;
  let reads=0;
  const unlinked={pairEpoch:2,paired:false,receivedAt:null,snapshot:null};
  let initUrl='',initState='';
  const scanQR=vi.fn(async()=>({value:'ABCDEFGH'}));
  const login=vi.fn();
  let birthYm:string|null=null;
  const fetch=vi.fn(async(path:string,init:RequestInit)=>{
    if(options.kotoba&&path==='/parent-api/v2/overview')return Response.json({
      enabled:{kaiser:true},devices:[],logins:[],report:{day:today,state:'none',report:{sections:[]}},
      foundation:{ao:{fill:'空席装填',numbers:'点つき',kana:'K0',familiar:[],practicing:[],
        controls:{numbers:{mode:'auto'},kana:{mode:'auto'}},kotobaToday:kotobaTopicLines([3,6,19])}},
    });
    if(options.cog && ['/parent-api/v2/cog','/parent-api/v2/cog/settings'].includes(path)){
      if(init.method==='POST')birthYm=JSON.parse(String(init.body)).birthYm;
      return Response.json({profiles:cogSlots.map(slot=>{
        const birth=slot==='ao'?birthYm:null;
        return {...estimateProfile(slot,{},birth,Date.now()),birthYm:birth};
      })});
    }
    if(path===prefix+'kake/dashboard'&&options.kake)return Response.json({
      paired:true,pairEpoch:7,resetEpoch:0,revision:3,commandEpoch:9,receivedAt:Date.now(),command:null,
      snapshot:{version:1,asOf:today,currentDan:5,
        islands:[{dan:5,unlocked:true,cleared:true},{dan:6,unlocked:false,cleared:false}],
        heatmap:[{dan:5,factor:3,level:1,firstTry:3,observed:4}],
        ops:[{op:'add',level:2,strengths:[{id:'3+4',independent:4,observed:4}],gaps:[]}],
        days:[{day:today,independent:2,supported:1,observed:3}]},
    });

    if(path===prefix+'session'){
      const issuedAt=Date.now()+(options.serverSkew??0);
      return Response.json(options.status?{code:options.diagnostic,message:'sensitive-provider-info'}:
        {session:'ephemeral',issuedAt,expiresAt:issuedAt+(options.expired?-10:120000)},{status:options.status??200});
    }
    if(path===prefix+'dashboard'){
      if(!options.freshPair)return Response.json(data);
      reads++;
      return Response.json({riku:unlinked,ao:reads===1?unlinked:reads===2?
        {...unlinked,paired:true,pairEpoch:3}:data.ao});
    }
    return Response.json({ok:true},{status:options.conflict?409:200});
  });
  // Execute only the local shell. No resource loader, network, SDK or real secrets.
  const dom=new JSDOM(html,{
    url:options.callback?'https://family.invalid/parent/?code=opaque&state=callback':
      options.signedLaunch?'https://family.invalid/parent/?timestamp=test&nonce=test&signature=test':
      'https://family.invalid/parent/?woff.state=original#access_token=mock',
    runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w:Window){
      if(options.freshPair){
        const schedule=w.setTimeout.bind(w);
        w.setTimeout=((fn,ms,...args)=>schedule(fn,ms===2000?10:ms,...args)) as Window['setTimeout'];
      }
      Object.assign(w,{fetch,woff:{
        async init(config:unknown){
          initUrl=w.location.href;initState=w.document.readyState;
          expect(config).toEqual({woffId:'demo',scope:'openid user.profile.read',redirectUri:'https://family.invalid/parent/'});
          if(options.interrupt){
            w.dispatchEvent(new w.Event('blur'));
            Object.defineProperty(w.document,'hidden',{value:true,configurable:true});
            w.document.dispatchEvent(new w.Event('visibilitychange'));
            w.dispatchEvent(new w.Event('pagehide'));
            await Promise.resolve();
            expect(w.location.href).toBe(initUrl);
            expect(fetch).not.toHaveBeenCalled();
            w.dispatchEvent(new w.Event('pageshow'));
            Object.defineProperty(w.document,'hidden',{value:false,configurable:true});
            w.document.dispatchEvent(new w.Event('visibilitychange'));
          }
          if(options.initFailure)throw Error('private-sdk-message');
        },
        getOS:()=>options.os??'ios',isInClient:()=>options.client!==false,login,
        isLoggedIn:()=>options.loggedIn??!options.noAccess,
        getContext:()=>({availability:{scanQR:{permission:!options.scanDisabled}}}),scanQR,
        getIDToken:()=>{
          if(options.idThrows)throw Error('private-sdk-message');
          return options.invalidId?{}:options.missing?null:'raw-id';
        },
        getAccessToken:()=>{
          if(options.accessThrows)throw Error('private-sdk-message');
          return options.noAccess?null:options.emptyAccess?'':'raw-access';
        },
      }});
    },
  });
  shells.push(dom);
  const win=dom.window,doc=win.document as Document;
  await vi.waitFor(()=>expect(doc.querySelector('#status')?.textContent).not.toContain('しています'));
  const $=(s:string)=>doc.querySelector<HTMLElement>(s)!;
  const all=(s:string)=>[...doc.querySelectorAll<HTMLElement>(s)];
  const click=(s:string)=>$(s).click();
  const tap=(name:string)=>all('button').find(b=>b.textContent===name)!.click();
  return {fetch,scanQR,login,win,doc,$,all,click,tap,initUrl,initState};
}

describe('WOFF dashboard shell',()=>{
  it('shows the fixed conversation topics and home prompt on the Ao tab',async()=>{
    const ui=await launch({kotoba:true});
    ui.tap('あお');
    await vi.waitFor(()=>expect(ui.doc.body.textContent).toContain('「くるま」のことばよみ'));
    expect(ui.doc.body.textContent).toContain('おうちで1分（会話のタネ）');
    ui.tap('りく');
    expect(ui.doc.body.textContent).not.toContain('おうちで1分（会話のタネ）');
  });
  it('shows the compass only in individual tabs, and sets and clears the baseline through the parent API',async()=>{
    const result=await launch({cog:true,kake:true});
    expect(result.$('.cog')).toBeNull();
    expect(result.fetch.mock.calls.some(([path])=>path==='/parent-api/v2/cog')).toBe(false);
    result.tap('あお');
    await vi.waitFor(()=>expect(result.$('.cog').textContent).toContain('観察中'));
    const input=result.$('.cog input') as HTMLInputElement;
    input.value='2016-04';
    result.tap('保存');
    await vi.waitFor(()=>expect(result.all('.cog-marker')).toHaveLength(5));
    expect(result.$('.cog').textContent).toContain('保存しました');
    result.tap('設定を解除');
    await vi.waitFor(()=>expect(result.all('.cog-marker')).toHaveLength(0));
    result.tap('かけモン');
    expect(result.$('.cog').textContent).toContain('Phase 2 月1おまつり試練で計測開始予定');
    result.tap('いお');
    expect(result.$('.cog').textContent).toContain('7ジャンルのあそび経験');
    result.tap('りく');
    expect(result.$('.cog').textContent).toContain('ひらがな清音');
    result.tap('ふたり');
    expect(result.$('.cog')).toBeNull();
  });
  it('starts external login only on a fresh WOFF entry without either token',async()=>{
    const entry=await launch({client:false,missing:true,noAccess:true,signedLaunch:true});
    expect(entry.login).toHaveBeenCalledExactlyOnceWith({
      scope:'openid user.profile.read',redirectUri:'https://family.invalid/parent/',
    });
    expect(entry.win.location.search).toBe('');
    expect(entry.fetch).not.toHaveBeenCalled();
    for(const opening of [{client:false,callback:true},{client:true,signedLaunch:true}]){
      const result=await launch({...opening,missing:true,noAccess:true});
      expect(result.login).not.toHaveBeenCalled();
      expect(result.fetch).not.toHaveBeenCalled();
      expect(result.$('#status').textContent).toContain('E_TOKEN');
    }
  });
  it('pins one SDK, generates new CSP nonces, escapes public config and keeps the Japanese vocabulary aligned',async()=>{
    const a=viewerHtml('</script><img>'), b=viewerHtml('unused');
    const html=await a.text(),csp=a.headers.get('Content-Security-Policy')!;
    expect(csp).not.toContain('unsafe-');
    expect(csp.split('; ').find(rule=>rule.startsWith('connect-src'))).toBe([
      "connect-src 'self'",'https://auth.worksmobile.com/api/woff/apps/',
      'https://auth.worksmobile.com/api/woff/oauth2/v2.0/token',
      'https://auth.worksmobile.com/api/woff/oauth2/v2.1/profile',
      'https://jp1-auth.worksmobile.com/api/woff/oauth2/v2.1/profile',
      'https://dev.worksmobile.com/woff/api/permission/',
    ].join(' '));
    for(const resource of ['sdk.js','ios-extensions.js','non-ios-extensions.js']){
      expect(csp).toContain('https://static.worksmobile.net/static/wm/woff/edge/3.7.4/'+resource);
    }
    expect(csp).not.toMatch(/\*|torimochi|frame-src|worksapis\.com/);
    expect(csp).not.toBe(b.headers.get('Content-Security-Policy'));
    expect(html).toContain('https://static.worksmobile.net/static/wm/woff/edge/3.7.4/sdk.js');
    expect(html).not.toMatch(/<img>|launchTicket|localStorage|sessionStorage|getDecodedIDToken|innerHTML|console\./);
    expect(html).toContain(JSON.stringify(dashboardDomains));
    expect(html).toContain(JSON.stringify(dashboardThemes));
    expect(a.headers.get('cache-control')).toContain('no-store');
    expect(a.headers.get('referrer-policy')).toBe('no-referrer');
  });
  it('waits for load and sdk.init before scrubbing launch params, never persists or resends the raw credentials',async()=>{
    const {win,doc,fetch,initUrl,initState}=await launch();
    expect(initState).toBe('complete');
    expect(initUrl).toContain('woff.state=original#access_token=mock');
    expect(win.location.href).toBe('https://family.invalid/parent/');
    expect(fetch.mock.calls.map(([path])=>path)).toEqual([prefix+'session',prefix+'dashboard']);
    const [,session]=fetch.mock.calls[0], [,read]=fetch.mock.calls[1];
    expect(JSON.parse(session.body as string)).toEqual({idToken:'raw-id',accessToken:'raw-access'});
    expect(session).toMatchObject({method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'strict-origin'});
    expect(read).toMatchObject({method:'GET',headers:{Authorization:'Bearer ephemeral'}});
    expect(win.localStorage.length+win.sessionStorage.length).toBe(0);
    expect(doc.documentElement.textContent).not.toMatch(/raw-id|raw-access|ephemeral|private-run/);
    win.dispatchEvent(new win.Event('pagehide'));
    expect(doc.querySelector('#app')!.textContent).toBe('');
  });
  it('preserves an unsigned callback through transient init hides, posts AT only, and tolerates device clock skew',async()=>{
    const {win,fetch,initUrl,$}=await launch({missing:true,callback:true,interrupt:true,serverSkew:-60*60*1000});
    expect(initUrl).toContain('?code=opaque&state=callback');
    expect(win.location.href).toBe('https://family.invalid/parent/');
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({idToken:null,accessToken:'raw-access'});
    expect(fetch.mock.calls.map(([path])=>path)).toEqual([prefix+'session',prefix+'dashboard']);
    expect($('[data-twin="ao"]')).toBeTruthy();
    win.dispatchEvent(new win.Event('pagehide'));
    expect($('#app').children.length).toBe(0);
    expect($('#status').textContent).toContain('E_LEFT');
  });
  it.each([
    [{noAccess:true,client:false,os:'web'},'raw-id',null],
    [{emptyAccess:true,client:false,os:'web',loggedIn:false},'raw-id',null],
    [{accessThrows:true,loggedIn:false},'raw-id',null],
    [{idThrows:true,client:false,os:'web',loggedIn:false},null,'raw-access'],
    [{os:'web'},'raw-id','raw-access'],
  ] as const)('sends both fields once, independent of native platform and missing getters (%#)',async(opts,idToken,accessToken)=>{
    const {fetch,$,win}=await launch(opts);
    expect(fetch.mock.calls.map(([path])=>path)).toEqual([prefix+'session',prefix+'dashboard']);
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({idToken,accessToken});
    expect(fetch.mock.calls[1][1].headers).toMatchObject({Authorization:'Bearer ephemeral'});
    expect($('[data-twin="ao"]')).toBeTruthy();
    expect(win.localStorage.length+win.sessionStorage.length).toBe(0);
  });
  it.each([
    [{scanDisabled:true}],[{client:false,os:'web'}],[{noAccess:true}],
  ] as const)('offers manual code review without suggesting unavailable QR (%#)',async opts=>{
    const {fetch,scanQR,$,click,tap}=await launch({...opts,freshPair:true});
    expect($('[data-onboarding]').textContent).not.toContain('QR');
    click('[data-pair="ao"]');
    expect($('dialog').textContent).not.toContain('QR');
    ($('#code') as HTMLInputElement).value='abcdefgh';
    tap('連携内容を確認');
    expect($('dialog').textContent).toContain('FGH');
    expect(scanQR).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(2);
    tap('確認して承認する');
    await vi.waitFor(()=>expect($('[data-cumulative]')).toBeTruthy());
    expect(fetch.mock.calls.filter(([path])=>path===prefix+'pair/approve')).toHaveLength(1);
  });
  it.each([
    [{missing:true,noAccess:true},0,'E_TOKEN'],[{initFailure:true},0,'E_INIT'],
    [{idThrows:true,accessThrows:true},0,'E_TOKEN'],[{invalidId:true},0,'E_JWT_FMT'],
    [{missing:true,emptyAccess:true},0,'E_TOKEN'],
    [{client:false,noAccess:true,os:'web',status:401,diagnostic:'E_AUD'},1,'E_AUD'],
    [{status:401,diagnostic:'E_JWT_FMT'},1,'E_JWT_FMT'],[{status:401,diagnostic:'E_JWT_HDR'},1,'E_JWT_HDR'],
    [{status:401,diagnostic:'E_JWK_KID'},1,'E_JWK_KID'],[{status:401,diagnostic:'E_JWK_KEY'},1,'E_JWK_KEY'],
    [{status:401,diagnostic:'E_JWT_SIG'},1,'E_JWT_SIG'],[{status:401,diagnostic:'E_ATHASH'},1,'E_ATHASH'],
    [{status:401,diagnostic:'E_JWK_KEY_raw-id'},1,'E_SESSION'],
    [{status:403},1,'E_ALLOWLIST'],[{expired:true},1,'E_EXPIRED'],
    [{status:401,diagnostic:'E_scope_unsafe_raw-id'},1,'E_SESSION'],
    [{status:401,diagnostic:'E_SCOPE'},1,'E_SCOPE'],[{status:401,diagnostic:'E_AUD'},1,'E_AUD'],
  ] as const)(
    'fails closed with a fixed stage and no echoed private data (%#)',async(opts,calls,code)=>{
      const {fetch,$,win}=await launch(opts);
      expect(fetch).toHaveBeenCalledTimes(calls);
      expect($('#app').children.length).toBe(0);
      expect($('#status').textContent).toContain(code);
      expect($('#status').textContent).not.toMatch(/sensitive-provider-info|raw-id|private-sdk-message|raw-access/);
      expect(win.location.href).toBe('https://family.invalid/parent/');
    });
  it('guides first pairing, then displays the real first upload without replaying approval or reloading',async()=>{
    const {fetch,$,all,click,tap}=await launch({freshPair:true});
    expect($('[data-onboarding]').textContent).toContain('まだお子様の端末とつながっていません');
    expect(all('[data-onboarding] li')).toHaveLength(3);
    expect($('details[open]')).toBeTruthy();
    expect(all('[data-radar]')).toHaveLength(0);
    click('[data-pair="ao"]');
    ($('#code') as HTMLInputElement).value='abcdefgh';
    tap('連携内容を確認');tap('確認して承認する');
    await vi.waitFor(()=>expect(all('[data-radar] circle')).toHaveLength(3));
    expect(fetch.mock.calls.map(([p])=>p)).toEqual(['session','dashboard','pair/approve','dashboard','dashboard'].map(p=>prefix+p));
    expect($('[data-cumulative]').textContent).toContain('自力初回 12問');
    expect($('[data-cumulative]').textContent).toContain('別題で自力 3問');
    expect($('#対象ao').getAttribute('aria-pressed')).toBe('true');
    tap('りく');
    expect($('[data-onboarding]')).toBeTruthy();
    expect(all('[data-cumulative]')).toHaveLength(0);
  });
  it('keeps pre-update snapshots readable without fabricating lifetime evidence',async()=>{
    const {tap,all}=await launch({legacy:true});
    tap('あお');
    expect(all('[data-radar] circle')).toHaveLength(3);
    expect(all('[data-cumulative]')).toHaveLength(0);
  });
  it('clears rendered records immediately on refresh and stays closed on server-side revocation',async()=>{
    const {fetch,$,tap}=await launch();
    tap('あお');
    expect($('[data-radar]')).toBeTruthy();
    fetch.mockResolvedValueOnce(new Response(null,{status:403}));
    tap('記録を更新');
    expect($('#app').children.length).toBe(0);
    await vi.waitFor(()=>expect($('#status').textContent).toContain('表示できません'));
    expect($('#app').children.length).toBe(0);
  });
  it('cannot bring records back from a pending request after a pagehide',async()=>{
    const {fetch,win,$,tap}=await launch();
    let finish!:(response:Response)=>void;
    fetch.mockImplementationOnce(()=>new Promise<Response>(resolve=>{finish=resolve}));
    tap('記録を更新');
    win.dispatchEvent(new win.Event('pagehide'));
    finish(Response.json(fixture()));
    await new Promise(resolve=>setTimeout(resolve,0));
    expect($('#app').children.length).toBe(0);
    expect($('#status').textContent).toContain('表示を終了');
  });
  it('renders live selectors, gaps, 112 cell details, independent pilots and all period/lane choices without new API calls',async()=>{
    const {fetch,$,all,tap,click}=await launch();
    expect(all('[data-twin]')).toHaveLength(2);
    expect($('.pair').textContent).not.toMatch(/%|順位|Lv/);
    tap('あお');
    expect(all('[data-domain]')).toHaveLength(8);
    expect(all('[data-radar] circle')).toHaveLength(3);
    expect(all('[data-link]')).toHaveLength(1);
    expect(all('[data-day]')).toHaveLength(14);
    expect(all('[data-trend]')).toHaveLength(1);
    expect(all('.bar')).toHaveLength(3);
    tap('‹ 前日');
    expect($('.callout').textContent).toContain('記録なし');
    tap('翌日 ›');
    expect($('.callout').textContent).toContain('4 / 5');
    expect(all('[data-skill]')).toHaveLength(112);
    click('.domain-list button');
    expect($('#domain-quantities').hasAttribute('open')).toBe(true);
    click('[data-skill="count"][data-level="2"]');
    expect($('dialog').textContent).toContain('4 / 5');
    expect($('dialog').textContent).toContain(dashboardThemes.count[2]);
    tap('閉じる');
    tap('7日間');
    expect(all('[data-day]')).toHaveLength(7);
    for(const text of ['固定','重点練習']){
      tap(text);
      expect(all('[data-radar] circle')).toHaveLength(0);
    }
    tap('自動');
    expect(all('[data-radar] circle')).toHaveLength(3);
    tap('りく');
    expect(all('[data-radar] circle')).toHaveLength(0);
    expect(all('.bar')).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('rejects QR URLs, requires review and explicit replacement consent, submits slot + last displayed epoch once',async()=>{
    const {scanQR,fetch,$,tap,click}=await launch();
    click('[data-pair="ao"]');
    ($('#code') as HTMLInputElement).value='ABCD';
    scanQR.mockResolvedValueOnce({value:'https://untrusted.invalid/ABCDEFGH'});
    tap('QRコードを読み取る');
    await vi.waitFor(()=>expect($('#check').textContent).toContain('読み取れません'));
    expect(($('#code') as HTMLInputElement).value).toBe('ABCD');
    tap('QRコードを読み取る');
    await vi.waitFor(()=>expect(($('#code') as HTMLInputElement).value).toBe('ABCDEFGH'));
    tap('連携内容を確認');
    expect($('dialog').textContent).toContain('クラウド上の集計を削除');
    expect(fetch).toHaveBeenCalledTimes(2);
    tap('確認して承認する');
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(4));
    const [path,request]=fetch.mock.calls[2];
    expect(path).toBe(prefix+'pair/approve');
    expect(request.headers).toMatchObject({Authorization:'Bearer ephemeral'});
    expect(JSON.parse(request.body as string)).toEqual({slot:'ao',pairEpoch:3,code:'ABCDEFGH'});
  });
  it('keeps the review step if the native scanner returns before the WebView becomes visible',async()=>{
    const {scanQR,fetch,win,doc,$,tap,click}=await launch();
    const visible=(show:boolean)=>{
      Object.defineProperty(doc,'hidden',{configurable:true,value:!show});
      doc.dispatchEvent(new win.Event('visibilitychange'));
    };
    click('[data-pair="riku"]');
    scanQR.mockImplementationOnce(async()=>{
      visible(false);
      return {value:'ABCDEFGH'};
    });
    tap('QRコードを読み取る');
    await vi.waitFor(()=>expect(($('#code') as HTMLInputElement).value).toBe('ABCDEFGH'));
    visible(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(($('#code') as HTMLInputElement).value).toBe('ABCDEFGH');
  });
  it('supports manual approval, handles conflicts without blind resubmit, and never revokes on cancel',async()=>{
    const {fetch,$,tap,click}=await launch({conflict:true});
    click('[data-revoke="riku"]');
    tap('やめる');
    expect(fetch).toHaveBeenCalledTimes(2);
    click('[data-pair="riku"]');
    ($('#code') as HTMLInputElement).value='abcdefgh';
    tap('連携内容を確認');tap('確認して承認する');
    await vi.waitFor(()=>expect($('#status').textContent).toContain('最新の状態'));
    expect(fetch).toHaveBeenCalledTimes(4);
    click('[data-revoke="riku"]');
    tap('連携を解除する');
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(6));
    expect(fetch.mock.calls[4][0]).toBe(prefix+'pair/revoke');
    expect(JSON.parse(fetch.mock.calls[4][1].body as string)).toEqual({slot:'riku',pairEpoch:3});
  });
  it('covers, then revalidates manual code entry on app switch; clears it on server revocation',async()=>{
    const {fetch,win,doc,$,click}=await launch();
    const visible=(show:boolean)=>{
      Object.defineProperty(doc,'hidden',{configurable:true,value:!show});
      doc.dispatchEvent(new win.Event('visibilitychange'));
    };
    click('[data-pair="ao"]');
    ($('#code') as HTMLInputElement).value='ABC';
    visible(false);
    expect(doc.documentElement.classList.contains('covered')).toBe(true);
    visible(true);
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(($('#code') as HTMLInputElement).value).toBe('ABC');
    expect(fetch.mock.calls.at(-1)?.[0]).toBe(prefix+'dashboard');
    fetch.mockResolvedValueOnce(Response.json({code:'E_SESSION'},{status:401}));
    visible(false);visible(true);
    await vi.waitFor(()=>expect($('#status').textContent).toContain('E_SESSION'));
    expect($('#app').children.length).toBe(0);
    expect(fetch.mock.calls.every(([path])=>!path.includes('pair/'))).toBe(true);
  });
  it('never retries an approval when its response is lost',async()=>{
    const {fetch,$,click,tap}=await launch();
    click('[data-pair="ao"]');
    ($('#code') as HTMLInputElement).value='ABCDEFGH';
    fetch.mockRejectedValueOnce(new Error('private transport detail'));
    tap('連携内容を確認');tap('確認して承認する');
    await vi.waitFor(()=>expect($('#status').textContent).toContain('E_PAIR'));
    expect($('#status').textContent).not.toContain('transport');
    expect(fetch.mock.calls.slice(2).map(([p])=>p)).toEqual([prefix+'pair/approve',prefix+'dashboard']);
  });
});

describe('Kakemon in the same authenticated WOFF shell',()=>{
  it('leaves the twin landing alone and lazily renders the Kakemon projection and reservation',async()=>{
    const {fetch,tap,doc}=await launch({kake:true,invalidId:false});
    expect(fetch.mock.calls.map(x=>x[0])).not.toContain(prefix+'kake/dashboard');
    tap('かけモン');
    await vi.waitFor(()=>expect(doc.querySelector('.kake-heat tbody')?.children).toHaveLength(19));
    expect(doc.body.textContent).toContain('現在地：5の島');
    expect(doc.querySelector('.kake-heat td[title="5 × 3、初答 3 / 4"]')).toBeTruthy();
    expect(doc.querySelector('select')?.textContent).not.toContain('6の島');
    tap('次に遊ぶ島を予約');
    expect(fetch.mock.calls.find(x=>x[0]===prefix+'kake/resume/set')).toBeUndefined();
    tap('確定する');
    await vi.waitFor(()=>{
      const request=fetch.mock.calls.find(x=>x[0]===prefix+'kake/resume/set');
      expect(JSON.parse(String(request?.[1].body))).toEqual({slot:'kake',dan:5,pairEpoch:7,resetEpoch:0,revision:3,commandEpoch:9});
    });
    await vi.waitFor(()=>expect(doc.body.textContent).toContain('端末の反映はまだです'));
    tap('ふたり');
    expect(doc.querySelector('.kake-heat')).toBeNull();
  });
  it('does not show the unconfigured tab on existing installations',async()=>{
    const {doc}=await launch();
    expect(doc.body.textContent).not.toContain('かけモン');
  });
  it('never requests the Kakemon data after an unauthorized login',async()=>{
    const {fetch,doc}=await launch({kake:true,status:403});
    expect(doc.body.textContent).not.toContain('かけモン');
    expect(fetch.mock.calls.map(x=>x[0])).not.toContain(prefix+'kake/dashboard');
  });
});
