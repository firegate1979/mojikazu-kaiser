// This script is part of the existing nonced shell. It never renders data as HTML.
export const kakeViewerCss=String.raw`
.kake-heatwrap{overflow:auto;max-width:100%;overscroll-behavior-inline:contain}
.kake-heat{min-width:23rem;text-align:center}
.kake-heat td,.kake-heat th{padding:.25rem;min-width:2rem;border:1px solid #dbe3eb}
.kake-heat [data-evidence=stable]{background:#0c655f;color:white}
.kake-heat [data-evidence=practice]{background:#ffe9b9;color:#382500}
.kake-heat [data-evidence=few]{background:#e7eff8;color:#172f4c}
.kake-heat td{font-variant-numeric:tabular-nums}
.kake-islands{display:grid;grid-template-columns:repeat(auto-fit,minmax(7rem,1fr));gap:.4rem}
.kake-islands span{padding:.35rem;border:1px solid #dbe3eb;border-radius:.6rem}
.kake-tools{flex-wrap:wrap;grid-template-columns:repeat(4,minmax(0,1fr))}
.kake-tools button{padding-inline:.4rem;min-width:0}
@media(max-width:25rem){.kake-tools{grid-template-columns:repeat(2,minmax(0,1fr))}}
.kake-select{max-width:100%;font:inherit;padding:.5rem;min-height:44px}
`;
export const kakeViewerClient=String.raw`
let kakeTimer,kakeUntil=0;
let kakeRecord=null,kakeMessage='',kakeBusy=false,kakeRequestGeneration=0,kakePeriod=14;
const kakeOps={add:'足し算',sub:'引き算',mul:'掛け算',div:'割り算'};
const kakeStates={pending:'端末の反映待ち',leased:'端末が確認中',acked:'端末へ反映済み',applied:'端末へ反映済み',cancelled:'取り消し済み',expired:'期限終了',rejected:'端末で適用できませんでした'};
const kakeNatural=(n,max=1e6)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const kakeDan=n=>Number.isSafeInteger(n)&&n>=1&&n<=19;
const kakeDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d);
const kakeStudy=(ind,total)=>total?'自力 '+ind+' / '+total:'未観測';
function kakeArray(v,n){return Array.isArray(v)?v.slice(0,n):[]}
function kakeHeat(heat){
  const values=new Map(kakeArray(heat,171).filter(e=>e&&kakeDan(e.dan)&&e.factor>=1&&e.factor<=9&&Number.isSafeInteger(e.factor)&&kakeNatural(e.observed)&&kakeNatural(e.firstTry)&&e.firstTry<=e.observed).map(e=>[e.dan+':'+e.factor,e]));
  const head=add(node('tr'),attrs(node('th','','段'),{scope:'col'}));
  for(let b=1;b<=9;b++)head.append(attrs(node('th','',String(b)),{scope:'col'}));
  const table=add(node('table','kake-heat'),node('caption','','九九1〜19段 × 1〜9'),add(node('thead'),head));
  const rows=node('tbody');
  for(let d=1;d<=19;d++){
    const row=add(node('tr'),attrs(node('th','',d+'の段'),{scope:'row'}));
    for(let b=1;b<=9;b++){
      const e=values.get(d+':'+b),total=e?.observed??0,ind=e?.firstTry??0;
      const state=!total?'none':total<3?'few':ind/total>=.8?'stable':'practice';
      const caption=d+' × '+b+'、'+(total?'初答 '+ind+' / '+total:'未観測')+(state==='few'?'、観察中':'');
      row.append(attrs(node('td','',total?ind+'/'+total:'—'),{'data-evidence':state,title:caption,'aria-label':caption}));
    }
    rows.append(row);
  }
  table.append(rows);
  return card(h('九九ヒートマップ'),note('数字は初答正答数／観測数。ヒント付きの初答を含むため、自力の割合ではありません。— は未観測。3問未満は観察中です。'),attrs(box('kake-heatwrap',table),{tabindex:0,'aria-label':'横スクロールできる九九の表'}));
}
function kakeFormulaLabel(raw){
  if(typeof raw!=='string'||raw.length>36)return '計算式';
  const match=raw.match(/^(?:(add|sub|mul|div)[:_])?(\d{1,3})(?:[:_,]|\s?([+×÷*−\/-])\s?)(\d{1,3})$/);
  if(!match)return '計算式';
  const symbol=match[1]?{add:'＋',sub:'−',mul:'×',div:'÷'}[match[1]]:(match[3]==='*'?'×':match[3]==='/'?'÷':match[3]||'');
  return match[2]+' '+symbol+' '+match[4];
}
function kakeSkills(ops){
  const valid=kakeArray(ops,4),panel=card(h('四則の練習'));
  for(const [key,title] of Object.entries(kakeOps)){
    const op=valid.find(x=>x?.op===key);
    const part=box('divider stack',sub(title+(kakeNatural(op?.level,key==='mul'||key==='div'?3:5)?'　Lv'+op.level:'')));
    for(const [type,label] of [['strengths','得意な式'],['gaps','次に練習する式']]){
      const list=node('ul');
      for(const f of kakeArray(op?.[type],3))if(f&&kakeNatural(f.observed)&&f.observed>=3&&kakeNatural(f.independent)&&f.independent<=f.observed){
        list.append(node('li','',kakeFormulaLabel(f.id)+'：'+kakeStudy(f.independent,f.observed)));
      }
      part.append(box('stack',node('strong','',label),list.children.length?list:note('判定に足りる記録がありません。')));
    }
    panel.append(part);
  }
  return panel;
}
function kakeTrend(snapshot){
  const valid=kakeArray(snapshot.days,14).filter(e=>e&&kakeDay(e.day)&&kakeNatural(e.observed)&&kakeNatural(e.independent)&&kakeNatural(e.supported)&&e.independent+e.supported<=e.observed);
  const daysBy=new Map(valid.map(e=>[e.day,e]));
  const pivot=Date.parse(snapshot.asOf+'T00:00:00Z');
  if(!kakeDay(snapshot.asOf)||!Number.isFinite(pivot))return card(h('日別のきろく'),note('日付の記録がありません。'));
  const days=Array.from({length:kakePeriod},(_,i)=>new Date(pivot-86400000*(kakePeriod-1-i)).toISOString().slice(0,10));
  const peak=Math.max(1,...days.map(d=>daysBy.get(d)?.observed??0));
  const series=svg('svg',{class:'chart',viewBox:'0 0 336 108',role:'img','aria-label':'自力正答と支援・誤答の日別棒グラフ。詳しい数は下の表。'});
  const table=add(node('table'),add(node('thead'),add(node('tr'),...['日付','自力','支援・誤答','観測'].map(x=>attrs(node('th','',x),{scope:'col'})))));
  const body=node('tbody');
  for(const [i,day] of days.entries()){
    const e=daysBy.get(day),step=336/kakePeriod,x=i*step+2,w=step-4,y=e?72*e.independent/peak:0,s=e?72*e.supported/peak:0;
    if(e){
      if(y)series.append(svg('rect',{x,y:80-y,width:w,height:y,fill:'#0c655f',rx:2}));
      if(s)series.append(svg('rect',{x,y:80-y-s,width:w,height:s,fill:'#b77910',rx:2}));
      if(!y&&!s)series.append(svg('line',{x1:x,x2:x+w,y1:80,y2:80,stroke:'#738499','stroke-width':2}));
    }else series.append(svg('line',{x1:x,x2:x+w,y1:80,y2:80,stroke:'#c7ced7','stroke-dasharray':'2 2'}));
    if(kakePeriod===7||i%2===0||i===days.length-1)series.append(svg('text',{x:x+w/2,y:100,'text-anchor':'middle','font-size':10},short(day)));
    body.append(add(node('tr'),attrs(node('th','',short(day)),{scope:'row'}),...['independent','supported','observed'].map(k=>node('td','',e?String(e[k]):'—'))));
  }
  table.append(body);
  return card(h('日別のきろく'),options({7:'7日',14:'14日'},kakePeriod,k=>{kakePeriod=Number(k)},'かけモン期間'),
    series,note('青緑＝自力正答、金＝支援・誤答。— は記録未着・未観測。'),add(node('details'),node('summary','','日別の数字'),table));
}
function kakeConfirm(action,payload,title,message){
  popup(title,close=>box('stack',p(message),box('row',button('確定する',()=>{if(kakeBusy||!live())return;close();void kakeLoad(action,payload)},'primary'),button('やめる',close))));
}
function kakePair(row){
  const revoke=()=>kakeConfirm('pair/revoke',{pairEpoch:row.pairEpoch},'かけモンの連携解除','クラウド上のかけモンの集計を削除します。端末内の記録は消えません。');
  const approve=()=>popup('かけモンの端末を連携',close=>{
    const input=attrs(node('input'),{type:'text',maxlength:8,autocapitalize:'characters',autocomplete:'off',spellcheck:false,'aria-label':'端末に表示された連携コード'});
    const check=attrs(note('手元のかけモンに表示されたコードだけを入力してください。'),{role:'status'});
    return box('stack',input,check,button('コードを確認',()=>{
      const code=input.value.trim().toUpperCase();
      if(!/^[A-Z0-9]{8}$/.test(code)){check.textContent='英数字8文字を入力してください。';return}
      close();kakeConfirm('pair/approve',{pairEpoch:row.pairEpoch,code},'手元の端末を確認','かけモン画面のコード末尾が「'+code.slice(-3)+'」であることを確認します。'+(row.paired?'今の連携を入れ替えます。':''));
    },'primary'));
  });
  const d=add(node('details','card'),node('summary','','かけモンの端末連携'),box('row',button(row.paired?'端末を入れ替える':'端末を連携する',approve)));
  if(row.paired)d.lastElementChild.append(button('連携解除',revoke,'danger'));
  d.open=!row.paired;return d;
}
function kakeIslands(row,snapshot){
  const islands=kakeArray(snapshot.islands,19).filter(s=>s&&kakeDan(s.dan));
  const title=n=>n+'の島';
  const panel=card(h('島の進み具合'),p(kakeDan(snapshot.currentDan)?'現在地：'+title(snapshot.currentDan):'現在地は未記録'),
    box('kake-islands',...islands.map(s=>node('span','',title(s.dan)+' '+(s.cleared?'クリア':s.unlocked?'解放済み':'未解放')))));
  const c=row.command;
  if(c&&kakeDan(c.dan)&&Object.hasOwn(kakeStates,c.state)){
    panel.append(p('再開予約：'+title(c.dan)+'（'+kakeStates[c.state]+'）'));
    if(c.state==='pending')panel.append(button('予約を取り消す',()=>kakeConfirm('resume/cancel',{id:c.id,pairEpoch:row.pairEpoch,resetEpoch:row.resetEpoch,commandEpoch:row.commandEpoch},'再開予約の取り消し','まだ端末が受け取っていない予約だけを取り消します。')));
  }
  if(c&&['pending','leased'].includes(c.state))return panel;
  const open=islands.filter(s=>s.unlocked===true);
  if(!open.length)return panel;
  const select=attrs(node('select','kake-select'),{'aria-label':'次に遊ぶ島'});
  for(const s of open)select.append(attrs(node('option','',title(s.dan)),{value:s.dan}));
  if(open.some(s=>s.dan===snapshot.currentDan))select.value=String(snapshot.currentDan);
  return add(panel,note('次の通常プレイで一度だけ反映します。24時間有効。プレイ中の画面や所持品は変更しません。'),
    box('row',select,button('次に遊ぶ島を予約',()=>{
      const dan=Number(select.value);
      if(open.some(s=>s.dan===dan))kakeConfirm('resume/set',{dan,pairEpoch:row.pairEpoch,resetEpoch:row.resetEpoch,revision:row.revision,commandEpoch:row.commandEpoch},
        title(dan)+'から再開','次に端末がオンラインで安全な画面を開いたとき、一度だけ移動します。');
    },'primary')));
}
function kakeContent(){
  const row=kakeRecord;
  if(!row)return card(h('かけモン'),note(kakeMessage||'端末の学習記録を確認します。'),button('かけモンの記録を取得',()=>void kakeLoad()));
  const snapshot=row.paired&&row.snapshot?.version===1?row.snapshot:null;
  const c=box('stack');
  if(kakeMessage)c.append(attrs(p(kakeMessage),{role:'status'}));
  if(snapshot){
    if(kakeDay(snapshot.asOf))c.append(note('集計日：'+snapshot.asOf));
    c.append(kakeIslands(row,snapshot),kakeHeat(snapshot.heatmap),kakeSkills(snapshot.ops),kakeTrend(snapshot));
  }else c.append(card(h(row.paired?'最初の記録を待っています':'かけモンは未連携です。'),p(row.paired?'学習端末でアプリを開き、連携状態を確認してください。':'学習端末の保護者画面で発行したコードを使います。')));
  return add(c,kakePair(row),button('かけモンの記録を更新',()=>void kakeLoad()));
}
function kakeFollow(){
  clearTimeout(kakeTimer);
  if(owner!=='kake'||closed||document.hidden||!kakeRecord?.paired||performance.now()>=kakeUntil||
      (kakeRecord.snapshot&&!['pending','leased'].includes(kakeRecord.command?.state)))return;
  kakeTimer=setTimeout(()=>{
    if(owner!=='kake'||closed||document.hidden||performance.now()>=kakeUntil)return;
    if(app.querySelector('dialog')||app.contains(document.activeElement)&&document.activeElement.tagName==='SELECT')return kakeFollow();
    void kakeLoad(null,null,true);
  },2500);
}
async function kakeLoad(action,payload,background=false){
  if(owner!=='kake'||kakeBusy||busy||!live())return;
  const seq=++kakeRequestGeneration;
  const previous=kakeRecord;
  kakeBusy=true;
  if(!background){
    kakeUntil=performance.now()+60000;
    kakeMessage=action?'変更を確認しています…':'学習記録を取得しています…';
    render();
  }
  try{
    if(action){
      try{
        if((await api('kake/'+action,{slot:'kake',...payload})).ok!==true)throw Error();
        kakeMessage=action==='resume/set'?'再開を予約しました。端末の反映はまだです。':action==='resume/cancel'?'予約を取り消しました。':action==='pair/approve'?'連携を承認しました。':'連携を解除しました。';
      }catch(e){kakeMessage=e===409?'状態が変わりました。最新の内容を確認してから再操作してください。':'変更を確認できませんでした。再操作前に最新の状態を確認してください。';}
    }else if(!background)kakeMessage='';
    const row=await api('kake/dashboard');
    if(!live()||owner!=='kake'||seq!==kakeRequestGeneration)return;
    if(typeof row?.paired!=='boolean'||!kakeNatural(row.pairEpoch,Number.MAX_SAFE_INTEGER))throw Error();
    if(!background||!app.querySelector('dialog'))kakeRecord=row;
  }catch{
    if(!background&&owner==='kake'&&!closed){kakeRecord=null;kakeMessage='かけモンの記録を取得できません。時間をおいて再確認してください。';}
  }finally{
    kakeBusy=false;
    if(owner==='kake'&&!closed&&seq===kakeRequestGeneration){
      if(!background||(previous!==kakeRecord&&(!previous||!kakeRecord||previous.revision!==kakeRecord.revision||previous.commandEpoch!==kakeRecord.commandEpoch||previous.pairEpoch!==kakeRecord.pairEpoch||previous.receivedAt!==kakeRecord.receivedAt)&&!app.querySelector('dialog')))render();
      kakeFollow();
    }
  }
}
`;
