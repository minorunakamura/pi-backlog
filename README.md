# pi-backlog

Backlog の非対話 CLI `bl-cli` を、Pi の tool として使えるようにする Pi Extension です。
agent は使い方の説明なしに、Backlog の課題・コメント・一覧を取得して要約し、課題の作成・更新とコメントの追加ができます。書込みの前には、送る内容を人が確かめます。

## 前提

- [Pi](https://pi.dev)（1.6.0 で確認）
- `bl-cli`（`bl-cli 0.1.0` で確認）が `PATH` にあり、接続先の profile が設定されていること。導入と設定は backlog-cli の README を参照してください。pi-backlog は `bl-cli` を自動で導入・設定しません。

## 導入

```bash
# Pi package として入れる
pi install git:github.com/minorunakamura/pi-backlog

# checkout から入れる
pi install ./pi-backlog

# 入れずに1回だけ読み込む（checkout の root で）
pi -e ./src/index.ts
```

## tool

| tool                   | `bl-cli`                                                                                          | 内容                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `backlog_lookup`       | `<kind> list`（`project`、`priority`、`resolution`、`issue-type`、`status`、`user`、`milestone`） | 名前と ID の一覧。`issue-type` 以降は `project` で対象を選ぶ                    |
| `backlog_issue_list`   | `issue list`                                                                                      | 課題の検索（1ページ）。自分の担当は `assignee: ["self"]`                        |
| `backlog_issue_view`   | `issue view`                                                                                      | 課題1件の詳細                                                                   |
| `backlog_comment_list` | `issue comment list`                                                                              | コメントの一覧（変更履歴を含む）                                                |
| `backlog_issue_create` | `issue create`                                                                                    | 課題の作成。`parent` に親課題のキーか ID を渡すと子課題を作る。送信前に確認する |
| `backlog_issue_update` | `issue update`                                                                                    | 課題の部分更新（指定した項目だけ）。送信前に確認する                            |
| `backlog_comment_add`  | `issue comment add`                                                                               | コメントの追加（状態・担当者・完了理由の変更つきも）。送信前に確認する          |

- 引数は `bl-cli` のフラグを camelCase にしたもの（例 `--status-id` → `statusId`）。反復できるフラグは配列です。`--profile`、`--json`、`--body-file` は出しません（本文は `body` で渡します）。
- `bl-cli` は Pi の作業ディレクトリで動くので、そこにある `.backlog/settings.json`（project の既定など）が効きます。
- 結果は `bl-cli` の JSON をそのまま返します。50KB か 2000 行を超えると切り詰め、`limit` を下げるか `offset` で分けるよう結果に書きます。
- 失敗は tool の error になります。`bl-cli` の JSON の error はそのまま、引数の文法エラーは標準エラーの文面のまま返します。書込みの失敗で `error.write` が `unknown` か `performed`（届いたかもしれない）のときは、同じ書込みを繰り返さず `backlog_issue_view` などで状態を確かめるよう error に書きます。
- 書込みの3 tool（`backlog_issue_create`、`backlog_issue_update`、`backlog_comment_add`）は1回に1つずつ実行します（`executionMode: "sequential"`）。1つの応答に複数の書込みがあっても、確認は同時に出ず、1件目で「以後確認しない」を選べば残りにも効きます。

## 書込み前の確認

書込みの3 tool（`backlog_issue_create`、`backlog_issue_update`、`backlog_comment_add`）は、送信の前に `ctx.ui.select` で確認を出します。確認には、操作の種類（`Create issue`、`Update issue`、`Add comment`）、対象（課題キー。作成では `project`、省略時は作業ディレクトリの既定である旨）、変える項目と値、本文の冒頭（長いときは先頭の約200文字で切ります）、`backlog.profile` があればその名前が出ます。読み取りの tool は確認しません。

選択肢は3つです。

| 選択肢                                  | 動き                                                                                                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `送信する`                              | この1回を送ります                                                                                                                                               |
| `この session では以後確認せず送信する` | この1回を送り、同じ session の以後の書込み（3 tool のどれでも）では確認を出しません。保存しないので、新しい session、resume、fork、`/reload` でまた確認が出ます |
| `中止する`                              | 送りません。Esc などで閉じたときも中止です                                                                                                                      |

中止したときは、ユーザーが中止したので何も送っていないこと、bash や `bl-cli` など別の手段で送り直さないことを、tool の error として agent に返します。

確認は関門ではありません。agent が bash から `bl-cli` を直接呼べば、確認なしで書けます。

### UI のないモード

`pi -p` や `--mode json` のように UI がない（`ctx.hasUI` が false の）モードで確認が有効なときは、書込みを送らずに拒否します。error には、確認できないので送らなかったこと、別の手段で送り直さないこと、`backlog.confirmWrites` を `false` にすれば確認なしで書けることを書きます。`--mode rpc` は UI の要求をクライアントに転送するので、確認が出ます。

## 設定

Pi の `settings.json` の `backlog` に置きます。

| 設定                    | 型                         | 内容                                                                                                                       |
| ----------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `backlog.profile`       | 文字列（省略可）           | 使う `bl-cli` の profile 名。あれば全ての呼出しに `--profile=<値>` を付けます。なければ `bl-cli` の `default` を使います。 |
| `backlog.confirmWrites` | boolean（省略時は `true`） | 書込みの前に確認を出すか。`false` にすると確認なしで送ります（UI のないモードでも書けます）                                |

`backlog` が object でないとき、`profile` が文字列でないか空文字のとき、`confirmWrites` が boolean でないときは、どの設定がどう誤りかを error で返し、`bl-cli` を呼びません。`default` や既定値へは切り替えません。存在しない profile 名は `bl-cli` の設定エラー（`kind: "config"`）になります。

global（`~/.pi/agent/settings.json`）の例:

```json
{
  "backlog": { "profile": "work" }
}
```

project（repository の `.pi/settings.json`。その repository では常にこのスペースにつながり、確認を出しません）の例:

```json
{
  "backlog": { "profile": "client-a", "confirmWrites": false }
}
```

## 既知の制約

- 確認は関門ではありません。agent は bash から `bl-cli` を直接呼べます。確認があるのは agent が tool を使う道だけです。
- `.backlog/settings.json` は作業ディレクトリのものしか見ません。worktree や subdirectory では project の既定が効かないので、課題の作成と検索では `project` を明示してください（課題キーでの取得・更新には影響しません）。
- subagent の子 session からの書込みは確かめていません。子で UI がないと扱われれば、確認が有効なときは拒否されます。

## 開発

```bash
pnpm install --frozen-lockfile
pnpm check   # typecheck、lint、format:check、test
```

- 設計: [docs/designs/pi-backlog.md](docs/designs/pi-backlog.md)
- 実動作の確認手順: [.pi/skills/verify-project/SKILL.md](.pi/skills/verify-project/SKILL.md)

## License

MIT
