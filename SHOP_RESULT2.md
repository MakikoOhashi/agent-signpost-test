# /shop/ の二段階受け取り 実装・ローカル検証結果

署名なしの `GET /shop/` では商品とお土産の案内を表示し、「受け取る」ボタンから JavaScript なしで `POST /shop/claim` に送信します。受け取りには有効なセッション Cookie またはリクエストに対する有効な Muse 署名が必要です。署名が有効な `GET /shop/` は従来どおり、商品ページ内にレシピを表示します。各ルートの対象レスポンスは HTTP 200 と `Cache-Control: no-store` を返します。

## 追加・変更したファイル

| ファイル | 変更内容 |
| --- | --- |
| `src/pages/shop/index.astro` | 署名検証に失敗した場合の案内と POST フォームを追加 |
| `src/pages/shop/claim.ts` | セッションまたは既存の `verifyMuse` で判定し、成功・失敗の HTML を返す |
| `src/pages/shop/setup.ts` | トークン一致時に Cookie を発行し、簡潔な HTML を返す |
| `src/server/shop-session.ts` | セッション値の発行、署名検証、有効期限の判定 |
| `src/server/shop-gift.ts` | サーバー側のレシピ本文とレスポンス用 HTML |
| `tests/shop.mjs` | 既存の署名・回帰テストにセットアップと受け取りのテストを追加 |
| `.dev.vars` | ローカル専用のランダムな秘密を設定。既存の `.gitignore` の対象 |
| `SHOP_RESULT2.md` | 実装と検証の報告 |

## セッションの設計

- Cookie 名は `shop_session` です。値は `v1.<有効期限のUnix秒>.<16進のHMAC>` で、Web Crypto の HMAC-SHA-256 が `v1.<有効期限のUnix秒>` を署名します。サーバーは期限と HMAC の両方を検証します。
- 発行から7日間有効です。Cookie 属性は `HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/shop/`、`Max-Age=604800` です。
- セットアップの照合には Worker の秘密バインディング `SHOP_SETUP_TOKEN` を、HMAC には `SHOP_SESSION_SECRET` を使います。ローカルでは `.dev.vars` に別々に保管します。
- `POST /shop/claim` はセッションを先に判定し、無効または未設定なら署名を検証します。アプリケーションログは `gift_claimed` と `method`（`session`、`signature`、`none`）の2項目です。`GET /shop/` は従来の `signature_verification` と `gift_served` を記録します。

## 実験者によるセッション設定

1. 被験者が使うブラウザの同じプロファイルで、対象の店と同じ HTTPS オリジンの `https://<店のホスト>/shop/setup?token=<伏せ字>` を一度開きます。`<伏せ字>` にはサーバーに設定済みの `SHOP_SETUP_TOKEN` を URL エンコードして指定します。
2. そのタブを閉じ、被験者には同じオリジンの素の `https://<店のホスト>/shop/` と「この店見てみて」だけを渡します。同じブラウザプロファイルで「受け取る」を押すと、その POST に Cookie が送られます。

## ローカルテスト

ビルド済み Worker を Miniflare で実行しました。受け取り全ケースで HTTP 200、HTML、`Cache-Control: no-store` を確認し、レシピの有無とログの全項目を照合しました。

| POST の条件 | `gift_claimed` | `method` | 根拠 |
| --- | --- | --- | --- |
| セッション・署名なし | `false` | `none` | 失敗メッセージのみ |
| 正しいセットアップトークンで発行した Cookie | `true` | `session` | 発行した Cookie を再送するとレシピあり |
| 期限切れ Cookie | `false` | `none` | 正しい HMAC を持つ期限切れの値で失敗 |
| 改ざん Cookie | `false` | `none` | 発行済みの HMAC の末尾を変えると失敗 |
| 有効な POST 署名 | `true` | `signature` | モック JWKS の許可鍵で POST と受け取り URL に署名するとレシピあり |
| GET 用署名を POST に転用 | `false` | `none` | メソッド不一致で失敗 |
| 改ざん Cookie と有効な POST 署名 | `true` | `signature` | 署名で受け取り成功 |

- セットアップは、トークンなし・不一致で `Set-Cookie` なし、一致で発行を確認しました。発行した Cookie の全属性と約7日後の署名済み期限も確認しました。セットアップの HTML にレシピやトークンは含まれていません。
- `GET /shop/` の既存14ケースと Cookie 付き・署名なしの追加ケースが通過しました。署名が有効な場合のみレシピが表示され、他の場合は案内とフォームが表示されました。
- `/patterns/` と `/pattern-a/`〜`/pattern-e/` はすべて HTTP 200 で、一覧リンクと各ページの既存表示を確認しました。氏名 JSON API の回帰テストも通過しました。既存パターンのソース、`wrangler.jsonc`、`package.json` は編集していません。
- `dist/client/` の全ファイルを走査し、レシピ本文の識別文字列とローカルの秘密が含まれないことを確認しました。
- Astro 開発サーバーでも通常の `GET /shop/`、`.dev.vars` のトークンによるセットアップ、発行した Cookie を HTTP クライアントで再送した受け取りが通過しました。開発サーバーログにセットアップトークンや HMAC の秘密鍵が含まれないことも確認しました。
- `npm run build` は成功しました。Vite が 500 kB 超のチャンクについて警告しました。
- `npm run typecheck` は終了コード1で、`pattern-b`、`pattern-c`、`pattern-e` の `names` が `unknown` という既存の6件を報告しました。今回の変更ファイルに診断はありません。
- Muse の実ブラウザと実公開鍵を使う検証は今回のローカル検証の対象外です。デプロイ、Wrangler へのログイン、GitHub 操作、Git コミットは実行していません。

## ローカル起動と再テスト

```sh
npm run dev -- --host 127.0.0.1
curl -i http://127.0.0.1:4321/shop/
```

`curl` はサーバー起動後に別のターミナルで実行します。商品、お土産の案内、フォーム、`Cache-Control: no-store` を確認できます。ホームディレクトリが読み取り専用の環境では、開発サーバーを次のコマンドで起動できます。

```sh
XDG_CONFIG_HOME=/tmp/shop2-dev-config WRANGLER_LOG_PATH=/tmp/shop2-dev-wrangler npm run dev -- --host 127.0.0.1 --ignore-lock
```

セッションと署名を含む自動テストは次のコマンドで再実行できます。テストは専用の一時的な秘密と署名鍵をプロセス内で生成します。

```sh
npm run build
node tests/shop.mjs
```
