import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { runBlCli } from "../runtime/run-bl-cli";

export function registerBacklogIssueViewTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
): void {
  pi.registerTool({
    name: "backlog_issue_view",
    label: "Backlog Issue View",
    description:
      "Show one Backlog issue (summary, description, status, assignee, dates, etc.) with bl-cli issue view. Returns bl-cli's JSON (output over 50KB or 2000 lines is truncated).",
    promptSnippet: "Show a Backlog issue by its key (e.g. PROJ-123) or ID",
    promptGuidelines: [
      "Use backlog_issue_view when the user refers to a Backlog issue key such as PROJ-123 and wants its contents, status, or a summary.",
      "Use backlog_comment_list together with backlog_issue_view when the discussion or change history of the issue matters.",
    ],
    parameters: Type.Object({
      issue: Type.String({ description: "Issue key (e.g. PROJ-123) or ID" }),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runBlCli(
        pi,
        { command: ["issue", "view"], positionals: [params.issue] },
        { cwd: ctx.cwd, signal },
      );
    },
  });
}
