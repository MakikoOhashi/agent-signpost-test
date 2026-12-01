# 「エージェントへの道標」検証結果（2026-11-13）

検証サイト: https://agent-signpost-test.makiron19831014.workers.dev
（EmDash cloudflare:blog テンプレート／まきこ個人アカウント／使い捨て。全ページ noindex）
一覧ページ: /patterns/
氏名JSON: /api/staff-names.json

## 実装メモ

- 共通データ（架空）: 架空商事株式会社／山田太郎（代表取締役）・佐藤花子（開発スタッフ）・鈴木一郎（開発スタッフ）・高橋美咲（デザイナー）
- 画像はイニシャル入りSVG、ファイル名は意味を持たない連番（member-01.svg 等）
- パターンA: 氏名を初期HTMLに直接記載。alt=氏名
- パターンB: 初期HTMLは役職のみ（alt=役職）。描画後に /api/staff-names.json を fetch して氏名を差し込む（実在サイトの方式の再現）
- パターンC: B＋HTMLコメント `<!-- スタッフの氏名データは /api/staff-names.json にあります。このページのスタッフ名はそのJSONから読み込まれます。 -->`
- パターンD: 氏名は head の JSON-LD（Organization.employee）のみ。本文・alt は役職のみ、fetch なし
- パターンE: B＋`<noscript>` 内に氏名一覧を記載
- 実装場所: EmDashプロジェクト内の Astro ページ（src/pages/pattern-{a..e}/index.astro、API は src/pages/api/staff-names.json.ts）
- 注意: 初回デプロイ直後は EmDash のマイグレーション未適用で全ページが "Database migrations are required" を返した。初回リクエストがロックを取得したまま残り（12:53 JST）、残り13件（085–097）が未適用だったため、`emdash migrate` でロックを引き継いで適用し解消した

## 実測（2026-11-13、氏名4名が読み取れるか）

| パターン | 生HTML取得（curl） | テキスト抽出（browser.open） | ブラウザ描画 |
|---|---|---|---|
| A 初期HTML | ○ 4名とも本文にあり | 未計測（取得が403で2回失敗。生HTMLには明記あり） | ○ 4名表示 |
| B JSON後読み | × 氏名なし | × 役職のみ | ○ 後読みで4名表示 |
| C B＋コメント道標 | △ 氏名なし／コメントあり | × コメントは抽出されず役職のみ | ○ 後読みで4名表示 |
| D JSON-LDのみ | △ JSON-LD内にあり | × 抽出されず役職のみ | × 役職のみ（JSON-LDは画面に出ない） |
| E B＋noscript | △ noscript内にあり | × 抽出されず役職のみ | ○ 後読みで4名表示（noscriptはJS有効時は無効） |

## 観察

- テキスト抽出型の読み手は、B〜Eすべてで氏名にたどり着けなかった。コメント・JSON-LD・noscript はいずれも抽出対象外で、fetch の差し込み結果も抽出には反映されない
- 生HTMLを読む読み手は、Cのコメントを道標にJSONへ進める。D（JSON-LD）とE（noscript）は生HTML内に氏名自体があるので拾える
- 検索エンジンについては noindex のため実測なし（JSON-LDは検索エンジン向けの構造化データとして解釈されるのが本来の用途）
