import { kakeViewerClient, kakeViewerCss } from './kake-viewer';
import { cloudViewerClient, cloudViewerCss } from './v2/cloud-viewer';
// Public bootstrap shell only: all family data requires a verified server session.
// See https://developers.worksmobile.com/jp/docs/woff-guide and /woff-api.
// Deliberately independent of React, game storage, PWA routing and its SW.
const sdkBase='https://static.worksmobile.net/static/wm/woff/edge/3.7.4/';
const sdk=sdkBase+'sdk.js';
// SDK 3.7.4 injects one platform extension, then checks app context and
// permission. No wildcards, analytics beacon, messaging, picker or frame.
const sdkScripts=[sdk,sdkBase+'ios-extensions.js',sdkBase+'non-ios-extensions.js'];
const sdkConnections=[
  'https://auth.worksmobile.com/api/woff/apps/',
  'https://auth.worksmobile.com/api/woff/oauth2/v2.0/token',
  'https://auth.worksmobile.com/api/woff/oauth2/v2.1/profile',
  // SDK selects the exact production region encoded in supported tokens.
  'https://jp1-auth.worksmobile.com/api/woff/oauth2/v2.1/profile',
  'https://dev.worksmobile.com/woff/api/permission/',
];
function literal(value:unknown) {
  return JSON.stringify(value).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
}

export function viewerHtml(woffId:string,kakeEnabled=false,flags:{v2:boolean;io:boolean;cog?:boolean}={v2:false,io:false}):Response {
  const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const policy=[
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    "connect-src 'self' "+sdkConnections.join(' '), "style-src 'nonce-"+nonce+"'",
    "script-src 'nonce-"+nonce+"' "+sdkScripts.join(' '),
  ].join('; ');
  const html=`<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#102b46"><title>まなびの車窓｜モジカズ・カイザー</title>
<style nonce="${nonce}">${styles}${kakeViewerCss}${cloudViewerCss}</style>
<script defer src="${sdk}" charset="utf-8" referrerpolicy="no-referrer"></script></head>
<body><main><header><span aria-hidden="true">✦</span><h1>まなびの車窓</h1><small>保護者用</small></header>
<p id="status" role="status">LINE WORKS で確認しています…</p>
<div id="app"></div><noscript>JavaScript が必要です。</noscript></main>
<script nonce="${nonce}">(function(woffId, domains, themes, kakeEnabled, cloudV2, ioEnabled, cogEnabled) {
${client}
})(${literal(woffId)},${literal(domainNames)},${literal(themeInfo)},${literal(kakeEnabled)},${literal(flags.v2)},${literal(flags.io)},${literal(flags.cog===true)});</script>
</body></html>`;
  return new Response(html,{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
    'Referrer-Policy':'no-referrer','Content-Security-Policy':policy,'X-Frame-Options':'DENY',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
    'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive',
  }});
}

// Static, locale-only copies. Tests guard against drift; no client-supplied
// names, tips, examples, IDs, answers, or other free text are needed.
const domainNames = {
  quantities:'数と数量', language:'ことばと文字', discrimination:'見分ける', reasoning:'きまりと推理',
  geometry:'形と立体', position:'位置と道順', memory:'記憶と聞き取り', coordination:'手と目の協応',
} as const;
export const themeInfo = {
  count:      ['quantities','数える','積み木を二つと三つ置き、「合わせていくつ？」と数えてみましょう。'],
  pods:       ['quantities','数字と個数','紙に数字を書いて、その数だけ積み木を集めてみましょう。'],
  load:       ['quantities','ぴったりの数','箱におもちゃを三つ入れて、「ちょうどになった？」と確かめましょう。'],
  complement: ['quantities','十の組み合わせ','紙に十個の枠を描き、いくつか色を塗って空き枠を数えてみましょう。'],
  teens:      ['quantities','十といくつ','ストローを十本束ね、ばらの分も足して数えてみましょう。'],
  compose:    ['quantities','数を合わせる・分ける','同じ五個の積み木を二つのお皿に、いろいろな分け方で置いてみましょう。'],
  share:      ['quantities','同じ数ずつ','お人形にお皿を一枚ずつ。間隔を変えても数が同じか確かめましょう。'],
  cargo:      ['quantities','積んだ箱の数','積み木の下の段と上の段を、指で一緒に数えてみましょう。'],
  read:       ['language','ひらがなを読む','文字カードを並べ、自分の名前の最初の字を探してみましょう。'],
  word:       ['language','ことばを作る','絵を見ながら、文字カードを並べてその名前を作ってみましょう。'],
  mora:       ['language','音としりとり','「かめ」の最後の音を聞いて、「め」から始まるものを探しましょう。'],
  compare:    ['discrimination','比べる','長さが違うひもの端をそろえて、「どっちが長い？」と比べてみましょう。'],
  odd:        ['discrimination','仲間を見つける','絵を三枚並べ、「どれが仲間？ どうして？」と話してみましょう。'],
  pattern:    ['reasoning','並びのきまり','赤・青・赤・青の続きを並べたら、色を変えてもう一度。'],
  balance:    ['reasoning','天びんと重さ','ハンガーの両端に同じ袋をかけ、中身を一つずつ増やしてみましょう。'],
  shape:      ['geometry','形を見分ける','三角の紙を二枚合わせて四角にしたら、向きを変えて見てみましょう。'],
  tangram:    ['geometry','タングラム','紙の三角形を二枚使って、描いた輪郭にぴったり合わせてみましょう。'],
  bridge:     ['geometry','橋を組み立てる','積み木の台を左右に置き、間を渡れる橋を作ってみましょう。'],
  turntable:  ['geometry','立体の回転','おもちゃをくるりと回し、鏡に映したときとの違いを見てみましょう。'],
  fold:       ['geometry','折る・重ねる','紙を一度折って印をつけ、開くとどこにあるか一緒に見てみましょう。'],
  order:      ['position','何番目','おもちゃを並べ、手前を指しながら「前から何番目？」と聞いてみましょう。'],
  gridMap:    ['position','方眼と道順','紙にマス目を描き、矢印カードに合わせて駒を運んでみましょう。'],
  camera:     ['position','どこから見た形','積み木を前と後ろから撮り、「どこから見た写真かな？」と当てっこしましょう。'],
  maze:       ['position','迷路','地図に指で道を引き、分かれ道で止まって次の道を選んでみましょう。'],
  memory:     ['memory','場所と順番の記憶','コップの下におもちゃを隠し、どこに置いたか思い出してみましょう。'],
  story:      ['memory','お話を聞く','「りんごを箱に入れて」から始め、慣れたら次のお願いを一つ足してみましょう。'],
  trace:      ['coordination','なぞり書き','大きな線の始まりに印をつけ、そこから一緒に指でなぞってみましょう。'],
  dots:       ['coordination','点つなぎ','大きな点を三つ描いて、順番に指でつないでみましょう。'],
} as const;

const styles=String.raw`
*{box-sizing:border-box}
html.covered main,html.covered dialog{visibility:hidden}
:root{font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif;color:#152f47;background:#f4f6f4;line-height:1.65;--ink:#102b46;--line:#dbe4e7;--teal:#006b62;--dim:#486076;--tint:#e0f3eb}
body,h1,h2,h3,p{margin:0} body{background:linear-gradient(var(--ink) 8rem,transparent 8rem);min-height:100vh;overflow-wrap:anywhere}
main{width:min(100%,56rem);margin:auto;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(32px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
header,.row,.tools,.route,.legend,.period{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
header{padding:0 5px 12px;color:#fff}
header span{font-size:1.5rem;color:#ffc871} header small{margin-left:auto;color:#d6ecec}
h1{font-size:1.25rem;letter-spacing:.08em} h2{font-size:1.15rem} h3{font-size:1rem}
button,input,summary{font:inherit;color:inherit;min-height:44px;line-height:1.35;border-radius:12px}
summary{padding:12px 4px;font-weight:700}
button,summary{cursor:pointer;touch-action:manipulation}
button{border:1px solid var(--line);padding:8px 12px;font-size:.94rem;font-weight:700;background:#fff}
button[aria-pressed=true],.primary{background:var(--teal);border-color:var(--teal);color:#fff}
button:disabled{opacity:.55} button:active{filter:brightness(.94)}
:focus-visible{outline:3px solid #ac5900;outline-offset:2px}
input{border:2px solid #678194;padding:8px;width:100%;letter-spacing:.15em;text-transform:uppercase;font-size:1.15rem}
small,.note,.legend{font-size:.85rem;color:var(--dim)}
#status:not(:empty),.card,dialog{padding:clamp(14px,3.5vw,22px);background:white;border-radius:18px;border:1px solid var(--line);box-shadow:0 4px 14px #102b4608}
#status:not(:empty){margin-bottom:12px}
#app,.stack,.pair,.card,dialog[open]{display:grid;gap:14px;grid-template-columns:minmax(0,1fr);align-content:start}
.card{gap:12px}
.row,.tools{justify-content:space-between}
.row h2{flex:1 1 auto}
.tools{background:#fff;border-radius:16px;padding:5px;gap:4px}
.tools button{flex:1 0 auto;padding:6px;border-color:transparent}
.jump{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.jump button{padding:4px;font-size:.85rem;color:var(--teal)}
.sync{white-space:pre-line}
@media(min-height:34rem){
  .tools{position:sticky;top:max(4px,env(safe-area-inset-top));z-index:1;box-shadow:0 3px 12px #102b461a}
  html{scroll-padding-top:calc(70px + env(safe-area-inset-top))}
}
.period{gap:4px;background:#edf2f3;border-radius:14px;padding:3px}
.period button{flex:1;padding:5px;border-color:transparent;background:transparent}
.period button[aria-pressed=true]{color:var(--ink);background:#fff;box-shadow:0 2px 5px #2b42581a}
.callout{padding:14px;border-radius:12px;background:var(--tint);color:#134b47}
.callout h3{margin-bottom:5px}
.steps{padding-left:1.4rem;margin:0}.steps li+li{margin-top:.55rem}
.steps li::marker{font-weight:700;color:var(--teal)}
.lifetime{width:100%;height:14px;border-radius:5px}
.warn{background:#fff3dc;border-radius:12px;color:#764515;padding:10px 12px}
.danger{color:#9c363b;border-color:#e7bebe}
[data-twin=ao]{--paint:#1760a3} [data-twin=riku]{--paint:#89501a}
.ticket{border-top:4px solid var(--paint)}
.ticket h2{font-size:1.4rem;color:var(--paint)}
.train{width:110px;height:42px;color:var(--paint)}
.chart{width:100%;max-width:29rem;margin:auto;display:block}
.chart text{font-size:14px;fill:var(--ink);font-variant-numeric:tabular-nums}
.chart .axis{font-weight:700;cursor:pointer;outline-offset:-3px}
.chart .edge{stroke:var(--teal);stroke-width:3;stroke-linecap:round}
.chart circle{fill:var(--teal);stroke:#fff;stroke-width:1.5}
.chart .rail{stroke:#c3d5da;stroke-width:1;fill:none}
.chart .bar{fill:#2366a4}
.domain-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.domain-list button{display:grid;padding:9px;text-align:left;font-size:.88rem}
.domain-list small{font-weight:400}
.heat-group,.divider{border-top:1px solid var(--line);padding-top:6px}
.heat{display:grid;grid-template-columns:minmax(0,1fr) repeat(4,minmax(44px,13%));gap:4px;margin-bottom:6px;align-items:center;font-size:.84rem}
.heat span:not(:first-child){text-align:center;color:var(--dim)}
.mark{display:inline-grid;place-items:center;padding:0;position:relative;line-height:1;font:bold 1rem/1 sans-serif;background:#eff3f4;color:#526272;border:1px solid #dfe8eb;border-radius:10px}
.mark small{font-size:.68rem;position:absolute;bottom:3px;right:3px;color:inherit}
.legend .mark{min-height:23px;min-width:23px;margin-right:4px;border-radius:6px}
[data-state=stable]{background:var(--teal);color:white}
[data-state=transfer]{background:#c8e5fb;color:#1a4c79}
[data-state=supported]{background:#ffe3a8;color:#6d4103}
[data-state=few]{color:#564a80;background:#ede9f9}
[data-state=na]{background:white;border-style:dashed}
dl{margin:0} .totals{display:flex;flex-wrap:wrap;gap:6px}
.totals div{flex:1 0 auto;padding:8px;background:#f2f6f8;border-radius:10px}
dt{font-size:.8rem;color:var(--dim)} dd{margin:0;font-weight:700}
.route{list-style:none;padding:0;margin:0;gap:3px}
.route li{flex:1;text-align:center;min-width:16px;background:#f0f4f6;border-radius:6px;color:#495d6e}
.route .seal{background:#fff0ce;color:#805013}
table{border-collapse:collapse;font-size:.85rem;line-height:1.5;width:100%;font-variant-numeric:tabular-nums}
td,th{padding:6px 1px;border-bottom:1px solid var(--line);text-align:center}
dialog{width:min(92%,28rem);color:inherit;max-height:86vh;max-height:86dvh;overflow:auto;overscroll-behavior:contain}
dialog::backdrop{background:#102b4688}
dialog[open] .row:first-child{flex-wrap:nowrap}
@media(min-width:43rem){.pair{grid-template-columns:repeat(2,minmax(0,1fr))}.radar-body{display:grid;grid-template-columns:1.1fr 1fr;gap:16px;align-items:center}.ticket{grid-template-rows:auto auto auto 1fr auto}}
@media(max-width:22rem){main{padding-inline:8px}.card{padding:10px}.heat{gap:3px}.tools button{font-size:.84rem}.domain-list button{padding:7px}.period button{font-size:.87rem}}
@media(max-width:18rem){.heat{grid-template-columns:repeat(4,minmax(0,1fr))}.heat>:first-child{grid-column:1/-1}}
`;

// Plain browser code served in the nonced shell, never evaluated on the Worker.
// Do not stringify a compiled TS function: bundler helper names would leak in.
const client=String.raw`
'use strict';
document.currentScript?.remove();
const app=document.getElementById('app');
const notice=document.getElementById('status');
const names={ao:'あお',riku:'りく'};
const lanes={auto:'自動',fixed:'固定',focus:'重点練習'};
const marks={
  unseen:['·','記録なし'],few:['⁄','観察中'],supported:['手','一緒にできた'],
  transfer:['芽','別題で自力'],stable:['★','自力が安定'],na:['–','対象外・提示前']
};
const events={
  independent:'初めての自力',transfer:'別の問題で自力',stable:'自力が安定',
  world:'冒険の印を獲得',gate:'新しい扉が開通',guide:'ガイドの変更',recommended:'推奨レベルの変更'
};
// Only display codes from this fixed dictionary. Never echo provider messages,
// query strings, response bodies, account identifiers or exceptions.
const reasons=new Map([
  ['E_INIT','LINE WORKS を初期化できません。アプリから開き直してください。'],
  ['E_TIMEOUT','確認に時間がかかっています。通信を確認し、アプリから開き直してください。'],
  ['E_TOKEN','本人確認に必要な情報を取得できません。アプリから開き直してください。'],
  ['E_CONFIG','管理者に家族連携の設定の確認を依頼してください。'],
  ['E_SCOPE','管理者に WOFF の openid と user.profile.read 権限の確認を依頼してください。'],
  ['E_ORIGIN','正しいアプリのリンクから開き直してください。'],
  ['E_ALLOWLIST','このアカウントでは表示できません。'],
  ['E_SESSION','本人確認が完了しませんでした。LINE WORKS アプリから開き直してください。'],
  ['E_EXPIRED','閲覧期限が切れました。LINE WORKS アプリから開き直してください。'],
  ['E_DB','連携サービスに接続できません。しばらくしてから開き直してください。'],
  ['E_PROVIDER','LINE WORKS に接続できません。しばらくしてから開き直してください。'],
  ['E_LEFT','表示を終了しました。LINE WORKS アプリから開き直してください。'],
  ...['E_JWT_FMT','E_JWT_HDR','E_JWK_KID','E_JWK_KEY','E_JWT_SIG','E_ATHASH',
      'E_LAUNCH','E_ISS','E_AUD','E_EXP','E_USERINFO','E_SUB'].map(code=>
    [code,'LINE WORKS で本人を確認できません。管理者に診断コードをお知らせください。'])
]);
function fail(code){stop(reasons.get(code)+'（'+code+'）')}
let token='', expires=0, wallLimit=0, timer, closed=false, request, busy=false, generation=0;
let refresh, pollUntil=0, initializing=true;
let records=null, owner='both', period=14, lane='auto';
function node(tag,cls,text) {
  const e=document.createElement(tag);
  if(cls) e.className=cls;
  if(text!==undefined) e.textContent=text;
  return e;
}
function add(e,...kids){e.append(...kids);return e}
function attrs(e,obj){for(const [k,v] of Object.entries(obj))e.setAttribute(k,String(v));return e}
function svg(tag,a,text){
  const e=attrs(document.createElementNS('http://www.w3.org/2000/svg',tag),a);
  if(text!==undefined)e.textContent=text;
  return e;
}
const p=t=>node('p','',t), note=t=>node('p','note',t), h=t=>node('h2','',t), sub=t=>node('h3','',t);
const box=(cls,...kids)=>add(node('div',cls),...kids);
const card=(...kids)=>add(node('section','card'),...kids);
const button=(label,action,cls='')=>{
  const b=attrs(node('button',cls,label),{type:'button'});
  b.onclick=action;
  return b;
};
const short=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10));
const rate=r=>r==null?'—':Math.round(100*r)+'%';
const count=c=>c ? c.i+c.t+c.s : 0;
const label=(k,l)=>themes[k][1]+' · Lv'+l;
const recordsNote=(v)=>v.status==='partial'?'一部の記録のみ。内訳が確認できる問題を割合に含めています。':
  v.status==='empty'?'日付つきの記録はこれからです。':'';
function options(values,current,change,title,cls='period'){
  const group=attrs(box(cls),{role:'group','aria-label':title});
  for(const [k,t] of Object.entries(values)){
    group.append(attrs(button(t,()=>{
      if(String(current)!==k){
        change(k);render();
        document.getElementById(title+k)?.focus({preventScroll:true});
      }
    }),{id:title+k,'aria-pressed':String(current)===k}));
  }
  return group;
}
function popup(title,body){
  const previous=document.activeElement;
  const d=attrs(node('dialog'),{'aria-labelledby':'modal-title'});
  const close=()=>{
    d.close?.();
    d.remove();
    if(previous?.isConnected)previous.focus({preventScroll:true});
  };
  const top=attrs(h(title),{id:'modal-title',tabindex:-1});
  d.oncancel=e=>{e.preventDefault();close()};
  add(d,box('row',top,button('閉じる',close)),body(close));
  app.append(d);
  if(d.showModal)d.showModal(); else d.setAttribute('open','');
  top.focus();
}

function train(id){
  const t=svg('svg',{viewBox:'0 0 120 44',class:'train','aria-hidden':true});
  const route=id==='ao'?'M65 12H82Q89 12 96 19L111 31H65Z':'M65 12H94Q106 12 106 31H65Z';
  add(t,svg('circle',{cx:83,cy:19,r:19,fill:'#ffe3a8'}),
    svg('path',{d:'M1 40H119M4 14H11M2 21H9M5 28H10',stroke:'currentColor','stroke-width':2}),
    svg('rect',{x:14,y:12,width:48,height:19,rx:4,fill:'currentColor'}),svg('path',{d:route,fill:'currentColor'}));
  for(const x of [19,33,47,69,83])t.append(svg('rect',{x,y:17,width:9,height:6,rx:1,fill:'white'}));
  for(const cx of [22,54,73,96])t.append(svg('circle',{cx,cy:34,r:3,fill:'#20354b'}));
  return t;
}
function synced(row){
  if(!row.paired)return '端末は未連携です。';
  if(!row.snapshot&&row.receivedAt!=null)return '集計の保管期限が過ぎました。学習端末で同期を確認してください。';
  if(!row.snapshot||row.receivedAt==null)return '連携済み。学習端末からの初回同期を待っています。';
  const fmt=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return '集計日 '+row.snapshot.asOf+' まで\n受信 '+fmt.format(new Date(row.receivedAt))+'（日本時間）';
}
const stamp=row=>node('p','note sync',synced(row));
function view(row,n,mode){
  return row.paired && row.snapshot?.version===1 ? row.snapshot.views.find(v=>v.period===n&&v.lane===mode) : null;
}
function summary(id){
  const row=records[id],v=view(row,14,'auto');
  const a=attrs(add(node('article','card ticket'),box('row',h(names[id]),train(id)),stamp(row)),{'data-twin':id});
  if(!row.paired)return add(a,button(names[id]+'の連携方法を見る',()=>{owner=id;render()},'primary'));
  if(!v)return add(a,p('下の「端末の連携」で設定を確認できます。'));
  const f=v.strengths[0],latest=v.milestones.slice().reverse().find(m=>m.skill&&['independent','transfer','stable'].includes(m.kind));
  const recent=f?'「'+themes[f.kind][1]+'」で、自分の力で解けることが続いています。':
    latest?short(latest.day)+' '+themes[latest.skill][1]+'：'+events[latest.kind]:
    v.totals.i?'最初から自分で解けた問題がありました。':
    v.totals.t?'別の問題で自分の力を使えました。':v.totals.s?'手がかりと一緒に解けました。':'遊びながら、できることを見つけましょう。';
  return add(a,box('stack',sub('最近のできごと'),p(recent)),box('callout',sub('おうちで一緒に'),p(themes[v.focus][2])),
    button(names[id]+'の学びと記録を見る →',()=>{owner=id;period=14;lane='auto';render();document.getElementById('対象'+id).focus()},'primary'));
}

function stats(c){
  const n=count(c), dl=node('dl','totals');
  for(const [name,value] of [['自力初回',c.i+' / '+n],['別題で自力',c.t+'問'],['手がかりと',c.s+'問']]){
    dl.append(box('',node('dt','',name),node('dd','',n?value:'—')));
  }
  return dl;
}
function lifetime(data){
  const panel=attrs(card(h('これまでの学び'),note('期間や出題方法にかかわらず、端末に残る記録を集計しています。')),{ 'data-cumulative':'' });
  if(data.plays!=null)panel.append(sub('完走　累計 '+data.plays+' 回'));
  // The two generations of evidence can overlap. Never combine them, or
  // use their undated totals as observations in the recent radar/timeline.
  const bins=[['i','自力初回','#006b62'],['t','別題で自力','#4588b0'],['s','手がかり','#be7819'],['u','未解決','#806386'],['p','練習のみ','#92a4ad']];
  for(const [key,title] of [['history','見守りの記録（v10.1 以降）'],['engine','学習中の記録（v9 以降）']]){
    const counts=bins.map(([k])=>data[key].reduce((sum,item)=>sum+item[k],0));
    const total=counts.reduce((a,b)=>a+b,0);
    panel.append(sub(title));
    if(!total){panel.append(note('記録はまだありません。'));continue}
    const chart=svg('svg',{class:'lifetime',viewBox:'0 0 100 1',preserveAspectRatio:'none','aria-hidden':true});
    let x=0;
    bins.forEach(([, ,color],i)=>{
      const width=100*counts[i]/total;
      if(width)chart.append(svg('rect',{x,y:0,width,height:1,fill:color}));
      x+=width;
    });
    add(panel,chart,p(bins.map(([,name],i)=>name+' '+counts[i]+'問').join(' ／ ')));
  }
  return add(panel,note('同じ問題が両方の記録に含まれるため、足し合わせません。'));
}
function inspect(id,v,k,l){
  const c=v.skills.find(s=>s.kind===k).cells[l-1];
  popup(label(k,l),()=>{
    const body=box('stack',note(names[id]+' ／ '+v.period+'日間 ／ '+lanes[v.lane]),sub(marks[c.status][1]));
    if(c.previousStable)body.append(p('以前は自力が安定していました。今は観察中です。'));
    body.append(count(c)?stats(c):p('この条件の評価に使える記録はまだありません。'),
      box('callout',sub('おうちで一緒に'),p(themes[k][2])));
    return body;
  });
}
function findings(id,v){
  const pair=box('pair');
  for(const [field,title] of [['strengths','とくいなこと'],['support','次に一緒に試すこと']]){
    const section=card(h(title));
    if(!v[field].length)section.append(note('同じ条件の記録がそろうまで、ゆっくり観察しましょう。'));
    for(const f of v[field])section.append(
      button(label(f.kind,f.level)+' ›',()=>inspect(id,v,f.kind,f.level)),p(themes[f.kind][2]));
    pair.append(section);
  }
  return pair;
}
function heatmap(id,v){
  const groups=[];
  const expand=button('すべて開く',()=>{
    const open=groups.some(g=>!g.open);for(const g of groups)g.open=open;
  });
  const legend=box('legend');
  for(const [state,[icon,title]] of Object.entries(marks)){
    legend.append(add(node('span'),attrs(node('span','mark',icon),{'data-state':state,'aria-hidden':true}),title));
  }
  const panel=attrs(card(box('row',h('テーマとレベル'),expand),
    note('出題されたレベル別の記録です。マスを押すと内訳と家での遊び方が開きます。「前」は以前に自力が安定した記録です。'),
    legend),{'data-heatmap':''});
  for(const d of v.domains){
    const skills=v.skills.filter(s=>themes[s.kind][0]===d.id);
    const group=attrs(node('details','heat-group'),{id:'domain-'+d.id});
    groups.push(group);
    group.ontoggle=()=>{expand.textContent=groups.every(g=>g.open)?'すべて閉じる':'すべて開く'};
    add(group,node('summary','',domains[d.id]+'　'+skills.length+'種類'),
      box('heat',...['テーマ','Lv1','Lv2','Lv3','Lv4'].map(t=>node('span','',t))));
    for(const s of skills){
      const row=box('heat',node('strong','',themes[s.kind][1]));
      s.cells.forEach((c,i)=>{
        const [icon,status]=marks[c.status],l=i+1;
        const title=label(s.kind,l)+'、'+status+(c.previousStable?'、以前にできた':'');
        const b=attrs(button(icon,()=>inspect(id,v,s.kind,l),'mark'),{
          'data-state':c.status,'data-skill':s.kind,'data-level':l,'aria-haspopup':'dialog','aria-label':title});
        if(c.previousStable)b.append(node('small','','前'));
        row.append(b);
      });
      group.append(row);
    }
    panel.append(group);
  }
  return add(panel,note('「自力が安定」は同じ出題条件で直近5問中4問以上をガイドなしの初回で解き、3題材・2日・2回以上の学習機会がある場合。同じレベルでは記録の多い出し方を表示します。'));
}

// Only join adjacent *observed* axes. Neither the grid nor a missing point is a score.
function radar(v){
  const chart=svg('svg',{class:'chart',viewBox:'0 0 344 268',role:'img','data-radar':'',
    'aria-label':'領域ごとの自力初回率。'+v.domains.map(d=>domains[d.id]+' '+rate(d.rate)).join('、')});
  const point=(i,r)=>[172+Math.sin(i*Math.PI/4)*91*r,134-Math.cos(i*Math.PI/4)*91*r];
  for(const r of [.25,.5,.75,1])chart.append(svg('polygon',{class:'rail',points:v.domains.map((_,i)=>point(i,r).join(',')).join(' ')}));
  const controls=box('domain-list');
  const dots=v.domains.map((d,i)=>{
    const [x2,y2]=point(i,1),[x,y]=point(i,1.12),title=domains[d.id];
    const lines=i%4&&title.length>4?[title.slice(0,3),title.slice(3)]:[title];
    const axis=svg('g',{class:'axis','data-domain':d.id});
    const text=svg('text',{x,y:y-4-7*(lines.length-1),'text-anchor':i%4===0?'middle':x>172?'start':'end'});
    for(const [j,t] of [...lines,rate(d.rate)].entries())text.append(svg('tspan',{x,dy:j?16:0},t));
    const select=()=>{
      const g=document.getElementById('domain-'+d.id);
      g.open=true;
      g.querySelector('summary').focus({preventScroll:true});
      g.scrollIntoView?.({block:'start'});
    };
    axis.onclick=select;
    add(axis,svg('line',{class:'rail',x1:172,y1:134,x2,y2}),text);
    chart.append(axis);
    const total=v.skills.filter(s=>themes[s.kind][0]===d.id).length;
    const detail=d.observed+'/'+total+'種'+(d.level?'・Lv'+d.level+'中心':'');
    controls.append(add(button(title+' '+rate(d.rate),select),node('small','',detail)));
    return d.rate==null?null:point(i,d.rate);
  });
  dots.forEach((a,i)=>{
    const b=dots[(i+1)%dots.length];
    if(a&&b)chart.append(svg('line',{class:'edge','data-link':i,x1:a[0],y1:a[1],x2:b[0],y2:b[1]}));
  });
  for(const dot of dots)if(dot)chart.append(svg('circle',{cx:dot[0],cy:dot[1],r:5}));
  return card(h('8つの領域'),p('最初から自分で解けた割合です。領域を選ぶと、レベル別の記録が開きます。'),
    box('radar-body',chart,controls),
    note('同じ出し方で5問以上あるテーマの代表レベルを使い、テーマごとの割合を同じ重みで平均。記録が少ない領域に点は置きません。面積は総合点ではありません。'));
}

// The upper plot includes all completed plays. The second plot refers only to
// the selected lane. A small sample, gap or incomplete record breaks the line.
function timeline(v){
  const days=v.days,step=280/days.length;
  const peak=Math.max(1,...days.map(d=>d.status==='unknown'?0:d.plays??0));
  const chart=svg('svg',{class:'chart',viewBox:'0 0 352 222',role:'img','data-timeline':days.length,
    'aria-label':'上段は完了プレイ、下段は自力初回率。下に日付別の一覧があります。'});
  add(chart,svg('text',{x:4,y:14},'完了プレイ（回）'),svg('text',{x:4,y:112},'自力初回率（'+lanes[v.lane]+'）'));
  for(const [y,t] of [[36,peak],[88,0],[133,'100%'],[187,0]]){
    add(chart,svg('text',{x:49,y:y+5,'text-anchor':'end'},t),svg('line',{class:'rail',x1:54,x2:334,y1:y,y2:y}));
  }
  const detail=attrs(box('callout'),{role:'status'});
  let index=days.length-1;
  const details=[];
  const prev=button('‹ 前日',()=>details[index-1]?.());
  const next=button('翌日 ›',()=>details[index+1]?.());
  const rows=node('tbody');
  let last=null;
  days.forEach((d,i)=>{
    const x=54+(i+.5)*step, known=d.status!=='unknown';
    const plays=known?d.plays:null,practice=known?d.practice:null;
    const c=d.status==='covered'?d.counts:null,n=count(c);
    const percent=n>=5?c.i/n:null;
    const y=percent===null?null:187-54*percent;
    const g=svg('g',{'data-day':d.day});
    if(plays!==null){
      const height=Math.max(2,52*plays/peak);
      g.append(svg('rect',{class:'bar',x:x-.3*step,y:88-height,width:step*.6,height,rx:3}));
    }
    if(y!==null){
      if(last)g.append(svg('line',{class:'edge','data-trend':i,x1:last.x,y1:last.y,x2:x,y2:y}));
      g.append(svg('circle',{cx:x,cy:y,r:4.5}));
    }else if(n)g.append(svg('text',{x,y:165,'text-anchor':'middle'},n));
    last=y===null?null:{x,y};
    if(i===0||i===days.length-1||i===Math.floor(days.length/2))
      g.append(svg('text',{x,y:213,'text-anchor':'middle'},short(d.day)));
    const date=short(d.day)+(d.status==='partial'?'※':'');
    const info=()=>{
      index=i;prev.disabled=i===0;next.disabled=i===days.length-1;
      detail.replaceChildren(sub(date+'　'+(known?'完了 '+(plays??'—')+'回 ／ 専用練習 '+(practice??'—')+'問':'記録なし')));
      if(n)detail.append(p('自力初回 '+c.i+' / '+n+(n>=5?'（'+rate(percent)+'）':'')+'　別題 '+c.t+'　手がかり '+c.s));
      if(d.status==='partial')detail.append(note('一部の記録のみ残っています。'));
    };
    details.push(info);
    g.append(svg('rect',{x:x-.5*step,y:20,width:step,height:175,fill:'transparent'}));
    g.onclick=info;
    chart.append(g);
    const row=add(node('tr'),attrs(node('th','',date),{scope:'row'}));
    if(!known)row.append(attrs(node('td','','記録なし'),{colspan:5}));
    else for(const value of [plays,practice,n?c.i+'/'+n:null,n?c.t:null,n?c.s:null])row.append(node('td','',value??'—'));
    rows.append(row);
    if(i===days.length-1)info();
  });
  const table=add(node('table'),add(node('thead'),add(node('tr'),
    ...['日付','完了','練習','自力初回','別題','支援'].map(t=>attrs(node('th','',t),{scope:'col'})))),rows);
  const result=card(h('学びのリズム'),note('完了と専用練習は全出題方法の合計です。空欄は記録なし、短い横棒は0回。5問未満の日は率の代わりに問題数を表示します。'),
    chart,detail,box('row',prev,next),add(node('details'),node('summary','','日付ごとの内訳'),table,note('※ は一部の記録のみ。')));
  if(days.some(d=>d.criteriaChanged))result.append(note('課題の種類や難しさが変わると、割合も変わります。'));
  return result;
}
function journey(snapshot,v){
  const panel=card(h('できた日のメモ'));
  if(!v.milestones.length)panel.append(note('新しいできごとはまだありません。'));
  for(const m of v.milestones.slice().reverse())panel.append(
    p(short(m.day)+'　'+(m.skill?label(m.skill,m.level)+'　':'')+events[m.kind]));
  panel.append(sub('冒険の記録'));
  const stamps={cloud:['？','未開通'],frontier:['◎','次の世界'],historic:['◇','以前の印']};
  if(!snapshot.worlds.length)panel.append(note('冒険の記録がありません。'));
  for(const w of snapshot.worlds){
    const title=w.tour==='day'?'昼の本線':'夜のほしぞらごう';
    const seals=w.stops.filter(x=>x==='cleared'||x==='historic').length;
    const row=attrs(node('ol','route'),{'aria-label':title});
    w.stops.forEach((stop,i)=>{
      const [mark,text]=stop==='cleared'?[w.tour==='day'?'★':'☾','完走']:stamps[stop];
      row.append(attrs(node('li',stop==='cleared'?'seal':'',mark),{'aria-label':(i+1)+'番 '+text}));
    });
    add(panel,p(title+'　印 '+seals+' / '+w.stops.length),row);
  }
  if(snapshot.worlds.length===1)panel.append(note('夜のほしぞらごうは未開通です。'));
  return add(panel,note('◎ 次の世界　◇ 以前の印　？ 未開通'));
}
function individual(){
  const row=records[owner],v=view(row,period,lane);
  const panel=card(h(names[owner]+'の学び'),stamp(row));
  if(!v)return app.append(panel);
  add(panel,options({7:'7日間',14:'14日間'},v.period,k=>period=Number(k),'期間'),
    options(lanes,v.lane,k=>lane=k,'出題方法'));
  if(recordsNote(v))panel.append(node('p','warn',recordsNote(v)));
  panel.append(stats(v.totals),note('自力初回は、最初から自分で解けた問題の数です。別題で自力と手がかりを使った問題も分母に含めます。'));
  const c=v.totals;
  if(c.u||c.p||c.unknown)panel.append(note('割合の対象外：練習のみ '+c.p+'問、未解決 '+c.u+'問。レベル不明の'+c.unknown+'問はマスに含みません。'));
  const sections=[radar(v),timeline(v),heatmap(owner,v),journey(row.snapshot,v)];
  const jump=attrs(box('jump'),{role:'group','aria-label':'記録の見出しへ'});
  ['領域','成長','レベル','メモ'].forEach((title,i)=>{
    const heading=attrs(sections[i].querySelector('h2'),{tabindex:-1});
    jump.append(button(title,()=>{
      heading.focus({preventScroll:true});
      sections[i].scrollIntoView?.({block:'start'});
    }));
  });
  panel.append(jump);
  app.append(panel,sections[0],sections[1]);
  if(row.snapshot.cumulative)app.append(lifetime(row.snapshot.cumulative));
  if(lane==='auto')app.append(findings(owner,v));
  add(app,sections[2],sections[3]);
}

const validCode=value=>typeof value==='string'&&value.length===8&&/^[A-HJ-NP-Z2-9]{8}$/.test(value);
let scanning=false,scanSuspended=false,scanEnabled=false;
// In 3.7.4 the method can exist even with Scan QR disabled.
// Device hints are for optional native features only, never authentication.
function canScan(woff){
  try{
    return woff.isInClient()===true&&['ios','android'].includes(woff.getOS())&&
      typeof woff.scanQR==='function'&&woff.getContext()?.availability?.scanQR?.permission===true;
  }catch{return false}
}
function pair(slot,revoke){
  const {paired,pairEpoch}=records[slot];
  popup(names[slot]+'の端末'+(revoke?'を解除':paired?'を入れ替え':'を連携'),close=>{
    const body=box('stack');
    const explain=()=>{
      if(paired)body.append(node('p','warn','今の端末との連携を解除し、クラウド上の集計を削除します。端末の学習記録は消えません。'));
    };
    const confirm=code=>{
      body.replaceChildren();
      if(!revoke)add(body,p('手元の学習端末で「'+names[slot]+'」とコード末尾「'+code.slice(-3)+'」が一致することを確認してください。'),
        note('学びと冒険の集計を保護者の2人で共有します。回答の内容やセーブデータは送りません。'));
      explain();
      const submit=button(revoke?'連携を解除する':'確認して承認する',()=>{
        if(!submit.isConnected||busy||closed||!live())return;
        submit.disabled=true;
        close();
        void update(revoke?'pair/revoke':'pair/approve',revoke?{slot,pairEpoch}:{slot,pairEpoch,code});
      },revoke?'danger':'primary');
      add(body,submit,button('やめる',close));
    };
    if(revoke){confirm();return body}
    const input=attrs(node('input'),{id:'code',type:'text',placeholder:'英数字8文字',autocomplete:'off',
      autocapitalize:'characters',autocorrect:'off',spellcheck:false,maxlength:16,'aria-describedby':'check'});
    const check=attrs(note('コードを人に送らず、手元の端末だけを承認してください。'),{id:'check',role:'status'});
    const next=button('連携内容を確認',()=>{
      const code=input.value.trim().toUpperCase();
      if(!validCode(code)){check.textContent='コードをもう一度確認してください。';input.focus();return}
      input.value='';
      confirm(code);
      body.querySelector('button').focus();
    },'primary');
    add(body,attrs(node('label','','学習端末の「設定」に表示された連携コード'),{for:'code'}),input,check);
    if(scanEnabled){
      const scan=button('QRコードを読み取る',async()=>{
        if(scanning||!live())return;
        let timeout;
        scanning=true;scan.disabled=next.disabled=true;
        try{
          const result=await Promise.race([window.woff.scanQR(),new Promise((_,reject)=>{
            timeout=setTimeout(reject,20000);
          })]);
          if(!input.isConnected||!live())return;
          // No URLs, navigation, or automatic approval from QR content.
          if(!validCode(result?.value))throw Error();
          input.value=result.value;
          check.textContent='読み取りました。端末とコードが一致することを確認してください。';
        }catch{
          check.textContent='読み取れませんでした。8文字のコードを入力してください。';
        }finally{clearTimeout(timeout);scanning=false;scan.disabled=next.disabled=false}
      });
      body.append(scan);
    }
    body.append(next);
    return body;
  });
}
function needsGuide(){
  return owner==='both'?!records.ao.paired&&!records.riku.paired:!records[owner].paired;
}
function pairing(){
  const panel=add(node('details','card'),node('summary','','端末の連携'));
  panel.open=needsGuide();
  panel.append(note('お子さんごとに1台ずつ連携できます。端末の共有時も1人ずつ承認します。'));
  for(const [slot,title] of Object.entries(names)){
    const row=records[slot];
    const controls=box('row',attrs(button(row.paired?'端末を入れ替える':'端末を連携する',()=>pair(slot,false)),
      {'data-pair':slot,'aria-label':title+'の端末を'+(row.paired?'入れ替える':'連携する')}));
    if(row.paired)controls.append(attrs(button('解除',()=>pair(slot,true),'danger'),
      {'data-revoke':slot,'aria-label':title+'の連携を解除'}));
    panel.append(box('divider stack',sub(title+'　'+(row.paired?'連携済み':'未連携')),controls));
  }
  return panel;
}
function guide(){
  return attrs(card(h('まだお子様の端末とつながっていません'),
    add(node('ol','steps'),
      node('li','','遊ぶ端末で「保護者」からお子様を選び、「設定」→「LINE WORKS 家族グラフ連携」でコードを発行します。'),
      node('li','','下の「端末の連携」で同じお子様を選び、'+(scanEnabled?'QRコードを読み取るか、':'')+'英数字8文字を入力します。'),
      node('li','','名前とコードの末尾を確認して承認します。遊ぶ端末のアプリを開いたままにすると、これまでの記録が届きます。'))),
    {'data-onboarding':''});
}
${kakeViewerClient}
${cloudViewerClient}
function render(){
  if(!live()||!records)return;
  app.replaceChildren(options({both:'ふたり',...names,...(kakeEnabled?{kake:'かけモン'}:{}),...(ioEnabled?{io:'いお'}:{})},owner,k=>{
    owner=k;lane='auto';
    if(k==='kake'){clearTimeout(refresh);setTimeout(()=>{if(owner==='kake'){if(!kakeRecord)void kakeLoad();else kakeFollow()}},0)}else{clearTimeout(kakeTimer);followFirstUpload();}
    if(document.scrollingElement)document.scrollingElement.scrollTop=0;
  },'対象',kakeEnabled||ioEnabled?'tools kake-tools':'tools'));
  const report=reportCard(),devices=devicesPanel();
  const bridge=owner==='both'?null:homeBridgeCard(owner);
  if(bridge)app.append(bridge);
  if(report)app.append(report);
  const quit=()=>button('表示を終了',()=>{stop('表示を終了しました。');try{if(window.woff.isInClient())window.woff.closeWindow?.()}catch{}});
  if(owner==='kake'){app.append(kakeContent());mountCog(owner);if(devices)app.append(devices);app.append(quit());return}
  if(owner==='io'){app.append(ioContent());mountCog(owner);if(devices)app.append(devices);add(app,box('row',button('記録を更新',()=>void update()),quit()));return}
  if(owner==='ao'||owner==='riku'){
    const foundation=foundationCard(owner);
    if(foundation)app.append(foundation);
  }
  if(needsGuide())app.append(guide());
  else if(owner==='both')app.append(box('pair',summary('ao'),summary('riku')));
  else individual();
  if(owner!=='both')mountCog(owner);
  if(Object.values(records).some(waiting))app.append(box('callout',
    sub('最初の記録を待っています'),
    p('遊ぶ端末でアプリを開くと、これまでの記録が届きます。届かない場合は学習端末の「設定」で「承認を確認」または「今すぐ同期」を押し、ここで「記録を更新」を押してください。')));
  const leave=button('表示を終了',()=>{
    stop('表示を終了しました。');
    try{if(window.woff.isInClient())window.woff.closeWindow?.()}catch{}
  });
  if(devices)app.append(devices);
  add(app,pairing(),box('row',button('記録を更新',()=>void update()),leave),
    note('学習端末から届いた時点の集計です。最新の記録がないときは端末側で同期を確認してください。きそモードの予約は、学習端末の同期後に反映されます。'));
}

// Authenticated requests are same-origin, bearer only. Send an origin, never
// the original WOFF URL, even if the browser default referrer policy differs.
function live(){
  if(closed)return false;
  if(!token||performance.now()>=expires||Date.now()>=wallLimit){fail('E_EXPIRED');return false}
  return true;
}
function clear(){
  clearCog();
  for(const d of app.querySelectorAll('dialog'))d.close?.();
  for(const i of app.querySelectorAll('input'))i.value='';
  app.replaceChildren();
  records=null;
}
function stop(message){
  if(closed)return;
  closed=true;generation++;kakeRequestGeneration++;kakeRecord=null;kakeMessage='';token='';expires=0;
  clearTimeout(timer);clearTimeout(refresh);clearTimeout(kakeTimer);request?.abort();clear();
  notice.textContent=message;
}
async function api(path,payload,controller){
  if(closed||(path!=='session'&&!live()))throw Error();
  const ctl=controller??new AbortController();
  if(!controller)request=ctl;
  // Leave room for the server's bounded discovery + key + userinfo calls.
  const timeout=setTimeout(()=>ctl.abort(),path==='session'?22000:15000);
  try{
    const headers={Accept:'application/json'};
    if(payload)headers['Content-Type']='application/json';
    if(path!=='session')headers.Authorization='Bearer '+token;
    const response=await fetch((path.startsWith('v2/')?'/parent-api/':'/parent-api/v1/')+path,{
      method:payload?'POST':'GET',headers,body:payload?JSON.stringify(payload):undefined,
      mode:'same-origin',credentials:path==='session'?'same-origin':'omit',redirect:'error',cache:'no-store',signal:ctl.signal,
      referrer:location.origin+'/',referrerPolicy:'strict-origin'
    });
    if(!response.ok){
      if(path==='session'||response.status===403||response.status===401){
        let code;
        try{code=(await response.json()).code}catch{}
        if(!ctl.signal.aborted)fail(reasons.has(code)?code:response.status===403?'E_ALLOWLIST':'E_SESSION');
      }
      throw response.status;
    }
    return await response.json();
  }finally{
    clearTimeout(timeout);
    if(request===ctl)request=null;
  }
}
// Once a device is approved it still needs to see that approval and
// upload its first signed projection. Poll reads only, for at most 1 min.
const waiting=row=>row.paired&&!row.snapshot&&row.receivedAt==null;
function followFirstUpload(){
  clearTimeout(refresh);
  if(closed||owner==='kake'||document.hidden||!records||!Object.values(records).some(waiting)||performance.now()>=pollUntil)return;
  refresh=setTimeout(()=>{
    if(document.hidden||!live()||performance.now()>=pollUntil)return;
    if(app.querySelector('dialog'))return followFirstUpload();
    void update(null,null,true);
  },2000);
}
async function update(action,payload,background=false){
  if(busy||!live())return;
  const seq=++generation;
  clearTimeout(refresh);
  if(!background){
    // A user action always takes priority over an in-flight read.
    busy=true;request?.abort();clear();
    notice.textContent=action?'連携を確認しています…':'記録を受信しています…';
  }
  let message='';
  try{
    if(action)try{
      if((await api(action,payload)).ok!==true)throw Error();
      if(action==='pair/approve'){
        owner=payload.slot;period=14;lane='auto';
        message=names[owner]+'の連携を承認しました。';
        if(document.scrollingElement)document.scrollingElement.scrollTop=0;
      }else message=names[payload.slot]+'の連携を解除しました。';
    }catch(err){
      message=err===409?'コードの期限や連携状態が変わりました。最新の状態を確認してください。（E_PAIR）':
        '連携の変更を確認できません。再操作する前に連携状態を確認してください。（E_PAIR）';
    }
    if(!live()||seq!==generation)return;
    const result=await api('dashboard');
    if(!live()||seq!==generation)return;
    await cloudLoad();
    if(!live()||seq!==generation)return;
    for(const key of ['ao','riku']){
      const row=result[key];
      if(typeof row?.paired!=='boolean'||!Number.isSafeInteger(row.pairEpoch)||row.pairEpoch<0)throw Error();
      if(row.paired&&row.snapshot&&row.snapshot.version!==1)throw Error();
    }
    if(background){
      // Do not interrupt a QR/manual review or reset controls on unchanged polls.
      const sameDevices=Object.keys(names).every(id=>records[id].pairEpoch===result[id].pairEpoch&&
        records[id].paired===result[id].paired);
      if(sameDevices&&(app.querySelector('dialog')||Object.keys(names).every(id=>
        records[id].receivedAt===result[id].receivedAt&&!!records[id].snapshot===!!result[id].snapshot)))return;
    }else pollUntil=performance.now()+60000;
    records=result;
    notice.textContent=message;
    render();
  }catch{
    if(closed||seq!==generation)return;
    clear();
    notice.textContent=message+'記録を取得できませんでした。通信状態を確認してください。（E_DASHBOARD）';
    app.append(button('記録を再取得',()=>void update()));
  }finally{if(seq===generation){busy=false;followFirstUpload()}}
}
function armInit(){
  clearTimeout(timer);
  if(!closed&&!document.hidden)timer=setTimeout(()=>fail('E_TIMEOUT'),30000);
}
// Native authentication can briefly hide, blur or switch the WebView.
// No session exists yet. A later pagehide with a session must still wipe it.
window.addEventListener('pagehide',()=>{
  if(initializing){clearTimeout(timer);return}
  if(token)fail('E_LEFT');
});
window.addEventListener('pageshow',()=>{if(initializing)armInit()});
document.addEventListener('visibilitychange',()=>{
  document.documentElement.classList.toggle('covered',document.hidden);
  if(initializing){armInit();return}
  // Mobile native scanner may resolve before OR after the WebView resumes.
  if(document.hidden){scanSuspended=scanning;return}
  if(token&&live()&&!busy){
    if(scanning||scanSuspended)followFirstUpload();
    // A parent can switch back to the game to read the code. Revalidate
    // without discarding their input unless the binding has changed.
    else if(app.querySelector('#code'))void update(null,null,true);
    else void update();
  }
  scanSuspended=false;
});
// Optional SDK getters can fail independently. Never decode, coerce or
// silently discard a malformed credential in favor of the other one.
function sdkToken(read){
  let value;
  try{value=read()}catch{return null}
  if(value==null||value==='')return null;
  if(typeof value!=='string')throw Error();
  return value;
}
async function authorize(){
  const woff=window.woff;
  const launch=new URLSearchParams(location.search);
  // Start OAuth only on a fresh WOFF entry. A callback or clean page must
  // never start another navigation when its credentials are missing.
  const canLogin=['timestamp','nonce','signature'].every(key=>launch.has(key))&&
    !['code','state','error'].some(key=>launch.has(key))&&!location.hash;
  const scope='openid user.profile.read',redirectUri=location.origin+'/parent/';
  let stage='E_INIT';
  try{
    // The SDK needs its original first redirect (including fragment) until init settles.
    // Both scopes must be registered. SDK 3.7.4 uses this list for browser
    // authorization; the mobile app supplies its own tokens and ignores it.
    try{await woff.init({woffId,scope,redirectUri})}
    finally{history.replaceState(null,'',location.pathname)}
    if(closed)return;
    initializing=false;
    clearTimeout(timer);
    stage='E_JWT_FMT';
    let idToken=sdkToken(()=>woff.getIDToken());
    stage='E_TOKEN';
    let accessToken=sdkToken(()=>woff.getAccessToken());
    if(!idToken&&!accessToken){
      if(!canLogin||woff.isInClient()!==false||typeof woff.login!=='function')return fail('E_TOKEN');
      stage='E_INIT';
      initializing=true;
      notice.textContent='LINE WORKS のログイン画面を開いています。';
      armInit();
      woff.login({scope,redirectUri});
      return;
    }
    scanEnabled=!!accessToken&&canScan(woff);
    stage='E_SESSION';
    const started=performance.now(), wall=Date.now();
    const result=api('session',{idToken,accessToken});
    idToken=accessToken='';
    const session=await result;
    if(closed)return;
    const issued=session.issuedAt??wall;
    if(typeof session.session!=='string'||!session.session||!Number.isSafeInteger(session.expiresAt)||
       !Number.isSafeInteger(issued))return fail(stage);
    token=session.session;
    // Use the server's TTL, not the user's wall clock. Starting at request
    // time subtracts network/auth latency. The server rechecks every read.
    const ttl=Math.min(session.expiresAt-issued,5*60*1000);
    expires=started+ttl;
    wallLimit=wall+ttl; // some mobile monotonic clocks pause in deep sleep
    if(!live())return;
    timer=setTimeout(()=>fail('E_EXPIRED'),Math.max(0,expires-performance.now()));
    await update();
  }catch{fail(stage)}
}
document.documentElement.classList.toggle('covered',document.hidden);
armInit();
window.addEventListener('load',()=>{if(!closed)void authorize()},{once:true});
`;
