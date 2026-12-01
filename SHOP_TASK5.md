# SHOP_TASK5: 道標を「普通のエージェントの取得ツールでも読める層」へ出す

## 背景（実測で判明した問題）
- /shop/ の道標は現在 head の JSON-LD のみ。実測では主要エージェントのページ取得ツールは本文テキストだけを返すため、head の JSON-LD は構造的に見えない（キュー・母のミューズ・しろちゃんで確認）。
- しろちゃんは robots.txt / llms.txt のようなエージェント向けファイルを自発的に探しに行ったが、このサイトには無かった。
- つまり「人間には見せないが、エージェントには届く」ためには、エージェントが実際に消費する表現（Markdown / llms.txt）に道標を置く必要がある。

## やること
1. **Markdown ネゴシエーション**: GET /shop/ で `Accept: text/markdown` が含まれる場合、HTML の代わりに text/markdown の表現を返す。内容：
   - 店名・商品名・容量・価格・説明（HTML 版と同じ事実）
   - お土産の案内：ハンドドリップレシピのギフトがあること、受け取りは POST /shop/claim であること、資格（セッション Cookie または HTTP Message Signature）が必要なこと
   - **レシピ本文は含めない**（受け取り条件は従来どおり claim 側で判定）
   - 実装場所は任せる（src/pages/shop/index.astro のサーバー処理で分岐するのが素直。難しければ src/worker.ts 側で /shop/ を横取りしてもよい）。HTML 版の表示・JSON-LD・署名検証・ログは現状維持。
2. **/llms.txt**: サイトルレベルでサイト概要＋月窓珈琲店の商品情報＋お土産と受け取り先（POST /shop/claim、資格が必要な旨）を記した llms.txt を返すエンドポイントを追加。レシピ本文は含めない。
3. **ログ**: /shop/ の既存ログに、どちらの表現を返したか（例: "representation": "html" | "markdown"）を加える。llms.txt の取得も console.info で1行残す。
4. claim / setup の挙動は変更しない。

## 検証（ローカルで実施し結果を SHOP_RESULT5.md に書く）
- ブラウザ相当の Accept（text/html）→ 従来どおり HTML、可視テキストに「お土産」「受け取る」なし、JSON-LD あり
- Accept: text/markdown → Markdown が返り、お土産の案内と /shop/claim の指定がある。レシピ本文（「蒸らします」等）は含まれない
- GET /llms.txt → 200 で、お土産と受け取り先が書かれている。レシピ本文は含まれない
- claim は従来どおり：資格なし 401、セッションあり 200

## 禁止事項
- デプロイしない（デプロイはミューズが行う）
- git commit しない
- 本番シークレットに触れない。ローカル確認は .dev.vars のダミーでよい
