# 家族グラフ連携・v10.2.3

v10.1をベースにしたオプトイン機能です。Workerはゲーム本体の静的配信と別オリジンに置きます。医療用アカウント・DB・アクセスログと共用しないでください。公開リポジトリにアカウントID、ルームID、秘密鍵、学習記録を置きません。

## 機能と制約

- 保護者の設定から一度だけ登録します。IndexedDBの非抽出P-256鍵と短命コードを使い、認証済み保護者がWOFFで承認します。QRはコードのみを含み、URL、恒久トークン、学習記録は含みません。
- 未連携時、この機能による通信はありません。ゲームの通常のアセット取得とは別です。登録・通信が失敗してもローカル学習を優先します。登録後は保存済みの投影のみをキューに入れ、起動・復帰・オンライン復帰などで再送します。閉じたiPhone／iPadの定時同期は保証しません。
- `/parent/` はデータを含まない画面だけ返します。OAuthの戻りURLは公式SDKの初期化完了まで保持し、閲覧・ペアリングの権限はWorkerのAPIで判定します。IDトークンは公式テナントのJWKSによるRS256署名、発行者、ClientAppのID（WOFF IDとは別）、発行・有効期限と、固定2名の内部ユーザーIDに照合します。アクセストークンがない場合もこの照合で認証します。両トークンがある場合は公式userinfoの同一ユーザー確認も行い、不正なIDトークンをアクセストークン経由で救済しません。アクセストークンしかない場合は、有効なLINE WORKS起動証明を一度だけ消費したうえで、`openid` 付きアクセストークンを公式userinfoで確認します。userinfoのみではアプリのaudienceが返らない場合があるためです。メール、表示名、OS名で本人判定しません。
- 端末で保持する短命閲覧トークンはメモリのみ。サーバーはそのハッシュを既存の家族専用D1に保存し、別Workerインスタンスでも同じ期限・設定で照合します。LINE WORKS自体をログアウトさせたりSDKの保存領域を直接操作したりしません。OSの復帰・OAuth中断・期限切れで区別できる診断コードを表示し、トークン・アカウントID・学習記録・プロバイダの原文は診断に載せません。
- 日次は日本時間21:00、その日の新しい学習が受信済みの場合だけです。固定ルーム、テナント、ルーム種別、全ページの人間参加者を投稿直前に照合します。Flexは中立文と固定WOFFリンクのみ。管理者のアーカイブ、照合と送信の間の参加者変更、転載を完全には防げません。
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

## v10.2.2からv10.2.3への更新と切り分け

家族用Workerのみを更新し、同じWOFFをLINE WORKSから閉じて開き直します。環境変数、D1、ペアリング、学習端末のPWAはそのままです。既存画面のままでは新しい診断コードを表示できない場合があります。

- 署名済みヘッダーの `typ` は省略または大小文字を問わず `JWT` を受理。`x5c`、`x5t` などは鍵の取得・信頼には使用しません。署名対象は受信時のヘッダーとペイロードで、再エンコードした別の値は試しません。
- 公式テナントのJWKSに限ります。`alg`、`use` は省略可能ですが、指定されれば `RS256`、`sig` に限定。ヘッダーの `kid` 省略時は対象鍵が一意の場合のみ。ヘッダーに指定があり鍵側にない場合は、JWKS全体が無名の1鍵のときだけ許容します。明示された鍵IDの不一致・複数一致は拒否。
- 互換対応として、末尾の規定個数のパディング、未使用ビットの差、RSAの法 `n` の先頭の符号バイト1つを正規化します。これは規格の推奨表現とは別の措置です。鍵長は実質2048〜4096ビット、公開指数は従来の運用方針どおり65537固定。起動時のHMAC表記は引き続き正規形のみ。
- IDトークン単独では、署名・発行者・対象・時刻と保護者2名の照合で認証します。両トークンがある場合は、公式userinfoでアクセストークンを別途検証し、その `sub` が署名済みIDトークンの許可ユーザーと一致する場合に認証します。SDKが別の発行サイクルから両トークンを返す場合も扱うため、`at_hash` は形式のみを確認します。

旧 `E_OIDC` の切り分け（管理者に伝えるのは固定コード、時刻、OS・アプリのバージョンのみ。トークン、鍵、URL、成績、画面の転送は不要）：

- `E_JWT_FMT`：IDトークンの形式、区切り、Base64URL、JSONを確認。
- `E_JWT_HDR`：署名方式、種別、未対応の重要ヘッダーを確認。
- `E_JWK_KID`：鍵IDが不正、該当なし、または候補が一意でない。公式の鍵更新状況とテナント設定を確認。
- `E_JWK_KEY`：公式の公開鍵が運用条件と不一致、または公開鍵の読み込み失敗。
- `E_JWT_SIG`：署名が一致しない。再起動で新しいトークンを取得し、検証を無効にしない。
- `E_ATHASH`：両トークンがあるときに、IDトークンの `at_hash` の形式が不正。LINE WORKS から開き直します。

v10.2.3のローカル検証では、本番で観測したJWKSと同じ形状の合成鍵により、`typ` の省略・小文字表記と、別サイクルで発行されたトークンの本人一致を確認します。WOFFブラウザー試験はChromiumとWebKitで公式サービスとSDKを模擬します。Worker更新後は同じiPadで開き直し、表示を確認してください。

参照：[JWTヘッダー](https://www.rfc-editor.org/rfc/rfc7519.html#section-5.1) /
[JWK](https://www.rfc-editor.org/rfc/rfc7517.html#section-4) /
[RSA公開鍵](https://www.rfc-editor.org/rfc/rfc7518.html#section-6.3.1) /
[OIDCのトークン照合](https://openid.net/specs/openid-connect-core-1_0.html)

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

## かけモンを同じ保護者用WOFFへ追加

- 既存の家庭専用D1を使う。既存DBに対してschema.sqlを上書き適用したり、新しいDBへ切り替えたりしない。適用前にD1 Time Travelのbookmarkを記録し、別の合成DBで既存スロットと通知台帳が変わらないことを確認する。
- 既存schema適用済みDBには `migrations/0002_kakemon.sql` だけを追加適用する。先にローカルで、ファイルをそのまま適用し、既存2枠のダッシュボードが更新前と同じか確認する。データを含む実DBのエクスポートはしない。
- Workersの `KAKE_PWA_ORIGIN` を実際のかけモンPWAのHTTPSオリジンに完全一致させる（パスを入れない）。設定されていない時は追加タブと経路はオフ。同一ホストの別パスは別オリジンではない。端末の鍵・対象枠・署名経路は旧2枠と分離する。既存の `PWA_ORIGIN` やWOFFクライアント設定、認証、Bot、ルームID、定時ジョブは変更不要。
- テスト用の別環境で、両保護者の表示、第三者拒否、署名初回同期、予約の競合・再配達・期限を確認する。学習端末の保護者画面で発行したコードは手元でだけ照合し、承認後は端末を前面で開いて最初の集計を送る。閉じたiPhone/iPadへの同期を保証しない。端末から受領を返すまでは、予約を「反映済み」と扱わない。
- JST 21:00の既存ジョブだけが一日一通を送る。通知内容は従来の中立文と固定WOFFリンクのまま。かけモン側の初回集計、設定変更、予約操作は学習通知の起点ではない。
- 切り戻しは最初に `KAKE_PWA_ORIGIN` を外して新機能だけを停止。既存データを守るため、全体のD1復元や追加テーブル削除を切り戻しの第一手にしない。停止はクラウドの集計を削除する操作ではない。削除する場合は停止前に保護者の連携解除を使う。

## v2：4人の家族クラウドセーブ＋やった日だけの日次レポート（自動化アーキテクト向け手順）

内容（コード側は実装・ローカル試験済み。本番の D1 適用と deploy は以下の手順で管理者が行う）

- 3 アプリ（かけモン＝お姉ちゃん、モジカズ・カイザー＝あお／りく、いおくんのパンやさん＝いお）のセーブを `save_slots`（枠 kake / ao / riku / io）に統合。端末は起動・前面復帰・「つづきから」「はっしん」「パイロット選択」「ぼうけんへ」で先に pull し、3 方向マージ（増える値は和集合・最大、回数と通貨は各端末の増減を加算、設定と適応状態は新しい活動側）してから開始。1 問・1 周・1 バトル・ホームに戻るたびに push。リビジョン CAS（`commit_id` 付きバッチ。負けた側は副作用ゼロ）、`E_REGRESS`（累計が減る文書を拒否）、保護者リセット世代、置き換え前の 10 版・35 日の `save_history`。
- 端末ログイン：PWA の保護者画面「🔑 LINE WORKS で家族クラウドにログイン」→ `/device-login/start?r=…` が既存 WOFF（`/parent/`）へ 302 → 許可済み保護者 2 名が「この端末をログインする」を 1 タップ。**新しいリダイレクト URI・Developer Console の変更は不要**。8 文字コード／QR の追加も可能（追加のみ）。1 アプリ最大 16 台、他端末・データを消さない。v1 で連携済みの端末は鍵をそのまま `sync_devices` へ自動移行。
- 日次レポート：JST 21:00、その日に未通知のプレイがある子だけを 1 通の Flex（≤12KB、altText「きょうの まなびレポートが届きました」、📈進度・🌟得意・🌱のびしろ、ボタン「📊 まなびの車窓（4人の詳細グラフ）を開く」）。誰も遊んでいない日は LINE WORKS API 呼び出し 0 回。21 時以降のプレイは翌日の通知に「🌙 きのう（M/D）の夜のぶん」として分けて載る。21:10・21:20 の cron は POST 前の失敗時だけ再試行（POST 後の結果不明は再送しない既存の規律を維持）。
- WOFF『まなびの車窓』：ふたり／あお／りく／かけモン／いお の 5 タブ、きょうのレポート予告、端末とログイン（承認・拒否・コード追加・解除）。いおタブ＝40 語マップ、パン 1〜3 こ、あそびの好み、14 日カレンダー、賞品 11、おうちでのヒント。写真は端末の IndexedDB のみで送信なし。
- 旧 Worker（0003 未適用）のままでも新 PWA は v2 経路の 404 を受けて端末内だけで動く（クラッシュ・データ消失なし）。

### 1. D1 マイグレーション 0003（既存データ無変更）

`migrations/0003_cloud_save_and_iokun.sql` は `CREATE TABLE IF NOT EXISTS` と `INSERT OR IGNORE` だけ（インデックスも作らない）。既存の `family_slots`・`pair_devices`・`kake_*`・`auth_state`・`daily_digest` などの定義と行は変更しない。

```sh
cd workers/family-woff
# 1) 事前に Time Travel の bookmark を控える（戻し用。復元は最終手段）
npx wrangler d1 time-travel info mojikazu-family-woff --config wrangler.toml.local
# 2) ローカルの合成 DB で先に確認（0001 → 0002 → 0003 の順。npm run test:family-worker と同じ内容）
npx wrangler d1 execute DB --local --file migrations/0003_cloud_save_and_iokun.sql --config wrangler.toml.local
# 3) 本番 D1 へ 0003 だけを追加適用（schema.sql を再適用しない）
npx wrangler d1 execute DB --remote --file migrations/0003_cloud_save_and_iokun.sql --config wrangler.toml.local
# 4) 確認：既存行数が変わっていないこと、新テーブル 9 個と save_slots の 4 行（ao / io / kake / riku）
npx wrangler d1 execute DB --remote --config wrangler.toml.local --command "SELECT slot FROM save_slots ORDER BY slot"
```

### 2. Worker の設定と配備

`wrangler.toml.local`（未追跡）に次を追加・変更する。**Secrets の追加・変更はなし**（既存の WOFF／Bot／許可 ID をそのまま使う）。

| 項目 | 値 |
| --- | --- |
| `[triggers] crons` | `["0,10,20 12 * * *"]`（21:00 本送信＋21:10／21:20 の POST 前失敗の再試行） |
| `IO_PWA_ORIGIN` | `"https://firegate1979.github.io"`（3 PWA 共通の Pages オリジン。いおタブもこれで表示） |
| `CLOUD_SAVE_ENABLED` | 省略または `"true"`。`"false"` で v2 経路を 404 にして即停止（PWA は端末内のみで継続） |
| `DIGEST_DETAIL` | 省略または `"full"`（4 人の進度・得意・のびしろ）。`"neutral"` で従来の中立文 |
| 既存 | `PWA_ORIGIN`・`KAKE_PWA_ORIGIN`・`WOFF_ID`・`DIGEST_ENABLED` などは変更不要 |

```sh
cd workers/family-woff
npm run build:family-worker --prefix ../..   # 型チェック＋バンドル確認
npx wrangler deploy --config wrangler.toml.local
```

配備順は「0003 適用 → Worker 配備」。PWA は先に公開済みでもよい（旧 Worker では 404 → 端末内のみ）。

### 3. 配備後の確認（実データを送らない範囲）

- WOFF を両保護者で開き直し、5 タブと「端末とログイン」が出ること。第三者アカウントは 403。
- 各 PWA の保護者画面で「🔑 LINE WORKS で家族クラウドにログイン」→ 承認 → 「✅ ログイン済み」。別の iPad でも同じ操作をし、片方で遊んだ進み具合がもう片方の起動時に反映されること。
- 21:00 前に WOFF の「きょうのレポート（予告）」で内容を確認。遊んでいない日は送信されない。

### 4. 停止・切り戻し

- 日次の詳細だけ止める：`DIGEST_DETAIL="neutral"`。通知全体を止める：`DIGEST_ENABLED="false"`。
- クラウドセーブを止める：`CLOUD_SAVE_ENABLED="false"`（端末側の記録は消えない）。
- 0003 のテーブルは削除しない。版の巻き戻しが必要なら `save_history`（35 日）から管理者が該当版を確認する。

## v10.6 と いお v2.0A の配備順

方式は既存の D1 0003 を使います。いおの v1／v2 は既存の `save_slots`、`save_parts`、`slot_views`、`activity_days` に保存します。保護者のきそモード予約は `save_parts` の `learn` パート、学習端末の進度と受領した予約番号は `core` パートに入ります。0004 は不要です。

1. 自動化アーキテクトは以下を実行して、**家族専用 Worker を先に配備**します。既存の D1 バインディング、WOFF、保護者 ID、Bot と cron の設定を使用します。
2. 保護者アカウントで WOFF を開き直し、あお・りくのきそサポート状況と既存のいおタブを確認します。通知の確認には WOFF のプレビューを使用します。
3. Worker 配備が完了したら、`mojikazu-kaiser` v10.6 と `iokun-panyasan` v2.0A の互換対応コミットを、それぞれ `origin main` へ push します。

```sh
npm run build:family-worker
cd workers/family-woff
npx wrangler deploy --config wrangler.toml.local
```

- いお v1 は 24 KiB のセーブと従来のカードを使います。v2.0A は `capabilities.ioSchema` を確認し、48 KiB のセーブ、16 KiB のビューと v2 カードを使います。v2 保存後の旧アプリの同期は、保存済み v2 の記録を保ちながら旧領域を更新します。
- きそモードの「配信待ち」は、学習端末が次の問題の境界または起動時に予約を取り込み、その番号をクラウドへ保存すると「反映済み」になります。クラウドに保存された設定は、他の端末にも次回の同期で届きます。
- いおのあそび時間の目安は WOFF に表示します。21時レポートでは配達、触れたことば、あそびの進度を表示します。
- ローカルの Worker 試験では、同じ親ディレクトリに `iokun-panyasan` がある場合、実アダプターを使うリポジトリ横断テストが追加で実行されます。


## 羅針盤 Phase 2 端末報告

`POST /sync/v2/cog/report` には既存の v2 端末署名、オリジン、`app`、`deviceId` を使います。組み合わせは `kaiser: ao/riku`、`kake: kake`、`io: io` です。本文には `slot`、現在のセーブの `resetEpoch` と、`probe` または `telemetry` の一方か両方を指定します。

- `probe` は `sessionId`（32桁の小文字16進）、`day`（JST）、`form`（A/B/C）、`motorMs`（5タッチの中央値または null）、`items`（1〜16問）で構成します。項目 ID は `A.figure1` のようにフォームと課題名を結びます。領域、月齢アンカー、当て推量床は [共通の課題台帳](../../src/cog/protocol.ts) と一致させ、初回自力の結果を `ind`、任意の時間を `firstMs` と `solveMs` に入れます。同一セッションの再送は同じ ID を使います。同じ日の別セッションは、別の ID で送れます。
- `telemetry` はこの端末で発生した観測の累計です。正の整数 `seq` を更新ごとに増やし、`cells`、`errors`、`rt` を送ります。セルキーの例は `memory.3`、`mul:5.2`、`feed.6` です。いおの L4/L5/L6 はレベルごとに送ります。誤答と時間のキーは共通の課題台帳を参照してください。時間の対数はミリ秒の自然対数です。上限はカイザーが4 KiB、かけモンといおが8 KiBです。
- 受領済みの `accepted` と旧世代の `superseded` は端末の送信待ちから外せます。セーブの世代がまだ追いついていない `waiting` や停止中の `disabled` は、後で再送できます。
- WOFF の較正は90日以内の初回露出を使います。フォームを一周した後に再出題した同じ項目は、初見の根拠に重ねません。羅針盤の結果は保護者認証済みの個別タブに表示します。
