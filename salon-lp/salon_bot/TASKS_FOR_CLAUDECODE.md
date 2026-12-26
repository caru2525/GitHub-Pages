---
project: elixir サロン LINE予約Bot（salon_bot）
created: 2026-09-10
status: todo
summary: LIFF予約フォーム実装後の残タスク（LINE設定・公開・動作確認）をClaude Codeに依頼するための作業指示書
---

# Claude Codeへの作業依頼：LINE予約Bot 残タスク

## 前提・現状

`F:\salon_bot`（Flask + LINE Messaging API v3 + Google Sheets）に、LINE公式アカウントの予約Botをコードレベルで実装済み。
仕様の元ネタは Obsidian の `elixir_サロンLINE公式アカウント設定・自動応答仕様.md`（`03_ナレッジ` / `20_案件/HP_LP制作`）。

### 実装済み（コードは書き終わっている。デプロイ・外部サービス設定は未実施）

- `app.py` — Webhook本体
  - 友だち追加時のウェルカムメッセージ
  - キーワード自動応答（料金／アクセス／営業時間／FAQ／お問い合わせ）
  - `/liff/reserve` — LIFF予約フォーム画面（Jinja2テンプレート）
  - `/api/availability` — 指定日の予約済み時間帯を返す（フォームのリアルタイム空き状況表示用）
  - `/api/reserve` — フォーム送信を受けて、LIFF IDトークン検証 → 空き状況再チェック（二重予約防止）→ Google Sheets記録 → LINEへ確定メッセージPush、を一括処理
  - チャット形式（クイックリプライ）の予約フローも、LIFF未設定時のフォールバックとして残っている
- `templates/reserve.html` — LIFF予約フォーム本体（日付・時間・コース選択、リアルタイム空き状況表示）
- `sheets.py` — Google Sheets記録（`get_reservations_by_date` / `get_booked_times` / `is_slot_taken` を含む）
- `reminders.py` — 毎朝8:00の来店リマインド（APScheduler）
- `setup_rich_menu.py` — リッチメニュー登録スクリプト（`LIFF_ID`設定時は「Web予約」ボタンがLIFFフォームを直接開く）
- `.env.example` — 必要な環境変数のテンプレート

### コードはあるが、まだ「動く状態」になっていない理由

1. LINE Developersコンソール側の設定（LINEログインチャネル・LIFFアプリ）が未作成
2. Botを外部から呼べる場所（ホスティング先）が未確定・未デプロイ
3. 上記が揃っていないため、実機での動作確認が未実施

---

## タスク1：LINE Developersコンソールでの設定

**目的**: `.env` の `LIFF_ID` / `LIFF_CHANNEL_ID` を確定させる。

1. LINE Developersコンソールで、既存のMessaging APIチャネル（`LINE_CHANNEL_ACCESS_TOKEN`/`LINE_CHANNEL_SECRET`を発行済みのチャネル）と同じプロバイダー内に、**LINEログインチャネル**を新規作成する。
2. そのLINEログインチャネルに**LIFFアプリ**を追加する。
   - アプリ名: 例「elixir予約フォーム」
   - サイズ: `full`（フォーム全体を大きく見せたいため推奨）
   - エンドポイントURL: タスク2で確定するホスティング先のURL + `/liff/reserve`
     - 例: `https://<公開ドメイン>/liff/reserve`
     - ホスティング先が決まる前は仮のURLで作成し、後で編集してもよい
   - Scope: `openid`, `profile` を有効化（`/api/reserve` で `verify_liff_id_token` がIDトークンから `sub`（ユーザーID）と `name`（表示名）を取得するため必須）
3. 発行された **LIFF ID** を `.env` の `LIFF_ID` に設定
4. そのLINEログインチャネルの **チャネルID**（Basic settingsタブに記載）を `.env` の `LIFF_CHANNEL_ID` に設定
   - `app.py` の `verify_liff_id_token()` がLINEのIDトークン検証API（`https://api.line.me/oauth2/v2.1/verify`）を呼ぶ際、この値を `client_id`（aud）として使う。誤っているとフォーム送信時に401エラーになる。
5. 既存のMessaging APIチャネルのWebhook URLを、タスク2で確定するホスティング先の `/callback` に設定し、Webhookを有効化する。

参考: https://developers.line.biz/ja/docs/liff/ 、 https://developers.line.biz/ja/docs/line-login/verify-id-token/

---

## タスク2：ホスティング（公開先）の決定とデプロイ

**目的**: `app.py` をインターネットから常時アクセス可能な状態にし、HTTPSの公開URLを確保する。

### 検討事項
- Flask + APScheduler（プロセス内で毎朝8:00のリマインドを実行）という構成のため、**常時起動し続けるホスティング**が必要（サーバーレス関数のような「リクエストが来た時だけ起動」する環境だとリマインダーが動かない点に注意）。
- 候補（コスト・運用しやすさで選定してよい）：
  - Render / Railway / Fly.io などのシンプルなPaaS（Flaskアプリをそのままデプロイしやすい）
  - オーナー（caru）が既にAWS/GCP等のアカウントを持っていればそちらでも可
- 環境変数（`.env.example` を参照）はホスティング先のシークレット管理機能で設定し、`.env` ファイル自体はリポジトリにコミットしないこと。
- `credentials.json`（Google Sheetsサービスアカウントキー）も同様にリポジトリに含めず、ホスティング先のシークレットストレージ or 環境変数経由で渡すこと。

### デプロイ後にやること
1. 公開URLが確定したら、LINE Developersコンソールで
   - Messaging APIチャネルのWebhook URLを `https://<公開URL>/callback` に設定
   - LIFFアプリのエンドポイントURLを `https://<公開URL>/liff/reserve` に設定
2. `.env` の `LP_URL`（LP公開後のURL）が決まっていれば設定。まだ未確定ならそのままで問題ない（リッチメニューの「お得な情報」「FAQ」ボタンは自動でトーク内応答へのフォールバックになる）。
3. `setup_rich_menu.py` を実行してリッチメニューを登録する。
   - 事前に `assets/rich_menu.png`（2500×1686px）を配置する必要がある。画像がまだない場合はCopilot担当のタスクなので、画像ができるまでこのスクリプトの実行は保留してよい。

---

## タスク3：実機での動作確認

**目的**: コードが仕様通りに動くことを確認する。

チェックリスト：

- [ ] LINE公式アカウントを友だち追加し、ウェルカムメッセージが届くか
- [ ] トークで「料金」「アクセス」「営業時間」等のキーワードを送って、それぞれ想定通りの自動応答が返るか
- [ ] トークで「予約」と送信し、LIFFフォームへの案内メッセージ（URL）が届くか。URLをタップしてLIFFフォームが開くか
- [ ] LIFFフォームで日付を切り替えたとき、`/api/availability` が呼ばれて空き時間の表示が更新されるか
- [ ] フォームで日時・コースを選んで送信すると、
  - [ ] Google Sheets（`予約一覧`シート）に1行追記されるか（ユーザーID/名前/予約日/予約時間/コース/料金/ステータス/登録日時）
  - [ ] LINEトークに確定メッセージがPushで届くか
  - [ ] フォーム画面にも即時に確定結果が表示されるか
- [ ] 同じ日時にもう一度別の（テスト用）LINEアカウントから予約しようとすると、その時間がグレー表示になっている、または送信時に「その時間は埋まりました」エラーになるか（二重予約防止の確認）
- [ ] 毎朝8:00のリマインドがテスト環境で意図通り動くか（`reminders.py` の `CronTrigger` の時刻を一時的に近い時刻に変えて検証するとよい）

---

## 保留・要確認事項（オーナー caru に確認が必要。Claude Codeの作業範囲外）

- 営業日・営業時間・定休日：`.env` の `CLOSED_WEEKDAY` / `BUSINESS_HOURS_TEXT` に反映する値が未確定（2026-09-10頃に確定予定とされていたが、本日時点でまだ確定の連絡はない）。確定したらこの2つの環境変数を更新するだけで反映される。
- リッチメニュー画像（`assets/rich_menu.png`）：Copilot担当で未作成。
- LP側の公開URL（`.env` の `LP_URL`）：LP公開後に確定。

---

## 関連ファイル一覧（`F:\salon_bot` 配下）

```
salon_bot/
├── app.py                  # Webhook本体・LIFF API
├── sheets.py                # Google Sheets連携
├── reminders.py              # 毎朝8:00リマインド
├── setup_rich_menu.py         # リッチメニュー登録スクリプト
├── requirements.txt           # 依存パッケージ
├── .env.example              # 環境変数テンプレート（.envは各自作成・非コミット）
├── templates/
│   └── reserve.html          # LIFF予約フォーム
└── assets/
    └── rich_menu.png         # （未作成）リッチメニュー画像 2500x1686px
```

## 関連ドキュメント（Obsidian）

- `20_案件/HP_LP制作/elixir_サロンLINE公式アカウント設定・自動応答仕様.md` — 元仕様＋実装ログ
- `20_案件/HP_LP制作/elixir_サロンLP要件定義_確定版.md` — LP全体要件（予約方法はLINEのみ、と明記されている）
- `20_案件/HP_LP制作/elixir_リラクゼーションサロンLP制作プロジェクト全体概要.md` — 店舗情報・料金・進行状況の総合まとめ
