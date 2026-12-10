import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { runBlCli } from "../runtime/run-bl-cli";

export function registerBacklogCommentListTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
): void {
  pi.registerTool({
    name: "backlog_comment_list",
    label: "Backlog Comment List",
    description:
      "List comments of a Backlog issue, including change history, with bl-cli issue comment list. Returns bl-cli's JSON (output over 50KB or 2000 lines is truncated).",
    promptSnippet:
      "List comments and change history of a Backlog issue by key or ID",
    promptGuidelines: [
      "Use backlog_comment_list to read the comments and change history of a Backlog issue; page with limit (1-100, default 20) and minId or maxId.",
    ],
    parameters: Type.Object({
      issue: Type.String({ description: "Issue key (e.g. PROJ-123) or ID" }),
      limit: Type.Optional(
        Type.Number({ description: "Number of comments, 1-100 (default 20)" }),
      ),
      minId: Type.Optional(
        Type.Number({
          description: "Only comments with an ID greater than this (exclusive)",
        }),
      ),
      maxId: Type.Optional(
        Type.Number({
          description: "Only comments with an ID less than this (exclusive)",
        }),
      ),
      order: Type.Optional(
        Type.String({ description: "asc or desc (default desc)" }),
      ),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runBlCli(
        pi,
        {
          command: ["issue", "comment", "list"],
          flags: [
            ["limit", params.limit],
            ["min-id", params.minId],
            ["max-id", params.maxId],
            ["order", params.order],
          ],
          positionals: [params.issue],
        },
        { cwd: ctx.cwd, signal },
      );
    },
  });
}
