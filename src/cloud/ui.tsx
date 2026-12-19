// Shared verbatim by the three apps: parent-screen cloud panel and the short
// "☁️ つづきを よみこみちゅう…" start indicator. Self-contained styles (cloud.css).
import { useEffect, useState } from 'react';
import type { CloudSave, CloudStatus } from './client';
import './cloud.css';

const fmt = (t?: number) => t ? new Intl.DateTimeFormat('ja-JP', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(t)) : '—';
const errors: Record<string, string> = {
  offline: 'インターネットに つながっていません。この端末に保存して、つながったら送ります。',
  missing: '家族クラウドの更新を待っています。それまでは この端末に保存します。',
  denied: 'ログインが拒否されました。', expired: 'ログインの受付時間（10分）が過ぎました。もう一度お試しください。',
  revoked: 'この端末の登録は解除されています。もう一度ログインしてください。',
  update: 'アプリを最新版に更新してください（ホーム画面から開き直すと更新されます）。',
  E_REGRESS: 'クラウドの記録を守るため、この端末の古い記録は端末内に退避しました。',
};

export function useCloudStatus(cloud: CloudSave) {
  const [status, setStatus] = useState<CloudStatus>();
  useEffect(() => {
    let live = true;
    const read = () => { void cloud.status().then(s => { if (live) setStatus(s); }); };
    read();
    const off = cloud.subscribe(read);
    return () => { live = false; off(); };
  }, [cloud]);
  return status;
}

/** Parent screen panel: 🔑 LINE WORKS login, code fallback, sync state. */
export function CloudPanel({cloud, names}: {cloud: CloudSave; names: Record<string, string>}) {
  const status = useCloudStatus(cloud);
  const [opened, setOpened] = useState(false);
  useEffect(() => { if (status?.device === 'active') void cloud.refreshDevices(); }, [cloud, status?.device]);
  if (!status) return null;
  if (!status.configured) return null;
  const state = status.server === 'missing' && status.device === 'none' ? 'missing' : status.device;
  // Unknown codes still say something (with the code for the parent to report), never fail silently.
  const error = status.error && (errors[status.error] ?? 'うまく つながりませんでした。少し待ってから、もう一度お試しください（' + status.error + '）。');
  return (
    <section className="cloud-panel" data-cloud-status={state} data-testid="cloud-panel" aria-label="家族クラウド">
      <h2>☁️ 家族クラウド（セーブの引き継ぎ）</h2>
      <p className="cloud-note">ログインした端末どうしで、つづきから遊べます。写真や呼び名・音の設定は送りません。</p>
      {state === 'none' && <>
        <button type="button" className="cloud-main" disabled={status.busy} data-testid="cloud-login"
          onClick={() => void cloud.login().then(r => { if (r) { setOpened(true); try { window.open(r.loginUrl, '_blank', 'noopener'); } catch { /* link below */ } } })}>
          🔑 LINE WORKS で家族クラウドにログイン
        </button>
        <p className="cloud-note">LINE WORKS の『まなびの車窓』が開いたら、「この端末をログインする」を押すだけです。この端末の記録も、ほかの端末の記録も消えません。</p>
      </>}
      {state === 'missing' && <p className="cloud-wait" data-testid="cloud-missing">{errors.missing}</p>}
      {state === 'pending' && <div className="cloud-pending" data-testid="cloud-pending">
        <p><b>LINE WORKS で承認してください</b></p>
        {status.loginUrl && <a className="cloud-main" href={status.loginUrl} target="_blank" rel="noopener noreferrer" data-testid="cloud-open">🔗 LINE WORKS をひらく{opened ? '（もう一度）' : ''}</a>}
        <p className="cloud-note">LINE WORKS を開けないときは、保護者のスマホの『まなびの車窓』→「端末とログイン」→「コードで追加」に、このコードを入力します。</p>
        <p className="cloud-code" data-testid="cloud-code" aria-label={'コード ' + (status.code ?? '').split('').join(' ')}>{status.code?.slice(0, 4)}-{status.code?.slice(4)}</p>
        <div className="cloud-row">
          <button type="button" onClick={() => void cloud.checkLogin()} data-testid="cloud-check">承認を確認</button>
          <button type="button" onClick={() => void cloud.cancelLogin()}>やめる</button>
        </div>
      </div>}
      {state === 'active' && <div className="cloud-active" data-testid="cloud-active">
        <p><b>✅ ログイン済み</b>{status.devices ? <span>（この家族の登録端末 {status.devices} / 16 台）</span> : null}{status.legacy ? <small>（以前の連携から自動で移行）</small> : null}</p>
        <ul className="cloud-slots">
          {Object.entries(status.slots).map(([slot, s]) => (
            <li key={slot} data-cloud-slot={slot}>{names[slot] ?? slot}：最終同期 {fmt(s.lastSync)}{s.deferred ? '（遊び終わったら反映）' : ''}{s.error && errors[s.error] ? '・' + errors[s.error] : ''}</li>
          ))}
        </ul>
        <div className="cloud-row">
          <button type="button" disabled={status.busy} onClick={() => void cloud.syncAll('manual')} data-testid="cloud-sync">☁️ いますぐ同期</button>
          <button type="button" className="cloud-sub" onClick={() => { if (confirm('この端末を家族クラウドからログアウトしますか？（この端末の記録は消えません）')) void cloud.logout(); }}>この端末をログアウト</button>
        </div>
      </div>}
      {error && state !== 'missing' && <p className="cloud-wait" role="status" data-testid="cloud-error">{error}</p>}
    </section>
  );
}

/** Shown while the cloud progress is pulled at start (≤ 1.5 s, then local). */
export function CloudLoading({show}: {show: boolean}) {
  if (!show) return null;
  return <div className="cloud-loading" role="status" aria-live="polite" data-testid="cloud-loading"><span>☁️</span> つづきを よみこみちゅう…</div>;
}
