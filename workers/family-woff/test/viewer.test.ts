import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { viewerHtml } from '../src/viewer';
import { projectFamily } from '../../../src/family/project';
import { dashboardDomains, dashboardThemes } from '../../../src/learning/parentDashboardV101';
import { newPilotSave } from '../../../src/game/pilotProfiles';
import { recordParentAnalyticsObservation, recordParentAnalyticsCompletion } from '../../../src/game/parentAnalyticsV1';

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

type Options={client?:boolean;status?:number;expired?:boolean;missing?:boolean;conflict?:boolean};
async function launch(options:Options={}){
  const html=await viewerHtml('demo','ticket').text();
  const data=fixture();
  let initUrl='',initState='';
  const scanQR=vi.fn(async()=>({value:'ABCDEFGH'}));
  const fetch=vi.fn(async(path:string,init:RequestInit)=>{
    if(path===prefix+'session')return Response.json(
      {session:'ephemeral',expiresAt:Date.now()+(options.expired?-10:120000)},{status:options.status??200});
    if(path===prefix+'dashboard')return Response.json(data);
    return Response.json({ok:true},{status:options.conflict?409:200});
  });
  // Execute only the local shell. No resource loader, network, SDK or real secrets.
  const dom=new JSDOM(html,{
    url:'https://family.invalid/parent/?woff.state=original#access_token=mock',
    runScripts:'dangerously',
    beforeParse(w:Window){
      Object.assign(w,{fetch,woff:{
        async init(config:unknown){
          initUrl=w.location.href;initState=w.document.readyState;
          expect(config).toEqual({woffId:'demo',scope:'openid'});
        },
        getOS:()=> 'ios',isInClient:()=>options.client!==false,isLoggedIn:()=>true,
        getIDToken:()=>options.missing?null:'raw-id',getAccessToken:()=> 'raw-access',scanQR,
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
  return {fetch,scanQR,win,doc,$,all,click,tap,initUrl,initState};
}

describe('WOFF dashboard shell',()=>{
  it('pins one SDK, generates new CSP nonces, escapes launch data and keeps the Japanese vocabulary aligned',async()=>{
    const a=viewerHtml('</script><img>','</script><img>'), b=viewerHtml('unused','value');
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
    expect(html).not.toMatch(/<img>|localStorage|sessionStorage|\.login\(|getDecodedIDToken|innerHTML|console\./);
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
    expect(JSON.parse(session.body as string)).toEqual({launchTicket:'ticket',idToken:'raw-id',accessToken:'raw-access'});
    expect(session).toMatchObject({method:'POST',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'strict-origin'});
    expect(read).toMatchObject({method:'GET',headers:{Authorization:'Bearer ephemeral'}});
    expect(win.localStorage.length+win.sessionStorage.length).toBe(0);
    expect(doc.documentElement.textContent).not.toMatch(/raw-id|raw-access|ephemeral|private-run/);
    win.dispatchEvent(new win.Event('pagehide'));
    expect(doc.querySelector('#app')!.textContent).toBe('');
  });
  it.each([[{client:false},0],[{missing:true},0],[{status:403},1],[{expired:true},1]] as const)(
    'requires both raw tokens and server authorization (%#)',async(opts,calls)=>{
      const {fetch,$}=await launch(opts);
      expect(fetch).toHaveBeenCalledTimes(calls);
      expect($('#app').children.length).toBe(0);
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
    scanQR.mockResolvedValueOnce({value:'https://untrusted.invalid/ABCDEFGH'});
    tap('QRコードを読み取る');
    await vi.waitFor(()=>expect($('#check').textContent).toContain('読み取れません'));
    expect(($('#code') as HTMLInputElement).value).toBe('');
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
});
