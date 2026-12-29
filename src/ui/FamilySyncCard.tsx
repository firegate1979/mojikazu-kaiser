import { useEffect, useRef, useState } from 'react';
import { pilotInfo, type PilotId } from '../game/pilotProfiles';
import { familySync, type FamilyStatus } from '../family/sync';
import { PairingQr } from '../familyPairingQr';
import './FamilySyncCard.css';

const labels={
  disabled:'未設定',unsupported:'利用できません',unlinked:'未連携',
  pending:'承認待ち',active:'連携中',revoking:'解除手続き中',
};
const hints:Record<NonNullable<FamilyStatus['issue']>,string>={
  storage:'端末の保存設定と空き容量を確認してください。ゲームの記録は変更していません。',
  local:'保存済みの記録を確認できません。データを消さず、ゲームを開き直してから同期してください。',
  offline:'オフラインです。接続が戻ったら、このアプリを開いてください。',
  auth:'端末の日時と連携先を確認してください。自動送信を停止しています。',
  conflict:'端末とクラウドの記録が一致しません。保護者アプリで連携端末を確認してください。',
  schema:'記録の形式に対応していません。アプリを更新して再度同期してください。',
  service:'通信できませんでした。接続を確認して、もう一度お試しください。',
  revoked:'コードの期限切れ、または保護者側で連携が解除されました。',
};
const time=(ms:number)=>new Date(ms).toLocaleString('ja-JP',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});

/** Only the parent's selected card can display a code. The foreground
 * app watches pending approvals independently of this card's lifetime. */
export function FamilySyncCard({slot}:{slot:PilotId}) {
  const [status,setStatus]=useState<FamilyStatus|undefined>(familySync.origin ? undefined : {state:'disabled'});
  const [busy,setBusy]=useState(false);
  const working=useRef(false);
  const [review,setReview]=useState(false);
  const [copy,setCopy]=useState('');
  const [now,setNow]=useState(Date.now);
  const alias=pilotInfo[slot].alias;
  const state=status?.state;
  const expired=!!status?.expiresAt && now>=status.expiresAt;
  const code=expired ? undefined : status?.code;

  useEffect(()=>{
    if (!familySync.origin) return;
    let token=0;
    const refresh=async(id:PilotId)=>{
      if (id!==slot) return;
      const seq=++token, latest=await familySync.status(slot);
      if (seq===token) { setStatus(latest);setNow(Date.now()); }
    };
    const off=familySync.subscribe(refresh);
    void refresh(slot);
    return ()=>{++token;off();};
  },[slot]);
  useEffect(()=>{
    if (state!=='pending' || expired || !status?.expiresAt) return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,status.expiresAt-Date.now()+50));
    return ()=>clearTimeout(timer);
  },[slot,state,expired,status?.expiresAt]);
  useEffect(()=>{setReview(false);setCopy('');},[state,code,status?.binding]);

  async function run(action:()=>Promise<void>) {
    if (working.current) return;
    working.current=true;setBusy(true);
    try { await action(); }
    finally { working.current=false;setBusy(false); }
  }
  async function copyCode() {
    if (!code) return;
    try { await navigator.clipboard.writeText(code);setCopy('コピーしました。'); }
    catch { setCopy('コードを長押ししてコピーしてください。'); }
  }

  return <section className="pd-panel pd-family" data-family-slot={slot} data-family-state={state}
    aria-label={alias+'の家族連携'}>
    <div className="pd-row">
      <h3>LINE WORKS 連携（学びのグラフ通知）</h3>
      <span className="pd-tag" role="status">{state?labels[state]:'確認中'}</span>
    </div>
    {state==='disabled' ? <p className="pd-note">家族用の送信先は未設定です。この端末だけに記録します。</p> :
      state==='unsupported' ? <p className="pd-note">端末の安全な鍵保存、または連携先を確認できません。同期は行いません。</p> :
      status && <>
        <p className="pd-note">送信先：<bdi>{familySync.origin}</bdi></p>
        {state==='unlinked' && <>
          <p>「{alias}」のこれまでの学びの集計と冒険の進み具合を、保護者ふたりに共有します。おなまえ・解答内容・セーブデータ本体は送りません。</p>
          <ol>
            <li>記録のある端末で「{alias}」のコードを発行します。</li>
            <li>LINE WORKS で同じ子を選び、QR またはコードで承認します。</li>
            <li>このアプリに戻ると自動で送信します。「最終同期」が出たら完了です。</li>
          </ol>
          <p className="pd-note">もう一人の記録は別に連携します。</p>
          <button type="button" className="pd-button pd-primary" data-family-start="" disabled={busy}
            onClick={()=>run(()=>familySync.start(slot))}>{alias}の連携コードを発行</button>
        </>}
        {state==='pending' && <>
          <p>LINE WORKS の「{alias}」でコードを読み取るか入力して承認してください。承認前は学習記録を送りません。</p>
          <p className="pd-note">承認後はこのアプリを開いてください。これまでの集計を自動で送ります。新しく遊ぶ必要はありません。</p>
          {code && status.expiresAt ? <div className="pd-family-token">
            <PairingQr code={code}/>
            <div className="pd-stack">
              <code data-family-code="">{code}</code>
              <button type="button" className="pd-button" onClick={copyCode}>コードをコピー</button>
              <span className="pd-note" role="status">{copy || time(status.expiresAt)+'まで有効'}</span>
            </div>
          </div> : <p>有効期限を過ぎました。承認を確認するか、取り消して再発行してください。</p>}
          <button type="button" className="pd-button pd-primary" data-family-confirm="" disabled={busy}
            onClick={()=>run(()=>familySync.confirm(slot))}>承認を確認</button>
        </>}
        {state==='active' && <>
          <div className="pd-row">
            <p data-family-receipt="" role="status">{status.receivedAt?'最終同期：'+time(status.receivedAt):
              status.issue?'初回の同期はまだ完了していません':'承認済み。これまでの集計を同期中です…'}</p>
            {status.pending && <span className="pd-tag">送信待ち</span>}
          </div>
          <p className="pd-note">遊んだ記録を保存すると自動で同期します。アプリを閉じたときの送信待ちは、次に開くと再開します。通知が有効な場合は、その日の同期済みの学習を夕方にまとめてお知らせします。</p>
          <button type="button" className="pd-button pd-primary" data-family-sync="" disabled={busy}
            onClick={()=>run(()=>familySync.sync(slot,true))}>今すぐ同期</button>
        </>}
        {state==='revoking' ? <>
          <p>この端末からの記録送信は停止中です。解除を完了するまで、保護者側に前の集計が残ることがあります。</p>
          <button type="button" className="pd-button" disabled={busy}
            onClick={()=>run(()=>familySync.unlink(slot,status.binding))}>解除を再試行</button>
        </> : (state==='active'||state==='pending') && (review ?
          <div className="pd-stack" role="group" aria-label="連携解除の確認">
            <p>「{alias}」の連携を解除しますか？ クラウドの集計を消し、この端末のゲーム記録は残します。送信済みの通知は消えません。</p>
            <div className="pd-row">
              <button type="button" className="pd-button" disabled={busy} onClick={()=>setReview(false)}>やめる</button>
              <button type="button" className="pd-button" disabled={busy} data-family-unlink-confirm=""
                onClick={()=>run(()=>familySync.unlink(slot,status.binding))}>解除する</button>
            </div>
          </div> : <button type="button" className="pd-button" data-family-unlink="" disabled={busy}
            onClick={()=>setReview(true)}>{state==='pending'?'コードを取り消す':'連携を解除…'}</button>)}
      </>}
    {status?.issue && <p role="alert">{hints[status.issue]}</p>}
  </section>;
}
