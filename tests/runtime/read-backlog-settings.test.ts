import { describe, expect, it, vi } from "vitest";

import { readBacklogSettings } from "../../src/runtime/read-backlog-settings";

describe("readBacklogSettings", () => {
  it("returns the profile from pi.getSettings()", () => {
    const pi = { getSettings: vi.fn(() => ({ backlog: { profile: "work" } })) };
    expect(readBacklogSettings(pi as never)).toEqual({
      profile: "work",
      confirmWrites: true,
    });
  });

  it("throws which setting is wrong", () => {
    const pi = { getSettings: vi.fn(() => ({ backlog: "work" })) };
    expect(() => readBacklogSettings(pi as never)).toThrow(
      "Invalid Pi setting backlog:",
    );
  });
});
