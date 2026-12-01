# SHOP_TASK6: 受け取りを GET でもできるようにする（エージェントのブラウザは POST を送れない）

## 背景（実測で判明した問題）
- 道標の発見層は直った（Markdown / llms.txt 経由で claim の存在に届くようになった）。
- しかし被験者（しろちゃん）のブラウザはページを開く（GET）ことしかできず、POST リクエストを送れないため、受け取りで詰まった。本人の申告ではリクエストは1回も送られていない。
- 一般のエージェントのブラウザ／取得ツールは「URLを開く」操作が基本で、任意の POST を送れる方が少数派。受け取りを GET でも可能にすれば、リンクを開く操作だけで完結する。

## やること
1. **GET /shop/claim を追加**：既存の POST と全く同じ資格判定（セッション Cookie または HTTP Message Signature）・同じ応答（成功時はレシピ、失敗時は「受け取りできませんでした」等、既存の文面とステータスの流儀に合わせる）。判定ロジックは POST と共通化し、二重実装にしない。
2. **道標側の案内を GET 前提に更新**：
   - Markdown 表現（/shop/ の Accept: text/markdown）と /llms.txt の案内：受け取り先を「GET /shop/claim を開く」形に書き換える（URL をそのまま辿れる表現にする）。
   - head の JSON-LD の gift も method を GET に合わせる。
   - POST も引き続き使える旨は、案内文には書かなくてよい（エンドポイントとしては残す）。
3. ログ：GET claim でも既存の gift_claimed ログが出ること（method 区別があれば session/signature の別は維持）。

## 検証（ローカルで実施し結果を SHOP_RESULT6.md に書く）
- GET /shop/claim、資格なし → レシピが返らない（既存 POST の失敗時と同じ扱い）
- GET /shop/claim、有効なセッション Cookie → レシピが返り、ログに gift_claimed: true
- POST /shop/claim が従来どおり動く（回帰）
- Markdown / llms.txt / JSON-LD の案内が GET 前提になっている
- 既存テスト（tests/shop.mjs）が全て通る。必要なら GET のケースを追加

## 禁止事項
- デプロイしない（デプロイはミューズが行う）
- git commit しない
- 本番シークレットに触れない
