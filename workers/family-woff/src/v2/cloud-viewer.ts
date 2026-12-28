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

.cog{border-top:4px solid #258678;display:grid;gap:12px}
.cog h2,.cog h3,.cog p{margin:0}
.cog h3{margin-top:8px}
.cog details{border-top:1px solid var(--line);padding:8px 0}
.cog summary{cursor:pointer;padding:4px 0}
.cog details[open] summary{margin-bottom:8px}
.cog-estimate{display:flex;gap:6px;justify-content:space-between;align-items:baseline;flex-wrap:wrap}
.cog-tier{font-size:.83rem;color:#145b56}
.cog-axis{position:relative;height:12px;border-radius:6px;background:#edf1f5;margin:8px 4px 2px}
.cog-band,.cog-zpd,.cog-open{position:absolute;height:100%;border-radius:6px;background:#278575;min-width:2px}
.cog-zpd{background:repeating-linear-gradient(125deg,#a4d8c8 0 4px,#e7f5f0 4px 8px)}
.cog-open{background:linear-gradient(to right,#278575,transparent)}
.cog-marker{position:absolute;top:-4px;bottom:-4px;width:2px;background:#4f3a89}
.cog-scale{display:flex;justify-content:space-between;color:var(--dim);font-size:.75rem}
.cog-map{display:grid;gap:8px}
.cog-map-row{display:grid;gap:3px}
.cog-stack{display:flex;overflow:hidden;height:8px;border-radius:5px;background:#e5eaee}
.cog-stack i:first-child{background:#278575}
.cog-stack i:nth-child(2){background:#e9b83d}
.cog-experience{display:grid;grid-template-columns:1fr;gap:5px;font-size:.86rem}
.cog-experience>div{display:grid;grid-template-columns:minmax(8rem,1fr) minmax(40px,1fr) auto;align-items:center;gap:6px}
.cog-experience i{display:block;height:7px;border-radius:5px;background:#407ca7}
.cog-setting{display:grid;gap:8px}
.cog-setting input{font:inherit;max-width:100%}
.cog-facts{font-size:.87rem;overflow-wrap:anywhere}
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
const reportStates={sent:'21:00 に LINE WORKS へ送信しました',uncertain:'21:00 の送信結果を確認できませんでした（再送はしません）',
  scheduled:'今夜 21:00 に LINE WORKS へ送信予定です',none:'きょうは まだ記録がありません（遊ばなかった日は送信しません）',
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
  if(owner==='ao')for(const line of f.kotobaToday??[])panel.append(p(line));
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

let cogProfiles=null,cogController=null,cogHidden=false,cogStatus='',cogSaving=false;
function clearCog(){
  cogController?.abort();cogController=null;cogProfiles=null;cogStatus='';cogSaving=false;cogHidden=false;
}
function cogAge(months){return Math.floor(months/12)+'歳'+months%12+'ヶ月'}
function cogBar(band,chron){
  const percent=m=>Math.max(0,Math.min(100,(m-12)*100/132));
  const bar=attrs(box('cog-axis'),{'aria-hidden':'true'});
  function span(cls,from,to){
    const line=node('i',cls);line.style.left=percent(from)+'%';line.style.width=(percent(to)-percent(from))+'%';bar.append(line);
  }
  if(band){
    const {lowMonths,highMonths,zpdHighMonths,ceilingMonths}=band;
    if(ceilingMonths!==null)span('cog-open',ceilingMonths,144);
    else{
      span('cog-band',lowMonths,highMonths);
      if(zpdHighMonths>highMonths)span('cog-zpd',highMonths,zpdHighMonths);
    }
  }
  if(Number.isInteger(chron)){
    const line=node('i','cog-marker');line.style.left=percent(chron)+'%';bar.append(line);
  }
  return add(box(''),bar,attrs(box('cog-scale',node('span','','1歳'),node('span','','6歳'),node('span','','12歳')) ,{'aria-hidden':'true'}));
}
function cogArea(area,chron){
  const band=area.band;
  const estimate=!band ? 'データ蓄積中' : band.ceilingMonths!==null ?
    cogAge(band.ceilingMonths)+'相当以上（現行課題の上限到達）' :
    cogAge(band.lowMonths)+'〜'+cogAge(band.highMonths)+'相当';
  const label={C:'観察中','B-':'★☆☆ 参考',B:'★★☆ 安定',A:'★★★ 初見確認済'}[area.tier];
  const main=box('cog-estimate',node('span','',estimate),node('span','cog-tier',label));
  const summary=add(node('summary'),node('strong','',area.label),main);
  if(band||Number.isInteger(chron))summary.append(cogBar(band,chron));
  const details=add(node('details'),summary);
  details.append(note((area.task ? area.task+' '+area.level+'・' : '')+'初回自力 '+area.independent+'/'+area.trials+'問'));
  if(band && band.zpdHighMonths>band.highMonths && band.ceilingMonths===null)
    details.append(note('ヒントや別題で届く目安 '+cogAge(band.zpdHighMonths)+'相当'));
  for(const text of area.context)details.append(note(text));
  if(area.novelN)details.append(note('初見ミッション '+area.novelN+'問'));
  if(area.transfer)details.append(note(area.transfer==='confirmed'?'✨ 初見課題への転移確認済':'📝 練習パターン先行・初見定着中'));
  if(area.facts.length){
    const facts=node('ul','cog-facts');
    for(const f of area.facts){
      const anchor=f.months ? '・暫定アンカー '+cogAge(f.months) : '';
      const measured=f.exactLevel ? '（あそんだレベル）' : '';
      const help=(f.transfer||f.supported) ? '・別題で回復 '+(f.transfer??0)+'／支援で到達 '+(f.supported??0) : '';
      facts.append(node('li','',f.label+' '+f.level+measured+'　初回自力 '+f.independent+'/'+f.trials+help+anchor));
    }
    details.append(facts);
  }
  details.append(p(area.tip));
  return details;
}
function cogMilestone(m){
  const stack=attrs(box('cog-stack'),{'aria-hidden':'true'});
  for(const n of [m.retained,m.practicing]){
    const bar=node('i');bar.style.width=(100*n/m.total)+'%';stack.append(bar);
  }
  const counts=m.id==='words' ? '接触 '+m.practicing+'/'+m.total+'語' :
    '定着 '+m.retained+'・練習中 '+m.practicing+'・未確認 '+(m.total-m.retained-m.practicing);
  return box('cog-map-row',node('strong','',m.label),stack,note(counts));
}
function cogExperience(items){
  const max=Math.max(1,...items.map(e=>e.rounds));
  return box('cog-experience',...items.map(e=>{
    const bar=attrs(node('i'),{'aria-hidden':'true'});bar.style.width=(100*e.rounds/max)+'%';
    return box('',node('span','',e.label),box('',bar),node('span','',e.rounds+'回'+(e.level===null?'':' · L'+e.level)));
  }));
}
function cogCard(profile){
  const setting=add(node('details'),node('summary','','📅 実月齢ライン設定（生年月 YYYY-MM・ご夫婦専用非公開）'));
  const input=attrs(node('input'),{type:'month',min:'2015-01',max:'2030-12',required:true,autocomplete:'off','aria-label':'生年月（YYYY-MM）'});
  input.value=profile.birthYm??'';
  const status=attrs(note(cogSaving?'保存しています…':cogStatus),{role:'status'});
  if(cogStatus||cogSaving)setting.open=true;
  const save=button('保存',()=>{
    if(!input.reportValidity())return;
    if(!/^(?:201[5-9]|202[0-9]|2030)-(?:0[1-9]|1[0-2])$/.test(input.value)){
      status.textContent='生年月は YYYY-MM で入力してください。';return;
    }
    void loadCog({slot:profile.slot,birthYm:input.value});
  });
  const reset=button('設定を解除',()=>void loadCog({slot:profile.slot,birthYm:null}));
  save.disabled=cogSaving;input.disabled=cogSaving;reset.disabled=cogSaving||!profile.birthYm;
  setting.append(box('cog-setting',input,box('row',save,reset),status));
  const body=add(box('cog-private'),setting);
  if(Number.isInteger(profile.chronMonths)){
    const age=profile.chronMonths,edge=age<12||age>144?'（表示範囲の端にマーカー）':'';
    body.append(note('紫の線　実月齢 '+cogAge(age)+edge));
  }
  if(profile.foundationModes){
    const modes={auto:'自動',off:'オフ',on:'オン'};
    body.append(note('きそモード　かず '+modes[profile.foundationModes.numbers]+'・もじ '+modes[profile.foundationModes.kana]));
  }
  if(profile.areas.some(a=>a.band))body.append(note('緑の帯は自力到達の範囲、しまの帯はヒントや別題で届く目安です。'));
  for(const area of profile.areas)body.append(cogArea(area,profile.chronMonths));
  for(const label of profile.planned)body.append(note(label+' · Phase 2 月1おまつり試練で計測開始予定'));
  if(profile.style||profile.playPlanningMs||profile.notes?.length||profile.kakeTiming){
    const reflection=add(node('details'),node('summary','','遊びの進め方と声かけ'));
    if(profile.style)reflection.append(p(profile.style));
    if(profile.playPlanningMs)reflection.append(note('ふだんの遊びで観察後に触り始めるまでの目安 '+(profile.playPlanningMs/1000).toFixed(1)+'秒'));
    if(profile.kakeTiming){
      reflection.append(p('通常バトルでヒントなしの初回正答にかかった時間'));
      for(const group of profile.kakeTiming.groups)
        reflection.append(note(group.label+' '+(group.meanMs/1000).toFixed(1)+'秒（'+group.n+'問）'));
      const ratio=profile.kakeTiming.sizeRatio;
      if(ratio!==null)reflection.append(note('6〜9の段と2〜5の段の時間差の目安 '+ratio.toFixed(2)+'倍'));
    }
    for(const item of profile.notes??[]){
      reflection.append(p(item.label+'（'+item.count+(item.opportunities===null?'件':'/'+item.opportunities+'回')+'）'),note(item.tip));
    }
    body.append(reflection);
  }
  body.append(sub('学習・カリキュラム到達マップ'),box('cog-map',...profile.milestones.map(cogMilestone)));
  if(profile.experience)body.append(sub('7ジャンルのあそび経験'),cogExperience(profile.experience));
  if(profile.grades){
    const rows=profile.grades.map(m=>{
      const status=m.retained===m.total?'定着':m.retained+m.practicing?'練習中':'未確認';
      return box('cog-estimate',node('span','',m.label),node('span','cog-tier',status));
    });
    body.append(sub('学年配当の目安'),box('cog-map',...rows));
  }
  body.append(note('※標準化対面検査やIQ数値ではなく、遊びの初回自力通過に基づく年齢相当レンジ（文献暫定アンカーv1）です。'));
  return body;
}
function paintCog(){
  const panel=app.querySelector('.cog');
  if(!panel)return;
  if(cogHidden){panel.remove();return}
  const profile=cogProfiles?.find(p=>p.slot===owner);
  const title=h('🧭 そだちの羅針盤');
  const version=note('発達・認知プロファイル v1');
  panel.replaceChildren(title,version,profile?cogCard(profile):cogStatus?
    box('row',note(cogStatus),button('再取得',()=>void loadCog())):note('記録を確認しています…'));
}
async function loadCog(settings){
  if(cogController||!live())return;
  const ctl=new AbortController();cogController=ctl;cogSaving=!!settings;cogStatus='';paintCog();
  try{
    const r=await api(settings?'v2/cog/settings':'v2/cog',settings,ctl);
    if(ctl.signal.aborted||!live())return;
    if(!Array.isArray(r.profiles)||r.profiles.length!==4)throw Error();
    cogProfiles=r.profiles;
    if(settings)cogStatus=settings.birthYm===null?'設定を解除しました。':'保存しました。';
  }catch(e){
    if(ctl.signal.aborted||closed)return;
    if(e===404)cogHidden=true;
    else cogStatus=settings?'設定を保存できませんでした。':'羅針盤の記録を取得できませんでした。';
  }finally{
    if(cogController===ctl){cogController=null;cogSaving=false;paintCog()}
  }
}
function mountCog(slot){
  if(!cogEnabled||cogHidden||slot==='both')return;
  const panel=card();panel.classList.add('cog');app.append(panel);paintCog();
  if(!cogProfiles&&!cogStatus)void loadCog();
}
`;
