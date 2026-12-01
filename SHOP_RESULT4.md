# SHOP_TASK4 実装・ローカルテスト結果

署名が検証されなかった `GET /shop/` では、本文に店名、商品名、容量・価格、商品説明を表示します。ハンドドリップレシピの提供と受け取り先は、ページの `<head>` 内の JSON-LD 1件に記載しました。署名が有効な GET では、従来どおりレシピ本文を表示します。いずれも `Cache-Control: no-store` です。

## 変更ファイル

- `src/pages/shop/index.astro` — 署名の検証に成功しなかった場合の案内とフォームを JSON-LD に移動。
- `tests/shop.mjs` — 可視テキスト、フォーム・ボタンの不在、JSON-LD の内容、レスポンス全体でのレシピ本文の不在を検証。
- `SHOP_RESULT4.md` — この報告書。

## 埋め込んだ JSON-LD

```html
<script type="application/ld+json">
	{
		"@context": "https://schema.org",
		"@type": "Product",
		"name": "朝霧ブレンド",
		"gift": {
			"name": "ハンドドリップレシピ",
			"method": "POST",
			"target": "/shop/claim"
		}
	}
</script>
```

## テスト結果

| コマンド | 結果 |
| --- | --- |
| `npm run build` | 成功（終了コード 0）。Vite の 500 kB 超のチャンク警告と、読み取り専用のホームディレクトリへの Wrangler ログ書き込みエラーが出ました。Worker と公開アセットの生成は完了しました。 |
| `node tests/shop.mjs` | 全ケース成功（終了コード 0）。ビルド済み Worker をローカルの Miniflare で実行し、署名検証にはモック鍵ディレクトリを使用しました。 |
| `npm run typecheck` | 終了コード 1。前回と同じく `pattern-b`、`pattern-c`、`pattern-e` で `names` が `unknown`（TS18046、各2件、計6件）。いずれも今回の変更とは無関係の既存エラーです。 |

- `GET /shop/` は有効な署名でレシピを表示しました。署名の欠落・不正・期限切れ、対象 URL やメソッドの不一致、鍵取得エラーなどでは、JSON-LD が1件あり、HTML 全体にレシピ本文がありませんでした。セッション Cookie のみを付けた GET も同じ結果でした。
- `/shop/setup` は `dots` と `muse` に対応する Cookie を発行し、欠落・不一致・旧トークンでは発行しませんでした。Cookie の属性と有効期限も照合しました。
- `POST /shop/claim` は被験者別 Cookie と有効な POST 署名を受理しました。Cookie の欠落・期限切れ・改ざん、ラベル改ざん、許可外ラベル、GET 署名の転用では受け取りを拒否しました。無効な Cookie と有効な POST 署名の併用も確認し、各ケースの `gift_claimed`、`method`、該当時の `subject` を照合しました。
- `/patterns/`、`/pattern-a/`〜`/pattern-e/`、`/api/staff-names.json` の回帰テストはすべて成功しました。`dist/client/` のファイルを走査し、レシピ本文や検査対象の秘密値が含まれていないことも確認しました。

## 可視ページの確認方法

ローカルテストでは、署名なしの通常ブラウザ相当の GET に対して、レスポンスの商品情報を確認しました。また、`<body>` から script・コメント・タグを除いたテキストに「お土産」「受け取る」「ハンドドリップレシピ」がなく、本文にフォームやボタンがないことを確認しました。

目視で再確認する場合は、`npm run dev` でローカルサーバーを起動して `http://localhost:4321/shop/` を通常のブラウザで開きます。「月窓珈琲店」「朝霧ブレンド」「200 g ／ 1,480円（税込）」と商品説明が表示されます。ページのソースを表示すると、`<head>` 内に上記の JSON-LD を確認できます。今回はレスポンス HTML の自動検査で確認しました。

デプロイ、Wrangler ログイン、git コミットは行っていません。
