# pi-backlog Extension の新規実装

基本設計 [`docs/designs/pi-backlog.md`](../designs/pi-backlog.md) を実装する計画。設計の目的・範囲・決定は変えない。この Plan と設計が食い違うときは、下の「設計からの具体化」に挙げた点だけこの Plan を優先し、他は設計に従う。

## 目的

Pi の agent が、Backlog の非対話 CLI `bl-cli` を tool として使い、普段の会話と taskflow の両方で課題を読み書きできるようにする。書込みの前に、送る内容を人が確かめられるようにする。

## 要件・決定事項

### 設計のまま実装するもの

設計の次の節をそのまま要件とする（再掲しない）: 「範囲」「設計の要点」（構成、tool 7個、接続先、書込み前の確認、失敗の扱い）「決定と理由」。

- tool: `backlog_lookup`、`backlog_issue_list`、`backlog_issue_view`、`backlog_comment_list`、`backlog_issue_create`、`backlog_issue_update`、`backlog_comment_add`。
- 設定: `backlog.profile`（文字列、省略可）、`backlog.confirmWrites`（boolean、既定 `true`）。`pi.getSettings()` で読む。
- `bl-cli` の仕様の出どころ: `../../cli-dev/backlog-cli/README.md` の「## bl-cli」と `bl-cli <コマンド> --help`（確認した版 `bl-cli 0.1.0`）。フラグ名と値の規則は実装時にここで確かめ、記憶で書かない。

### ユーザーが決めたこと（2026-12-10）

1. プロジェクトは `create-pi-extension` Skill（`/Users/minoru/Documents/mywork/pi-dev/pi-skills/skills/create-pi-extension/SKILL.md` と `references/directory-structure.md`）に従って設定する。
2. 受入確認で、実 Backlog の開発用スペース（`default` profile）に書き込んでよい。条件は「動作確認方法」の「実 Backlog の規約」。
3. README に加えて `mise.toml`、GitHub Actions の CI、`LICENSE`（MIT）を入れる。

### 設計からの具体化（調査と Probe で確定）

設計の「未検証」3件のうち2件は Planning の Probe（送信しない。存在しない profile を指定）で確かめた。

| 項目                       | 確定したこと                                                                                                                                                                              | 根拠                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `-` で始まる値             | `--body "-x"` は clap の文法エラーになる。`--body=-x` は通る。値つきのフラグは必ず `--flag=value` の1要素で渡し、位置引数（課題キー、キーワード）は `--` の後に置く                       | Probe: `bl-cli issue comment add ZZZ-1 --body=-x ...` は `config` エラーまで進む。`bl-cli issue view --json --profile=X -- -X` も同じ |
| 複数行の本文               | 引数配列でそのまま渡る                                                                                                                                                                    | Probe: 改行と `--` を含む本文で文法エラーにならない                                                                                   |
| 出力の切り詰め             | Pi の文書が tool に切り詰めを求める（50KB / 2000行）。`@earendil-works/pi-coding-agent` の `truncateHead` を既定値で使い、切れたときは `limit` を下げるか `offset` で分けるよう結果に書く | Pi 1.6.0 `docs/extensions.md`「Output Truncation」                                                                                    |
| 「session 中だけ」のフラグ | Extension の closure に持つ。Pi は new / resume / fork で Extension を読み直すので、session をまたがない。`/reload` でも消える（確認が1回増えるだけ）                                     | `docs/extensions.md` の `session_start` の説明                                                                                        |
| 確認の UI                  | `ctx.ui.select(題, [3つの選択肢])`。`undefined`（Esc、中断）は中止として扱う                                                                                                              | `docs/extensions.md`「Dialogs」                                                                                                       |
| 確認の重なり               | 書込みの3 tool は `executionMode: "sequential"` にする。1つの応答に複数の書込みがあっても確認が同時に出ず、1件目の「以後確認しない」が残りに効く                                          | `docs/extensions.md`「Execution mode」                                                                                                |
| tool の失敗                | `execute` から `Error` を投げる（agent には error として届く）                                                                                                                            | `docs/extensions.md`「Signaling errors」                                                                                              |

設計の「未検証」の残り1件（設定のない cwd でキー指定の取得と更新が通ること）は、実 Backlog が要るので Implementation の直接確認で確かめる。

### tool の引数

- `bl-cli` のフラグを camelCase にして写す（例 `--issue-type-id` → `issueTypeId`）。名前と ID の両方を出す。反復可のフラグは配列。`--clear` は配列。
- 出さないもの: `--profile`（設定で決める）、`--json`（常に付ける）、`--body-file`（本文は `body` で渡す）。
- `backlog_lookup` は `kind`（7種）と `project`（省略可）。`backlog_issue_list` は `issue list` だけを呼び、`assignee: "self"` で `issue mine` を表す（`issue mine` は呼ばない）。
- 引数の組合せや値の検証は足さない。`bl-cli` の入力エラーをそのまま返す。
- 各 tool に `promptSnippet` と、tool 名を明記した `promptGuidelines` を付ける（説明なしで agent が選べるようにするため）。書込みの tool には「`write` が `unknown` か `performed` の失敗では同じ書込みを繰り返さず、`backlog_issue_view` などで確かめる」「確認で中止・拒否されたら bash などの別の手段で送り直さない」を書く。

### 結果の文面

| 場合                                                                                                      | tool の結果                                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 成功（終了コード 0）                                                                                      | `bl-cli` の標準出力の JSON をそのまま（切り詰めあり）                                                                                     |
| `bl-cli` の JSON の失敗                                                                                   | error。標準エラーの JSON をそのまま含める。`error.write` が `unknown` か `performed` なら「同じ書込みを繰り返さず、状態を確かめる」を足す |
| 引数の文法エラー（JSON でない標準エラー）                                                                 | error。標準エラーの文面をそのまま                                                                                                         |
| `bl-cli` がない                                                                                           | error。導入されていない旨。自動で導入しない                                                                                               |
| 設定の誤り（`backlog` が object でない、`profile` が文字列でないか空、`confirmWrites` が boolean でない） | error。どの設定がどう誤りか。`bl-cli` を呼ばない。`default` や既定値へ切り替えない                                                        |
| 確認で中止                                                                                                | error。ユーザーが中止した旨と、別の手段で送り直さないこと。`bl-cli` を呼ばない                                                            |
| UI なしで確認が有効                                                                                       | error。確認できないので送信しなかった旨と、`backlog.confirmWrites` で切れること。`bl-cli` を呼ばない                                      |

## 制約・対象外

- 設計の「最初は扱わないこと」はすべて対象外: `backlog_comment_update` とコメント1件の取得、slash command、Public API（`package.json` の `exports`）、subagent、独自の結果描画（`renderResult`）、`pi-taskflow` 側の Backlog 対応、`bl-cli` の拡張。
- `bl-cli` と `backlog-cli` の repository は変更しない。
- 名前の解決、必須項目、日付の形などの検証を Extension に持たない。
- 設定の項目を2つ以外に足さない。確認の「以後確認しない」を保存しない。
- 空のディレクトリ（`commands/`、`events/`、`ui/`、`skills/`、`agents/`）を作らない。`vitest.config.ts` は必要になるまで作らない。
- npm への公開、commit の後の push / PR は Implementation の通常の手順に従い、この Plan では決めない。

## 実装方針

### 1. プロジェクトの設定（`create-pi-extension` §3、§4）

- `package.json`: `name: "pi-backlog"`、`type: "module"`、`license: "MIT"`、`keywords: ["pi-package"]`、`pi.extensions: ["./src/index.ts"]`、`packageManager`。scripts は Skill の6つ（`test`、`lint`、`lint:fix`、`typecheck`、`format`、`format:check`）に、CI 用の `check`（`pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`）を足す。
- `tsconfig.json`、`biome.json`、`.oxlintrc.json`、`.gitignore` は Skill の内容のまま。
- dependency: Pi が提供する package は import するものだけ `peerDependencies` に `"*"`、同じものを `devDependencies` に（版は `pi --version` = 1.6.0 に合わせる）。見込みは `@earendil-works/pi-coding-agent`、`typebox`、文字列の enum に `StringEnum` を使うなら `@earendil-works/pi-ai`。`dependencies` は空の見込み。
- `mise.toml`（node、pnpm の版）、`.github/workflows/ci.yml`（`pnpm install --frozen-lockfile` と `pnpm check`）は `../pi-ketch` のものを写す。`pnpm-workspace.yaml` の `allowBuilds` は install が求めたものだけ書く。
- `LICENSE`: MIT、`Copyright (c) 2026 pi-backlog contributors`。

### 2. 構成（依存方向 `tools → runtime → core`）

```text
src/index.ts            registerTools(pi) だけ
src/tools/index.ts      7 tool の登録
src/tools/<tool>.ts     1 tool 1 file。name、説明、schema、runtime への委譲
src/runtime/            Pi に依存: 設定の読取り、pi.exec("bl-cli", ...)、確認（ctx.ui、ctx.hasUI、session のフラグ）
src/core/               Pi に依存しない: 引数配列の組立て、設定の解釈、標準エラーの解釈と結果の文面
tests/core/ tests/runtime/ tests/tools/
```

file の分け方は上の責務を守れば Implementation が決める。`core/` から Pi の package を import しない。

- 実行: `pi.exec("bl-cli", [...コマンド, "--json", "--profile=<値>"（設定があるとき）, ...フラグ（`--flag=value`）, "--", ...位置引数], { cwd: ctx.cwd, signal })`。shell を介さない。
- 確認に出す内容: 操作の種類、対象の課題キー（作成なら `project`。なければ「作業ディレクトリの既定」）、変える項目と値、本文の冒頭（長ければ切る）、`backlog.profile` があればその名前。
- 確認の順: 設定を読む → 設定が誤りなら止まる → `confirmWrites` が `false` か session のフラグがあれば送信 → `ctx.hasUI` が `false` なら拒否 → `select`。

### 3. 文書

| 文書                                 | 内容                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`（新規）                  | 概要、前提（`bl-cli` の導入と設定は `backlog-cli` の README を指す）、導入（`pi install` / `pi -e`）、tool 7個の表、設定2つと例（global と project の `.pi/settings.json`）、書込み前の確認の動き、UI なしのモードの動き、既知の制約（設計の3点を短く）、開発のチェック（`pnpm check`）、設計書と検証 Skill へのリンク |
| `docs/designs/pi-backlog.md`（更新） | 「未検証」の節だけを、確かめた結果に書き換える（Planning の2件と Implementation の1件）。日付を更新する。他の節は変えない                                                                                                                                                                                              |
| `.pi/skills/verify-project/`（新規） | 実動作の確認手順（下の「検証資産」）                                                                                                                                                                                                                                                                                   |

`CONTRIBUTING`、`docs/architecture.md` は作らない（README の開発の節と設計書で足りる）。

## 完了条件

1. `pnpm install --frozen-lockfile` の後、`pnpm check` が warning 0 で通る。
2. `pi -e ./src/index.ts` で読み込み時の warning がなく、7 tool が登録される。
3. 「動作確認方法」の自動テストと直接確認の期待結果がすべて観測される。観測できなかったものは未確認として報告し、成功扱いにしない。
4. README、設計書の「未検証」の節、検証 Skill が上の表のとおりにある。
5. CI の workflow、`mise.toml`、`LICENSE` がある。

## 動作確認方法

### 保証の対象と対象外

- 対象: 設計の「期待する結果を確かめる観点」6点と、上の「結果の文面」の表。
- 対象外: `bl-cli` 自体の正しさ（`backlog-cli` の検証の範囲）、subagent の子 session からの書込み（設計の既知の制約）、複数スペースの行き来、`pi-taskflow` からの利用。

### 自動テスト（Vitest。`pi.exec` と `ctx` は fake）

| 対象                 | 確かめること                                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/` 引数の組立て | 各 tool の引数が期待の配列になる。`--flag=value` の形、`--` の後の位置引数、反復フラグ、`-` で始まる値と複数行の本文がそのまま1要素になる、`--json` が付く、profile があるときだけ `--profile=` が付く                       |
| `core/` 設定の解釈   | 未設定の既定値、正しい値、誤り（`backlog` が object でない、`profile` が非文字列・空文字、`confirmWrites` が非 boolean）で error                                                                                             |
| `core/` 失敗の解釈   | JSON の標準エラー（`write` の3値と `write` なし）、JSON でない標準エラー、`unknown` / `performed` で再送しない旨が入る                                                                                                       |
| `runtime/` 確認      | 3つの選択肢それぞれと `undefined`、「以後確認しない」の後は `select` が呼ばれない、`confirmWrites: false` で呼ばれない、`hasUI: false` で拒否、中止と拒否と設定の誤りで `pi.exec` が呼ばれない、読み取りの tool は確認しない |
| `runtime/` 実行      | `cwd` が `ctx.cwd`、成功は標準出力、0 以外の終了コードは error、`bl-cli` がないときの文面、切り詰め                                                                                                                          |
| `tools/`             | 7 tool が登録される。書込みの3つが `executionMode: "sequential"`。代表1つで schema から runtime への受け渡し                                                                                                                 |

- TDD: `core/` の3つ（引数の組立て、設定の解釈、失敗の解釈）と `runtime/` の確認の流れに採用する。公開インターフェースはそれぞれの export 関数（入力の object → 引数配列 / 設定 / 結果の文面、fake の `ctx` と `pi` → 送信したか）。入出力が表で決まっていて、先に失敗するテストを書く利点がある。`tools/` の登録と schema、プロジェクトの設定、文書は TDD にしない。
- 追加しない自動化: 実 `bl-cli` や実 Pi を起動するテスト、fake の Backlog サーバー、全フラグの組合せの網羅、E2E の runner。

### 直接確認（実 Pi、実 `bl-cli`、実 Backlog）

自動テストは `bl-cli` との結合、Pi の確認ダイアログ、agent が説明なしに tool を選ぶことを保証しない。次を実物で確かめる。

| #   | 操作                                                                        | 期待                                                                                                                                                            |
| --- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 「<課題キー> の内容を表示して」（tool の説明をしない）                      | agent が `backlog_issue_view` を呼び、要約する                                                                                                                  |
| 2   | 設定のない cwd（`.backlog/settings.json` なし）で、課題キー指定の取得と更新 | 通る（設計の「未検証」の残り）                                                                                                                                  |
| 3   | 「<課題キー> を<状態名>にして」                                             | 確認が1回出る。「送信する」で送られ、取得し直すと状態が変わっている                                                                                             |
| 4   | 存在しない状態名で同じ依頼                                                  | `bl-cli` の入力エラー（`write: not_performed`）。課題は変わらない。agent が `backlog_lookup` で一覧を見てやり直す                                               |
| 5   | 確認で「中止」                                                              | 送信されない（取得し直して変わっていない）。agent が bash で送り直さない                                                                                        |
| 6   | 「以後確認しない」を選び、同じ session でもう1回書込み                      | 2回目は確認が出ずに送られる                                                                                                                                     |
| 7   | `-` で始まる複数行の本文でコメントを追加                                    | 本文が完全一致で入る（`backlog_comment_list` で照合）                                                                                                           |
| 8   | `backlog.profile` に、隔離設定の中の `default` 以外の名前の profile を設定  | その profile で取得できる。確認にも profile 名が出る。存在しない名前では `config` エラー                                                                        |
| 9   | `backlog.confirmWrites: false`                                              | 確認が出ずに送られる                                                                                                                                            |
| 10  | UI なしのモード（`pi -p`）で、確認が有効のまま書込みを頼む                  | 拒否され、送信されない                                                                                                                                          |
| 11  | `bl-cli` が `PATH` にない状態で読み取り                                     | 導入されていない旨の error                                                                                                                                      |
| 12  | `write: unknown` の失敗                                                     | 実物では起こしにくい。自動テスト（文面）と tool の説明の確認で代える。実物で再現できなければ未確認として record に書く（意図的な障害を実 Backlog に起こさない） |

### 実 Backlog の規約（ユーザーの許可の範囲）

`backlog-cli` の `verify-project` Skill（`../../cli-dev/backlog-cli/.pi/skills/verify-project/SKILL.md`）と同じにする。

- 接続先は利用者の共通設定の `default` profile（開発用スペース）だけ。他の profile のスペースには接続しない。
- 利用者の設定を変えない。一時ディレクトリに `XDG_CONFIG_HOME` を作り、`default` profile だけを写す（#8 では同じ中身を別の名前でも置く）。Pi の設定（`backlog.*`）は一時の作業ディレクトリの `.pi/settings.json` に置き、利用者の `~/.pi` と repository の root に書かない。
- 1回の run で作る課題は最大2件。件名の先頭は `[bl-verify]`。更新とコメントは、その run で作った課題だけに行う。Backlog の課題は削除できないので残る。
- API key、スペース URL、課題へのリンクを Skill、Map、証拠、報告に書かない。
- `default` profile の `apiKeyEnv` の環境変数（名前は設定から読む）が Pi を起動した shell にないときは BLOCKED で止まる。代わりの key を探さない。**Planning の時点では、この環境変数は shell になかった。** 再開条件は、ユーザーがその環境変数を持つ shell から Pi を起動すること。

### 検証資産

- 現状: `pi-backlog` に検証 Skill、手順、helper はない（不足）。`backlog-cli` の `verify-project` は `bl-cli` を直接呼ぶ手順で、Pi の tool 経由の確認（上の #1〜#11）を含まない。隔離設定（`scripts/make-env.sh` の方法）と証拠の規約は手本として再利用できる。
- 作成: Implementation で共通 `create-verification-skill`（`/Users/minoru/Documents/mywork/pi-dev/pi-skills/skills/create-verification-skill/SKILL.md`）を使い、`pi-backlog` の `.pi/skills/verify-project/`（`SKILL.md`、`references/feature-map.md`、必要な `scripts/`）を最小で作る。初期対象は上の表の #1〜#11。証拠は `.pi/verification-evidence/<run>/`（git 管理外。`.gitignore` に足す）。
- 操作の手段は Implementation が具体化する。見込みは、読み取りと #10 が `pi -p --no-session -e ./src/index.ts "<依頼>"`、確認ダイアログ（#3、#5、#6、#8、#9）が `--mode rpc`（`extension_ui_request` に応答する小さい script）か Herdr の pane での TUI 操作。成立した方法と必要な小さい helper を Skill に保存してよい。追加の install、利用者や共有の環境の変更は、許可なしに行わない。
- この Plan の「Create の初期対象」は現時点の見込みで、禁止の一覧ではない。Implementation の Root は現在の手段を確かめ直し、上の保証の対象・対象外・期待を保ったまま、手段を具体化・補完する最小の作成と更新を判断できる。期待を緩める、対象を外す、製品の契約を変える必要が出たら `REPLAN_REQUIRED` とする。許可の範囲で成立しない不足（API key、Herdr など）は、試した方法と再開条件を示して BLOCKED とし、成功扱いにしない。
- 分担: Worker が Skill を作り、その手順で #1〜#11 を実行して証拠を残し、自分が作った一時ディレクトリを消す。Root は Skill を読んで自分で再実行し、証拠と照合する。Skill の作成と実行は、Root の直接確認と完了条件の受入れの代わりにならない。agent の振る舞い（#1、#4、#5 の「送り直さない」）は model に依存するので、1回の観測として記録し、失敗したら tool の説明を直して再実行する。

## リスク

- agent の振る舞いの確認は model に依存し、毎回同じにならない。保証するのは tool の説明と結果の文面で、振る舞いは観測にとどまる。
- 確認は関門ではない（設計の既知の制約）。bash から `bl-cli` を呼べば確認なしに書ける。
- tool の schema は `bl-cli` のフラグを写すので、`bl-cli` の変更に追従が要る（設計が受け入れた負担）。
