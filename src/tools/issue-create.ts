import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import {
  runConfirmedBlCliWrite,
  type WriteSession,
} from "../runtime/confirm-write";

export function registerBacklogIssueCreateTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
  session: WriteSession,
): void {
  pi.registerTool({
    name: "backlog_issue_create",
    label: "Backlog Issue Create",
    description:
      "Create a Backlog issue with bl-cli issue create. Without project, bl-cli uses the project in .backlog/settings.json of the working directory. To create a child issue, pass the parent issue key or ID as parent. The user confirms the write before it is sent (unless backlog.confirmWrites is false or they chose not to be asked again in this session). Returns bl-cli's JSON of the created issue.",
    promptSnippet:
      "Create a Backlog issue (title, parent, body, issue type, priority, assignee, dates, milestones) in a project, after the user confirms",
    promptGuidelines: [
      "Use backlog_issue_create to create a new Backlog issue. Pass project explicitly when you know it: in a worktree or subdirectory, .backlog/settings.json of the working directory is not found, so its default project does not apply.",
      "To create a child issue, pass the parent issue key or ID as parent of backlog_issue_create.",
      "If a project, issue type, priority, user, or milestone name for backlog_issue_create is unknown or rejected by bl-cli, list the exact names with backlog_lookup and retry with a listed name.",
      "If backlog_issue_create fails with write unknown or performed, do not repeat the same write; the issue may already exist, so check first with backlog_issue_list.",
      "If the user cancels or Pi refuses a backlog_issue_create in the confirmation, do not send it again by another means such as bash or bl-cli; tell the user and wait for instructions.",
    ],
    executionMode: "sequential",
    parameters: Type.Object({
      project: Type.Optional(
        Type.String({
          description:
            "Project key or ID. Defaults to the project in .backlog/settings.json of the working directory",
        }),
      ),
      title: Type.String({ description: "Summary" }),
      parent: Type.Optional(
        Type.String({ description: "Parent issue key (e.g. PROJ-123) or ID" }),
      ),
      body: Type.Optional(Type.String({ description: "Description" })),
      issueType: Type.Optional(Type.String({ description: "Issue type name" })),
      issueTypeId: Type.Optional(Type.Number({ description: "Issue type ID" })),
      priority: Type.Optional(Type.String({ description: "Priority name" })),
      priorityId: Type.Optional(Type.Number({ description: "Priority ID" })),
      assignee: Type.Optional(
        Type.String({
          description:
            "Assignee name, or self for the user of the configured profile's API key",
        }),
      ),
      assigneeId: Type.Optional(
        Type.Number({ description: "Assignee user ID" }),
      ),
      startDate: Type.Optional(
        Type.String({ description: "Start date (yyyy-MM-dd)" }),
      ),
      dueDate: Type.Optional(
        Type.String({ description: "Due date (yyyy-MM-dd)" }),
      ),
      milestone: Type.Optional(
        Type.Array(Type.String(), { description: "Milestone names" }),
      ),
      milestoneId: Type.Optional(
        Type.Array(Type.Number(), { description: "Milestone IDs" }),
      ),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runConfirmedBlCliWrite(
        pi,
        session,
        {
          operation: "Create issue",
          target:
            params.project ?? "(project from the working directory default)",
          request: {
            command: ["issue", "create"],
            flags: [
              ["project", params.project],
              ["title", params.title],
              ["parent", params.parent],
              ["body", params.body],
              ["issue-type", params.issueType],
              ["issue-type-id", params.issueTypeId],
              ["priority", params.priority],
              ["priority-id", params.priorityId],
              ["assignee", params.assignee],
              ["assignee-id", params.assigneeId],
              ["start-date", params.startDate],
              ["due-date", params.dueDate],
              ["milestone", params.milestone],
              ["milestone-id", params.milestoneId],
            ],
          },
        },
        ctx,
        signal,
      );
    },
  });
}
