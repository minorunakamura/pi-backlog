import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { createWriteSession } from "../runtime/confirm-write";
import { registerBacklogCommentListTool } from "./comment-list";
import { registerBacklogIssueListTool } from "./issue-list";
import { registerBacklogIssueUpdateTool } from "./issue-update";
import { registerBacklogIssueViewTool } from "./issue-view";
import { registerBacklogLookupTool } from "./lookup";

export function registerTools(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
): void {
  registerBacklogLookupTool(pi);
  registerBacklogIssueListTool(pi);
  registerBacklogIssueViewTool(pi);
  registerBacklogCommentListTool(pi);
  // Pi reloads the Extension on new, resume, and fork, so this state lasts for one session only.
  registerBacklogIssueUpdateTool(pi, createWriteSession());
}
