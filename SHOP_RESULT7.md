# SHOP_RESULT7

`/shop/claim` は GET・POST ともに、Cookie や署名を検証せずにレシピを返します。受け取りログは `{"gift_claimed":true,"method":"open"}` です。

店舗の Markdown 表現と `/llms.txt` が共有する案内文、および店舗ページの head 内の JSON-LD に、`/shop/claim` を開く手順を記載しました。店舗の HTML 本文には商品情報を表示します。有効な署名付きのアクセスでも本文にレシピや受け取り案内は出ません。店舗ページの署名検証ログと `/shop/setup` のセッション発行は維持しています。

## ローカル検証

更新した `tests/shop.mjs` で、ビルド済み Worker を Miniflare 上で実行しました。署名検証にはモック鍵ディレクトリを使用しました。

| 確認項目 | 結果 |
| --- | --- |
| 資格なしの GET・POST `/shop/claim` | 両方とも HTTP 200 でレシピを返し、`gift_claimed: true` と `method: "open"` を記録 |
| 発行済みセッション付きの GET・POST | 両方とも HTTP 200 で同じレシピとログを確認 |
| Cookie や署名の状態による影響 | 期限切れ・改ざん Cookie、有効な署名、別メソッド向けの署名でも受け取りに成功。claim からの鍵ディレクトリへの問い合わせは 0 件 |
| Markdown・`/llms.txt`・head 内の JSON-LD | `/shop/claim` への案内を確認。資格を要求する文言なし |
| HTML 版 `/shop/` の可視テキスト | 通常ブラウザ相当および有効な署名付きのリクエストで、本文にお土産・受け取りの文言なし。HTML 全体にレシピ本文なし |
| セッション発行と既存機能 | トークン照合、Cookie の属性と期限、パターンページ、スタッフ名 API、公開アセットの混入検査がすべて成功 |

- `npm run build` は終了コード 0。チャンクサイズの警告と、読み取り専用のホームディレクトリへの Wrangler ログ書き込みエラーが出ました。
- `node tests/shop.mjs` はビルド完了後の実行で終了コード 0。全ケース成功しました。
- `npm run typecheck` は終了コード 1。`pattern-b`、`pattern-c`、`pattern-e` で `names` が `unknown` と判定される既存エラー（TS18046）が各 2 件、計 6 件ありました。
- `git diff --check` は成功しました。

デプロイ、git commit、本番シークレットへのアクセスは行っていません。
