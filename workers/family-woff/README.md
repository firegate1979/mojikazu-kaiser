# 家族グラフ連携・v10.2.2

v10.1をベースにしたオプトイン機能です。Workerはゲーム本体の静的配信と別オリジンに置きます。医療用アカウント・DB・アクセスログと共用しないでください。公開リポジトリにアカウントID、ルームID、秘密鍵、学習記録を置きません。

## 機能と制約

- 保護者の設定から一度だけ登録します。IndexedDBの非抽出P-256鍵と短命コードを使い、認証済み保護者がWOFFで承認します。QRはコードのみを含み、URL、恒久トークン、学習記録は含みません。
- 未連携時、この機能による通信はありません。ゲームの通常のアセット取得とは別です。登録・通信が失敗してもローカル学習を優先します。登録後は保存済みの投影のみをキューに入れ、起動・復帰・オンライン復帰などで再送します。閉じたiPhone／iPadの定時同期は保証しません。
- `/parent/` はデータを含まない画面だけ返します。OAuthの戻りURLは公式SDKの初期化完了まで保持し、閲覧・ペアリングの権限はWorkerのAPIで判定します。IDトークンは公式テナントのJWKSによるRS256署名、発行者、ClientAppのID（WOFF IDとは別）、発行・有効期限と、固定2名の内部ユーザーIDに照合します。アクセストークンがない場合もこの照合で認証します。両トークンがある場合は公式userinfoの同一ユーザー確認も行い、不正なIDトークンをアクセストークン経由で救済しません。アクセストークンしかない場合は、有効なLINE WORKS起動証明を一度だけ消費したうえで、`openid` 付きアクセストークンを公式userinfoで確認します。userinfoのみではアプリのaudienceが返らない場合があるためです。メール、表示名、OS名で本人判定しません。
- 端末で保持する短命閲覧トークンはメモリのみ。サーバーはそのハッシュを既存の家族専用D1に保存し、別Workerインスタンスでも同じ期限・設定で照合します。LINE WORKS自体をログアウトさせたりSDKの保存領域を直接操作したりしません。OSの復帰・OAuth中断・期限切れで区別できる診断コードを表示し、トークン・アカウントID・学習記録・プロバイダの原文は診断に載せません。
- 日次は日本時間20:00、その日の新しい学習が受信済みの場合だけです。固定ルーム、テナント、ルーム種別、全ページの人間参加者を投稿直前に照合します。Flexは中立文と固定WOFFリンクのみ。管理者のアーカイブ、照合と送信の間の参加者変更、転載を完全には防げません。
- 学習端末がオンラインかつ起動中なら、保護者の承認を前面・復帰時に確認し、保存済みの累積データを次の学習を待たずに送ります。未着時はWOFFに案内を出します。集計には以前の版から端末に残る記録のみを含め、消えたデータや記録前の成績は作りません。直近集計と通算、記録方式の異なる累積値は合算しません。初回一括同期は夜の通知の新規学習に含めません。
- 一人につき主端末は一つ。同じ端末に二人分の登録は可能です。複数端末の累計は合算しません。移行前に旧ホーム画面PWAとオリジンを残し、二人の履歴と未送信を確認。遠隔練習予約は対象外です。

## セットアップ（以下は管理者の作業手順であり、今回のローカル検証では実施しません）

1. 家族用の独立テナントを推奨。同じテナントに所属する内部2アカウントとBotだけの新規複数人トークを用意します。既存の1対1・組織・グループの部屋は使いません。監査とアーカイブ方針を確認してください。
2. `workers/family-woff/` で `wrangler.toml.example` を未追跡の `wrangler.toml.local` にコピーします。設定例の値を非公開の設定へ書き込みます。既存運用にはその家族専用D1を使います。空のD1へ `npx wrangler d1 execute DB --remote --file schema.sql --config wrangler.toml.local` でスキーマを適用します。Preview URLとリクエストのログは無効にし、公開のペアリング開始と親セッション発行APIには本番前にIP単位のレート制限を設定してください。ログでOAuthのクエリやトークンを採取しないでください。
3. Developer ConsoleではWOFFの専用ClientAppを登録し、Endpoint URLを専用HTTPSドメインの /parent/ に設定。WOFF専用ClientAppに `openid` と `user.profile.read` を登録し、利用者は両保護者に限定。SDK 3.7.4によるブラウザ認可ではこの2スコープを明示します。モバイル版LINE WORKSは呼出時のscope指定を無視し、管理画面側の設定でトークンを渡します。設定を追加してもアプリを開き直すだけで必ずしも同意画面は出ません。リダイレクト検証を有効にしている場合も、クエリは画面のアクセス条件や利用者の本人確認には使いません。SDKは公式3.7.4固定。Fullを標準、Tallは実機確認。QR読み取りを使う場合はScan QRオプションを有効にします。OS・アプリのカメラ許可がないときは手入力。公開前に公式SDKとiOS／非iOS拡張、許可・起動APIが現在のCSP内で動くことを両方の実機で確認してください。SDKの地域プロファイルAPIは公式の日本側ホストを明示許可しており、別リージョンの場合は実際の公式ホストを確認して個別に許可します。ワイルドカードは使いません。
4. Botは別のClientAppとService Account、bot.messageだけ。通知を無効のまま、両保護者の起動、第三者403、合成データ同期、部屋照合を確認。各端末で無情報の検証通知を見られることを確認後、日次を解禁します。
5. GitHub Pagesのビルドは `VITE_FAMILY_SYNC_ORIGIN` に 家族用WorkerのHTTPSオリジン を設定します。WOFF Endpoint URLは同じホストの `/parent/` です。Workerの `PWA_ORIGIN` は子PWAのオリジンと完全一致させます。普段遊ぶホーム画面PWAそのものを開き、各人の設定で登録してください。

| Workerバインディング | 内容 |
| --- | --- |
| DB | 家庭専用D1 |
| PWA_ORIGIN | 子PWAのオリジン。パス・末尾スラッシュなし |
| WOFF_ID, WOFF_TENANT_ID, WOFF_CLIENT_ID | LINE WORKS登録値 |
| WOFF_SECRET | 閲覧セッションの設定結合に使う秘密。既存値を引き継ぐ（印字可能ASCIIで32〜80文字）。Botの秘密とは分離 |
| ALLOWED_PARENT_USER_IDS | 異なる2名の内部ユーザーIDをカンマ区切り。メール・表示名は不可 |
| ALLOWED_CHANNEL_ID, ALLOWED_DOMAIN_ID, BOT_ID | 家族専用ルーム・テナント・Botの固定照合先 |
| BOT_SERVICE_ACCOUNT, BOT_CLIENT_ID, BOT_CLIENT_SECRET, BOT_PRIVATE_KEY | 通知専用。秘密鍵はPKCS#8 PEM。WOFFと分離 |
| DIGEST_ENABLED | trueで有効化、既定false |

Workerの配備は `workers/family-woff/` で `npx wrangler deploy --config wrangler.toml.local` を実行します。非公開の値を登録するには `npx wrangler secret put <名前> --config wrangler.toml.local` を使用します。

## v10.2.1からv10.2.2への更新と切り分け

1. 既存の家族専用D1・WOFFの環境変数は維持。D1を作り直す必要はありません。通知設定・ルーム設定もこの修正とは別に確認し、検証中の通知は無効のままにします。
2. v10.2.1からの今回の差分はWorkerのみです。Workerを更新して、同じ専用URLをLINE WORKSから閉じて開き直します。既存D1とPWAの再ペアリングは不要です。v10.2以前から直接更新する場合だけ、累積フィールド互換のためWorkerを先、新PWAを後に配信します。配信中の画面はLINE WORKS内から閉じて開き直します。学習端末のPWAを削除・再インストールしたり、サイトデータを消したりしないでください。
3. 端末がオンラインの状態で、未連携なら設定の家族共有からコードを出し、LINE WORKS側で該当プロフィールを承認。端末を開いたまま同期を待ち、WOFFのグラフを確認します。既に連携済みで未着なら、正しいホーム画面PWAを開き、家族共有で状態を確認します。
4. 起動が止まる場合は、画面の診断コードと発生時刻、OS、LINE WORKSのバージョンだけで切り分けます。コード付きコールバックURL、会員ID、認証情報、成績画面の送付は不要です。
   - `E_INIT`：公式SDKが読み込まれない／初期化しない。SDK、地域、CSP、Endpoint URLを確認。
   - `E_TOKEN`：本人確認トークンが両方取得できない、またはセッション要求が不正。アプリ内から開き直し、登録スコープとSDKを確認。
   - `E_LAUNCH`：アクセストークンのみの経路で起動証明がない・古い・消費済み。LINE WORKS内から開き直します。
   - `E_SCOPE`：公式userinfoに必要な `openid` を確認。
   - `E_ISS`／`E_AUD`：テナントと登録したClientAppを確認。署名や照合を解除しない。
   - `E_ALLOWLIST`：許可した2人の内部ユーザーIDを確認。メールを代用しない。
   - `E_SESSION`／`E_DB`：期限切れ、既存Worker・D1バインディングの不一致を切り分ける。保存データは消さない。

## 検証・停止

npm ci、npm test、npm run build、npm run build:family-worker。SQLiteによるDDL／トランザクション試験と、
Web Crypto・LINE WORKS通信モックを使用します。実際のiOS／Android WOFF、Cloudflare、本番のルーム、配信の確認は別の公開条件です。
実データの投入前に、iOSの復帰・強制終了後の再送、未ペアリング時の通信なし、通知プレビューが中立であることも確認してください。

通知を止めるには DIGEST_ENABLED=false。送信結果が曖昧な日は追加投稿しません。
端末紛失やルーム変更時は、通知停止に加え、該当端末の連携を失効し、受信側・環境値を確認してください。
ゲームのローカル記録を消す必要はありません。

公式資料: [WOFF](https://developers.worksmobile.com/jp/docs/woff-guide) /
[SDK](https://developers.worksmobile.com/jp/docs/woff-api) /
[認証](https://developers.worksmobile.com/jp/docs/auth-oidc) /
[メンバー照合](https://developers.worksmobile.com/jp/docs/bot-channel-member-list) /
[Flex](https://developers.worksmobile.com/jp/docs/bot-send-flex)
