import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { registerTools } from "./tools";

export default function backlogExtension(pi: ExtensionAPI): void {
  registerTools(pi);
}
