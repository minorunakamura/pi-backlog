import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import {
  runConfirmedBlCliWrite,
  type WriteSession,
} from "../runtime/confirm-write";

export function registerBacklogCommentAddTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
  session: WriteSession,
): void {
  pi.registerTool({
    name: "backlog_comment_add",
    label: "Backlog Comment Add",
    description:
      "Add a comment to a Backlog issue with bl-cli issue comment add. A status, assignee, or resolution change is sent together with the comment in one issue update. The body is posted exactly as given; other members may be notified and the comment cannot be taken back. The user confirms the write before it is sent (unless backlog.confirmWrites is false or they chose not to be asked again in this session). Returns bl-cli's JSON.",
    promptSnippet:
      "Add a comment to a Backlog issue by key or ID, optionally changing its status, assignee, or resolution, after the user confirms",
    promptGuidelines: [
      "Use backlog_comment_add to comment on a Backlog issue, or to comment and change its status, assignee, or resolution in one step. Pass the comment text in body exactly as the user wants it posted, including leading dashes, line breaks, and indentation.",
      "If a status, resolution, or user name for backlog_comment_add is unknown or rejected by bl-cli, list the exact names with backlog_lookup and retry with a listed name.",
      "If backlog_comment_add fails with write unknown or performed, do not repeat the same write; check the comments first with backlog_comment_list or the issue with backlog_issue_view.",
      "If the user cancels or Pi refuses a backlog_comment_add in the confirmation, do not send it again by another means such as bash or bl-cli; tell the user and wait for instructions.",
    ],
    executionMode: "sequential",
    parameters: Type.Object({
      issue: Type.String({ description: "Issue key (e.g. PROJ-123) or ID" }),
      body: Type.Optional(Type.String({ description: "Comment text" })),
      status: Type.Optional(Type.String({ description: "Status name" })),
      statusId: Type.Optional(Type.Number({ description: "Status ID" })),
      resolution: Type.Optional(
        Type.String({ description: "Resolution name" }),
      ),
      resolutionId: Type.Optional(
        Type.Number({ description: "Resolution ID (0 is a valid value)" }),
      ),
      assignee: Type.Optional(
        Type.String({
          description:
            "Assignee name, or self for the user of the configured profile's API key",
        }),
      ),
      assigneeId: Type.Optional(
        Type.Number({ description: "Assignee user ID" }),
      ),
      clear: Type.Optional(
        Type.Array(Type.String(), {
          description: "Items to clear: assignee, resolution",
        }),
      ),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runConfirmedBlCliWrite(
        pi,
        session,
        {
          operation: "Add comment",
          target: params.issue,
          request: {
            command: ["issue", "comment", "add"],
            flags: [
              ["body", params.body],
              ["status", params.status],
              ["status-id", params.statusId],
              ["resolution", params.resolution],
              ["resolution-id", params.resolutionId],
              ["assignee", params.assignee],
              ["assignee-id", params.assigneeId],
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
