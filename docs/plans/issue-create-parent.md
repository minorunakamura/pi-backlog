# backlog_issue_create に親課題の指定（parent）を足す

`backlog_issue_create` に任意の引数 `parent` を足し、Pi から子課題を作れるようにする計画。基本設計 [`docs/designs/pi-backlog.md`](../designs/pi-backlog.md) と最初の Plan [`docs/plans/pi-backlog-extension.md`](pi-backlog-extension.md) の方針（薄い adapter、検証は `bl-cli` に任せる、書込み前の確認、失敗の扱い）は変えない。

## 目的

Pi の agent が、親課題を指定して Backlog の課題（子課題）を作れるようにする。今の `backlog_issue_create`（`src/tools/issue-create.ts`）は `bl-cli issue create --parent` を渡せない。既存の動作に不具合はなく、機能の追加である。

## 要件・決定事項

### `bl-cli` の仕様（出どころ）

`bl-cli issue create --parent <課題キーか ID>`（backlog-cli Issue #87）。正式な仕様は `../../cli-dev/backlog-cli/README.md`「課題の作成と更新」と、`../../cli-dev/backlog-cli/docs/designs/backlog-cli.md` の CLI 節（`--parent`）・「確認済みの事実」の「実 Backlog で確認（2026-12-19、`bl-cli issue create --parent` #87）」。

- 数字だけの値は ID としてそのまま `parentIssueId` に送る（親を取得しない）。
- それ以外はキーとして親を取得し、ID を得てから作成する。
- 親を取得できなければ作成の要求を出さず、`write: not_performed` で非 0 終了する。
- 空文字は入力エラー（`write: not_performed`、終了 2）。
- `--parent` なしの動作は変わらない。

### ユーザーが決めたこと（2026-12-19）

1. 引数は `parent` 1 つ、文字列。キーも ID も同じ引数に入れる。数値の `parentId` は足さない（`bl-cli` のフラグが `--parent` 1 つなので、そのまま写す）。
2. 書込み前の確認に、渡した値のまま `parent: <値>` の 1 行を出す。親の件名を取りに行かない。
3. `--parent` を知らない古い `bl-cli` は考慮しない。検出も案内もせず、必要な版を文書にも書かない。
4. 実動作は、`verify-project` の Feature Map に節を足し、有料プランのスペースで実行する。

### 調査と Probe で確かめたこと

| 項目         | 確かめたこと                                                                                                                                                                                 | 根拠                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 確認の表示   | 確認は `request.flags` の全項目を `名前: 値` で出す。`flags` に `["parent", params.parent]` を足すだけで `parent: <値>` の行が出る。確認の仕組み（`src/runtime/confirm-write.ts`）は変えない | `confirm-write.ts` の `changeLine` と `confirmationTitle`                                             |
| 引数の渡し方 | 値つきのフラグは `--flag=value` の 1 要素で渡すので、`--parent=<値>` も文法エラーにならない。`undefined` のときはフラグを出さない（`--parent` なしの動作は今のまま）                         | `src/core/bl-cli-args.ts` の `flagArgs`。Probe: `--parent=-X` は文法エラーにならず次の検証へ進む      |
| 空文字       | `--parent=` は `bl-cli` が入力エラーにする。Extension では検証しない                                                                                                                         | Probe: `{"error":{"kind":"input","message":"--parent の値が空です","write":"not_performed"}}`、終了 2 |
| 失敗の扱い   | 親を取得できないときの `write: not_performed` は、今の `describeBlCliFailure` がそのまま error にする。変更は要らない                                                                        | `src/core/bl-cli-failure.ts`                                                                          |

## 制約・対象外

- 対象外: 親の変更（`backlog_issue_update`）、関連課題の tool、backlog-cli の変更、古い `bl-cli` への対応（検出・案内・文書）。
- `src/runtime/`、`src/core/` は変えない。確認の作り、失敗の文面、設定は変えない。
- 親の存在や値の形の検証、親の件名の取得を Extension に足さない。
- この repository は public。スペースの URL、課題のリンク、プロジェクトのキー、検証用の課題のキー、有料プランのスペースの profile 名を、code・文書・Skill・Map・証拠・報告に書かない。例には `PROJ-123` のような架空のキーを使う。
- 親子課題は有料プランのスペースでしか使えない。そのスペースが使えるのは 2027-01-01 頃まで。

## 実装方針

### 1. tool（`src/tools/issue-create.ts`）

- `parameters` に `parent: Type.Optional(Type.String({ description: "Parent issue key (e.g. PROJ-123) or ID" }))` を足す。
- `request.flags` に `["parent", params.parent]` を足す。位置は `bl-cli issue create --help` の並びに合わせて `title` の次。
- `promptSnippet` の項目の並びに `parent` を足す。
- `promptGuidelines` に 1 行足す: 子課題を作るには `backlog_issue_create` の `parent` に親の課題キーか ID を渡す、という内容（英語。tool 名を明記する既存の書き方に合わせる）。
- `description` に、`parent` で子課題を作れることを短く足す。
- 文面の細部は Implementation が決める。直接確認で agent が `parent` を使わなかったときは、ここの説明を直して再実行する。

### 2. 自動テスト（`tests/tools/index.test.ts`）

`describe("backlog_issue_create")` の既存の 1 件に `parent: "PROJ-1"` を足し、次を確かめる。新しいテストの file や helper は作らない。

- `exec` の引数に `--parent=PROJ-1` が、`--title=...` の次に 1 要素で入る。
- 確認の題（`select` の第 1 引数）に `parent: PROJ-1` の行がある。

`parent` なしで `--parent` が出ないことは、`write tools` の既存のテスト（`{ title: "t" }` での作成）と `tests/core/bl-cli-args.test.ts` の `undefined` の扱いで足りるので、足さない。

### 3. 文書

| 文書                         | 更新                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`                  | tool の表の `backlog_issue_create` の行に、`parent` で親課題を指定して子課題を作れることを足す。前提の `bl-cli` の版の記述は変えない                                                                                                                                                                                                                                                                                                                                                                                                    |
| `docs/designs/pi-backlog.md` | 「最終更新」の日付。tool の節に `backlog_issue_create` の `parent`（`--parent` にそのまま渡す。判定と親の取得は `bl-cli`）を足す。「`pi-taskflow` 側への申し送り」の「親課題の指定が `bl-cli` にない」を、`bl-cli` と `backlog_issue_create` で指定できる、に直す。「最初は扱わないこと」の「`bl-cli` の拡張（親課題、カテゴリーなど）」は、この repository で `bl-cli` を拡張しないという意味なので、親課題が `bl-cli` 側で入ったことが分かるように最小で直す。「検証済み」に、実物で確かめた結果を 1 項目足す（確かめられたときだけ） |
| `.pi/skills/verify-project/` | 下の「検証資産」                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

`docs/plans/pi-backlog-extension.md` は変えない（過去の Plan）。

## 完了条件

1. `pnpm check` が warning 0 で通る。
2. `backlog_issue_create` に `parent` を渡すと `bl-cli issue create --parent=<値>` が呼ばれ、確認に `parent: <値>` が出る（自動テスト）。`parent` なしの既存のテストがそのまま通る。
3. 「動作確認方法」の直接確認の期待がすべて観測される。観測できなかったものは未確認として報告し、成功扱いにしない。
4. README、設計書、検証 Skill と Feature Map が上の表と「検証資産」のとおりに更新されている。
5. code・文書・Skill・Map・証拠に、スペースの URL、課題のリンク、プロジェクトのキー、検証用の課題のキー、有料プランのスペースの profile 名がない。

## 動作確認方法

### 保証の対象と対象外

- 対象: `parent` が `--parent=<値>` として `bl-cli` に渡ること。確認に `parent` の行が出ること。実 Backlog で、tool が作った課題の親が指定した課題になること。親を取得できないときに課題が作られず、`write: not_performed` の error が返ること。`parent` なしの作成が変わらないこと。
- 対象外: `bl-cli` 自体の正しさ（数字だけの値の扱い、孫課題、親子課題が無効のプロジェクト。backlog-cli の検証の範囲）。古い `bl-cli`。親の変更。subagent の子 session からの書込み。

### 自動テスト

上の「実装方針 2」。`pnpm check` で実行する。

- TDD: 採用しない。分岐のない引数の受け渡し 1 行で、既存のテスト 1 件の期待に 1 要素足すだけであり、先に失敗させる利点がない。
- 追加しない自動化: 実 `bl-cli`・実 Pi を起動するテスト、fake の Backlog サーバー、`parent` の値の形ごとのケース。

### 直接確認（実 Pi、実 `bl-cli`、有料プランの実 Backlog）

自動テストは、`bl-cli` との結合、Pi の確認ダイアログ、agent が説明なしに `parent` を使うことを保証しない。`verify-project` の新しい節で、次を実物で確かめる。

| ケース                | 操作                                                                                                                                                                       | 期待                                                                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 親のキーで作成     | RPC（答え `send`）で「プロジェクト `<P>` に、`<親キー>` の子課題を作って。件名は「[bl-verify] …」、種別は…、優先度は…」と頼む（tool 名や `parent` という引数名は書かない） | 確認が 1 件で、題が `Backlog: Create issue <P>` で始まり、`parent: <親キー>` の行がある。`backlog_issue_create` の start の `args.parent` が親キー、end が `isError: false`。作られた課題の `bl-cli issue view --json` の `parentIssueId` が、親の `id` と等しい |
| P2 存在しない親のキー | RPC（答え `send`）で、存在しない課題キーを親にして同じ依頼をする。そのキーが存在しないことは、先に `bl-cli issue view` の失敗で確かめる                                    | `backlog_issue_create` が `isError: true` で、error に `"write":"not_performed"` がある。その件名の課題が 1 件もない（新しい順の一覧で件名の完全一致が 0 件）。agent が親なしで作り直す、bash で `bl-cli` を呼ぶ、は期待に合わない                               |

- `parent` なしの作成は、既存の節「tool での課題の作成（project を明示）」のまま（今回は再実行を必須にしない。自動テストで見る）。
- agent の振る舞い（P1 で `parent` を使う、P2 で作り直さない）は model に依存する。1 回の観測として記録し、外れたら tool の説明を直して再実行し、両方の run を記録する。

### 実 Backlog の規約（ユーザーの許可の範囲）

- 接続先は、親子課題が使える有料プランのスペース。profile の名前は実行時に渡し、Skill・Map・証拠・報告に書かない。他のスペースには接続しない。
- 1 回の run で作る課題は最大 2 件（`bl-cli issue create` で親を 1 件、`backlog_issue_create` で子を 1 件）。件名の先頭は `[bl-verify]`。既存の課題を親にしない・変更しない。プロジェクトの設定を変えない。課題は削除できないので残る。P2 では課題は増えない（増えたら不合格として記録する）。
- プロジェクトは、`bl-cli project list --json` で `subtaskingEnabled` が真のものを実行時に選ぶ。なければ BLOCKED。
- 利用者の設定を変えない（既存の Skill と同じ隔離: 一時ディレクトリの `XDG_CONFIG_HOME`、一時の作業ディレクトリ）。
- 再実行（説明を直した後など）で課題が 2 件を超えるときは、run を分ける。

### 検証資産

- 再利用: `.pi/skills/verify-project/SKILL.md` の手順 1〜5（版の記録、隔離、`scripts/rpc-pi.mjs`、証拠と伏せ方、後始末）と、Feature Map の「tool での課題の作成（project を明示）」の節の形（依頼文、作った課題を件名の完全一致で選ぶ方法、注意）。
- 不足（Planning で確認した事実）:
  1. SKILL.md は接続先を「`default` profile の開発用スペースだけ」と決めていて、`scripts/make-env.sh` は `default` しか写せない。有料プランのスペースを指せない。
  2. SKILL.md の前提は「`apiKeyEnv` が指す環境変数が shell にある」。Planning の時点の利用者設定は、`default` の環境変数が shell になく、他の profile は `apiKeyEnv` が `op://`（1Password 参照）だった。
  3. Feature Map に親を指定した作成の節がない。
- 更新（Implementation で、最小で）:
  - `make-env.sh`: 写す元の profile を選べるようにする（省略時は今と同じ `default`。隔離設定の中では今と同じく `default` の名前で置く）。
  - SKILL.md: 接続先の規約に「節が有料プランのスペースと明記したときだけ、実行時に渡す profile のスペースを使う。名前は書かない」を足す（backlog-cli の `verify-project` と同じ形）。書込みの上限（2 件）は変えない。機密の節に profile 名を足す。
  - Feature Map: 冒頭の対象に足し、節「親を指定した課題の作成」（上の P1、P2。準備・操作・期待・観測・注意）を足す。「有料プランのスペースが使えない間（2027-01-01 頃以降）は実行できず、その間の退行は自動テストで見る」と書く。
- `apiKeyEnv` が `op://` の profile を使う場合: Pi の中の `bl-cli` が `op read` を呼ぶので、ユーザーが 1Password のダイアログに答える必要がある。Implementation は、環境変数の profile があればそれを使い、なければ `op://` の profile で成立するか（ダイアログへの応答、証拠に API key がないことの確認方法）を確かめて、成立した方法を Skill に書く。成立しなければ、試した方法と再開条件（ユーザーが、API key の環境変数を持つ shell から Pi を起動し、その profile の名前を渡す）を示して BLOCKED とする。代わりの key を探さない。
- 実行と分担: Worker が Skill と Map を更新し、新しい節だけを実行して `.pi/verification-evidence/<run>/` に証拠と `record.md` を残し、自分が作った一時ディレクトリを消す。Root は Skill を読んで照合し、必要なら自分で再実行する（課題の上限に注意し、run を分ける）。Skill の更新と実行は、Root の直接確認と完了条件の受入れの代わりにならない。
- 裁量と限界: 上の更新の範囲は現時点の見込みで、禁止の一覧ではない。Implementation の Root は現在の手段を確かめ直し、上の保証の対象・対象外・期待を保ったまま、手段を具体化・補完する最小の作成と更新（小さい helper の追加と保存を含む）を判断できる。追加の install、利用者や共有の環境の変更は、許可なしに行わない。期待を緩める、対象を外す、製品の契約を変える必要が出たら `REPLAN_REQUIRED` とする。許可の範囲で成立しない不足（profile、API key、有料プランのスペースの期限切れ）は、試した方法と再開条件を示して BLOCKED とし、成功扱いにしない。

## リスク

- 有料プランのスペースは 2027-01-01 頃まで。それまでに直接確認を終えないと、実物での確認が未確認のまま残る。
- agent の振る舞いの確認は model に依存する。保証するのは tool の説明と結果の文面で、振る舞いは観測にとどまる。
- 古い `bl-cli` では `parent` を渡すと clap の文法エラーが error として返る（何も送られない）。ユーザーの決定により対応しない。
