# 被験者別セットアップと受け取りのローカル検証結果

`dots` と `muse` に別々のセットアップトークンを発行できるようにしました。各トークンで発行したセッションからレシピを受け取ると、`POST /shop/claim` のログに対応する `subject` が入ります。

## 変更ファイル

| ファイル | 変更内容 |
| --- | --- |
| `src/server/shop-session.ts` | 被験者別トークンの照合、ラベルを含めた Cookie の発行と検証 |
| `src/pages/shop/claim.ts` | セッションで受け取った場合のログに検証済みの `subject` を追加 |
| `tests/shop.mjs` | 被験者別の発行と受け取り、旧トークン、ラベルの改ざん、クライアント成果物への秘密混入を検証 |
| `.dev.vars` | 旧トークンを別々に生成したローカル用トークン2つに置換。既存の `.gitignore` の対象 |
| `SHOP_RESULT3.md` | 実装、設定手順、ローカル検証結果を記録 |

## セッションの形式と検証

`shop_session` の値は `v1.<subject>.<有効期限のUnix秒>.<16進HMAC>` です。サーバーは `dots` と `muse` のみを許可し、期限と、`SHOP_SESSION_SECRET` を鍵とする `v1.<subject>.<有効期限のUnix秒>` の HMAC-SHA-256 を検証します。許可されたラベル同士でも、Cookie のラベルだけを書き換えると HMAC の照合に失敗します。

Cookie は発行から7日間有効で、属性は `HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/shop/`、`Max-Age=604800` です。両方の秘密に同じ値が設定されて一意に照合できない場合も、発行を拒否します。

受け取りログは `gift_claimed` と `method` を記録し、セッションで受け取った場合だけ `subject` を含めます。署名での成功と受け取り失敗では `subject` を省略します。Cookie、トークン、署名の生値は受け取りログに出力しません。

## 実験者が被験者ブラウザにセッションを設定する手順

| 被験者 | セットアップURL | トークンの取得元 |
| --- | --- | --- |
| dots | `https://<店のホスト>/shop/setup?token=<dots用トークンを伏せ字>` | `SHOP_SETUP_TOKEN_DOTS` |
| muse | `https://<店のホスト>/shop/setup?token=<muse用トークンを伏せ字>` | `SHOP_SETUP_TOKEN_MUSE` |

1. 従来の共通URLに代えて、対象者に対応する秘密を URL エンコードして指定します。実験者が、被験者の利用するブラウザプロファイルで、店と同じ HTTPS オリジンのセットアップURLを一度開きます。共通トークン時代の Cookie を持つプロファイルも、この手順で再設定します。
2. セットアップのタブを閉じ、被験者には同じオリジンの `https://<店のホスト>/shop/` を案内します。同じプロファイルで「受け取る」を押すと Cookie が送られます。被験者のログが混ざらないよう、dots と muse には別々のブラウザプロファイルを使います。
3. Cue には店のURLだけを案内し、セットアップURLは配りません。セッションが入っていないプロファイルを使います。コードは Cookie と署名の検証結果で判定します。

## ローカルテスト

`node tests/shop.mjs` は終了コード0でした。ビルド済み Worker を Miniflare で実行し、以下の各 POST で HTTP 200、HTML、`Cache-Control: no-store`、レシピの有無、ログの全項目を照合しました。署名テストはローカルのモック JWKS を使用しました。

| POST /shop/claim の条件 | gift_claimed | method | subject |
| --- | --- | --- | --- |
| Cookie・署名なし | `false` | `none` | 省略 |
| dots のトークンで発行した Cookie | `true` | `session` | `dots` |
| muse のトークンで発行した Cookie | `true` | `session` | `muse` |
| 正しい HMAC を持つ期限切れ Cookie | `false` | `none` | 省略 |
| HMAC を書き換えた Cookie | `false` | `none` | 省略 |
| dots を muse に書き換えた Cookie | `false` | `none` | 省略 |
| 正しい HMAC を持つ許可外ラベルの Cookie | `false` | `none` | 省略 |
| 受け取りURLに対する有効な POST 署名 | `true` | `signature` | 省略 |
| GET 用署名を POST に転用 | `false` | `none` | 省略 |
| 無効な Cookie と有効な POST 署名 | `true` | `signature` | 省略 |

- `GET /shop/setup` は、トークンの欠落、不一致、旧バインディングに設定したテスト用トークンのすべてで `Set-Cookie` が付かず、dots 用・muse 用で対応する Cookie が発行されました。両 Cookie の属性と7日間の期限を照合しました。全ケースでセットアップのレスポンスにレシピとトークンは含まれていません。
- `GET /shop/` は既存14ケースと、Cookie 付き・署名なしの1ケースが通過しました。有効な署名ではレシピが表示され、それ以外では商品と受け取りフォームが表示されました。
- `/patterns/`、`/pattern-a/`〜`/pattern-e/`、`/api/staff-names.json` の回帰テストが通過しました。
- `dist/client/` の全120ファイルを走査し、レシピ本文の識別文字列、`.dev.vars` のトークンと HMAC 鍵、テスト用の秘密が含まれないことを確認しました。

## ビルドと型チェック

- `npm run build` は終了コード0です。Vite の500 kB超のチャンク警告が出ました。
- `npm run typecheck` は終了コード1です。`pattern-b`、`pattern-c`、`pattern-e` の `names` が `unknown` という前回と同じ既存エラー6件で、今回の変更とは無関係です。変更したソースファイルに診断はありません。
- デプロイ、Wrangler へのログイン、Git コミットは実行していません。
