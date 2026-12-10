import { describe, expect, it, vi } from "vitest";

import { registerTools } from "../../src/tools";

function registeredTools() {
  const registerTool = vi.fn();
  const exec = vi.fn().mockResolvedValue({
    stdout: "[]",
    stderr: "",
    code: 0,
    killed: false,
    truncated: false,
  });
  registerTools({ registerTool, exec, getSettings: vi.fn(() => ({})) });
  return { tools: registerTool.mock.calls.map(([tool]) => tool), exec };
}

describe("registerTools", () => {
  it("registers the four read tools with a prompt snippet and guidelines naming the tool", () => {
    const { tools } = registeredTools();

    expect(tools.map((tool) => tool.name)).toEqual([
      "backlog_lookup",
      "backlog_issue_list",
      "backlog_issue_view",
      "backlog_comment_list",
    ]);
    for (const tool of tools) {
      expect(tool.promptSnippet).toEqual(expect.any(String));
      expect(tool.promptGuidelines.length).toBeGreaterThan(0);
      for (const guideline of tool.promptGuidelines) {
        expect(guideline).toContain(tool.name);
      }
    }
  });

  it("does not expose --profile, --json, or --body-file as parameters", () => {
    const { tools } = registeredTools();

    for (const tool of tools) {
      const names = Object.keys(tool.parameters.properties);
      expect(names).not.toContain("profile");
      expect(names).not.toContain("json");
      expect(names).not.toContain("bodyFile");
    }
  });
});

describe("backlog_issue_list", () => {
  it("passes schema parameters to bl-cli issue list in ctx.cwd", async () => {
    const { tools, exec } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_issue_list");

    await tool.execute(
      "call-1",
      {
        project: "PROJ",
        keyword: "-login",
        status: ["未対応", "処理中"],
        assignee: ["self"],
        assigneeId: [7],
        limit: 50,
      },
      undefined,
      undefined,
      { cwd: "/work/project" },
    );

    expect(exec).toHaveBeenCalledWith(
      "bl-cli",
      [
        "issue",
        "list",
        "--json",
        "--project=PROJ",
        "--status=未対応",
        "--status=処理中",
        "--assignee=self",
        "--assignee-id=7",
        "--limit=50",
        "--",
        "-login",
      ],
      { cwd: "/work/project", signal: undefined },
    );
  });
});

describe("backlog_lookup", () => {
  it("adds --project only when project is given", async () => {
    const { tools, exec } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_lookup");

    await tool.execute("c1", { kind: "priority" }, undefined, undefined, {
      cwd: "/w",
    });
    await tool.execute(
      "c2",
      { kind: "status", project: "PROJ" },
      undefined,
      undefined,
      { cwd: "/w" },
    );

    expect(exec.mock.calls.map((call) => call[1])).toEqual([
      ["priority", "list", "--json", "--"],
      ["status", "list", "--json", "--project=PROJ", "--"],
    ]);
  });
});
