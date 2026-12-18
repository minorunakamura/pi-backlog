# pi-backlog 基本設計

Backlog の非対話 CLI `bl-cli` を、Pi の tool として使えるようにする Pi Extension の基本設計。
実装計画ではない。作業の分割と手順は後続の Planning で定める。

最終更新: 2026-12-19

## 目的と期待する結果

Pi の agent が、普段の会話と taskflow の両方で Backlog の課題を読み書きできるようにする。

- 「PROJ-123 の内容を表示して」「PROJ-123 を完了にして」と頼むと、使い方を説明しなくても agent が実行する。
- `taskflow-planning`、`taskflow-to-ticket`、`taskflow-implementation` から同じ tool を呼べる。
- agent が Backlog に書き込む前に、送る内容を人が確かめられる。

bash から `bl-cli` を呼ぶ方法は今も使える。Extension にする理由は、Skill や taskflow のテンプレートが届かない普段の会話での発見性と、書込み前の確認の2つ。

## 範囲

### 扱うこと

- tool 7個（下の表）。
- 書込み前の確認と、その設定。
- 接続先（profile）の設定。
- 書込みの失敗（`write`）を agent に伝え、再送させないこと。

### 最初は扱わないこと

- `backlog_comment_update`（自分のコメントの書き直し）とコメント1件の取得。挙がった利用場面にない。
- slash command、Public API、subagent、独自の結果描画。
- `pi-taskflow` 側の Backlog 対応（tracker のテンプレートと Skill の節）。別の repository の別の作業とする。
- `bl-cli` の拡張（カテゴリーなど）。親課題の指定は `bl-cli` 側で入った（`issue create --parent`）ので、`backlog_issue_create` の `parent` で渡す。

## 設計の要点

### 構成

`pi-ketch` と同じ層にする。toolchain も同じ（pnpm、Biome、oxlint、Vitest）。

```text
tools/  →  runtime/  →  pi.exec("bl-cli", [...args, "--json"], { cwd: ctx.cwd })
```

- Extension は薄い adapter とする。引数の検証と名前の解決は `bl-cli` に任せ、二重に持たない。
- `ctx.cwd` で実行し、作業ディレクトリの `.backlog/settings.json`（project の既定など）を効かせる。
- 値は引数配列で渡し、shell を介さない。本文の引用符の事故をなくす。

### tool

| tool                   | `bl-cli`                                                                                      | 種類     |
| ---------------------- | --------------------------------------------------------------------------------------------- | -------- |
| `backlog_lookup`       | 一覧7種（project、priority、resolution、issue-type、status、user、milestone）を `kind` で選ぶ | 読み取り |
| `backlog_issue_list`   | `issue list`。`issue mine` は `assignee: "self"` で表す                                       | 読み取り |
| `backlog_issue_view`   | `issue view`                                                                                  | 読み取り |
| `backlog_comment_list` | `issue comment list`                                                                          | 読み取り |
| `backlog_issue_create` | `issue create`                                                                                | 書込み   |
| `backlog_issue_update` | `issue update`                                                                                | 書込み   |
| `backlog_comment_add`  | `issue comment add`（状態・担当者・完了理由の変更つきも）                                     | 書込み   |

`backlog_issue_create` の `parent`（親課題のキーか ID）は `--parent` にそのまま渡す。キーか ID かの判定と親の取得は `bl-cli` が行い、Extension は検証しない。

成功は `bl-cli` の JSON をそのまま返し、agent が読んで要約する。

### 接続先（profile）

profile は `bl-cli` の「どのスペースに、どの API key でつなぐか」の名前（`~/.config/backlog/config.json` の `profiles` のキー）。

- tool の引数には出さない。agent は接続先を選ばない。
- 設定 `backlog.profile`（文字列、省略可）を Pi の `settings.json` に置く。あれば全ての呼出しに `--profile <値>` を付け、なければ付けない（`bl-cli` の `default` になる）。
- project の `.pi/settings.json` に書けば、その repository では常にそのスペースにつながる。
- 値が文字列でない、空文字のときは設定エラーとして止まり、`default` へ切り替えない。存在しない profile 名は `bl-cli` の設定エラーになる。
- 設定があるときは、書込みの確認に profile 名を出す。

### 書込み前の確認

- 書込みの3つの tool は、送信前に `ctx.ui` で確認を出す。出す内容は、対象の課題キー（作成なら project）、変える項目、本文の冒頭。
- 選択肢は3つ: 送信する / この session では以後確認せず送信する / 中止する。
- 「以後確認しない」は session 中だけ持ち、保存しない。`taskflow-to-ticket` が承認後に複数の課題を作るとき、1件目で選べば残りは出ない。
- 設定 `backlog.confirmWrites`（boolean、既定 `true`）を Pi の `settings.json` に置き、`pi.getSettings()` で読む。project の `.pi/settings.json` でその project だけ切れる。
- UI がないモード（`-p`、`--mode json`。`ctx.hasUI === false`）で確認が有効なら、送信せずに拒否する。
- 中止と拒否は、agent が別の手段で送り直さないよう、理由を結果に書く。

### 失敗の扱い

- `bl-cli` の失敗（stderr の `{"error":{kind,message,status,errors,write}}`）を tool の error として返す。
- `write` が `unknown` か `performed` のときは、同じ書込みを繰り返さず `backlog_issue_view` などで状態を確かめるよう、tool の説明と結果の文面で伝える。
- 引数の文法エラーは `--json` があっても JSON にならない（`bl-cli` の仕様）。stderr の文面をそのまま返す。
- `bl-cli` がない、設定や環境変数が足りないときは、その旨を返して止まる。自動で導入や設定はしない。

## 決定と理由

| 決定                                                           | 理由                                                                                                         | 受け入れる負担                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Skill だけにせず Extension を作る                              | 普段の会話での発見性と書込み前の確認は、Skill では得られない                                                 | CLI のフラグを tool の schema として二重に持ち、`bl-cli` の変更に追従する。tool 定義の分 context が増える |
| 16コマンドを7個の tool にまとめる                              | tool の数を抑える。一覧7種は入力がほぼ同じ                                                                   | `backlog_lookup` は `kind` ごとに `project` の要否が違う                                                  |
| 書込みは既定で確認し、設定で切れる                             | agent が自分の判断で書き込む場面では確認が欲しい。コメントは他の人に通知が飛び、取り消せない                 | 自分で頼んだ操作でも1回確認が出る                                                                         |
| 「この session では以後確認しない」を持つ                      | 確認が欲しい場面と邪魔な場面（taskflow の承認後）が同じ project に混ざり、project 単位の設定では分けられない | session 中のフラグが1つ増える                                                                             |
| profile は tool に出さず、設定で決める（未設定なら `default`） | スペースは repository に結びつく。agent に選ばせると、別のスペースの同じキーの課題に書き込むおそれがある     | 1つの session で複数のスペースを行き来できない（bash から `bl-cli --profile` は呼べる）                   |
| UI がなければ書込みを拒否する                                  | 確認できないまま送るより安全な側に倒す                                                                       | 非対話で書き込むには設定で確認を切る必要がある                                                            |
| 検証を `bl-cli` に任せる                                       | 規則の出どころを1つにする                                                                                    | エラーは `bl-cli` の文面のままになる                                                                      |
| `pi-taskflow` の Backlog 対応を切り離す                        | tracker の手順は `pi-taskflow` の知識。この Extension は tool だけを提供する                                 | Backlog を tracker にするには別の作業が要る                                                               |

## 既知の制約とリスク

- **確認は関門ではない。** agent は bash から `bl-cli` を直接呼べる。確認があるのは「agent が普通に使う道」だけ。`backlog-cli` の設計書の既知の限界（CLI を実行できれば API key も読める）と同じ性質。
- **`.backlog/settings.json` は実行したディレクトリしか見ない。** worktree や subdirectory では project の既定が効かない。課題キーでの取得には影響しない（`issue view` に project の指定はない）。作成と検索は `project` を明示すれば避けられる。
- **subagent の子 session からの書込み。** 子で `ctx.hasUI` がどうなるかは未確認。拒否になる可能性がある。taskflow の3つの Skill で書込みをするのは Root だけなので、今の用途には影響しない。

## `pi-taskflow` 側への申し送り

この設計に未決事項はない。次は `pi-taskflow` で Backlog を tracker にする作業（この設計の範囲外）に引き継ぐ。

- **方針: tracker の設定（`docs/agents/issue-tracker.md` とそのテンプレート）には、`bl-cli` のコマンドではなく tool 名を書く。** コマンドを書くと、接続先が `backlog.profile` とテンプレートの2か所に分かれ、食い違うと普段の会話と taskflow で別のスペースにつながる。tool なら書込み前の確認と引数での本文渡しも効く。`pi-backlog` がない環境では、`gh` がないときと同じく停止する。
- 作成は `project` を明示する（worktree などでは `.backlog/settings.json` の既定が効かない）。
- GitHub との差分: Backlog には label がなく `ready-for-agent` を付けられない。親課題は `bl-cli`（`issue create --parent`）と `backlog_issue_create`（`parent`）で指定できる。`taskflow_evaluation_link` は Backlog の参照を受け付けない。

## 検証済み（実装で確かめた）

- **`-` で始まる本文と複数行の本文は、そのまま渡る。** `--body "-x"` は `bl-cli`（clap）の文法エラーになるが、`--body=-x` は通る。そこで値つきのフラグは必ず `--flag=value` の1要素で渡し、位置引数（課題キー、キーワード）は `--` の後に置く。改行と `--` を含む本文も引数配列で文法エラーにならない（Planning の Probe）。実 Backlog でも、`backlog_comment_add` で `-x`、`--y`、行頭に空白のある行の3行の本文を送り、`bl-cli issue comment list` の本文と改行・空白を含めて完全一致した（直接確認 #7）。
- **出力は切り詰める。** Pi の文書（`docs/extensions.md`「Output Truncation」）が tool に切り詰め（50KB / 2000行）を求めるので、`truncateHead` を既定値で使い、切れたときは `limit` を下げるか `offset` で分けるよう結果に書く。
- **設定のない cwd で、キー指定の取得と更新が通る。** `.backlog/settings.json` のない作業ディレクトリで、`backlog_issue_view` と `backlog_issue_update` が課題キーだけで成功した（直接確認 #2）。

- **親を指定した作成は、実 Backlog で子課題になる。** 有料プランのスペースで、tool 名や引数名を書かずに「`<親キー>` の子課題を作って」と頼むと、agent が `backlog_issue_create` に `parent` を渡し、確認に `parent: <親キー>` が出て、作られた課題の `parentIssueId` が親の `id` と等しかった。存在しない親のキーでは `write: not_performed` の error が返り、課題は作られず、agent は親なしで作り直さなかった（2026-12-19、`verify-project` の「親を指定した課題の作成」）。

## 期待する結果を確かめる観点

- 「PROJ-123 の内容を表示して」で、agent が説明なしに取得して要約する。
- 「PROJ-123 を完了にして」で、確認が1回出て、送信後に状態が変わる。状態の名前が違うときは、送信されずに一覧を見てやり直す。
- 確認で中止すると送信されない。「以後確認しない」を選ぶと、同じ session の次の書込みで確認が出ない。
- `backlog.profile` を書いた project では、そのスペースの課題が取れる。未設定なら `default` につながる。
- `backlog.confirmWrites: false` で確認が出ない。UI がないモードで確認が有効なら拒否される。
- `write: unknown` の失敗で、agent が同じ書込みを繰り返さない。

## 参照

- `../../cli-dev/backlog-cli/README.md`「## bl-cli」、`docs/designs/backlog-cli.md`（確認日 2026-12-10）
- `../pi-ketch/docs/architecture.md`
- `../pi-taskflow/skills/`（`taskflow-planning`、`taskflow-to-ticket`、`taskflow-implementation`）と `src/settings.ts`
- Pi 1.6.0 `docs/extensions.md`（`ctx.ui`、`ctx.hasUI`、`pi.getSettings()`、Mode Behavior）
