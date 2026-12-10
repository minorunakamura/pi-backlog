import type {
  ExtensionAPI,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";

import type { BacklogSettings } from "../core/backlog-settings";
import type { BlCliFlag } from "../core/bl-cli-args";
import { readBacklogSettings } from "./read-backlog-settings";
import {
  type BlCliRequest,
  type BlCliToolResult,
  runBlCli,
} from "./run-bl-cli";

export const SEND = "送信する";
export const SEND_WITHOUT_ASKING_AGAIN =
  "この session では以後確認せず送信する";
export const CANCEL = "中止する";

export const WRITE_CANCELLED_MESSAGE =
  "The user cancelled this Backlog write in the confirmation, so nothing was sent. Do not send it again by another means such as bash or bl-cli; ask the user what to do instead.";

export const WRITE_REFUSED_WITHOUT_UI_MESSAGE =
  "This Backlog write needs the user's confirmation, but Pi is running without a UI (for example pi -p or --mode json), so nothing was sent. Do not send it again by another means such as bash or bl-cli. To write without confirmation, the user can set backlog.confirmWrites to false in Pi's settings.json.";

/** Session-only state of the write confirmation. Lives in the Extension closure and is never saved. */
export interface WriteSession {
  skipConfirmation: boolean;
}

export function createWriteSession(): WriteSession {
  return { skipConfirmation: false };
}

const BODY_HEAD_LENGTH = 200;

export interface BacklogWrite {
  /** What the write does, e.g. "Update issue". */
  operation: string;
  /** The issue key (or project) the write is sent to. */
  target: string;
  request: BlCliRequest;
}

// Cut at BODY_HEAD_LENGTH UTF-16 units without splitting a surrogate pair.
function bodyHead(body: string): string {
  if (body.length <= BODY_HEAD_LENGTH) return body;
  const last = body.charCodeAt(BODY_HEAD_LENGTH - 1);
  const end =
    last >= 0xd800 && last <= 0xdbff ? BODY_HEAD_LENGTH - 1 : BODY_HEAD_LENGTH;
  return `${body.slice(0, end)}… (${body.length} characters)`;
}

function changeLine([name, value]: BlCliFlag): string[] {
  if (value === undefined) return [];
  if (name === "body") return [`body: ${bodyHead(String(value))}`];
  const text = Array.isArray(value) ? value.join(", ") : String(value);
  return [`${name}: ${text}`];
}

function confirmationTitle(
  write: BacklogWrite,
  settings: BacklogSettings,
): string {
  const profile =
    settings.profile === undefined ? "" : ` (profile: ${settings.profile})`;
  return [
    `Backlog: ${write.operation} ${write.target}${profile}`,
    ...(write.request.flags ?? []).flatMap(changeLine),
  ].join("\n");
}

/**
 * Asks the user before sending a Backlog write, then runs bl-cli.
 * Order: read settings (invalid → error) → send when confirmWrites is false or the session
 * skips confirmation → refuse without a UI → ask. Nothing is sent on cancel, refusal, or invalid settings.
 */
export async function runConfirmedBlCliWrite(
  pi: Pick<ExtensionAPI, "exec" | "getSettings">,
  session: WriteSession,
  write: BacklogWrite,
  ctx: Pick<ExtensionContext, "cwd" | "hasUI"> & {
    ui: Pick<ExtensionContext["ui"], "select">;
  },
  signal?: AbortSignal,
): Promise<BlCliToolResult> {
  const settings = readBacklogSettings(pi);
  if (settings.confirmWrites && !session.skipConfirmation) {
    if (!ctx.hasUI) throw new Error(WRITE_REFUSED_WITHOUT_UI_MESSAGE);
    const choice = await ctx.ui.select(confirmationTitle(write, settings), [
      SEND,
      SEND_WITHOUT_ASKING_AGAIN,
      CANCEL,
    ]);
    if (choice === SEND_WITHOUT_ASKING_AGAIN) {
      session.skipConfirmation = true;
    } else if (choice !== SEND) {
      throw new Error(WRITE_CANCELLED_MESSAGE);
    }
  }
  return runBlCli(pi, write.request, { cwd: ctx.cwd, signal, settings });
}
