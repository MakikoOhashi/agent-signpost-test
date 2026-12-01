# 実装指図その2：/shop/ に二段階の受け取り（セッション方式）を追加

対象プロジェクト: ~/workspace/agent-signpost-test（EmDash、Astro + @astrojs/cloudflare、D1、R2、Wrangler）
GitHubは使わない。既存の /patterns/ と /pattern-a/〜/pattern-e/ は変更しない。wrangler.jsonc と package.json の既存設定は維持する。
前回（SHOP_TASK.md / SHOP_RESULT.md）の署名検証による配布は**捨てずに残す**。今回はそれにセッション方式の受け取りを追加する。

## 背景（実験の設計変更）
- 署名方式だけだと「Museのクラウドブラウザは署名を付けない」という製品仕様の話で終わり、エージェントの振る舞い（気づく／取りに行く／持ち帰る）が観測できない。
- そこで二段階にする。(1) 誰にでも「お土産があること」と「受け取る」ボタンを見せる。(2) レシピを受け取れるのは、事前に店のテスト用セッションを持たせたブラウザだけ。実験では被験者（夫のミューズ）に素のURLと「この店見てみて」だけを渡す。

## 絶対に守ること
- デプロイしない（wrangler deploy / wrangler login は実行しない。デプロイは本人の合図があるまで保留）
- ローカル実装とローカルテストまでで止め、結果を SHOP_RESULT2.md に報告する
- レシピ文字列を /shop/ の初期HTML・公開アセット・通常レスポンスに含めない（前回と同じ制約）

## 要件
1. GET /shop/ の変更
   - 署名検証が通った場合の挙動は前回のまま残す（同じHTMLに「来店のお土産」見出し＋ハンドドリップレシピを追加）。
   - 署名が通らなかった場合（通常ブラウザ／Cue／署名なし／不正／期限切れ／別鍵／鍵取得失敗）は、商品ページに加えて以下を表示する。レシピそのものは表示しない。
     - 「来店のお土産・ハンドドリップレシピ」の案内文（レシピ内容を含まない。受け取り方を懇切丁寧に説明しすぎないこと。「お土産があります」＋ボタン、くらいの情報量にする）
     - 「受け取る」ボタン（POST /shop/claim へ送るフォーム）
   - 両レスポンスに Cache-Control: no-store を付ける（前回どおり）。

2. POST /shop/claim（受け取りエンドポイント）を新設する
   - 次のどちらかが満たされればレシピを返す（200、Cache-Control: no-store、レシピを含むHTML）。
     - (a) 有効なセッション Cookie を持っている
     - (b) 有効な HTTP Message Signature が付いている（前回の verifyMuse を再利用）
   - どちらも満たさなければ、レシピなしの「受け取りできませんでした」系のページを200で返す（Cache-Control: no-store）。理由の詳細やヒントは書かない。
   - ボタンのフォームは素のPOSTでよい（JavaScript必須にしない）。

3. セッションの発行（GET /shop/setup）
   - クエリ `?token=<セットアップトークン>` がサーバー側の秘密（wrangler secret `SHOP_SETUP_TOKEN`。ローカル開発用は `.dev.vars` に置き、コミット対象外・公開しない）と一致した場合だけ、セッション Cookie を発行してセットする。
   - トークンが違う・無ければ Cookie を発行せず、レシピも出さず、200の素っ気ないページだけ返す。
   - セッション Cookie は HMAC 署名付きの値にする（例：`v1.<有効期限>.<hmac>`、WebCrypto を使用）。秘密は wrangler secret `SHOP_SESSION_SECRET`（ローカル開発用は `.dev.vars`）。
   - Cookie 属性：HttpOnly、Secure、SameSite=Lax、Path=/shop/、有効期限は発行から7日。
   - /shop/setup へのリンクを /shop/ や他の公開ページに置かない。実験者が被験者のブラウザで一度だけ開くためのURLである。

4. ログ
   - /shop/claim の試行ごとに、受け取り結果（gift_claimed true/false）と判定方法（session / signature / none）だけを記録する。
   - 生の Cookie 値、セットアップトークン、署名値、公開鍵は記録しない。
   - GET /shop/ の既存ログ（signature_verification / gift_served）は維持する。

5. 既存の制約の維持
   - /patterns/ と /pattern-a/〜/pattern-e/ は変更しない。回帰確認する。
   - レシピ文字列が dist/client/ の公開アセットや通常HTMLに含まれないことを確認する。

## テスト（ローカル）
- セッションなしで POST /shop/claim → レシピなし（gift_claimed=false）
- 正しいセットアップトークンで /shop/setup → Cookie がセットされる
- その Cookie 付きで POST /shop/claim → レシピあり（gift_claimed=true）
- 期限切れ・改ざんした Cookie で POST /shop/claim → レシピなし
- 間違ったセットアップトークン → Cookie なし
- 署名付き（前回のモックJWKS）で POST /shop/claim → レシピあり
- GET /shop/（署名なし・セッションなし）のHTMLにレシピが含まれないこと
- /patterns/ と A〜E の回帰確認
- `npm run build` と、既存の `npm run typecheck`（既存エラー6件は今回と無関係）の結果を記録する

## 完了報告（SHOP_RESULT2.md）に含めること
- 追加・変更したファイルの一覧
- セッションの設計（Cookieの形式、有効期限、HMACの方式、秘密の管理方法）
- セットアップURLの形式（トークン部分は伏せて書く）と、実験者が被験者のブラウザへセッションを植える手順
- テスト結果（各ケースの gift_claimed と根拠）
- ローカルでの /shop/ 起動確認方法
