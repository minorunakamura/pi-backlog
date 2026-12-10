import {
  DEFAULT_MAX_BYTES,
  type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { type Mock, describe, expect, it, vi } from "vitest";

import {
  BL_CLI_NOT_INSTALLED_MESSAGE,
  runBlCli,
} from "../../src/runtime/run-bl-cli";

function fakePi(
  exec: Mock<ExtensionAPI["exec"]>,
  settings: Record<string, unknown> = {},
) {
  return { exec, getSettings: vi.fn(() => settings) };
}

function execResult(stdout: string, stderr = "", code = 0) {
  return vi.fn<ExtensionAPI["exec"]>().mockResolvedValue({
    stdout,
    stderr,
    code,
    killed: false,
    truncated: false,
  });
}

const request = { command: ["issue", "view"], positionals: ["PROJ-1"] };

describe("runBlCli", () => {
  it("runs bl-cli in ctx.cwd with the signal and returns stdout as is", async () => {
    const exec = execResult('{"issueKey":"PROJ-1"}\n');
    const signal = new AbortController().signal;

    const result = await runBlCli(fakePi(exec), request, {
      cwd: "/work/project",
      signal,
    });

    expect(exec).toHaveBeenCalledWith(
      "bl-cli",
      ["issue", "view", "--json", "--", "PROJ-1"],
      { cwd: "/work/project", signal },
    );
    expect(result.content).toEqual([
      { type: "text", text: '{"issueKey":"PROJ-1"}\n' },
    ]);
  });

  it("passes backlog.profile from Pi settings as --profile=", async () => {
    const exec = execResult("[]");

    await runBlCli(fakePi(exec, { backlog: { profile: "work" } }), request, {
      cwd: "/w",
    });

    expect(exec.mock.calls[0]?.[1]).toEqual([
      "issue",
      "view",
      "--json",
      "--profile=work",
      "--",
      "PROJ-1",
    ]);
  });

  it("throws the settings error without running bl-cli", async () => {
    const exec = execResult("[]");

    await expect(
      runBlCli(fakePi(exec, { backlog: { profile: "" } }), request, {
        cwd: "/w",
      }),
    ).rejects.toThrow("Invalid Pi setting backlog.profile");
    expect(exec).not.toHaveBeenCalled();
  });

  it("throws bl-cli's JSON error for a nonzero exit code", async () => {
    const stderr = '{"error":{"kind":"config","message":"no profile"}}\n';
    const exec = execResult("", stderr, 1);

    await expect(
      runBlCli(fakePi(exec), request, { cwd: "/w" }),
    ).rejects.toThrow(
      'bl-cli failed (exit code 1): {"error":{"kind":"config","message":"no profile"}}',
    );
  });

  it("reports a missing bl-cli as not installed (pi.exec resolves with ENOENT)", async () => {
    const exec = execResult("", "spawn bl-cli ENOENT", 1);

    await expect(
      runBlCli(fakePi(exec), request, { cwd: "/w" }),
    ).rejects.toThrow(BL_CLI_NOT_INSTALLED_MESSAGE);
  });

  it("reports a missing bl-cli as not installed (Bun-compiled pi: Executable not found)", async () => {
    const exec = execResult("", 'Executable not found in $PATH: "bl-cli"', 1);

    await expect(
      runBlCli(fakePi(exec), request, { cwd: "/w" }),
    ).rejects.toThrow(BL_CLI_NOT_INSTALLED_MESSAGE);
  });

  it("truncates long stdout and tells the agent to lower limit or use offset", async () => {
    const stdout = Array.from({ length: 2500 }, (_, i) => `line ${i}`).join(
      "\n",
    );
    const exec = execResult(stdout);

    const result = await runBlCli(fakePi(exec), request, { cwd: "/w" });

    const text = result.content[0]?.text ?? "";
    expect(text.startsWith("line 0\nline 1\n")).toBe(true);
    expect(text).toContain("line 1999");
    expect(text).not.toContain("line 2000");
    expect(text).toContain("[Output truncated: 2000 of 2500 lines");
    expect(text).toContain(
      "Call again with a lower limit, or split the request with offset.]",
    );
    expect(result.details.truncation?.truncated).toBe(true);
  });

  it("returns the head of a one-line JSON over the byte limit without splitting a character", async () => {
    // 12 ASCII bytes then 3-byte characters, so byte DEFAULT_MAX_BYTES falls inside a character.
    const stdout = `${JSON.stringify({ summary: "あ".repeat(20000) })}\n`;
    expect((DEFAULT_MAX_BYTES - '{"summary":"'.length) % 3).not.toBe(0);
    const exec = execResult(stdout);

    const result = await runBlCli(fakePi(exec), request, { cwd: "/w" });

    const text = result.content[0]?.text ?? "";
    const [head] = text.split("\n\n[Output truncated:");
    expect(head).not.toBe("");
    expect(stdout.startsWith(head ?? "")).toBe(true);
    expect(Buffer.byteLength(head ?? "", "utf-8")).toBeLessThanOrEqual(
      DEFAULT_MAX_BYTES,
    );
    expect(text).not.toContain("\uFFFD");
    expect(text).toContain("[Output truncated: 1 of 1 lines");
    expect(text).toContain(
      "Call again with a lower limit, or split the request with offset.]",
    );
    expect(result.details.truncation?.outputBytes).toBe(
      Buffer.byteLength(head ?? "", "utf-8"),
    );
  });
});
