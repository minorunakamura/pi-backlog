export interface BlCliFailureOutput {
  stderr: string;
  code: number;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function writeOutcome(json: unknown): unknown {
  if (typeof json !== "object" || json === null) return undefined;
  const error = (json as { error?: unknown }).error;
  if (typeof error !== "object" || error === null) return undefined;
  return (error as { write?: unknown }).write;
}

/**
 * Builds the tool error text for a bl-cli run that ended with a nonzero exit code.
 * bl-cli's JSON errors are kept verbatim; usage errors are not JSON and are kept as text.
 */
export function describeBlCliFailure(output: BlCliFailureOutput): string {
  const stderr = output.stderr.trim();
  const head = `bl-cli failed (exit code ${output.code})`;
  if (stderr === "") return `${head} without error output.`;
  const json = parseJson(stderr);
  if (json === undefined) return `${head}:\n${stderr}`;
  const write = writeOutcome(json);
  if (write === "unknown" || write === "performed") {
    return `${head}: ${stderr}\nThe write may have reached Backlog (write: ${write}). Do not repeat the same write; check the current state first, for example with backlog_issue_view or backlog_comment_list.`;
  }
  return `${head}: ${stderr}`;
}
