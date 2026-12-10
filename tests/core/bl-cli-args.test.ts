import { describe, expect, it } from "vitest";

import { buildBlCliArgs } from "../../src/core/bl-cli-args";

describe("buildBlCliArgs", () => {
  it("puts --json after the command and the positional arguments after --", () => {
    expect(
      buildBlCliArgs({ command: ["issue", "view"], positionals: ["PROJ-1"] }),
    ).toEqual(["issue", "view", "--json", "--", "PROJ-1"]);
  });
});

describe("buildBlCliArgs with a profile", () => {
  it("adds --profile=<name> only when a profile is given", () => {
    expect(
      buildBlCliArgs({ command: ["project", "list"], profile: "work" }),
    ).toEqual(["project", "list", "--json", "--profile=work", "--"]);
    expect(buildBlCliArgs({ command: ["project", "list"] })).toEqual([
      "project",
      "list",
      "--json",
      "--",
    ]);
  });
});

describe("buildBlCliArgs with flags", () => {
  it("writes each flag as one --flag=value element before --, repeating array flags and skipping absent ones", () => {
    expect(
      buildBlCliArgs({
        command: ["issue", "list"],
        profile: "work",
        flags: [
          ["project", "PROJ"],
          ["status", ["未対応", "処理中"]],
          ["status-id", undefined],
          ["limit", 50],
          ["assignee", "self"],
        ],
        positionals: ["keyword"],
      }),
    ).toEqual([
      "issue",
      "list",
      "--json",
      "--profile=work",
      "--project=PROJ",
      "--status=未対応",
      "--status=処理中",
      "--limit=50",
      "--assignee=self",
      "--",
      "keyword",
    ]);
  });

  it("keeps values and positionals that start with - or contain newlines as single elements", () => {
    expect(
      buildBlCliArgs({
        command: ["issue", "list"],
        flags: [["milestone", "-x\n--y"]],
        positionals: ["-PROJ-1"],
      }),
    ).toEqual([
      "issue",
      "list",
      "--json",
      "--milestone=-x\n--y",
      "--",
      "-PROJ-1",
    ]);
  });
});
