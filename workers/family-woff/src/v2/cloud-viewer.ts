import {ioCatalog,ioCategoryLabels,ioGameLabels} from './io-catalog';
import {ioDestinations} from './io-schema';

// Browser code for the nonced WOFF shell (string, never evaluated on the Worker).
// Renders only via textContent. Data comes from the authenticated v2 overview.
export const cloudViewerCss = String.raw`
.report .sec{border-top:1px solid var(--line);padding-top:8px;display:grid;gap:4px}
.report .line{white-space:pre-line;font-size:.92rem}
.report .night{color:var(--dim)}
.report .badge{display:inline-block;padding:2px 8px;border-radius:999px;background:#edf2f3;font-size:.8rem;color:var(--dim)}
.devices li{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)}
.devices ul{list-style:none;margin:0;padding:0}
.login{border:2px solid var(--line);border-radius:14px;padding:10px;display:grid;gap:8px}
.login[data-hint=yes]{border-color:var(--teal);background:var(--tint)}
.io-words{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}
.io-words span{display:grid;place-items:center;aspect-ratio:1;border-radius:10px;background:#f2f4f5;font-size:1.25rem;opacity:.45;border:1px solid var(--line)}
.io-words span[data-touch]{opacity:1;background:#fff}
.io-words span[data-top]{border:2px solid #e39b2d;background:#fff4dd}
.io-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.io-steps div{padding:8px;border-radius:12px;background:#f2f6f8;text-align:center}
.io-steps div[data-now]{background:var(--teal);color:#fff}
.io-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.io-cal span{padding:4px 2px;border-radius:8px;text-align:center;font-size:.78rem;background:#f2f4f5;color:var(--dim)}
.io-cal span[data-played]{background:#ffe3a8;color:#6d4103;font-weight:700}
.io-prizes{display:flex;flex-wrap:wrap;gap:6px}
.io-prizes span{padding:4px 8px;border-radius:999px;background:#f2f4f5;color:#8697a3}
.io-prizes span[data-open]{background:#dff3ea;color:#134b47;font-weight:700}
.io-bars div{display:grid;grid-template-columns:7rem 1fr 3rem;align-items:center;gap:6px;margin:4px 0}
.io-bars i{display:block;height:12px;border-radius:6px;background:#2366a4}
`;

export const cloudViewerClient = `const ioWords=${JSON.stringify(ioCatalog.map(([id,cat,name,pic]) => [id,cat,pic.startsWith('#') ? '🎨' : pic,name]))}; const ioCategories=${JSON.stringify(ioCategoryLabels)}; const ioGames=${JSON.stringify(ioGameLabels)}; const ioPlaces=${JSON.stringify(ioDestinations)};` + String.raw`
let cloud=null, loginHint=null;
// WOFF may forward the PWA's request ID directly (?dl=) or inside woff.state.
// Captured once in memory before the SDK cleans the URL; never stored.
(function(){
  try{
    const q=new URLSearchParams(location.search);
    let v=q.get('dl');
    const st=q.get('woff.state');
    if(!v&&st)v=new URLSearchParams(st.replace(/^[^?]*\?/,'')).get('dl');
    if(v&&/^[\w-]{24}$/.test(v))loginHint=v;
  }catch{}
})();
const cloudApps={kaiser:'モジカズ・カイザー（あお・りく）',kake:'かけモン（お姉ちゃん）',io:'いおくんのパンやさん（いお）'};
const cloudLabels={ipad:'iPad',iphone:'iPhone',android:'Android',mac:'Mac',windows:'Windows',other:'その他の端末'};
const reportStates={sent:'20:00 に LINE WORKS へ送信しました',uncertain:'20:00 の送信結果を確認できませんでした（再送はしません）',
  scheduled:'今夜 20:00 に LINE WORKS へ送信予定です',none:'きょうは まだ記録がありません（遊ばなかった日は送信しません）',
  checking:'送信の準備中です',posting:'送信中です',deferred:'送信を少し遅らせています',blocked:'送信先の確認ができず、送信しませんでした'};
const ioCats={animal:'どうぶつ',vehicle:'のりもの',food:'たべもの',color:'いろ',feeling:'きもち'};
const ioIdeas={animal:'絵本やおさんぽで「わんわん、どこかな？」と指さし遊び。鳴き声をまねっこしてみましょう。',
  vehicle:'窓の外やおもちゃで「でんしゃ、どれかな？」。見つけたら音を一緒に言ってみましょう。',
  food:'おやつのとき本物を指さして「これ、なあに？」。食べながら「もぐもぐ」。',
  color:'おうちで同じ いろの ものを一緒にさがしてみましょう（服・おもちゃ・食べもの）。',
  feeling:'絵本の表情を見て「うれしいかな？」。大人が表情をまねして見せるだけで十分です。'};
const ioPrizes=[['なかま','ぺんぎん'],['なかま','きつね'],['かざり','くろわっさん'],['なかま','ぶた'],['なかま','ねずみ'],['かざり','どーなつ'],
  ['なかま','らいおん'],['かざり','めろんぱん'],['かざり','ばげっと'],['かざり','ぷれっつぇる'],['かざり','かっぷけーき']];
const fmtTime=t=>t?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(t)):'—';
function cloudValid(r){
  return r&&typeof r==='object'&&Array.isArray(r.devices)&&Array.isArray(r.logins)&&r.report&&Array.isArray(r.report.report?.sections)&&r.enabled;
}
async function cloudLoad(){
  if(!cloudV2)return;
  try{const r=await api('v2/overview');cloud=cloudValid(r)?r:null}catch{cloud=null}
}
function reportCard(){
  if(!cloud)return null;
  const {day,state,report}=cloud.report;
  const panel=attrs(card(h('きょうのレポート '+short(day)),note(reportStates[state]??'')),{'data-report':state});
  panel.classList.add('report');
  if(!report.sections.length)return panel;
  if(['scheduled','blocked','deferred'].includes(state))panel.append(button('📨 きょうのレポートを今すぐ送る',sendReportNow));
  panel.append(p(report.headline));
  for(const s of report.sections){
    const sec=add(box('sec'),sub(s.title));
    for(const l of s.lines)sec.append(node('p','line'+(l.kind==='night'?' night':''),l.text));
    panel.append(sec);
  }
  return add(panel,note('LINE WORKS の 2人トークへは この内容が届きます（通知の冒頭は名前や成績を含まない中立文です）。'));
}
async function sendReportNow(){
  if(busy||!live())return;
  busy=true;
  let message='';
  try{
    const r=await api('v2/digest/send',{});
    message=String(r.result).startsWith('blocked:')?'LINE WORKS が送信を受け付けませんでした（未送信です。記録は残っています）。':r.result==='sent'?'LINE WORKS へ送信しました。':r.result==='nothing'?'送信するあたらしい記録はありません。':
      r.result==='skipped'?'すでに送信済みか、送信中です（二重には送りません）。':'今は送信できませんでした。少し待ってからもう一度ためしてください。';
  }catch{message='今は送信できませんでした。少し待ってからもう一度ためしてください。'}
  finally{busy=false}
  await update();
  if(message&&!closed)notice.textContent=message;
}
async function cloudAction(path,payload,done){
  if(busy||!live())return;
  busy=true;
  let message='';
  try{
    const r=await api(path,payload);
    if(r.ok!==true)throw Error();
    message=done;
  }catch(e){message=e===409?'状態が変わりました。最新の一覧を確認してください。（E_LOGIN）':'操作を確認できませんでした。一覧を更新してから操作してください。（E_LOGIN）'}
  finally{busy=false}
  await update();
  if(message&&!closed)notice.textContent=message;
}
function loginCodeForm(){
  const wrap=box('stack');
  const input=attrs(node('input'),{id:'login-code',type:'text',placeholder:'英数字8文字',autocomplete:'off',
    autocapitalize:'characters',autocorrect:'off',spellcheck:false,maxlength:16});
  const check=attrs(note('LINE WORKS を開けない端末は、端末に表示された 8文字コードで登録できます。'),{role:'status'});
  const go=button('コードで端末を追加',()=>{
    const code=input.value.trim().toUpperCase();
    if(!validCode(code)){check.textContent='コードをもう一度確認してください。';input.focus();return}
    input.value='';
    void cloudAction('v2/login/approve',{code},'端末を追加しました。ほかの端末とクラウドの記録はそのままです。');
  });
  add(wrap,attrs(node('label','','端末の「家族クラウド」に表示された 8文字コード'),{for:'login-code'}),input,check);
  if(scanEnabled)wrap.append(button('QRコードを読み取る',async()=>{
    try{const r=await window.woff.scanQR();if(validCode(r?.value)){input.value=r.value;check.textContent='読み取りました。端末の表示と一致するか確認してください。'}}
    catch{check.textContent='読み取れませんでした。8文字のコードを入力してください。'}
  }));
  return add(wrap,go);
}
function devicesPanel(){
  if(!cloud)return null;
  const panel=attrs(add(node('details','card devices'),node('summary','','📱 端末とログイン（家族クラウド）')),{'data-devices':''});
  panel.open=cloud.logins.length>0||!!loginHint;
  panel.append(note('1つのアプリに最大 '+cloud.maxDevices+' 台まで登録できます。新しい端末を登録しても、ほかの端末やクラウドの記録は消えません。'));
  if(cloud.logins.length){
    panel.append(sub('ログインを待っている端末'));
    for(const l of cloud.logins){
      const hinted=l.requestId===loginHint;
      const row=attrs(box('login'),{'data-login':l.requestId,'data-hint':hinted?'yes':'no'});
      add(row,p((hinted?'この端末から開きました：':'')+cloudLabels[l.label]+'・'+cloudApps[l.app]),
        note((l.hint?'端末のコード末尾「'+l.hint+'」　':'')+'受付 '+fmtTime(l.createdAt)+'（10分有効）'),
        box('row',attrs(button('この端末をログインする',()=>void cloudAction('v2/login/approve',{requestId:l.requestId},
          cloudLabels[l.label]+'（'+cloudApps[l.app]+'）を家族クラウドに登録しました。'),'primary'),{'data-approve':l.requestId}),
          button('拒否',()=>void cloudAction('v2/login/deny',{requestId:l.requestId},'ログインを拒否しました。'),'danger')));
      panel.append(row);
    }
  }else panel.append(note('お子さまの端末で「🔑 LINE WORKS で家族クラウドにログイン」を押すと、ここに表示されます。'));
  panel.append(add(node('details'),node('summary','','コードで追加する（LINE WORKS を開けない端末）'),loginCodeForm()));
  for(const app of ['kaiser','kake','io']){
    if(!cloud.enabled[app])continue;
    const list=cloud.devices.filter(d=>d.app===app);
    const ul=node('ul');
    for(const d of list){
      const li=add(node('li'),add(box('stack'),node('strong','',cloudLabels[d.label]+(d.legacy?'（以前からの連携）':'')),
        note('登録 '+fmtTime(d.createdAt)+'　最終同期 '+fmtTime(d.lastSeenAt))));
      li.append(attrs(button('解除',()=>popup('端末の解除',close=>add(box('stack'),
        p(cloudLabels[d.label]+'（'+cloudApps[app]+'）の登録を解除します。ほかの端末とクラウドの記録はそのままです。'),
        note('解除しても、その端末に残っている記録は消えません。'),
        button('解除する',()=>{close();void cloudAction('v2/device/revoke',{deviceId:d.id},'端末の登録を解除しました。')},'danger'),
        button('やめる',close))),'danger'),{'data-revoke-device':d.id}));
      ul.append(li);
    }
    panel.append(add(box('divider stack'),sub(cloudApps[app]+'　'+list.length+' / '+cloud.maxDevices+' 台'),
      list.length?ul:note('まだ登録された端末はありません。')));
  }
  return panel;
}
function foundationCard(owner){
  const f=cloud?.foundation?.[owner];
  if(!f)return null;
  const panel=card(h('きそサポート状況'));
  add(panel,p('あといくつ：'+f.fill.replace(/^あといくつ：?\s*/,'')),p('すうじ：'+f.numbers),p('ひらがな：'+f.kana),
    p('とくいな ひらがな：'+(f.familiar.join('・')||'記録待ち')),
    p('れんしゅう中の ひらがな：'+(f.practicing.join('・')||'記録待ち')));
  for(const [domain,label] of [['numbers','かず'],['kana','ひらがな']]){
    const c=f.controls[domain];
    const selected=c.status==='pending'?c.requested:c.mode;
    const controls=attrs(box('row'),{'role':'group','aria-label':label+' の きそモード'});
    for(const [mode,text] of [['auto','じどう'],['on','ON'],['off','OFF']]){
      const choice=button(text,()=>void cloudAction('v2/kaiser/foundation',{slot:owner,domain,mode},'きそモードを予約しました。'));
      choice.setAttribute('aria-pressed',String(mode===selected));
      choice.disabled=mode===selected;
      controls.append(choice);
    }
    add(panel,sub(label+' の きそモード'),controls);
    if(c.status)panel.append(node('p','note',c.status==='pending'?'配信待ち':'反映済み'));
  }
  return panel;
}
function ioContent(){
  const box1=box('stack');
  const v=cloud?.io?.snapshot;
  const panel=card(h('いおくん（いおくんのパンやさん）'),node('p','note sync',v?'受信 '+fmtTime(cloud.io.receivedAt)+'（日本時間）':'まだ記録が届いていません。いおくんの端末で「🔑 LINE WORKS で家族クラウドにログイン」をしてください。'));
  box1.append(panel);
  if(!v)return box1;
  const v2=v.version===2;
  const day=cloud.report.day;
  const today=v.days.find(d=>d.day===(v2?day:v.asOf));
  const catalog=v2?ioWords:ioWords.slice(0,40);
  const categories=v2?ioCategories:ioCats;
  if(v2){
    panel.append(sub('きょう'));
    if(cloud.io.today){
      panel.append(p(cloud.io.today.story));
      if(cloud.io.today.categories.length)panel.append(p(cloud.io.today.categories.map(c=>c.label+' '+c.words+'語').join('・')));
    }
    if(today)panel.append(p('きょうの あそび時間：約 '+today.minutes+' ふん'),
      p('ことば '+today.words+'ご・'+today.sessions+'セッション'+(today.asleep?'・おやすみ済み':'')));
    else panel.append(p('きょうは まだ あそんでいません。'));
  }else panel.append(sub('きょう'),p(today?'ことば '+today.words+'ご・パンどうぞ '+today.feed+'かい・ばあ '+today.peek+'かい（'+today.sessions+'セッション）'+(today.asleep?'・おやすみ済み':''):'きょうは まだ あそんでいません。'));
  const touched=Object.entries(v.words).sort((a,b)=>b[1]-a[1]);
  const top=new Set(touched.slice(0,5).filter(([,n])=>n>=3).map(([k])=>k));
  const words=card(h('ことば '+catalog.length+'語マップ'),note('ふれたことばに色がつきます。オレンジの枠は よく選んでいることば。正解率は出しません。'));
  for(const [cat,label] of Object.entries(categories)){
    const row=attrs(box('io-words'),{'aria-label':label});
    const list=catalog.filter(w=>w[1]===cat);
    if(!list.length&& !v2)continue;
    for(const [id,c,pic,name] of list){
      const n=v.words[id]??0;
      const cell=attrs(node('span','',pic),{title:name+(n?' '+n+'回':''),'aria-label':name+(n?'、'+n+'回':'、まだ')});
      if(n)cell.setAttribute('data-touch','');
      if(top.has(id))cell.setAttribute('data-top','');
      row.append(cell);
    }
    if(list.length) add(words,node('p','note',label+'　'+list.filter(w=>v.words[w[0]]).length+' / '+list.length),row);
  }
  const steps=card(h('かずのステップ（パンどうぞ）'));
  const stepBox=box('io-steps');
  [['1','1こ'],['2','2こ'],['3','3こ'],['4','3このうち2こ']].forEach(([k,t])=>{
    const d=add(box(''),node('strong','',t),node('small','',' '+(v.feed[k]??0)+'かい'));
    if(Number(k)===v.levels.feed)d.setAttribute('data-now','');
    stepBox.append(d);
  });
  add(steps,stepBox,note('色のついた段が いまの ステップです。数回の試行で「むずかしい」とは判断しません。'));
  const likes=card(h('あそびの好み（'+(v2?15:14)+'日）'));
  const bars=box('io-bars');
  const games=v2?Object.entries(ioGames):[['word','ことば'],['feed','パンどうぞ'],['peek','いないいないばあ']];
  const sums=Object.fromEntries(games.map(([k])=>[k,v.days.reduce((n,d)=>n+(v2?d.dom[k]:d[k]),0)]));
  const peak=Math.max(1,...Object.values(sums));
  for(const [k,t] of games){
    const bar=node('i');bar.style.width=Math.round(100*sums[k]/peak)+'%';
    bars.append(add(box(''),node('span','',t),add(box(''),bar),node('span','',sums[k]+'かい')));
  }
  likes.append(bars);
  if(v2){
    likes.append(sub('よく行くエリア'));
    for(const [key,label] of Object.entries(ioPlaces)){
      const visits=v.days.reduce((sum,d)=>sum+(d.visits[key]??0),0);
      likes.append(p(label+' '+visits+'かい'));
    }
  }
  const cal=card(h('14日カレンダー'));
  const grid=box('io-cal');
  const end=Date.parse(v.asOf+'T00:00:00Z');
  for(let i=13;i>=0;i--){
    const day=new Date(end-i*86400000).toISOString().slice(0,10),d=v.days.find(x=>x.day===day);
    const cell=node('span','',short(day)+(d&&d.sessions?' ●':''));
    if(d&&(d.sessions||(v2?Object.values(d.dom).some(Boolean):d.word||d.feed||d.peek)))cell.setAttribute('data-played','');
    grid.append(cell);
  }
  cal.append(grid);
  const prizes=card(h(v2?'ひらいたカプセル '+v.opened+'こ':'なかま・かざり（'+Math.min(11,v.opened)+' / 11）'));
  const list=box('io-prizes');
  ioPrizes.forEach(([kind,name],i)=>{const s=node('span','',kind+'：'+name);if(i<v.opened)s.setAttribute('data-open','');list.append(s)});
  prizes.append(list);
  const fresh=Object.keys(ioCats).find(c=>!ioWords.some(w=>w[1]===c&&v.words[w[0]]))??touched.map(([k])=>ioWords.find(w=>w[0]===k)?.[1]).find(Boolean)??'animal';
  const ideas=card(h('おうちでの あそびヒント'),box('callout',sub(ioCats[fresh]),p(cloud.io.today?.idea??ioIdeas[fresh])),
    note('写真なかまの画像は その端末の中だけに保存され、クラウドには送られません。'));
  return add(box1,words,steps,likes,cal,prizes,ideas);
}
`;
