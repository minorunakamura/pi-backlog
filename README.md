# pi-backlog

Backlog の非対話 CLI `bl-cli` を、Pi の tool として使えるようにする Pi Extension です。
agent は使い方の説明なしに、Backlog の課題・コメント・一覧を取得して要約できます。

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

| tool                   | `bl-cli`                                                                                          | 内容                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `backlog_lookup`       | `<kind> list`（`project`、`priority`、`resolution`、`issue-type`、`status`、`user`、`milestone`） | 名前と ID の一覧。`issue-type` 以降は `project` で対象を選ぶ |
| `backlog_issue_list`   | `issue list`                                                                                      | 課題の検索（1ページ）。自分の担当は `assignee: ["self"]`     |
| `backlog_issue_view`   | `issue view`                                                                                      | 課題1件の詳細                                                |
| `backlog_comment_list` | `issue comment list`                                                                              | コメントの一覧（変更履歴を含む）                             |

- 引数は `bl-cli` のフラグを camelCase にしたもの（例 `--status-id` → `statusId`）。反復できるフラグは配列です。
- `bl-cli` は Pi の作業ディレクトリで動くので、そこにある `.backlog/settings.json`（project の既定など）が効きます。
- 結果は `bl-cli` の JSON をそのまま返します。50KB か 2000 行を超えると切り詰め、`limit` を下げるか `offset` で分けるよう結果に書きます。
- 失敗は tool の error になります。`bl-cli` の JSON の error はそのまま、引数の文法エラーは標準エラーの文面のまま返します。

## 設定

Pi の `settings.json` の `backlog` に置きます。

| 設定              | 型               | 内容                                                                                                                       |
| ----------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `backlog.profile` | 文字列（省略可） | 使う `bl-cli` の profile 名。あれば全ての呼出しに `--profile=<値>` を付けます。なければ `bl-cli` の `default` を使います。 |

`backlog` が object でないとき、`profile` が文字列でないか空文字のときは、どの設定がどう誤りかを error で返し、`bl-cli` を呼びません。`default` へは切り替えません。存在しない profile 名は `bl-cli` の設定エラー（`kind: "config"`）になります。

global（`~/.pi/agent/settings.json`）の例:

```json
{
  "backlog": { "profile": "work" }
}
```

project（repository の `.pi/settings.json`。その repository では常にこのスペースにつながります）の例:

```json
{
  "backlog": { "profile": "client-a" }
}
```

## 開発

```bash
pnpm install --frozen-lockfile
pnpm check   # typecheck、lint、format:check、test
```

- 設計: [docs/designs/pi-backlog.md](docs/designs/pi-backlog.md)
- 実動作の確認手順: [.pi/skills/verify-project/SKILL.md](.pi/skills/verify-project/SKILL.md)

## License

MIT
