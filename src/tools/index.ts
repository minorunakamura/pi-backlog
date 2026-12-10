import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { registerBacklogCommentListTool } from "./comment-list";
import { registerBacklogIssueListTool } from "./issue-list";
import { registerBacklogIssueViewTool } from "./issue-view";
import { registerBacklogLookupTool } from "./lookup";

export function registerTools(
  pi: Pick<ExtensionAPI, "registerTool" | "exec" | "getSettings">,
): void {
  registerBacklogLookupTool(pi);
  registerBacklogIssueListTool(pi);
  registerBacklogIssueViewTool(pi);
  registerBacklogCommentListTool(pi);
}
