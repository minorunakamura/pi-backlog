#!/usr/bin/env node
// Pi を RPC モード（UI あり: ctx.hasUI が true）で1回起動し、依頼を順に送り、確認ダイアログ
// （extension_ui_request の select）に指定した選択肢で答える。生の event stream は保存せず、
// 確認に出た内容、tool 呼び出し、各依頼の最後の応答だけを証拠に残す（run-pi.sh と同じ方針）。
// 使い方（cwd は検証用の作業ディレクトリ）:
//   rpc-pi.mjs <証拠ディレクトリ> <ケース名> <repo root> <答え> <依頼文> [<依頼文> ...]
//   <答え>: select に順に返す答えのカンマ区切り。send（送信する）、always（この session では以後確認せず送信する）、
//           cancel（中止する）、dismiss（cancelled: true = Esc）。答えが尽きた後の select は dismiss で答え、
//           dialogs.jsonl に unexpected: true を付ける。select がない想定なら "none"。
//   依頼文を2つ以上渡すと、同じ session で順に送る（前の依頼が agent_settled になってから次を送る）。
// 出力: <ケース名>.dialogs.jsonl（title、options、answer）、<ケース名>.tools.jsonl（backlog_* は引数と成否・error の文面、
//       他の tool は名前だけ。bash は bl-cli を含むかだけ）、<ケース名>.answer.txt（依頼ごとに、使った model の行と最後の応答）、
//       <ケース名>.exit、<ケース名>.stderr.txt
import { spawn } from "node:child_process";
import { appendFileSync, createWriteStream, writeFileSync } from "node:fs";
import { join } from "node:path";
import { StringDecoder } from "node:string_decoder";

const [ev, name, repo, answersArg, ...prompts] = process.argv.slice(2);
if (!ev || !name || !repo || !answersArg || prompts.length === 0) {
  console.error("usage: rpc-pi.mjs <ev> <name> <repo> <answers> <prompt>...");
  process.exit(2);
}
const CHOICES = {
  send: "送信する",
  always: "この session では以後確認せず送信する",
  cancel: "中止する",
};
const answers = answersArg === "none" ? [] : answersArg.split(",");
const invalidAnswers = answers.filter(
  (answer) => answer !== "dismiss" && !(answer in CHOICES),
);
if (invalidAnswers.length > 0) {
  console.error(
    `usage: rpc-pi.mjs: unknown answer(s) ${invalidAnswers.join(",")}; use send, always, cancel, dismiss, or none`,
  );
  process.exit(2);
}
const TIMEOUT_MS = 10 * 60 * 1000;

const out = (suffix) => join(ev, `${name}.${suffix}`);
for (const suffix of ["dialogs.jsonl", "tools.jsonl", "answer.txt"]) {
  writeFileSync(out(suffix), "");
}

const child = spawn(
  "pi",
  [
    "--mode",
    "rpc",
    "--no-session",
    "--no-extensions",
    "--approve",
    "-e",
    join(repo, "src/index.ts"),
  ],
  { stdio: ["pipe", "pipe", "pipe"] },
);
child.stderr.pipe(createWriteStream(out("stderr.txt")));

const send = (record) => child.stdin.write(`${JSON.stringify(record)}\n`);
let promptIndex = 0;
const timer = setTimeout(() => finish(124, "timeout"), TIMEOUT_MS);

function finish(code, reason) {
  clearTimeout(timer);
  if (reason) appendFileSync(out("answer.txt"), `[rpc-pi: ${reason}]\n`);
  writeFileSync(out("exit"), `${code}\n`);
  child.kill();
  process.exit(code);
}

function sendNextPrompt() {
  const message = prompts[promptIndex];
  send({ id: `prompt-${promptIndex + 1}`, type: "prompt", message });
}

function onRecord(record) {
  switch (record.type) {
    case "response":
      if (record.command === "prompt" && !record.success) {
        finish(1, `prompt rejected: ${record.error}`);
      }
      break;
    case "extension_ui_request":
      if (record.method !== "select") break;
      {
        const answer = answers.shift();
        const unexpected = answer === undefined;
        const value = CHOICES[answer];
        appendFileSync(
          out("dialogs.jsonl"),
          `${JSON.stringify({
            prompt: promptIndex + 1,
            title: record.title,
            options: record.options,
            answer: answer ?? "dismiss",
            ...(unexpected ? { unexpected: true } : {}),
          })}\n`,
        );
        send(
          value === undefined
            ? { type: "extension_ui_response", id: record.id, cancelled: true }
            : { type: "extension_ui_response", id: record.id, value },
        );
      }
      break;
    case "tool_execution_start": {
      const entry = {
        prompt: promptIndex + 1,
        event: "start",
        toolName: record.toolName,
      };
      if (record.toolName.startsWith("backlog_")) entry.args = record.args;
      if (record.toolName === "bash") {
        entry.mentionsBlCli = String(record.args?.command ?? "").includes(
          "bl-cli",
        );
      }
      appendFileSync(out("tools.jsonl"), `${JSON.stringify(entry)}\n`);
      break;
    }
    case "tool_execution_end":
      if (record.toolName.startsWith("backlog_")) {
        appendFileSync(
          out("tools.jsonl"),
          `${JSON.stringify({
            prompt: promptIndex + 1,
            event: "end",
            toolName: record.toolName,
            isError: record.isError,
            error: record.isError
              ? (record.result?.content ?? [])
                  .map((c) => c.text ?? "")
                  .join("\n")
              : null,
          })}\n`,
        );
      }
      break;
    case "agent_end": {
      const last = (record.messages ?? [])
        .filter((m) => m.role === "assistant")
        .at(-1);
      const text = (last?.content ?? [])
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      appendFileSync(
        out("answer.txt"),
        `## prompt ${promptIndex + 1}\nmodel: ${last?.provider}/${last?.model}\n${text}\n`,
      );
      break;
    }
    case "agent_settled":
      promptIndex++;
      if (promptIndex < prompts.length) sendNextPrompt();
      else finish(0);
      break;
    default:
      break;
  }
}

const decoder = new StringDecoder("utf8");
let buffer = "";
child.stdout.on("data", (chunk) => {
  buffer += decoder.write(chunk);
  let newline = buffer.indexOf("\n");
  while (newline !== -1) {
    const line = buffer.slice(0, newline).replace(/\r$/, "");
    buffer = buffer.slice(newline + 1);
    if (line !== "") {
      try {
        onRecord(JSON.parse(line));
      } catch {
        // stdout is protocol-only; ignore anything that is not a JSON record
      }
    }
    newline = buffer.indexOf("\n");
  }
});
child.on("exit", (code) => finish(code ?? 1, `pi exited (${code})`));
sendNextPrompt();
