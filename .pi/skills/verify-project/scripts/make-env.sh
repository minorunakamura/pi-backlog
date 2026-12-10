#!/bin/sh
# 検証用の一時ディレクトリを作り、そのパスを標準出力に出す。
# 利用者の共通設定（bl-cli）から default profile だけを読み取り、<tmp>/xdg/backlog/config.json に
# 名前 default と、引数で与えた別名（任意）の両方で写す。利用者の設定は変更しない。
# <tmp>/work は Pi の作業ディレクトリ（.backlog/settings.json を置かない。Pi の設定は <tmp>/work/.pi/settings.json）。
# 使い方: T=$(.pi/skills/verify-project/scripts/make-env.sh [別名])
set -eu
alias_name=${1:-}
src="${XDG_CONFIG_HOME:-$HOME/.config}/backlog/config.json"
tmp=$(mktemp -d -t pi-backlog-verify)
mkdir -p "$tmp/xdg/backlog" "$tmp/work"
jq --arg a "$alias_name" '
  .profiles.default as $d
  | if $d == null then error("default profile not found") else . end
  | {profiles: ({default: $d} + (if $a == "" then {} else {($a): $d} end))}' \
  "$src" > "$tmp/xdg/backlog/config.json"
echo "$tmp"
