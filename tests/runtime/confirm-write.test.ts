import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { describe, expect, it, vi } from "vitest";

import {
  CANCEL,
  type BacklogWrite,
  SEND,
  SEND_WITHOUT_ASKING_AGAIN,
  WRITE_CANCELLED_MESSAGE,
  WRITE_REFUSED_WITHOUT_UI_MESSAGE,
  createWriteSession,
  runConfirmedBlCliWrite,
} from "../../src/runtime/confirm-write";

function fakePi(settings: Record<string, unknown> = {}) {
  const exec = vi.fn<ExtensionAPI["exec"]>().mockResolvedValue({
    stdout: '{"issueKey":"PROJ-1"}',
    stderr: "",
    code: 0,
    killed: false,
    truncated: false,
  });
  return { exec, getSettings: vi.fn(() => settings) };
}

function fakeCtx(choice: string | undefined, hasUI = true) {
  const select = vi.fn(async (_title: string, _options: string[]) => choice);
  return { cwd: "/w", hasUI, ui: { select } };
}

const write: BacklogWrite = {
  operation: "Update issue",
  target: "PROJ-1",
  request: {
    command: ["issue", "update"],
    flags: [["status", "処理中"]],
    positionals: ["PROJ-1"],
  },
};

describe("runConfirmedBlCliWrite", () => {
  it("sends the write when the user chooses Send", async () => {
    const pi = fakePi();
    const ctx = fakeCtx(SEND);

    const result = await runConfirmedBlCliWrite(
      pi,
      createWriteSession(),
      write,
      ctx,
    );

    expect(ctx.ui.select).toHaveBeenCalledTimes(1);
    expect(pi.exec).toHaveBeenCalledWith(
      "bl-cli",
      ["issue", "update", "--json", "--status=処理中", "--", "PROJ-1"],
      { cwd: "/w", signal: undefined },
    );
    expect(result.content).toEqual([
      { type: "text", text: '{"issueKey":"PROJ-1"}' },
    ]);
  });
});

describe("runConfirmedBlCliWrite when the user cancels", () => {
  it.each([
    ["chooses Cancel", CANCEL],
    ["dismisses the dialog (undefined)", undefined],
  ])(
    "throws without running bl-cli when the user %s",
    async (_label, choice) => {
      const pi = fakePi();
      const ctx = fakeCtx(choice);

      await expect(
        runConfirmedBlCliWrite(pi, createWriteSession(), write, ctx),
      ).rejects.toThrow(WRITE_CANCELLED_MESSAGE);
      expect(pi.exec).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["chooses Cancel", CANCEL],
    ["dismisses the dialog (undefined)", undefined],
  ])(
    "asks again on the next write after the user %s",
    async (_label, choice) => {
      const session = createWriteSession();
      const ctx = fakeCtx(choice);

      await expect(
        runConfirmedBlCliWrite(fakePi(), session, write, ctx),
      ).rejects.toThrow(WRITE_CANCELLED_MESSAGE);
      await expect(
        runConfirmedBlCliWrite(fakePi(), session, write, ctx),
      ).rejects.toThrow(WRITE_CANCELLED_MESSAGE);

      expect(session.skipConfirmation).toBe(false);
      expect(ctx.ui.select).toHaveBeenCalledTimes(2);
    },
  );

  it("says the user cancelled and not to resend by another means", () => {
    expect(WRITE_CANCELLED_MESSAGE).toContain("The user cancelled");
    expect(WRITE_CANCELLED_MESSAGE).toContain("Do not send it again");
    expect(WRITE_CANCELLED_MESSAGE).toContain("bash");
  });
});

describe("runConfirmedBlCliWrite with send without asking again", () => {
  it("sends, then sends later writes in the same session without asking", async () => {
    const pi = fakePi();
    const session = createWriteSession();
    const ctx = fakeCtx(SEND_WITHOUT_ASKING_AGAIN);

    await runConfirmedBlCliWrite(pi, session, write, ctx);
    await runConfirmedBlCliWrite(pi, session, write, ctx);

    expect(ctx.ui.select).toHaveBeenCalledTimes(1);
    expect(pi.exec).toHaveBeenCalledTimes(2);
  });

  it("does not carry over to another session", async () => {
    const pi = fakePi();
    const ctx = fakeCtx(SEND_WITHOUT_ASKING_AGAIN);

    await runConfirmedBlCliWrite(pi, createWriteSession(), write, ctx);
    await runConfirmedBlCliWrite(pi, createWriteSession(), write, ctx);

    expect(ctx.ui.select).toHaveBeenCalledTimes(2);
  });

  it("offers the three choices in order", async () => {
    const ctx = fakeCtx(SEND);

    await runConfirmedBlCliWrite(fakePi(), createWriteSession(), write, ctx);

    expect(ctx.ui.select.mock.calls[0]?.[1]).toEqual([
      "送信する",
      "この session では以後確認せず送信する",
      "中止する",
    ]);
  });
});

describe("runConfirmedBlCliWrite settings and modes", () => {
  it("sends without asking when backlog.confirmWrites is false", async () => {
    const pi = fakePi({ backlog: { confirmWrites: false } });
    const ctx = fakeCtx(undefined, false);

    await runConfirmedBlCliWrite(pi, createWriteSession(), write, ctx);

    expect(ctx.ui.select).not.toHaveBeenCalled();
    expect(pi.exec).toHaveBeenCalledTimes(1);
  });

  it("refuses without running bl-cli when there is no UI and confirmation is on", async () => {
    const pi = fakePi();
    const ctx = fakeCtx(SEND, false);

    await expect(
      runConfirmedBlCliWrite(pi, createWriteSession(), write, ctx),
    ).rejects.toThrow(WRITE_REFUSED_WITHOUT_UI_MESSAGE);
    expect(ctx.ui.select).not.toHaveBeenCalled();
    expect(pi.exec).not.toHaveBeenCalled();
  });

  it("says the write was not sent because it cannot be confirmed, and how to turn confirmation off", () => {
    expect(WRITE_REFUSED_WITHOUT_UI_MESSAGE).toContain("nothing was sent");
    expect(WRITE_REFUSED_WITHOUT_UI_MESSAGE).toContain("backlog.confirmWrites");
    expect(WRITE_REFUSED_WITHOUT_UI_MESSAGE).toContain("bash");
  });

  it("throws the settings error without asking or running bl-cli", async () => {
    const pi = fakePi({ backlog: { confirmWrites: "no" } });
    const ctx = fakeCtx(SEND);

    await expect(
      runConfirmedBlCliWrite(pi, createWriteSession(), write, ctx),
    ).rejects.toThrow("Invalid Pi setting backlog.confirmWrites");
    expect(ctx.ui.select).not.toHaveBeenCalled();
    expect(pi.exec).not.toHaveBeenCalled();
  });
});

describe("runConfirmedBlCliWrite confirmation content", () => {
  function titleFor(
    request: BacklogWrite["request"],
    settings: Record<string, unknown> = {},
  ) {
    const ctx = fakeCtx(CANCEL);
    return runConfirmedBlCliWrite(
      fakePi(settings),
      createWriteSession(),
      { operation: "Update issue", target: "PROJ-1", request },
      ctx,
    ).then(
      () => "",
      () => ctx.ui.select.mock.calls[0]?.[0] ?? "",
    );
  }

  it("shows the operation, the target, and each changed item with its value", async () => {
    const title = await titleFor({
      command: ["issue", "update"],
      flags: [
        ["status", "処理中"],
        ["assignee-id", 7],
        ["milestone", ["v1", "v2"]],
        ["clear", ["due-date"]],
        ["priority", undefined],
      ],
      positionals: ["PROJ-1"],
    });

    expect(title).toBe(
      [
        "Backlog: Update issue PROJ-1",
        "status: 処理中",
        "assignee-id: 7",
        "milestone: v1, v2",
        "clear: due-date",
      ].join("\n"),
    );
  });

  it("shows only the head of a long body", async () => {
    const body = `${"あ".repeat(300)}END`;
    const title = await titleFor({
      command: ["issue", "update"],
      flags: [["body", body]],
      positionals: ["PROJ-1"],
    });

    expect(title).toBe(
      `Backlog: Update issue PROJ-1\nbody: ${"あ".repeat(200)}… (303 characters)`,
    );
  });

  it("shows a short body as is", async () => {
    const title = await titleFor({
      command: ["issue", "update"],
      flags: [["body", "-x\nline 2"]],
      positionals: ["PROJ-1"],
    });

    expect(title).toBe("Backlog: Update issue PROJ-1\nbody: -x\nline 2");
  });

  it("shows backlog.profile when it is set", async () => {
    const title = await titleFor(
      {
        command: ["issue", "update"],
        flags: [["status", "完了"]],
        positionals: ["PROJ-1"],
      },
      { backlog: { profile: "work" } },
    );

    expect(title).toBe(
      "Backlog: Update issue PROJ-1 (profile: work)\nstatus: 完了",
    );
  });
});
