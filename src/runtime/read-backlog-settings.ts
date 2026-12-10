import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import {
  type BacklogSettings,
  parseBacklogSettings,
} from "../core/backlog-settings";

/** Reads `backlog.*` from Pi's merged settings, throwing on an invalid value. */
export function readBacklogSettings(
  pi: Pick<ExtensionAPI, "getSettings">,
): BacklogSettings {
  const result = parseBacklogSettings(
    pi.getSettings() as Record<string, unknown>,
  );
  if (!result.ok) throw new Error(result.message);
  return result.settings;
}
