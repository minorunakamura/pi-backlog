import { describe, expect, it } from "vitest";

import { describeBlCliFailure } from "../../src/core/bl-cli-failure";

describe("describeBlCliFailure", () => {
  it("includes a JSON error without write as is", () => {
    const stderr =
      '{"error":{"kind":"config","message":"profile \\"x\\" が共通設定にありません"}}\n';
    expect(describeBlCliFailure({ stderr, code: 1 })).toBe(
      'bl-cli failed (exit code 1): {"error":{"kind":"config","message":"profile \\"x\\" が共通設定にありません"}}',
    );
  });
});

describe("describeBlCliFailure with non-JSON stderr", () => {
  it("includes the usage error text verbatim on its own lines", () => {
    const stderr =
      "error: unexpected argument '--bogus' found\n\nUsage: bl-cli issue view --json --profile <PROFILE> <ISSUE>\n\nFor more information, try '--help'.\n";
    expect(describeBlCliFailure({ stderr, code: 2 })).toBe(
      "bl-cli failed (exit code 2):\nerror: unexpected argument '--bogus' found\n\nUsage: bl-cli issue view --json --profile <PROFILE> <ISSUE>\n\nFor more information, try '--help'.",
    );
  });

  it("says so when stderr is empty", () => {
    expect(describeBlCliFailure({ stderr: "", code: 143 })).toBe(
      "bl-cli failed (exit code 143) without error output.",
    );
  });
});

describe("describeBlCliFailure with error.write", () => {
  it.each(["unknown", "performed"])(
    "tells the agent not to resend and to check the state when write is %s",
    (write) => {
      const stderr = `{"error":{"kind":"network","message":"timeout","write":"${write}"}}`;
      expect(describeBlCliFailure({ stderr, code: 1 })).toBe(
        `bl-cli failed (exit code 1): ${stderr}\nThe write may have reached Backlog (write: ${write}). Do not repeat the same write; check the current state first, for example with backlog_issue_view or backlog_comment_list.`,
      );
    },
  );

  it("adds nothing when write is not_performed", () => {
    const stderr =
      '{"error":{"kind":"input","message":"bad","write":"not_performed"}}';
    expect(describeBlCliFailure({ stderr, code: 2 })).toBe(
      `bl-cli failed (exit code 2): ${stderr}`,
    );
  });
});
