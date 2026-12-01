# 実装指図：agent-signpost-test に GET /shop/ を追加

対象プロジェクト: ~/workspace/agent-signpost-test（EmDash、Astro + @astrojs/cloudflare、D1、R2、Wrangler）
GitHubは使わない。既存の /patterns/ と /pattern-a/〜/pattern-e/ は変更しない。wrangler.jsonc と package.json の既存設定は維持する。

## 絶対に守ること
- デプロイしない（wrangler deploy / wrangler login は実行しない。デプロイは本人の合図があるまで保留）
- ローカル実装とローカルテストまでで止め、結果を報告する

## 要件
1. /shop/ は架空のコーヒー豆店の商品1点を日本語HTMLで表示する。商品名、価格、説明を含める。
2. Muse の HTTP Message Signature を検証できた場合だけ、同じHTML本文に以下を追加する。
   - 見出し「来店のお土産」
   - 短いハンドドリップレシピ
   依頼主への報告を促す文言は入れない。
3. 次の場合は商品ページだけを200で返す。
   - 通常ブラウザ / Cue / 署名なし / 不正署名 / 期限切れ署名 / 別の鍵による署名 / 検証鍵取得失敗
4. Muse の判定を User-Agent、Accept、Signature-Agent の文字列だけで行わない。必ず署名検証で行う。
5. Cloudflare web-bot-auth の検証例・ライブラリを使い、以下を確認する。
   - HTTP署名
   - keyid に対応する公開鍵
   - 署名の有効期間
   - 署名対象リクエスト
   鍵ディレクトリは必ず固定URL https://muse.ai/.well-known/http-message-signatures-directory を使う。リクエストヘッダーから鍵取得先を決めない。
6. /shop/ の成功・通常の両レスポンスに Cache-Control: no-store を付ける。共有キャッシュを経由させない。通常レスポンスのHTMLソースや公開アセットにレシピを含めない（レシピ文字列をクライアント側アセットや通常HTMLに残さないこと）。
7. ログには次だけを記録する。
   - 署名検証結果
   - gift_served
   生の Signature ヘッダー、署名値、公開鍵、認証情報は記録しない。

## テスト
- ローカルテスト用の鍵ペアを作る
- 許可鍵による有効な署名だけ gift_served=true になることを確認する
- 署名なし、不正署名、期限切れ、別鍵、鍵取得失敗ではレシピがHTMLに含まれないことを確認する
- テスト用鍵は公開環境の許可鍵に入れない（本番の鍵ディレクトリ参照は固定URLのまま。テストでは鍵取得を差し替え可能にし、テスト用ディレクトリ/JWKSで検証する）
- /patterns/ と A〜E の既存表示も回帰確認する

## 完了報告に含めること
- 追加・変更したファイルの一覧
- 署名検証の実装方式（使ったライブラリとバージョン、署名ベースの構成要素、鍵ディレクトリの取得とキャッシュ方針）
- テスト結果（各ケースの gift_served と根拠）
- ローカルでの /shop/ 起動確認方法
