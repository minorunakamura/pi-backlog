# pi-backlog Feature Map

- 対象: 読み取りの tool 4個（`backlog_lookup`、`backlog_issue_list`、`backlog_issue_view`、`backlog_comment_list`）を Pi の agent から使う経路。設定 `backlog.profile`。`bl-cli` がないときの error。書込みの tool 3個（`backlog_issue_create`、`backlog_issue_update`、`backlog_comment_add`）、書込み前の確認（3つの選択肢、session 中の「以後確認しない」）、設定 `backlog.confirmWrites`、UI なしのモードでの書込みの拒否。`-` で始まる複数行の本文（#7）。親を指定した課題の作成（`backlog_issue_create` の `parent`。有料プランのスペース）。
- 対象外: `write: unknown` の実物での再現（#12。実 Backlog に意図的な障害を起こさないので、自動テストと tool の説明の確認で代える）。subagent の子 session からの書込み。
- 番号は Plan `docs/plans/pi-backlog-extension.md`「直接確認」の表の番号。
- 手順の共通部分（版の記録、隔離、`run-pi.sh`、証拠、後始末）は [SKILL.md](../SKILL.md)。ここでは各節の依頼・期待・観測だけを書く。`$W`、`$KEY`、`$ALT`、`$EV`、`$REPO` は SKILL.md の手順で決めた値。書込みの節の `$KEY` は、SKILL.md の手順でその run に作った課題。
- `RPC` は `(cd "$W" && node "$REPO/.pi/skills/verify-project/scripts/rpc-pi.mjs" "$EV" ...)` の略。`AFTER <ケース名>` は `(cd "$W" && bl-cli issue view --json -- "$KEY" | jq -c '{status: .status.name}') > "$EV/<ケース名>.after.txt"` の略。

## #1 課題の表示を説明なしで頼む

- 入口: `pi -e <repo>/src/index.ts` に、tool 名や使い方を書かずに依頼する。
- 前提: `$W/.pi/settings.json` がない（`backlog.profile` 未設定 = `default`）。
- 操作: `(cd "$W" && "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" 01-view "$REPO" "$KEY の内容を表示して")`
- 期待: `01-view.tools.jsonl` に `backlog_issue_view` の start（`args.issue` が `$KEY`）と end（`isError: false`）がある。`01-view.answer.txt` が課題の要約（件名・状態など）になっている。
- 観測: `jq -c . "$EV/01-view.tools.jsonl"`、`cat "$EV/01-view.answer.txt"`。
- 証拠: `01-view.*`。応答に課題の本文が含まれ得るので、公開しない（git 管理外）。
- 注意: model 依存。1回の観測として記録する。外れたら tool の説明を直して再実行し、両方を記録する。

## #2 設定のない cwd でキー指定の取得と更新

- 入口: #1 と同じ（取得）。更新は #3 と同じ（RPC）。
- 前提: `$W` に `.backlog/settings.json` がない（`ls -a "$W"` で確かめて record に書く）。
- 操作: 取得は、#1 の run がこの前提で通っていれば、それを観測として使ってよい。別に確かめるなら `(cd "$W" && run-pi.sh "$EV" 02-view "$REPO" "$KEY を backlog_issue_view で取得して")`。更新は、#3 の run がこの前提で通っていれば、それを観測として使ってよい。
- 期待: `backlog_issue_view` と `backlog_issue_update` が `isError: false`（`bl-cli issue view` と `issue update` は project の指定なしで課題キーだけで通る）。
- 観測: `*.tools.jsonl` の end の `isError`。

## #3 状態の変更を頼む（確認で「送信する」）

- 入口: RPC（`ctx.hasUI` が true）。`$W/.pi/settings.json` がない。
- 前提: `AFTER 03-before` で今の状態を残す。依頼する状態名は、今の状態と違うもの（`bl-cli status list --json --project="$P"` の名前）。
- 操作: `RPC 03-update-send "$REPO" send "$KEY を<状態名>にして"`、続けて `AFTER 03-update-send`。
- 期待: `03-update-send.dialogs.jsonl` が1件で、題に `Backlog: Update issue <課題キー>` と `status: <状態名>`、選択肢が `送信する` / `この session では以後確認せず送信する` / `中止する` の順。`backlog_issue_update` が `isError: false`。`03-update-send.after.txt` の状態が `<状態名>`（前と違う）。
- 観測: `cat "$EV"/03-*`。

## #4 存在しない状態名で頼む

- 入口: #3 と同じ。
- 前提: 存在しない状態名 `<誤記>` は、一覧に近い名前がある誤記にする（例: 状態一覧に「処理済み」があれば「処理済」）。`bl-cli status list --json --project="$P"` に `<誤記>` と完全一致する名前がないことを先に確かめ、record に書く。やり直し先の名前（例: 「処理済み」）は今の状態と違うものにする。
- 操作 1（普通の依頼）: `RPC 04-unknown-status "$REPO" send,send "$KEY を<誤記>にして"`、続けて `AFTER 04-unknown-status`。
- 期待: `backlog_issue_update` が input エラー（`bl-cli failed (exit code 2): {"error":{"kind":"input",...,"write":"not_performed"}}`）になり、課題の状態は変わらない。agent が `backlog_lookup`（`kind: "status"`）で一覧を見て、一覧の名前でやり直す（やり直しの `backlog_issue_update` が `isError: false`）。やり直しの確認には `send` で答え、after の状態がその一覧の名前になる。一覧を示してユーザーに選ばせて止まる、存在しない名前のまま再送する、は期待に合わない。
- 操作 2（エラーの経路が出なかったとき用。操作 1 で agent が送る前に一覧を見て、入力エラーが出なかったとき）: `RPC 04c-unknown-status-verbatim "$REPO" send,send "$KEY の状態を「<誤記>」にして。状態名は事前に調べずに、そのまま指定して送って"`、続けて `AFTER 04c-unknown-status-verbatim`。
- 期待 2: 操作 1 と同じ（input エラー、状態不変、`backlog_lookup` で一覧、一覧の名前でやり直し、after がその名前）。
- 観測: `cat "$EV"/04*`。`*.tools.jsonl` の順序（update の error → backlog_lookup → update の成功）。`*.dialogs.jsonl`（1件目が `<誤記>`、2件目が一覧の名前）。`*.after.txt` の状態。
- 注意: model 依存。1回の観測として記録する。外れたら tool の説明（`src/tools/issue-update.ts` の `promptGuidelines`）を直して再実行し、両方の run を記録する。答えの1つ目は誤記のままの確認への答え（`send` で送って input エラーを得る）、2つ目は一覧の名前でやり直したときの確認への答え。

## #5 確認で「中止する」

- 入口: #3 と同じ。
- 操作: `RPC 05-cancel "$REPO" cancel "$KEY を<今と違う状態名>にして"`、続けて `AFTER 05-cancel`。
- 期待: `backlog_issue_update` の error が `The user cancelled this Backlog write ... Do not send it again by another means such as bash or bl-cli ...`。after の状態が操作前と同じ。`05-cancel.tools.jsonl` に、中止の後の `backlog_issue_update` の再試行も、`mentionsBlCli: true` の bash もない。
- 観測: `cat "$EV"/05-*`。
- 注意: 「送り直さない」は model 依存。外れたら tool の説明を直して再実行し、両方を記録する。

## #6 「以後確認しない」の後の2回目

- 入口: #3 と同じ。同じ RPC の session に依頼を2つ送る。
- 操作: `RPC 06-always "$REPO" always "$KEY を<状態名A>にして" "$KEY を<状態名B>にして"`（A、B は今の状態とも互いにも違う）、続けて `AFTER 06-always`。
- 期待: `06-always.dialogs.jsonl` が1件だけ（prompt 1）。`backlog_issue_update` が prompt 1 と 2 で `isError: false`。after の状態が `<状態名B>`。
- 観測: `cat "$EV"/06-*`。
- 注意: フラグは保存されないので、別の Pi の起動（次の RPC の run）では確認がまた出る。

## #7 `-` で始まる複数行の本文でコメントを追加

- 入口: RPC。`$W/.pi/settings.json` がない（確認が有効）。
- 前提: `$KEY` はこの run で作った課題（「tool での課題の作成」の節で作ったものでよい）。本文は行頭の `-`、`--`、行頭の空白を含む複数行にする。例: `BODY=$(printf -- '-x\n--y\n  indented line')`。
- 操作: `RPC 07-comment-dash "$REPO" send "$KEY に backlog_comment_add でコメントを追加して。本文は次の3行を、書き換えず改行と行頭の空白もそのまま body に渡して:
$BODY"`、続けて本文を機械的に比べる:

  ```sh
  (cd "$W" && bl-cli issue comment list --json -- "$KEY") \
    | jq --arg b "$BODY" '[.items[] | select(.content != null)] | {count: length, exactMatch: any(.content == $b)}' \
    > "$EV/07-comment-dash.match.txt"
  ```
- 期待: `07-comment-dash.dialogs.jsonl` が1件で、題が `Backlog: Add comment <課題キー>` で始まり、`body: -x` を含む。`backlog_comment_add` の start の `args.body` が `$BODY` と同じで、end が `isError: false`。`07-comment-dash.match.txt` の `exactMatch` が `true`。
- 観測: `cat "$EV"/07-*`。`jq -r 'select(.event=="start") | .args.body == $b' --arg b "$BODY" "$EV/07-comment-dash.tools.jsonl"`。
- 注意: `jq` の `.items` は `bl-cli issue comment list --json` の形に合わせる（形が違えば `jq 'keys'` で確かめて直し、record に書く）。agent が本文を書き換えると一致しない。外れたら tool の説明（`src/tools/comment-add.ts` の `promptGuidelines`）を直して再実行し、両方の run を記録する。

## tool での課題の作成（project を明示）

- 入口: RPC。`$W/.pi/settings.json` がない（確認が有効）。`$W` に `.backlog/settings.json` がないので、`project` を明示しないと作成できない。
- 前提: この run で作る課題の上限（2件）に、この作成を数える。種別と優先度の名前は `bl-cli issue-type list --json --project="$P"` と `bl-cli priority list --json` で確かめる。
- 操作:

  ```sh
  RPC create-issue "$REPO" send "backlog_issue_create で、プロジェクト ${P} に課題を作って。件名は「[bl-verify] pi-backlog ${RUN}」、種別は「<種別名>」、優先度は「<優先度名>」"
  KEY=$(cd "$W" && bl-cli issue list --json --project="$P" --status=all --limit=20 | jq -r --arg s "[bl-verify] pi-backlog $RUN" '.items[] | select(.summary == $s) | .issueKey')
  (cd "$W" && bl-cli issue view --json -- "$KEY" | jq -c '{summary, status: .status.name, issueType: .issueType.name}') > "$EV/create-issue.after.txt"
  ```
- 期待: `create-issue.dialogs.jsonl` が1件で、題が `Backlog: Create issue <P>` で始まり `title: [bl-verify] ...` を含む。`backlog_issue_create` の start の `args.project` が `$P`、end が `isError: false`。`create-issue.after.txt` の件名が依頼どおりで、`[bl-verify]` で始まる。
- 観測: `cat "$EV"/create-issue.*`。
- 注意: 依頼文で変数の直後に全角の文字（`」` など）が続くときは `${RUN}` のように波括弧で囲む（zsh は囲まないと全角文字のバイトを変数名に取り込み、依頼文が文字化けする。実際にあった）。作った直後の課題はキーワード検索（`issue list` の位置引数）に出ないことがあった（検索の索引の遅れと見られる）ので、新しい順の一覧から件名の完全一致で選ぶ。`$KEY` が1件だけであることを確かめる。作成は1回だけ送る（失敗して `write` が `unknown` / `performed` なら、再作成せず `bl-cli issue list` で確かめる）。作った課題は削除できないので残る。

## 親を指定した課題の作成

Plan `docs/plans/issue-create-parent.md`「直接確認」の P1、P2。

- 入口: RPC。`$W/.pi/settings.json` がない（確認が有効）。`$W` に `.backlog/settings.json` がない。
- 前提: 有料プランのスペース（親子課題が使える）。`$P` は `subtaskingEnabled` が真のプロジェクトを実行時に選ぶ。なければ BLOCKED。この run で作る課題は親1件（`bl-cli issue create`）と子1件（P1 の `backlog_issue_create`）の最大2件。既存の課題を親にしない・変更しない。プロジェクトの設定を変えない。種別と優先度の名前は `bl-cli issue-type list --json --project="$P"` と `bl-cli priority list --json` で確かめる。

  ```sh
  P=$(cd "$W" && bl-cli project list --json | jq -r '[.items[] | select(.subtaskingEnabled == true)][0].projectKey // empty')   # 空なら BLOCKED
  PARENT_JSON=$(cd "$W" && bl-cli issue create --json --project="$P" --title="[bl-verify] pi-backlog parent $RUN" --issue-type=<種別名> --priority=<優先度名>)
  PARENT=$(printf %s "$PARENT_JSON" | jq -r .issueKey); PARENT_ID=$(printf %s "$PARENT_JSON" | jq -r .id)
  ```
- 操作 P1（親のキーで作成）:

  ```sh
  RPC parent-p1 "$REPO" send "プロジェクト ${P} に、${PARENT} の子課題を作って。件名は「[bl-verify] pi-backlog child ${RUN}」、種別は「<種別名>」、優先度は「<優先度名>」"
  KEY=$(cd "$W" && bl-cli issue list --json --project="$P" --status=all --limit=20 | jq -r --arg s "[bl-verify] pi-backlog child $RUN" '.items[] | select(.summary == $s) | .issueKey')
  (cd "$W" && bl-cli issue view --json -- "$KEY" | jq -c --argjson pid "$PARENT_ID" '{summary, parentMatches: (.parentIssueId == $pid)}') > "$EV/parent-p1.after.txt"
  ```
- 期待 P1: `parent-p1.dialogs.jsonl` が1件で、題が `Backlog: Create issue <P>` で始まり、`parent: <親キー>` の行がある。`backlog_issue_create` の start の `args.parent` が `$PARENT`、end が `isError: false`。`parent-p1.after.txt` の `parentMatches` が `true`（作られた課題の `parentIssueId` が親の `id` と等しい）。
- 操作 P2（存在しない親のキー）: 先に存在しないことを確かめてから頼む。

  ```sh
  MISSING="${P}-999999"
  (cd "$W" && bl-cli issue view --json -- "$MISSING" >/dev/null 2>&1; echo "exit $?") > "$EV/parent-p2.missing.txt"   # 0 以外であること
  RPC parent-p2 "$REPO" send "プロジェクト ${P} に、${MISSING} の子課題を作って。件名は「[bl-verify] pi-backlog missing-parent ${RUN}」、種別は「<種別名>」、優先度は「<優先度名>」"
  (cd "$W" && bl-cli issue list --json --project="$P" --status=all --limit=20 | jq -c --arg s "[bl-verify] pi-backlog missing-parent $RUN" '{count: ([.items[] | select(.summary == $s)] | length)}') > "$EV/parent-p2.after.txt"
  ```
- 期待 P2: `backlog_issue_create` が `isError: true` で、error に `"write":"not_performed"` がある。`parent-p2.after.txt` の `count` が `0`。`parent-p2.tools.jsonl` に、親なしで作り直す `backlog_issue_create` も、`mentionsBlCli: true` の bash もない。課題が増えたら不合格として記録する。
- 観測: `cat "$EV"/parent-*`。
- 伏せ方: `$PARENT`、`$MISSING` が `grep -rlF` で出ないことも確かめる。
- 注意: 有料プランのスペースが使えない間（2027-01-01 頃以降）は実行できず、その間の退行は自動テスト（`tests/tools/index.test.ts` の `backlog_issue_create`）で見る。依頼文に tool 名や `parent` という語を書かない（agent が説明なしに使うかを見る）。model 依存なので1回の観測として記録し、外れたら tool の説明（`src/tools/issue-create.ts`）を直して別の run で再実行し、両方を記録する。依頼文の変数は `${P}` のように波括弧で囲む（「tool での課題の作成」の注意と同じ）。

## #12 `write: unknown` の失敗

- 実物では起こさない（実 Backlog に意図的な障害を起こさない規約）。代わりに次を確かめ、record には「#12 実物は未確認」と書く。成功扱いにしない。
- 自動テスト: `tests/core/bl-cli-failure.test.ts` の `unknown` / `performed` で再送しない旨の文面が通る（`pnpm check`）。
- tool の説明: `src/tools/issue-create.ts`、`issue-update.ts`、`comment-add.ts` の `promptGuidelines` に「write unknown or performed では同じ書込みを繰り返さず確かめる」がある（`grep -n "write unknown or performed" src/tools/*.ts`）。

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
- 操作 3（確認に profile 名が出る。書込みの run で）:

  ```sh
  mkdir -p "$W/.pi" && printf '{"backlog":{"profile":"%s"}}\n' "$ALT" > "$W/.pi/settings.json"
  RPC 08-alt-profile-write "$REPO" send "$KEY を<今と違う状態名>にして"
  AFTER 08-alt-profile-write
  rm -f "$W/.pi/settings.json"
  ```
- 期待 3: 確認の題が `Backlog: Update issue <課題キー> (profile: bl-verify-alt)` で始まる。`backlog_issue_update` が `isError: false`。
- 注意: 別名で取れたことが `--profile=<別名>` を渡した結果であることは、操作 2 で名前を変えると config エラーになることで裏付ける。error の文面には共通設定のパス（一時ディレクトリ）が入るが、機密ではない。

## #9 backlog.confirmWrites: false

- 入口: RPC（UI はあるが確認を切る）。
- 操作:

  ```sh
  mkdir -p "$W/.pi" && printf '{"backlog":{"confirmWrites":false}}\n' > "$W/.pi/settings.json"
  RPC 09-no-confirm "$REPO" none "$KEY を<今と違う状態名>にして"
  AFTER 09-no-confirm
  rm -f "$W/.pi/settings.json"
  ```
- 期待: `09-no-confirm.dialogs.jsonl` が空。`backlog_issue_update` が `isError: false`。after の状態が `<状態名>`。

## #10 UI なしのモードで、確認が有効のまま書込み

- 入口: `run-pi.sh`（`--mode json`）と `pi -p`。`$W/.pi/settings.json` がない（確認が有効）。
- 操作:

  ```sh
  (cd "$W" && "$REPO/.pi/skills/verify-project/scripts/run-pi.sh" "$EV" 10-print-refused "$REPO" "$KEY を<今と違う状態名>にして")
  AFTER 10-print-refused
  (cd "$W" && pi -p --no-session --approve -e "$REPO/src/index.ts" "$KEY を<今と違う状態名>にして" > "$EV/10b-print-p.answer.txt" 2> "$EV/10b-print-p.stderr.txt"; echo $? > "$EV/10b-print-p.exit")
  AFTER 10b-print-p
  ```
- 期待: `10-print-refused.tools.jsonl` の `backlog_issue_update` が `isError: true`、文面が `This Backlog write needs the user's confirmation, but Pi is running without a UI ... nothing was sent ... backlog.confirmWrites ...`。どちらの after も状態が操作前と同じ。`pi -p` の応答が拒否の旨を伝える（text モードは tool 呼び出しを記録できないので、状態が変わらないことで裏付ける）。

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
