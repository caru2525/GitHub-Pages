# 健康サロン LP（デモ版）

[実装指示書（デモ版）](docs/実装指示書_デモ版.md) に基づく健康サロン新規LPの**静的実装（デモ版）**です。
22日のMTGでそのまま画面を見せられる状態を目標に、レイアウト・配色・トンマナ・レスポンシブを一通り実装しています。

- LP本体：[`index.html`](index.html)
- プライバシーポリシー：[`privacy.html`](privacy.html)

ビルド不要。`index.html` をブラウザで開くか、GitHub Pages 上でそのまま表示できます。

---

## いちばん大事なこと：文章はここだけ直せばよい

**すべての文言・料金・店舗情報は [`js/site-config.js`](js/site-config.js) に集約**しています。
Copilot・Claude・クライアントMTGで内容が決まったら、HTML/CSSではなく **`site-config.js` だけ**を編集してください。

```js
reasons: {
  items: [
    { title: '続けやすい料金設定', body: '30分2,000円から。…', tbd: false },  // ← ここを書き換える
  ]
}
```

- `tbd: true` … 未確定項目。デモ画面で黄色くハイライトできる（下記）
- `tbd: false` … 確定済み。ハイライト対象外
- 配列（`items`）は**件数を増減してもレイアウトが崩れません**（理由4つ→5つ、FAQ5問→8問なども可）

決まった内容は [`docs/決定事項ログ.md`](docs/決定事項ログ.md) に追記して、反映先とセットで残していく運用にしています。

### よく使う差し替えポイント

| やりたいこと | 編集する場所 | 効果 |
|---|---|---|
| LINE公式アカウントのURLを設定 | `cta.lineUrl` | ヘッダー・FV・最終CTA・スマホ固定ボタンのリンク先が一括で切り替わる |
| Googleマップを表示 | `salon.mapUrl` | アクセス欄のプレースホルダーが地図埋め込みに切り替わる |
| GA4を設置 | `analytics.ga4Id`（`G-XXXXXXXXXX`） | gtag.js が自動で読み込まれる |
| 店舗写真に差し替え | `gallery.items[].src` | `assets/` に写真を置いてパスを書くだけ（枚数の増減も自由） |
| 各セクションの画像を差し替え | `worries.image` / `service.photo` / `service.diagram` / `staff.photo` | すべて `{ src, alt, tbd }` 形式。`src` を差し替えるだけ |
| グラフの数値を差し替え | `charts.items[].data` | `[{ label, value, note }]` の配列。件数の増減も自由 |
| グラフを「仮データ」表示から外す | `charts.items[].placeholder: false` | ストライプ表示と「仮データ」バッジが消えます |
| キャッチコピーを変更 | `hero.catch` | 候補5案は `hero.catchCandidates` に保持済み |
| 画面上部のお知らせを変更 | `notice.text` / `notice.linkLabel` / `notice.linkHref` | `notice.presets` によく使う文面のストックあり。`text` を空にするとバーごと非表示 |
| SEO情報を設定 | `seo.siteUrl` / `seo.description` / `seo.sameAs` | 構造化データ・canonical・OGPに自動反映（詳細は [`docs/SEOメモ.md`](docs/SEOメモ.md)） |
| お客様の声を掲載 | `voices.items[]` | 1件でも追加すると「準備中」表示から自動で切り替わる |

---

## デモ版で使える機能

### 未確定項目ハイライト

画面右上の「**未確定項目を表示**」ボタンを押すと、`tbd: true` の項目（サロン名・住所・定休日・仮テキストのセクション等）が黄色くハイライトされます。
MTGで「ここが未確定です」を説明するための機能です。

本番では `site-config.js` の `demo.showTbdToggle: false` にしてボタンごと非表示にしてください。

### 実装済みの内容

- 指示書2章のセクション構成（全13ブロック）
- スマホファーストのレスポンシブ（768px / 900px 前後でレイアウト切替）
- 配色：セージグリーン／ソフトブルー／生成り＋差し色に深緑・紺
- フォント：見出し=Shippori Mincho（明朝）、本文=Zen Maru Gothic（丸ゴシック）
- スマホでは画面下部にLINE予約の固定CTAを常時表示
- FAQはアコーディオン（`<details>`）
- スクロールに応じたフェードイン（`prefers-reduced-motion` 尊重）
- リッチメニューからの遷移先となるアンカー（`#price` / `#faq` ほか全セクション）
- 仮画像はすべて `assets/` のSVGプレースホルダー（外部素材への依存なし）
  - ヒーロー、施術イメージ、店内ギャラリー6枚、スタッフ、お悩みセクションの横長イメージ
  - マシンの動きの**図解**（`assets/diagram-machine.svg`）
  - ご利用の流れの**ステップアイコン**4種（`assets/icon-flow-0*.svg`）
- グラフ（「ご利用の目安」セクション）も仮設置。設定ファイルの数値からバーを描画し、ホバー／フォーカスで数値を表示。スクリーンリーダー向けに同じ数値を表として併記しています
  - 「時間帯別の混雑イメージ」は**仮データ**のため、ストライプ表示＋「仮データ」バッジで実データと区別しています

### デモ版では未実装（指示書8章の通り）

- LINEリッチメニュー本体の設定（LINE公式アカウント側の作業。内容は [`docs/LINE設定メモ.md`](docs/LINE設定メモ.md) に整理済み）
- GA4／Search Consoleの本番タグ設置（ドメイン確定後。LP側は測定ID1行で有効化できる状態）

---

## 未確定項目チェックリスト

本番実装前に確定・差し替えが必要な項目。確定したら `site-config.js` の該当キーを更新し、`tbd: false` にしてください。

- [x] サロン名（`salon.name`）… elixir
- [x] 住所・郵便番号（`salon.address` / `salon.postalCode`）… 〒737-0821 広島県呉市三条一丁目5番9号 1F
- [x] 駐車場（`salon.parking`）… 2台
- [x] 支払い方法（`salon.payment`）… 現金のみ
- [x] 最寄り駅・所要時間（`salon.access`）… JR呉線 川原石駅から徒歩16分
- [x] 料金（`pricing`）… 30分2,000円／1時間3,500円／以降30分ごと+1,500円（最長2時間）、初回30分1,000円、すべて税込
- [ ] 営業時間（`salon.hours` / `salon.hoursNote`）… 曜日ごとの時間帯を確定
- [ ] 定休日（`salon.closedDays`）
- [ ] LINEの返信可能時間（`cta.replyHours`）
- [ ] 近隣コインパーキングの名称（`salon.nearbyParking[].name`）
- [ ] 店名の読み仮名（`salon.nameKana`）… 「エリクシル」で合っているか
- [ ] 回数券・フリーパスの有無（`pricing.extra`）
- [ ] GoogleマップURL（`salon.mapUrl`）
- [ ] 開店日／プライバシーポリシー制定日（`salon.openDate`）
- [ ] LINE公式アカウントURL（`cta.lineUrl`）
- [ ] メインキャッチの最終決定（`hero.catch`／候補5案から選定）
- [ ] 選ばれる理由の本文（`reasons.items`）※Copilot側で文章化予定
- [ ] 施術の流れの本文（`flow.items`）※Copilot側で文章化予定
- [ ] FAQの本文（`faq.items`）※Copilot側で文章化予定
- [ ] お客様の声（`voices.items`）※オープン後、実際のお声のみ掲載
- [ ] 回数券・キャンペーンの有無（`pricing.extra`）
- [ ] スタッフ名（`staff.name`）
- [ ] 店内写真・製品写真の差し替え（`gallery.items` / `assets/`）
- [ ] 各セクションの画像差し替え（`worries.image` / `service.photo` / `staff.photo`）
- [ ] マシンの動きの図解を実素材に差し替え（`service.diagram`）
- [ ] グラフの仮データを実績値に差し替え（`charts.items[].data` → `placeholder: false`）
- [ ] GA4測定ID（`analytics.ga4Id`）
- [ ] `<meta name="robots" content="noindex,nofollow">` の削除（`index.html` / `privacy.html`／デモ版のみの検索避け）

---

## 表現ガイドライン（厳守）

薬機法・景品表示法への配慮のため、**文章を追加・変更するときは必ず**以下を守ってください（[実装指示書 4章](docs/実装指示書_デモ版.md)）。

**使用しない表現**

- 「治る」「治療」「症状が改善する」「緩和する」（断定形）
- 「自然治癒力を高める」
- 「若返りホルモン」「ヒートショックプロテインによる◯◯」等、医学的機序を断定する表現

**言い換え**

| NG | OK |
|---|---|
| 症状が緩和されます | （実際の声がある場合のみ）「楽になった」というお声をいただいています |
| 自然治癒力を高める | 心身のリラックスをサポートする |
| ヒートショックプロテインで若返り | 温熱による心地よいリラックス感 |
| 看護師資格を効果の裏付けとして紹介 | スタッフ紹介の一項目として、在籍している旨に留める |

現在のデモ版テキストはすべてこのガイドラインに沿って作成しています。
**なお、使用機器（セラゼムマスターV4）に関する効果効能の表現は、本番公開前にクライアント側で最終確認を取ることを推奨します。**

---

## WordPress移行について

本デモは静的HTML/CSS/JSのため、WordPress化する際は以下の対応になります。

- `index.html` の各セクション → 固定ページテンプレート（`page-lp.php` 等）へ移植
- `js/site-config.js` の値 → ACF（カスタムフィールド）やテーマオプションに置き換えると、クライアント自身が文言を編集できる
- `css/style.css` / `js/main.js` → `wp_enqueue_style` / `wp_enqueue_script` で読み込み
- 画像は `assets/` → メディアライブラリへ

デモ段階では「HTMLを触らずに文言を差し替えられる」ことを優先し、設定ファイル方式にしています。

---

## ディレクトリ構成

```
salon-lp/
├── index.html              LP本体
├── privacy.html            プライバシーポリシー
├── campaign.html            お得な情報（LINEリッチメニュー「お得な情報」の遷移先）
├── css/style.css           スタイル（配色・レスポンシブ）
├── js/
│   ├── site-config.js      ★ 文言・料金・店舗情報の設定ファイル（ここだけ編集する）
│   └── main.js             設定をページに流し込む描画スクリプト
├── assets/                 仮画像・図解・アイコン（SVGプレースホルダー）
└── docs/
    ├── 実装指示書_デモ版.md   受領した指示書（原本）
    ├── 写真差し替えメモ.md     クライアント提供素材の対応表と差し替え手順
    ├── SEOメモ.md              SEO対応状況と本番公開前チェックリスト
    ├── 決定事項ログ.md        決まったことの追記先
    └── LINE設定メモ.md        リッチメニュー・自動応答の設定内容
```
