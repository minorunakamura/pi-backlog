import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import {
  runConfirmedBlCliWrite,
  type WriteSession,
} from "../runtime/confirm-write";

export function registerBacklogIssueUpdateTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
  session: WriteSession,
): void {
  pi.registerTool({
    name: "backlog_issue_update",
    label: "Backlog Issue Update",
    description:
      "Update a Backlog issue with bl-cli issue update: only the given items are sent. The user confirms the write before it is sent (unless backlog.confirmWrites is false or they chose not to be asked again in this session). Returns bl-cli's JSON of the updated issue.",
    promptSnippet:
      "Update a Backlog issue (status, assignee, title, body, dates, milestones, etc.) by key or ID, after the user confirms",
    promptGuidelines: [
      "Use backlog_issue_update to change a Backlog issue, for example its status, assignee, priority, title, or body. Pass only the items to change.",
      "If a status, issue type, priority, resolution, user, or milestone name for backlog_issue_update is unknown or rejected by bl-cli, list the exact names with backlog_lookup and retry with a listed name.",
      "If backlog_issue_update fails with write unknown or performed, do not repeat the same write; check the issue first with backlog_issue_view.",
      "If the user cancels or Pi refuses a backlog_issue_update in the confirmation, do not send it again by another means such as bash or bl-cli; tell the user and wait for instructions.",
    ],
    executionMode: "sequential",
    parameters: Type.Object({
      issue: Type.String({ description: "Issue key (e.g. PROJ-123) or ID" }),
      title: Type.Optional(Type.String({ description: "Summary" })),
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
        Type.Array(Type.String(), {
          description: "Milestone names; replaces the issue's milestones",
        }),
      ),
      milestoneId: Type.Optional(
        Type.Array(Type.Number(), {
          description: "Milestone IDs; replaces the issue's milestones",
        }),
      ),
      status: Type.Optional(Type.String({ description: "Status name" })),
      statusId: Type.Optional(Type.Number({ description: "Status ID" })),
      resolution: Type.Optional(
        Type.String({ description: "Resolution name" }),
      ),
      resolutionId: Type.Optional(
        Type.Number({ description: "Resolution ID (0 is a valid value)" }),
      ),
      clear: Type.Optional(
        Type.Array(Type.String(), {
          description:
            "Items to clear: assignee, resolution, start-date, due-date, milestones, body",
        }),
      ),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runConfirmedBlCliWrite(
        pi,
        session,
        {
          operation: "Update issue",
          target: params.issue,
          request: {
            command: ["issue", "update"],
            flags: [
              ["title", params.title],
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
              ["status", params.status],
              ["status-id", params.statusId],
              ["resolution", params.resolution],
              ["resolution-id", params.resolutionId],
              ["clear", params.clear],
            ],
            positionals: [params.issue],
          },
        },
        ctx,
        signal,
      );
    },
  });
}
