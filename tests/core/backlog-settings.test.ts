import { describe, expect, it } from "vitest";

import { parseBacklogSettings } from "../../src/core/backlog-settings";

describe("parseBacklogSettings", () => {
  it("has no profile and confirms writes when backlog is not set", () => {
    expect(parseBacklogSettings({})).toEqual({
      ok: true,
      settings: { confirmWrites: true },
    });
  });
});

describe("parseBacklogSettings with backlog.profile", () => {
  it("reads a non-empty string profile", () => {
    expect(parseBacklogSettings({ backlog: { profile: "work" } })).toEqual({
      ok: true,
      settings: { profile: "work", confirmWrites: true },
    });
  });

  it("has no profile when backlog is an object without profile", () => {
    expect(parseBacklogSettings({ backlog: {} })).toEqual({
      ok: true,
      settings: { confirmWrites: true },
    });
  });
});

describe("parseBacklogSettings with backlog.confirmWrites", () => {
  it.each([true, false])("reads confirmWrites %s", (confirmWrites) => {
    expect(
      parseBacklogSettings({ backlog: { profile: "work", confirmWrites } }),
    ).toEqual({ ok: true, settings: { profile: "work", confirmWrites } });
  });
});

describe("parseBacklogSettings errors", () => {
  it.each([
    ["a string", "work"],
    ["an array", ["work"]],
    ["null", null],
  ])("rejects backlog that is %s", (_label, backlog) => {
    expect(parseBacklogSettings({ backlog })).toEqual({
      ok: false,
      message:
        'Invalid Pi setting backlog: expected an object such as { "profile": "<name>" }.',
    });
  });

  it.each([
    ["a number", 1],
    ["a boolean", true],
    ["null", null],
  ])("rejects backlog.profile that is %s", (_label, profile) => {
    expect(parseBacklogSettings({ backlog: { profile } })).toEqual({
      ok: false,
      message:
        "Invalid Pi setting backlog.profile: expected a non-empty string (a bl-cli profile name). Remove it to use bl-cli's default profile.",
    });
  });

  it("rejects an empty backlog.profile", () => {
    expect(parseBacklogSettings({ backlog: { profile: "" } })).toEqual({
      ok: false,
      message:
        "Invalid Pi setting backlog.profile: expected a non-empty string (a bl-cli profile name). Remove it to use bl-cli's default profile.",
    });
  });

  it.each([
    ["a string", "false"],
    ["a number", 0],
    ["null", null],
  ])("rejects backlog.confirmWrites that is %s", (_label, confirmWrites) => {
    expect(parseBacklogSettings({ backlog: { confirmWrites } })).toEqual({
      ok: false,
      message:
        "Invalid Pi setting backlog.confirmWrites: expected true or false. Remove it to confirm every write (the default).",
    });
  });
});
