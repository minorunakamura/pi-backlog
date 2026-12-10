import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { runBlCli } from "../runtime/run-bl-cli";

const LOOKUP_KINDS = [
  "project",
  "priority",
  "resolution",
  "issue-type",
  "status",
  "user",
  "milestone",
] as const;

export function registerBacklogLookupTool(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
): void {
  pi.registerTool({
    name: "backlog_lookup",
    label: "Backlog Lookup",
    description:
      "List Backlog master data with bl-cli: joined projects, priorities, resolutions, or a project's issue types, statuses, users, or milestones. Returns bl-cli's JSON (output over 50KB or 2000 lines is truncated).",
    promptSnippet:
      "List Backlog projects, priorities, resolutions, and a project's issue types, statuses, users, milestones",
    promptGuidelines: [
      "Use backlog_lookup to find the exact names or IDs of Backlog projects, statuses, issue types, priorities, resolutions, users, or milestones before filtering or changing issues.",
      "backlog_lookup kinds issue-type, status, user, and milestone belong to a project: pass project (key or ID) unless the working directory's .backlog/settings.json sets one. Kinds project, priority, and resolution take no project.",
    ],
    parameters: Type.Object({
      kind: Type.Unsafe<(typeof LOOKUP_KINDS)[number]>({
        type: "string",
        enum: [...LOOKUP_KINDS],
        description: "What to list",
      }),
      project: Type.Optional(
        Type.String({
          description:
            "Project key or ID (issue-type, status, user, milestone). Defaults to project in .backlog/settings.json",
        }),
      ),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      return runBlCli(
        pi,
        {
          command: [params.kind, "list"],
          flags: [["project", params.project]],
        },
        { cwd: ctx.cwd, signal },
      );
    },
  });
}
