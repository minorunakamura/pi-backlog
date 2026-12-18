---

name: verify-project
description: pi-backlog（bl-cli を Pi の tool にする Extension）の実動作を、実 Pi・実 bl-cli・実 Backlog の開発用スペース（default profile）と隔離した設定で確かめる手順。Feature Map から今回の対象の節を選んで実行し、証拠を残す。tool の追加・変更、書込み前の確認、設定 backlog.* の扱い、失敗の文面を変えたときの受入確認に使う。
---

# pi-backlog の実動作確認

[Feature Map](references/feature-map.md) から、今回の依頼に関係する節だけを選んで実行する。Map にない機能や、実行しなかった節を検証済みと扱わない。全節の実行や製品の変更を、この Skill は許可しない。

このファイルの相対パスは Skill の配置（`.pi/skills/verify-project/`）基準、コマンドは repository の root を cwd として始める。

## 保証の対象と対象外

- 対象: Map に節がある機能を、利用者の入口（`pi -e <repo>/src/index.ts` に日本語で依頼する）から実 Backlog に対して操作した結果。agent が選んだ tool、その引数、tool の成否と error の文面、書込み前の確認に出た内容と選んだ答え、agent の最後の応答。
- 対象外: 自動テストと正式チェック（`pnpm check`）の代わり、Root・ユーザーの最終受入、`bl-cli` 自体の正しさ、Map にない機能。agent の振る舞い（どの tool を選ぶか）は model に依存するので、1回の観測として記録する。

## 前提

- `pi`（1.6.0 で確認）、`bl-cli`、`jq`、`node`（`scripts/rpc-pi.mjs` 用。24 で確認）がある。`pnpm install` 済み。
- 利用者の共通設定（`$XDG_CONFIG_HOME/backlog/config.json`、未設定なら `~/.config/backlog/config.json`）に `default` profile がある。
- `default` profile の `apiKeyEnv` が指す環境変数が、Pi を起動したシェルにある。名前は決め打ちせず設定から読み、値は出さずに確かめる: `K=$(jq -r .profiles.default.apiKeyEnv "${XDG_CONFIG_HOME:-$HOME/.config}/backlog/config.json") && [ -n "$(printenv "$K")" ] && echo set`。なければ BLOCKED で止まる（代わりの key を探さない）。
- 実 Backlog は `default` profile の開発用スペースだけを使う。他の profile のスペースに接続しない。ただし Map の節が有料プランのスペースと明記したとき（親子課題など）だけ、そのスペースを使う。実行時に `bl-cli project list --json` で `subtaskingEnabled` が真のプロジェクトがあることを確かめ、なければ BLOCKED で止まる。スペースや profile の名前は Skill・Map・証拠・報告に書かない。読み取りだけの節では書き込まない。大量の要求や意図的な障害を起こさない。
- 書込みの節: 1回の run で作る課題は最大2件（`bl-cli issue create` と `backlog_issue_create` の合計）、件名の先頭は `[bl-verify]`。更新とコメントの追加はその run で作った課題だけに行う。Backlog の課題は削除できないので残る。

## 機密と公開

この repository は public。次を Skill・Map・証拠・報告に書かない: API key、スペース URL、課題へのリンク、有料プランのスペースの profile 名。プロジェクトキーと課題キーは Skill と Map に書かず、実行時に取得した値を変数で使う。Pi の event stream の生データ（課題本文や URL が含まれ得る）は保存しない。`scripts/run-pi.sh` と `scripts/rpc-pi.mjs` は tool 呼び出し（と確認に出た内容）と最後の応答だけを残す。

## 手順

### 1. 版の記録

```sh
REPO=$PWD
RUN=$(date +%Y%m%d-%H%M%S)-<節の短い名前>
EV=$REPO/.pi/verification-evidence/$RUN
mkdir -p "$EV"
{ echo "head: $(git rev-parse --short HEAD)"; echo "dirty:"; git status --short; pi --version; bl-cli --version; } > "$EV/source.txt" 2>&1
```

使用可能の確認: `pi --version` と `bl-cli --version` が終了コード 0。Extension が読み込めることは、各節の `*.tools.jsonl` に `backlog_*` の呼び出しが出ることで確かめる。

### 2. 隔離した設定を作る

```sh
ALT=bl-verify-alt                                         # #8 の別名 profile（default と同じ中身）
T=$(.pi/skills/verify-project/scripts/make-env.sh "$ALT")
export XDG_CONFIG_HOME=$T/xdg                             # bl-cli の共通設定だけを隔離する
W=$T/work                                                 # Pi の作業ディレクトリ。.backlog/settings.json を置かない
K=$(jq -r .profiles.default.apiKeyEnv "$XDG_CONFIG_HOME/backlog/config.json")   # 環境変数名（値ではない）
```

- `make-env.sh` は一時ディレクトリを作り、利用者の共通設定から `default` profile だけを読み取り、名前 `default` と引数の別名の両方で `$T/xdg/backlog/config.json` に写す。利用者の設定は変更しない。
- Pi の設定 `backlog.*` は `$W/.pi/settings.json` に置く（利用者の `~/.pi` と repository の root に書かない）。`run-pi.sh` は `--approve` でこの一時ディレクトリの project trust をその実行だけ与える（保存しない）。
- Pi 自体の設定（model、認証）は利用者の `~/.pi/agent` をそのまま読むだけで、変更しない。

### 3. 操作と観測

テスト対象の課題キーは実行時に取得する。読み取りだけの節では既存の課題を使う（書き込まない）:

```sh
P=$(cd "$W" && bl-cli project list --json | jq -r '.items[0].projectKey')
KEY=$(cd "$W" && bl-cli issue list --json --project="$P" --status=all --limit=1 | jq -r '.items[0].issueKey')
```

書込みの節では、代わりにその run で課題を1件作り、それだけを更新・コメントする。Map の「tool での課題の作成」の節を実行するなら、その節で `backlog_issue_create` が作った課題を `$KEY` にする（`bl-cli` での作成は要らない）。それ以外は `bl-cli issue create` を直接呼んで作る。種別と優先度の名前は `bl-cli issue-type list --json --project="$P"` と `bl-cli priority list --json` で確かめて選ぶ:

```sh
KEY=$(cd "$W" && bl-cli issue create --json --project="$P" --title="[bl-verify] pi-backlog $RUN" --issue-type=<種別名> --priority=<優先度名> | jq -r .issueKey)
(cd "$W" && bl-cli issue view --json -- "$KEY" | jq -c '{status: .status.name}') > "$EV/prep-created.txt"
```

読み取りと UI なしのモードの操作は `scripts/run-pi.sh` で、cwd を `$W` にして実行する。

`run-pi.sh` と `rpc-pi.mjs` は Pi を `--no-extensions` で起動し、`-e` の repository 版だけを読み込む（利用者の環境に導入済みの pi-backlog と tool 名が衝突して Pi が起動しないため。他の Extension の UI 要求も入らなくなる）。built-in の tool（bash など）は使える。provider の Extension も読み込まれないので、Pi は別の model を使うことがある（stderr に `No models match pattern`）。使った model は `answer.txt` の `model:` 行で記録に書く。

```sh
(cd "$W" && "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" <ケース名> "$REPO" "<依頼文>")
```

出力は `<ケース名>.tools.jsonl`（`backlog_*` の tool ごとの start の引数と end の成否・error の文面）、`<ケース名>.answer.txt`（1行目に使った model の `model: <provider>/<model>`、続けて agent の最後の応答）、`<ケース名>.exit`、`<ケース名>.stderr.txt`。

書込み前の確認（`ctx.ui.select`）に答える操作は `scripts/rpc-pi.mjs` で実行する。Pi を `--mode rpc --no-session --no-extensions --approve` で起動し（RPC では `ctx.hasUI` が true）、依頼を送り、`extension_ui_request` の select に指定の答えを `extension_ui_response` で返す:

```sh
(cd "$W" && node "$REPO/.pi/skills/verify-project/scripts/rpc-pi.mjs" "$EV" <ケース名> "$REPO" <答え> "<依頼文>" ["<2つ目の依頼文>" ...])
```

- `<答え>` は select に順に返す答えのカンマ区切り: `send`（送信する）、`always`（この session では以後確認せず送信する）、`cancel`（中止する）、`dismiss`（Esc と同じ `cancelled: true`）。確認が出ない想定なら `none`。答えが尽きた後の select は `dismiss` で答え、`unexpected: true` を記録する。
- 依頼文を2つ以上渡すと、同じ session で順に送る（前の依頼の `agent_settled` の後）。
- 出力は `<ケース名>.dialogs.jsonl`（確認の題・選択肢・答え）、`<ケース名>.tools.jsonl`（`backlog_*` は引数と成否・error の文面。他の tool は名前だけ、bash は `bl-cli` を含むかだけ）、`<ケース名>.answer.txt`（依頼ごとに `## prompt N` の直後に `model:` 行、続けて最後の応答）、`.exit`、`.stderr.txt`。10分で打ち切る（exit 124）。
- select 以外の UI 要求（他の Extension の質問など）には答えない。
- `dialogs.jsonl` の各行の題が `Backlog:` で始まることを確かめる。

書込みの節では、操作の後に課題を取り直して状態を残す: `(cd "$W" && bl-cli issue view --json -- "$KEY" | jq -c '{status: .status.name}') > "$EV/<ケース名>.after.txt"`。

期待と観測方法は Map の節に従う。失敗したら `pi --version`、`bl-cli --version`、`$XDG_CONFIG_HOME` と `$W/.pi/settings.json` を確かめてから再実行する。agent の振る舞いが期待と違うときは、tool の説明（`promptSnippet`、`promptGuidelines`、`description`）を直して再実行し、両方の run を記録する。

### 4. 証拠と実行記録

- 保存先は `.pi/verification-evidence/<run>/`（git 管理外）。run ごとに新しいディレクトリにする。
- `$EV/record.md` に次を書く: 対象の節、版と dirty（`source.txt`）、使った model（`answer.txt` の `model:` 行）、前提の確認結果、各ケースの期待と観測、成否、未確認の範囲。課題キーは `<KEY>` のように伏せてよい。
- 証拠を伏せる。agent は bash で設定を読んで応答にスペース URL を書くことがある（実際にあった）。課題キー、プロジェクトキー、一時ディレクトリ、スペースの host を置き換える（値は表示しない）:

  ```sh
  export H=$(jq -r .profiles.default.spaceUrl "$XDG_CONFIG_HOME/backlog/config.json" | sed -E 's#^[a-z]+://##; s#/.*$##')
  for f in "$EV"/*; do [ -f "$f" ] && sed -i.bak "s/$KEY/<KEY>/g; s/$P/<P>/g; s#$T#<TMP>#g" "$f" && rm -f "$f.bak" && perl -pi -e 's/\Q$ENV{H}\E/<SPACE_HOST>/g' "$f"; done
  ```
- プロジェクトキーは `backlog_lookup` の引数や課題の件名にも単独で出るので、`$P-` ではなく `$P` で置き換える。
- 伏せた後、次がどれも何も出さないことを確かめる: `printenv "$K" | grep -rlFf - "$EV"`（API key）、`grep -rlF "$H" "$EV"`（スペースの host）、`grep -rlF "$KEY" "$EV"`、`grep -rlF "$P" "$EV"`。出たらそのファイルの該当部分を伏せる。
- 古い run の成功を、今回の結果として使わない。

### 5. 後始末

```sh
unset XDG_CONFIG_HOME
rm -rf "$T"
```

- 消すのは自分が作った `$T` だけ。証拠（`$EV`）は消さない。
- 後始末の後に `ls "$EV"` と `cat "$EV/record.md"` で証拠が読めることを確かめる。

## 再利用

Pi をこの repository で起動し（project trust を確認）、`/skill:verify-project <対象の節>` で呼ぶか、このファイルを明示的に読む。Skill を足したり変えたりした後は、新しいセッションを起動するか `/reload` する。機能を足す Work Item は、その機能の節を Map に足し、その節だけ実行する。
