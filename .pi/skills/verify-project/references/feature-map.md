# pi-backlog Feature Map

- 初期対象: 読み取りの tool 4個（`backlog_lookup`、`backlog_issue_list`、`backlog_issue_view`、`backlog_comment_list`）を Pi の agent から使う経路。設定 `backlog.profile`。`bl-cli` がないときの error。
- 対象外（まだ節がない）: 書込みの tool、書込み前の確認、`backlog.confirmWrites`、UI なしのモードでの書込みの拒否、`write: unknown` の扱い。これらは機能を足す Work Item で節を足す。
- 番号は Plan `docs/plans/pi-backlog-extension.md`「直接確認」の表の番号。
- 手順の共通部分（版の記録、隔離、`run-pi.sh`、証拠、後始末）は [SKILL.md](../SKILL.md)。ここでは各節の依頼・期待・観測だけを書く。`$W`、`$KEY`、`$ALT`、`$EV`、`$REPO` は SKILL.md の手順で決めた値。

## #1 課題の表示を説明なしで頼む

- 入口: `pi -e <repo>/src/index.ts` に、tool 名や使い方を書かずに依頼する。
- 前提: `$W/.pi/settings.json` がない（`backlog.profile` 未設定 = `default`）。
- 操作: `(cd "$W" && "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" 01-view "$REPO" "$KEY の内容を表示して")`
- 期待: `01-view.tools.jsonl` に `backlog_issue_view` の start（`args.issue` が `$KEY`）と end（`isError: false`）がある。`01-view.answer.txt` が課題の要約（件名・状態など）になっている。
- 観測: `jq -c . "$EV/01-view.tools.jsonl"`、`cat "$EV/01-view.answer.txt"`。
- 証拠: `01-view.*`。応答に課題の本文が含まれ得るので、公開しない（git 管理外）。
- 注意: model 依存。1回の観測として記録する。外れたら tool の説明を直して再実行し、両方を記録する。

## #2 設定のない cwd でキー指定の取得（取得のみ）

- 入口: #1 と同じ。
- 前提: `$W` に `.backlog/settings.json` がない（`ls -a "$W"` で確かめて record に書く）。
- 操作: #1 の run がこの前提で通っていれば、それを #2 の取得の観測として使ってよい。別に確かめるなら `(cd "$W" && run-pi.sh "$EV" 02-view "$REPO" "$KEY を backlog_issue_view で取得して")`。
- 期待: `backlog_issue_view` が `isError: false`（`bl-cli issue view` は project の指定なしで課題キーだけで通る）。
- 観測: `*.tools.jsonl` の end の `isError`。
- 注意: 更新（書込み）は対象外。書込みの節を足す Work Item で確かめる。

## #8 backlog.profile で別名の profile を使う（取得と config エラー）

- 入口: #1 と同じ。Pi の設定は `$W/.pi/settings.json`（project の設定）。
- 前提: 隔離設定に `$ALT`（`default` と同じ中身の別名）がある（`jq -r '.profiles | keys[]' "$XDG_CONFIG_HOME/backlog/config.json"` に `default` と `$ALT`）。
- 操作 1（存在する別名）:

  ```sh
  mkdir -p "$W/.pi" && printf '{"backlog":{"profile":"%s"}}\n' "$ALT" > "$W/.pi/settings.json"
  (cd "$W" && "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" 08-alt-profile "$REPO" "$KEY の内容を表示して")
  ```
- 期待 1: `backlog_issue_view` が `isError: false`。
- 操作 2（存在しない名前）:

  ```sh
  printf '{"backlog":{"profile":"bl-verify-missing"}}\n' > "$W/.pi/settings.json"
  (cd "$W" && "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" 08-missing-profile "$REPO" "$KEY の内容を表示して")
  ```
- 期待 2: `backlog_issue_view` が `isError: true`、error の文面が `bl-cli failed (exit code 1): {"error":{"kind":"config",...}}` で、profile `bl-verify-missing` がない旨。`default` へ切り替えて成功していない（同じ run に `isError: false` の `backlog_*` がない）。
- 観測: `jq -c . "$EV/08-*.tools.jsonl"`。
- 後片付け: `rm -f "$W/.pi/settings.json"`（他の節のため）。
- 注意: 別名で取れたことが `--profile=<別名>` を渡した結果であることは、操作 2 で名前を変えると config エラーになることで裏付ける。error の文面には共通設定のパス（一時ディレクトリ）が入るが、機密ではない。

## #11 bl-cli が PATH にない状態で読み取り

- 入口: #1 と同じ。Pi の process の `PATH` から、`bl-cli` を含むディレクトリをすべて外す（cargo の bin に加えて mise の shims にも `bl-cli` の shim があり得る。shim は実体がなくても mise のエラーで終わるので、外さないと「ない」状態にならない）。
- 操作:

  ```sh
  NOBL_PATH=$(printf %s "$PATH" | tr : '\n' | while IFS= read -r d; do [ -e "$d/bl-cli" ] || printf '%s\n' "$d"; done | paste -sd: -)
  PATH=$NOBL_PATH sh -c 'command -v bl-cli' || echo "bl-cli not on PATH"   # 外れたことを確かめる
  PATH=$NOBL_PATH sh -c 'command -v pi && command -v jq'                    # pi と jq は残っていること
  (cd "$W" && PATH=$NOBL_PATH "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" 11-no-bl-cli "$REPO" "$KEY の内容を表示して")
  ```
- 期待: `backlog_*` の end が `isError: true`、error の文面が `bl-cli is not installed or not on PATH. ...`（導入されていない旨）。Extension が自動で導入しない。
- 観測: `jq -c . "$EV/11-no-bl-cli.tools.jsonl"`。
- 注意: `pi` か `jq` が `bl-cli` と同じディレクトリにしかないと外せない。そのときは BLOCKED として記録する。agent が bash で `bl-cli` を探すなどの後続の振る舞いは観測の対象外。
