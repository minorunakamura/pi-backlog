import {
  DEFAULT_MAX_BYTES,
  type ExtensionAPI,
  formatSize,
  type TruncationResult,
  truncateHead,
} from "@earendil-works/pi-coding-agent";

import type { BacklogSettings } from "../core/backlog-settings";
import { type BlCliFlag, buildBlCliArgs } from "../core/bl-cli-args";
import { describeBlCliFailure } from "../core/bl-cli-failure";
import { readBacklogSettings } from "./read-backlog-settings";

export const BL_CLI_NOT_INSTALLED_MESSAGE =
  "bl-cli is not installed or not on PATH. Install and configure bl-cli as described in the backlog-cli README; pi-backlog does not install it.";

export interface BlCliRequest {
  command: readonly string[];
  flags?: readonly BlCliFlag[];
  positionals?: readonly string[];
}

export interface BlCliToolDetails {
  args: string[];
  truncation?: TruncationResult;
}

export interface BlCliToolResult {
  content: { type: "text"; text: string }[];
  details: BlCliToolDetails;
}

export interface BlCliRunOptions {
  cwd: string;
  signal?: AbortSignal;
  /** Settings already read for this tool call; read from Pi when absent. */
  settings?: BacklogSettings;
}

// When bl-cli is missing, pi.exec resolves with code 1 and the spawn error as stderr:
// "spawn bl-cli ENOENT" under Node, `Executable not found in $PATH: "bl-cli"` in the
// Bun-compiled pi binary (observed with pi 1.6.0).
function isMissingBlCli(text: string): boolean {
  return (
    /\bspawn bl-cli ENOENT\b/.test(text) ||
    text.includes('Executable not found in $PATH: "bl-cli"')
  );
}

// bl-cli --json prints one line, and truncateHead returns no content when the first
// line exceeds the byte limit. Keep the head of that line instead, cut at a UTF-8
// character boundary.
function truncateFirstLine(
  stdout: string,
  truncation: TruncationResult,
): TruncationResult {
  const bytes = Buffer.from(stdout, "utf-8");
  let end = DEFAULT_MAX_BYTES;
  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) {
    end--;
  }
  const content = bytes.subarray(0, end).toString("utf-8");
  return {
    ...truncation,
    content,
    outputLines: 1,
    outputBytes: end,
    lastLinePartial: true,
  };
}

function truncationNotice(truncation: TruncationResult): string {
  return `\n\n[Output truncated: ${truncation.outputLines} of ${truncation.totalLines} lines (${formatSize(truncation.outputBytes)} of ${formatSize(truncation.totalBytes)}). Call again with a lower limit, or split the request with offset.]`;
}

/**
 * Runs bl-cli without a shell in ctx.cwd and returns its stdout JSON as the tool result.
 * Throws an Error (a tool error) for invalid settings, a missing bl-cli, and nonzero exit codes.
 */
export async function runBlCli(
  pi: Pick<ExtensionAPI, "exec" | "getSettings">,
  request: BlCliRequest,
  options: BlCliRunOptions,
): Promise<BlCliToolResult> {
  const { profile } = options.settings ?? readBacklogSettings(pi);
  const args = buildBlCliArgs({ ...request, profile });

  const result = await pi.exec("bl-cli", args, {
    cwd: options.cwd,
    signal: options.signal,
  });

  if (result.code !== 0) {
    if (isMissingBlCli(result.stderr)) {
      throw new Error(BL_CLI_NOT_INSTALLED_MESSAGE);
    }
    throw new Error(
      describeBlCliFailure({ stderr: result.stderr, code: result.code }),
    );
  }

  const headTruncation = truncateHead(result.stdout);
  if (!headTruncation.truncated) {
    return {
      content: [{ type: "text", text: result.stdout }],
      details: { args },
    };
  }
  const truncation = headTruncation.firstLineExceedsLimit
    ? truncateFirstLine(result.stdout, headTruncation)
    : headTruncation;
  return {
    content: [
      { type: "text", text: truncation.content + truncationNotice(truncation) },
    ],
    details: { args, truncation },
  };
}
