import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { runBlCli } from "../runtime/run-bl-cli";

export function registerBacklogIssueListTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
): void {
  pi.registerTool({
    name: "backlog_issue_list",
    label: "Backlog Issue List",
    description:
      "Search Backlog issues with bl-cli issue list: one page sorted by last update, newest first. Values of the same filter are ORed; different filters are ANDed. Returns bl-cli's JSON (output over 50KB or 2000 lines is truncated).",
    promptSnippet:
      "Search Backlog issues by project, keyword, status, assignee (self for my issues), milestone",
    promptGuidelines: [
      'Use backlog_issue_list to find Backlog issues, for example open issues of a project or the issues assigned to the user (assignee: ["self"]).',
      "backlog_issue_list returns one page; use limit (1-100, default 20) and offset to page through results.",
    ],
    parameters: Type.Object({
      project: Type.Optional(
        Type.String({
          description:
            "Project key or ID, or all for every joined project. Defaults to project in .backlog/settings.json",
        }),
      ),
      keyword: Type.Optional(
        Type.String({
          description: "Keyword in the summary, description, etc.",
        }),
      ),
      status: Type.Optional(
        Type.Array(Type.String(), {
          description:
            'Status names (OR). ["all"] removes the status filter. Defaults to issue.list.status in .backlog/settings.json',
        }),
      ),
      statusId: Type.Optional(
        Type.Array(Type.Number(), { description: "Status IDs (OR)" }),
      ),
      milestone: Type.Optional(
        Type.Array(Type.String(), { description: "Milestone names (OR)" }),
      ),
      milestoneId: Type.Optional(
        Type.Array(Type.Number(), { description: "Milestone IDs (OR)" }),
      ),
      assignee: Type.Optional(
        Type.Array(Type.String(), {
          description:
            "Assignee names (OR). self means the user of the configured profile's API key",
        }),
      ),
      assigneeId: Type.Optional(
        Type.Array(Type.Number(), { description: "Assignee user IDs (OR)" }),
      ),
      limit: Type.Optional(
        Type.Number({ description: "Number of issues, 1-100 (default 20)" }),
      ),
      offset: Type.Optional(
        Type.Number({ description: "Start position (default 0)" }),
      ),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runBlCli(
        pi,
        {
          command: ["issue", "list"],
          flags: [
            ["project", params.project],
            ["status", params.status],
            ["status-id", params.statusId],
            ["milestone", params.milestone],
            ["milestone-id", params.milestoneId],
            ["assignee", params.assignee],
            ["assignee-id", params.assigneeId],
            ["limit", params.limit],
            ["offset", params.offset],
          ],
          positionals: params.keyword === undefined ? [] : [params.keyword],
        },
        { cwd: ctx.cwd, signal },
      );
    },
  });
}
