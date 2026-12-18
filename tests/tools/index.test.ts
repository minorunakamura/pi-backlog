import { describe, expect, it, vi } from "vitest";

import { registerTools } from "../../src/tools";

const WRITE_TOOLS = [
  "backlog_issue_create",
  "backlog_issue_update",
  "backlog_comment_add",
];

function registeredTools(settings: Record<string, unknown> = {}) {
  const registerTool = vi.fn();
  const exec = vi.fn().mockResolvedValue({
    stdout: "[]",
    stderr: "",
    code: 0,
    killed: false,
    truncated: false,
  });
  registerTools({ registerTool, exec, getSettings: vi.fn(() => settings) });
  return { tools: registerTool.mock.calls.map(([tool]) => tool), exec };
}

describe("registerTools", () => {
  it("registers the four read tools and the three write tools with a prompt snippet and guidelines naming the tool", () => {
    const { tools } = registeredTools();

    expect(tools.map((tool) => tool.name)).toEqual([
      "backlog_lookup",
      "backlog_issue_list",
      "backlog_issue_view",
      "backlog_comment_list",
      "backlog_issue_create",
      "backlog_issue_update",
      "backlog_comment_add",
    ]);
    for (const tool of tools) {
      expect(tool.promptSnippet).toEqual(expect.any(String));
      expect(tool.promptGuidelines.length).toBeGreaterThan(0);
      for (const guideline of tool.promptGuidelines) {
        expect(guideline).toContain(tool.name);
      }
    }
  });

  it("runs only the three write tools one call at a time", () => {
    const { tools } = registeredTools();

    expect(
      tools
        .filter((tool) => tool.executionMode === "sequential")
        .map((tool) => tool.name),
    ).toEqual([
      "backlog_issue_create",
      "backlog_issue_update",
      "backlog_comment_add",
    ]);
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

describe("read tools", () => {
  it("run without asking for confirmation, even without a UI", async () => {
    const { tools, exec } = registeredTools();
    const select = vi.fn();
    const ctx = { cwd: "/w", hasUI: false, ui: { select } };

    for (const tool of tools.filter((t) => !WRITE_TOOLS.includes(t.name))) {
      await tool.execute(
        "c",
        { issue: "PROJ-1", kind: "priority" },
        undefined,
        undefined,
        ctx,
      );
    }

    expect(select).not.toHaveBeenCalled();
    expect(exec).toHaveBeenCalledTimes(4);
  });
});

describe("backlog_issue_update", () => {
  it("runs one call at a time and names the recovery steps in its guidelines", () => {
    const { tools } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_issue_update");

    expect(tool.executionMode).toBe("sequential");
    const guidelines = tool.promptGuidelines.join("\n");
    expect(guidelines).toContain("backlog_lookup");
    expect(guidelines).toContain("backlog_issue_view");
    expect(guidelines).toContain("bash");
  });

  it("passes schema parameters to bl-cli issue update after the user confirms", async () => {
    const { tools, exec } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_issue_update");
    const select = vi.fn().mockResolvedValue("送信する");

    await tool.execute(
      "c1",
      {
        issue: "PROJ-1",
        body: "-x\n--y",
        status: "処理中",
        assigneeId: 7,
        milestone: ["v1", "v2"],
        resolutionId: 0,
        clear: ["due-date", "start-date"],
      },
      undefined,
      undefined,
      { cwd: "/work/project", hasUI: true, ui: { select } },
    );

    expect(select).toHaveBeenCalledTimes(1);
    expect(exec).toHaveBeenCalledWith(
      "bl-cli",
      [
        "issue",
        "update",
        "--json",
        "--body=-x\n--y",
        "--assignee-id=7",
        "--milestone=v1",
        "--milestone=v2",
        "--status=処理中",
        "--resolution-id=0",
        "--clear=due-date",
        "--clear=start-date",
        "--",
        "PROJ-1",
      ],
      { cwd: "/work/project", signal: undefined },
    );
  });

  it("shares the session's send-without-asking choice across calls", async () => {
    const { tools, exec } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_issue_update");
    const select = vi
      .fn()
      .mockResolvedValue("この session では以後確認せず送信する");
    const ctx = { cwd: "/w", hasUI: true, ui: { select } };

    await tool.execute(
      "c1",
      { issue: "PROJ-1", status: "処理中" },
      undefined,
      undefined,
      ctx,
    );
    await tool.execute(
      "c2",
      { issue: "PROJ-2", status: "処理中" },
      undefined,
      undefined,
      ctx,
    );

    expect(select).toHaveBeenCalledTimes(1);
    expect(exec).toHaveBeenCalledTimes(2);
  });
});

describe("backlog_issue_create", () => {
  it("passes schema parameters to bl-cli issue create after the user confirms", async () => {
    const { tools, exec } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_issue_create");
    const select = vi.fn().mockResolvedValue("送信する");

    await tool.execute(
      "c1",
      {
        project: "PROJ",
        title: "[bl-verify] title",
        parent: "PROJ-1",
        body: "-x\n--y",
        issueType: "タスク",
        priorityId: 3,
        assignee: "self",
        dueDate: "2026-12-31",
        milestone: ["v1", "v2"],
      },
      undefined,
      undefined,
      { cwd: "/work/project", hasUI: true, ui: { select } },
    );

    expect(select).toHaveBeenCalledTimes(1);
    expect(select.mock.calls[0][0]).toMatch(/^Backlog: Create issue PROJ\n/);
    expect(select.mock.calls[0][0]).toMatch(/^parent: PROJ-1$/m);
    expect(exec).toHaveBeenCalledWith(
      "bl-cli",
      [
        "issue",
        "create",
        "--json",
        "--project=PROJ",
        "--title=[bl-verify] title",
        "--parent=PROJ-1",
        "--body=-x\n--y",
        "--issue-type=タスク",
        "--priority-id=3",
        "--assignee=self",
        "--due-date=2026-12-31",
        "--milestone=v1",
        "--milestone=v2",
        "--",
      ],
      { cwd: "/work/project", signal: undefined },
    );
  });
});

describe("backlog_comment_add", () => {
  it("passes schema parameters to bl-cli issue comment add after the user confirms", async () => {
    const { tools, exec } = registeredTools();
    const tool = tools.find((t) => t.name === "backlog_comment_add");
    const select = vi.fn().mockResolvedValue("送信する");

    await tool.execute(
      "c1",
      {
        issue: "PROJ-1",
        body: "-x\n--y\n  indented",
        status: "完了",
        resolutionId: 0,
        clear: ["assignee", "resolution"],
      },
      undefined,
      undefined,
      { cwd: "/work/project", hasUI: true, ui: { select } },
    );

    expect(select).toHaveBeenCalledTimes(1);
    expect(select.mock.calls[0][0]).toMatch(/^Backlog: Add comment PROJ-1\n/);
    expect(exec).toHaveBeenCalledWith(
      "bl-cli",
      [
        "issue",
        "comment",
        "add",
        "--json",
        "--body=-x\n--y\n  indented",
        "--status=完了",
        "--resolution-id=0",
        "--clear=assignee",
        "--clear=resolution",
        "--",
        "PROJ-1",
      ],
      { cwd: "/work/project", signal: undefined },
    );
  });
});

describe("write tools", () => {
  it("share one session, so send-without-asking in one write tool also skips the confirmation in another", async () => {
    const { tools, exec } = registeredTools();
    const create = tools.find((t) => t.name === "backlog_issue_create");
    const update = tools.find((t) => t.name === "backlog_issue_update");
    const commentAdd = tools.find((t) => t.name === "backlog_comment_add");
    const select = vi
      .fn()
      .mockResolvedValue("この session では以後確認せず送信する");
    const ctx = { cwd: "/w", hasUI: true, ui: { select } };

    await create.execute("c1", { title: "t" }, undefined, undefined, ctx);
    await update.execute(
      "c2",
      { issue: "PROJ-1", status: "処理中" },
      undefined,
      undefined,
      ctx,
    );
    await commentAdd.execute(
      "c3",
      { issue: "PROJ-1", body: "b" },
      undefined,
      undefined,
      ctx,
    );

    expect(select).toHaveBeenCalledTimes(1);
    expect(exec).toHaveBeenCalledTimes(3);
  });
});
