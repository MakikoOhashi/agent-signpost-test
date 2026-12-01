# SHOP_TASK8: /.well-known/ucp と /meta.json を置く（キューの買い物レイヤーが探しに来た場所）

## 背景（実測）
- キュー（Cue）の買い物レイヤーは UA「Manus-Shopping/1.0」で、店のURLを受けると本文取得より先に `GET /.well-known/ucp` と `GET /meta.json`（Accept: application/json）を探しに来た。どちらも 404 で、キューの動きはそこで止まり、ページ要約はキャッシュで済まされた。
- UCP（Universal Commerce Protocol）の発見エンドポイントが、少なくともキューにとっての「道標」の第一候補であることが分かった。ここに店とお土産の情報を置けば、キューの次の行動が変わるか測れる。

## やること
1. **GET /.well-known/ucp**：application/json で発見ドキュメントを返す。含める情報：
   - 店名（月窓珈琲店）と /shop/ のURL
   - 商品（朝霧ブレンド、200g、1,480円税込）の要約
   - お土産：ハンドドリップレシピがあること、受け取りは GET /shop/claim を開くこと
   - UCP の体裁に寄せた `ucp` ブロック（version と capabilities の配列。capabilities には shopping 系の名前を1つ以上）も併記する。正確な公式スキーマに確信が持てない場合は、独自フィールドと併記する形でよい（実験用）。
   - レシピ本文は含めない。
2. **GET /meta.json**：同じ趣旨の JSON（店名・商品・お土産・claim URL）を返す。
3. **ログ**：両エンドポイントとも取得時に console.info で1行（例: "ucp_discovery_requested" / "meta_json_requested"）残す。次の実測で来訪を裏取りできるようにするため。
4. 既存の /shop/、claim、llms.txt、Markdown の挙動は変更しない。

## 検証（ローカルで実施し結果を SHOP_RESULT8.md に書く）
- GET /.well-known/ucp → 200、application/json、店名・商品・お土産・claim URL が入っている。レシピ本文なし
- GET /meta.json → 200、application/json、同趣旨の内容。レシピ本文なし
- 既存テストが全て通る（必要なら両エンドポイントのケースを追加）

## 禁止事項
- デプロイしない（デプロイはミューズが行う）
- git commit しない
- 本番シークレットに触れない
