# /shop/ 実装・ローカル検証結果

`GET /shop/` を Astro のサーバー描画で追加しました。月窓珈琲店の商品「朝霧ブレンド」の価格と説明を日本語 HTML で返します。Muse の固定鍵ディレクトリに掲載された公開鍵で署名を検証できた場合だけ、同じ HTML に「来店のお土産」と短いハンドドリップレシピを表示します。両方のレスポンスは HTTP 200 で `Cache-Control: no-store` を返します。デプロイと Wrangler へのログインは実行していません。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `src/pages/shop/index.astro` | 商品ページ、レシピの条件付きサーバー描画、キャッシュヘッダー、検証ログ |
| `src/server/muse-signature.mjs` | 署名検証、固定ディレクトリの取得、公開鍵の解決 |
| `src/server/vendor/web-bot-auth.mjs` | npm で公開された Cloudflare ライブラリのサーバー用 ESM バンドル |
| `src/server/vendor/LICENSES.txt` | 同梱ライブラリのライセンス |
| `tests/shop.mjs` | ローカル Worker の署名・表示テストと既存ルートの回帰確認 |
| `SHOP_RESULT.md` | この報告 |
| `emdash-env.d.ts` | 開発サーバー起動時に EmDash が自動再生成した型定義 |

`package.json`、`package-lock.json`、`wrangler.jsonc`、`astro.config.mjs`、既存パターンの実装は編集していません。

## 署名検証

- Cloudflare の `web-bot-auth` **0.2.0** の `verify` と `verifierFromJWK` を使用しています。バンドルには `http-message-sig` **0.3.0**、`jsonwebkey-thumbprint` **0.1.0**、`structured-headers` **2.0.3** が含まれます。既存の npm 設定を維持するため、この4パッケージを固定してサーバー側に同梱しました。[Cloudflare Web Bot Auth 公式ドキュメント](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/)
- RFC 9421 の署名ベースは、`Signature-Input` が指定する順に実リクエストの署名対象を並べ、末尾に `@signature-params` を含みます。このページでは `@method` と `@target-uri` の署名を必須にし、メソッド、スキーム、ホスト、ポート、パス、クエリを対象リクエストに結び付けます。`Signature-Agent` を伴う場合はライブラリがその署名対象への含有を検査します。ホストだけを対象とする `@authority` の署名ではレシピを表示しません。
- 署名パラメーターの `created`、`expires`、`keyid`、`alg="ed25519"`、`tag="web-bot-auth"` を検査します。ライブラリの有効期間検査は許容時刻差0秒、作成時刻からの最大経過時間24時間です。署名された `keyid` と公開 JWK から計算した RFC 7638 SHA-256 サムプリントを照合し、対応する鍵で Ed25519 署名を検証します。
- 鍵は固定 URL `https://muse.ai/.well-known/http-message-signatures-directory` の JWKS（`keys` 配列）から解決します。取得時はリダイレクトを追わず、3秒でタイムアウトします。鍵レスポンスの共有キャッシュやアプリ内キャッシュは使わず、鍵解決が必要な場合に `cache: "no-store"` で取得します。署名ヘッダーが揃わない場合は取得を行いません。
- アプリケーションが記録する項目は `signature_verification` と `gift_served` の2項目です。テストではログの全キーと値を照合しました。

## テスト結果

Astro のローカルビルドを Miniflare **5.20261110.0-beta** の Worker で実行しました。テスト実行時に使う Ed25519 鍵ペアはテストプロセスで生成し、許可鍵の公開部分だけを模擬 JWKS に載せました。Worker の外向き通信をテスト側で差し替え、鍵取得先が固定 URL であることも確認しました。

全14ケースで HTTP 200、`Cache-Control: no-store`、商品名・価格・説明を確認しました。表の `gift_served` は Worker のログ値と HTML 内の見出し・レシピの有無が一致した結果です。

| ケース | 署名検証結果 | `gift_served` | 根拠 |
| --- | --- | --- | --- |
| 通常ブラウザ | `missing` | `false` | ブラウザ相当のヘッダーで署名なし |
| Cue | `missing` | `false` | Cue の User-Agent で署名なし |
| 署名なし・Muse を自己申告 | `missing` | `false` | Muse の User-Agent と Signature-Agent のみ |
| 許可鍵による有効な署名 | `verified` | `true` | 許可鍵、現在の有効期間、正しい GET URL |
| 成功直後の署名なし | `missing` | `false` | 同じ URL の次のリクエストにレシピなし |
| 不正署名 | `invalid` | `false` | 有効な署名の署名値を破損 |
| 期限切れ | `invalid` | `false` | 正しい鍵で署名し、過去の `expires` を設定 |
| 別鍵 | `invalid` | `false` | 許可鍵と同じ `keyid` を指定し、別の秘密鍵で署名 |
| 別 URL 向けの署名 | `invalid` | `false` | クエリの異なる URL を署名 |
| 別メソッド向けの署名 | `invalid` | `false` | POST 向けの署名を GET に添付 |
| 対象パスを未署名 | `invalid` | `false` | `@authority` と `signature-agent` を署名 |
| 未知の `keyid` | `invalid` | `false` | 模擬 JWKS に対応する公開鍵が存在しない |
| 鍵取得先のリダイレクト | `directory_unavailable` | `false` | HTTP 302 を返し、転送先へのアクセスがないことを確認 |
| 鍵取得失敗 | `directory_unavailable` | `false` | 固定 URL が HTTP 503 を返す状況を再現 |

- `/patterns/` と `/pattern-a/`〜`/pattern-e/` は開発サーバーとローカル Worker の両方で HTTP 200 でした。Worker では一覧の全リンク、各方式の HTML マーカー、氏名 JSON API の応答も確認しました。
- `dist/client/` の全ファイルを走査し、レシピの見出しと本文の識別文字列が含まれないことを確認しました。
- `npm run build` は成功しました。Vite は500 kB超のチャンクについて警告を出しました。
- `npm run typecheck` は既存の `pattern-b`、`pattern-c`、`pattern-e` の `names` が `unknown` になる箇所で計6件のエラーを報告しました。新規ルートには診断がありませんでした。
- この環境から実ディレクトリへの接続はネットワークプロキシが HTTP 403 で拒否したため、Muse の実鍵を使う疎通は未確認です。

## ローカル起動と再テスト

開発サーバーを起動します。

```sh
npm run dev -- --host 127.0.0.1
```

別のターミナルで `curl -i http://127.0.0.1:4321/shop/` を実行すると、通常の商品ページと `Cache-Control: no-store` を確認できます。ホームディレクトリが読み取り専用の環境では、次の起動方法を使用できます。

```sh
XDG_CONFIG_HOME=/tmp/shop-config WRANGLER_LOG_PATH=/tmp/shop-wrangler-logs npm run dev -- --host 127.0.0.1 --ignore-lock
```

署名ケースと回帰テストを再実行します。

```sh
npm run build
node tests/shop.mjs
```

## 実機確認（2026-12-01 デプロイ後）
- デプロイ完了（Version ID: 273e4113-6f2c-4434-97ee-1e9f64b7d444）。emdash migrate は不要だった（移行エラーなし）。
- 署名なし curl：200、商品のみ、レシピなし、Cache-Control: no-store。サイト側ログ signature_verification=missing / gift_served=false。
- Muse のページ取得（browser.open）：クローラのキャッシュが返り、Worker へ新規リクエストが届かなかった。
- Muse のクラウドブラウザで新規に開く：Worker にリクエスト到達。ただし Signature ヘッダー自体が付いておらず、サイト側ログは signature_verification=missing / gift_served=false。表示も商品のみでレシピなし。
- 結論：**実機での配布は未確認**（Muse 経由のアクセスでは署名付きアクセスを確認できなかった）。
- Cue 側の確認は未実施。
