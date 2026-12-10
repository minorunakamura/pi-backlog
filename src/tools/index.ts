import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { createWriteSession } from "../runtime/confirm-write";
import { registerBacklogCommentAddTool } from "./comment-add";
import { registerBacklogCommentListTool } from "./comment-list";
import { registerBacklogIssueCreateTool } from "./issue-create";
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
  // One session for all write tools, so "send without asking again" covers every write.
  // Pi reloads the Extension on new, resume, and fork, so this state lasts for one session only.
  const writeSession = createWriteSession();
  registerBacklogIssueCreateTool(pi, writeSession);
  registerBacklogIssueUpdateTool(pi, writeSession);
  registerBacklogCommentAddTool(pi, writeSession);
}
