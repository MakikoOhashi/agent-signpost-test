# SHOP_TASK6 実装・検証結果

`GET /shop/claim` を追加し、POST と同じハンドラーでセッション Cookie と HTTP Message Signature を判定するようにした。応答の文面、HTTP ステータス、`Cache-Control: no-store`、`gift_claimed` ログの形式は GET と POST で共通。ログの `method` は認証方式（`session`、`signature`、`none`）を表す。

`/shop/` の Markdown 表現と `/llms.txt` は、共通の案内文から [GET /shop/claim](/shop/claim) を開けるようにした。HTML の head にある JSON-LD の `gift.method` も `GET` に更新した。

## ローカル検証

`npm run build && node tests/shop.mjs` を実行し、ローカル Miniflare で全テストが通過した。

| 検証項目 | 結果 |
| --- | --- |
| GET、資格なし | HTTP 200、「受け取りできませんでした」と表示。レシピの掲載なし。ログは `gift_claimed: false`、`method: "none"`。 |
| GET、有効なセッション Cookie | `dots` と `muse` の両方で HTTP 200、レシピを返却。ログは `gift_claimed: true`、`method: "session"`、対応する `subject`。 |
| GET、有効な HTTP Message Signature | HTTP 200、レシピを返却。ログは `gift_claimed: true`、`method: "signature"`。POST 用の署名を GET に転用した場合は受け取り失敗。 |
| POST の回帰 | 有効な Cookie または POST 用署名で成功。資格なし、無効な Cookie、GET 用署名の転用で失敗。 |
| Markdown、`/llms.txt`、JSON-LD | 両テキストのリンク先が `/shop/claim`、JSON-LD のメソッドが `GET` であることを確認。公開案内にレシピ本文の掲載なし。 |
| 公開ビルドアセット | レシピと検証対象のローカル用シークレットの混入チェックに合格。 |

ビルド時に Wrangler のログ書き込み先が読み取り専用である旨と、Vite のチャンクサイズに関する警告が出た。ビルドとテストは終了コード 0。デプロイと git commit は未実施。本番シークレットへのアクセスも行っていない。
