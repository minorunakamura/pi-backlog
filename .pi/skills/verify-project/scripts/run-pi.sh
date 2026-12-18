#!/bin/sh
# Pi を UI なし（--mode json）で1回動かし、backlog_* の tool 呼び出しと最後の応答だけを証拠に残す。
# 生の JSON の event stream は保存しない（課題の本文やスペース URL が含まれ得るため）。
# 使い方（cwd は検証用の作業ディレクトリ）:
#   run-pi.sh <証拠ディレクトリ> <ケース名> <repo root> <依頼文>
# 出力: <ケース名>.tools.jsonl（toolName、args、isError、error の文面）、<ケース名>.answer.txt（1行目は使った model）、<ケース名>.exit
set -u
ev=$1 name=$2 repo=$3 prompt=$4
raw=$(mktemp -t pi-backlog-raw)
pi --mode json --no-session --no-extensions --approve -e "$repo/src/index.ts" "$prompt" > "$raw" 2> "$ev/$name.stderr.txt"
echo $? > "$ev/$name.exit"
jq -c 'select(.type == "tool_execution_start" or .type == "tool_execution_end")
  | select(.toolName | test("backlog_"))
  | if .type == "tool_execution_start" then {event: "start", toolName, args}
    else {event: "end", toolName, isError,
          error: (if .isError then ([.result.content[]?.text] | join("\n")) else null end)} end' \
  "$raw" > "$ev/$name.tools.jsonl"
jq -r 'select(.type == "agent_end") | .messages | map(select(.role == "assistant")) | last
  | "model: \(.provider)/\(.model)\n" + ([.content[]? | select(.type == "text") | .text] | join("\n"))' "$raw" > "$ev/$name.answer.txt"
rm -f "$raw"
