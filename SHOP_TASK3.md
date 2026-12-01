# 追加タスクその3: セットアップトークンとセッションを被験者別にする

対象: ~/workspace/agent-signpost-test。前回（SHOP_TASK2.md / SHOP_RESULT2.md）で実装した二段階の受け取り（セッション方式＋署名方式）への追加変更。既存の署名検証、/patterns/、/pattern-a/〜/pattern-e/ は変更しない。デプロイしない。gitコミットしない。

## 目的
受け取り権を被験者ごとに配り分け、ログで「誰が受け取ったか」まで分かるようにする。
- 許可する被験者: `dots` と `muse` の2種類。
- Cue にはセットアップURLを渡さない（＝Cookieを持たないので受け取れない）。コード側で Cue を名指しで判定・排除することはしない。

## 変更内容

### 1. セットアップトークンを被験者別にする
- GET /shop/setup は `?token=<トークン>` を、被験者ごとの秘密と照合する。
  - dots用: Worker シークレット `SHOP_SETUP_TOKEN_DOTS`
  - muse用: Worker シークレット `SHOP_SETUP_TOKEN_MUSE`
  - ローカル開発用は `.dev.vars` に両方を置く（コミット対象外は維持）。
- 一致した被験者のラベルをセッションに焼き込む。一致しない／欠落の場合は従来どおり Cookie を発行せず、レシピも出さない。
- 旧来の単一トークン `SHOP_SETUP_TOKEN` は廃止する（コード・.dev.vars の両方から参照を外す）。

### 2. セッション Cookie に被験者ラベルを含める
- 形式は例えば `v1.<subject>.<有効期限のUnix秒>.<HMAC>` とし、HMAC の対象に subject を含める（ラベルを書き換えたら検証が落ちること）。
- subject の許容値は `dots` と `muse` のみ。それ以外は無効なセッションとして扱う。
- Cookie 属性・有効期限（7日）は前回どおり。

### 3. ログ
- POST /shop/claim のログに `subject` を追加する（session の場合のみ。signature の場合は subject は付けないか null）。
- 既存の gift_claimed / method は維持する。生の Cookie 値・トークン・署名値は記録しない。

### 4. テスト（ローカル、tests/shop.mjs を拡張）
- dots用トークンで setup → Cookie 発行 → claim でレシピあり、ログ subject=dots。
- muse用トークンで setup → Cookie 発行 → claim でレシピあり、ログ subject=muse。
- 一方のトークンを他方と取り違えた等、未知のトークンでは Cookie が発行されない。
- subject を改ざんした Cookie（例: dots を muse に書き換え）→ HMAC 不一致で claim 失敗。
- 旧トークン（SHOP_SETUP_TOKEN 前提の値）では発行されない。
- 前回の全ケース（セッションなし／期限切れ／改ざん／署名POST／GET転用拒否／GET /shop/ の表示／既存パターンの回帰）が引き続き通る。
- dist/client/ にレシピ本文と秘密が含まれないことを確認する。

## 完了報告（SHOP_RESULT3.md）に含めること
- 変更ファイルの一覧
- セッションの新しい形式と、被験者ラベルの検証方法
- 被験者ごとのセットアップURLの形式（トークン部分は伏せる）と、実験者が被験者ブラウザへセッションを植える手順（従来手順からの差分）
- テスト結果（ケースごとに gift_claimed / method / subject）
- `npm run build` と `npm run typecheck` の結果（既存エラー6件は今回と無関係である旨）
