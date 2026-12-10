export interface BacklogSettings {
  /** bl-cli profile name; absent means bl-cli's own default profile. */
  profile?: string;
  /** Whether write tools ask the user before sending (default true). */
  confirmWrites: boolean;
}

export type BacklogSettingsResult =
  | { ok: true; settings: BacklogSettings }
  | { ok: false; message: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Interprets the `backlog` key of Pi's merged settings.
 * Invalid values are errors and never fall back to the default profile or the default confirmWrites.
 */
export function parseBacklogSettings(
  settings: Record<string, unknown>,
): BacklogSettingsResult {
  if (!("backlog" in settings) || settings.backlog === undefined) {
    return { ok: true, settings: { confirmWrites: true } };
  }
  const backlog = settings.backlog;
  if (!isPlainObject(backlog)) {
    return {
      ok: false,
      message:
        'Invalid Pi setting backlog: expected an object such as { "profile": "<name>" }.',
    };
  }
  const profile = backlog.profile;
  if (
    profile !== undefined &&
    (typeof profile !== "string" || profile === "")
  ) {
    return {
      ok: false,
      message:
        "Invalid Pi setting backlog.profile: expected a non-empty string (a bl-cli profile name). Remove it to use bl-cli's default profile.",
    };
  }
  const confirmWrites = backlog.confirmWrites;
  if (confirmWrites !== undefined && typeof confirmWrites !== "boolean") {
    return {
      ok: false,
      message:
        "Invalid Pi setting backlog.confirmWrites: expected true or false. Remove it to confirm every write (the default).",
    };
  }
  return {
    ok: true,
    settings: {
      ...(profile === undefined ? {} : { profile }),
      confirmWrites: confirmWrites ?? true,
    },
  };
}
