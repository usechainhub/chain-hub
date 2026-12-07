import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { ConflictError, type EditorSyncRecord } from "@chain-hub/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAsset, deleteAsset, initializeHub, renameAsset } from "./core.js";
import { getHealth } from "./health.js";
import { listHubIssues } from "./hub.js";
import {
  retryEditorSync,
  setupIntegrations,
  syncAssetToEditors,
  withBulkSyncPending,
  withEditorSyncPending
} from "./integrations.js";
import { assertNoDenied } from "./sync-state.js";

const originalHome = process.env.HOME;
let home: string;
let hub: string;

const rulesDir = () => path.join(home, ".claude", "rules");
const storeFile = () => path.join(hub, "system", "editor-sync.json");
const editorIssues = async () => (await listHubIssues(hub)).issues.filter((issue) => issue.kind === "editor-sync");
const rule = (name: string) => createAsset(hub, { kind: "rules", name, content: "# Rule\n\nText." });

async function leaveRecords(...records: Array<Pick<EditorSyncRecord, "kind" | "name">>): Promise<void> {
  const entries = records.map(({ kind, name }) => [
    `pending:${kind}/${name}`,
    { state: "pending", kind, name, at: "2026-01-01T00:00:00.000Z" }
  ]);
  await fs.writeFile(storeFile(), JSON.stringify({ version: 1, records: Object.fromEntries(entries) }));
}

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  home = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-editor-sync-home-"));
  hub = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-editor-sync-hub-"));
  process.env.HOME = home;
  await fs.mkdir(path.join(home, ".claude"), { recursive: true });
  await initializeHub(hub);
});

afterEach(() => {
  process.env.HOME = originalHome;
  vi.restoreAllMocks();
});

describe("failed editor sync", () => {
  it("becomes an error issue, turns the Editors card red, and clears after a retry", async () => {
    await fs.writeFile(rulesDir(), "blocks the directory");
    const asset = await rule("style");
    await syncAssetToEditors(hub, "rules", "style", asset);

    expect(await editorIssues()).toMatchObject([
      { id: "editor-sync:claude-code:rules/style", severity: "error", actions: ["retry-editor-sync", "open-asset"] }
    ]);
    const editors = (await getHealth(hub)).subsystems.find((subsystem) => subsystem.id === "editors");
    expect(editors?.status).toBe("error");
    expect((await retryEditorSync(hub)).remaining).toBe(1);

    await fs.rm(rulesDir());
    expect((await retryEditorSync(hub)).remaining).toBe(0);
    expect(await fs.readdir(rulesDir())).toEqual(["style.md"]);
    expect(await editorIssues()).toEqual([]);
  });

  it("clears by itself when a later sync succeeds", async () => {
    await fs.writeFile(rulesDir(), "blocks the directory");
    const asset = await rule("style");
    await syncAssetToEditors(hub, "rules", "style", asset);
    await fs.rm(rulesDir());
    await syncAssetToEditors(hub, "rules", "style", asset);
    expect(await editorIssues()).toEqual([]);
  });
});

describe("interrupted operations", () => {
  it("removes the stale file and writes the new one after a crash during rename", async () => {
    const asset = await rule("before");
    await syncAssetToEditors(hub, "rules", "before", asset);
    await renameAsset(hub, "rules", "before", "after");
    await leaveRecords({ kind: "rules", name: "before" }, { kind: "rules", name: "after" });

    expect((await editorIssues()).map((issue) => issue.severity)).toEqual(["warning", "warning"]);
    expect((await retryEditorSync(hub)).remaining).toBe(0);
    expect(await fs.readdir(rulesDir())).toEqual(["after.md"]);
  });

  it("does not delete another kind that now owns the same SKILL.md", async () => {
    const skill = await createAsset(hub, { kind: "skills", name: "shared", content: "# Skill\n\nText." });
    await syncAssetToEditors(hub, "skills", "shared", skill);
    await deleteAsset(hub, "skills", "shared");
    const prompt = await createAsset(hub, { kind: "prompts", name: "shared", content: "# Prompt\n\nText." });
    await syncAssetToEditors(hub, "prompts", "shared", prompt);
    await leaveRecords({ kind: "skills", name: "shared" });

    await retryEditorSync(hub);

    const file = path.join(home, ".claude", "skills", "shared", "SKILL.md");
    expect(await fs.readFile(file, "utf8")).toContain("chain_hub_source: prompts/shared");
  });

  it("marks the operation on disk while it runs, including the normalized name", async () => {
    let during = "";
    await withEditorSyncPending(hub, [{ kind: "rules", name: "My Rule" }], async () => {
      during = await fs.readFile(storeFile(), "utf8");
    });
    expect(during).toContain("pending:rules/my-rule");
    expect(JSON.parse(await fs.readFile(storeFile(), "utf8")).records).toEqual({});
  });

  it("hides markers of running operations and clears them when the hub rejects the change", async () => {
    await expect(
      withEditorSyncPending(hub, [{ kind: "rules", name: "style" }], async () => {
        expect(await editorIssues()).toEqual([]);
        throw new ConflictError("rejected");
      })
    ).rejects.toThrow("rejected");
    expect(JSON.parse(await fs.readFile(storeFile(), "utf8")).records).toEqual({});
  });

  it("keeps an older marker when a new operation on the same asset is rejected", async () => {
    await leaveRecords({ kind: "rules", name: "style" });
    await expect(
      withEditorSyncPending(hub, [{ kind: "rules", name: "style" }], async () => {
        throw new ConflictError("rejected");
      })
    ).rejects.toThrow("rejected");
    expect(await editorIssues()).toHaveLength(1);
  });

  it("never records or retries unsafe names", async () => {
    await withEditorSyncPending(hub, [{ kind: "rules", name: "../evil" }], async () => {
      const raw = await fs.readFile(storeFile(), "utf8").catch(() => "");
      expect(raw).not.toContain("..");
    });
  });
});

describe("changes that fail halfway", () => {
  const fail = async (): Promise<never> => {
    throw new Error("disk full");
  };

  it("keep their marker for a retry", async () => {
    await expect(withEditorSyncPending(hub, [{ kind: "rules", name: "style" }], fail)).rejects.toThrow("disk full");
    await expect(withBulkSyncPending(hub, fail)).rejects.toThrow("disk full");
    expect(Object.keys(JSON.parse(await fs.readFile(storeFile(), "utf8")).records)).toEqual([
      "pending:rules/style",
      expect.stringMatching(/^pending:bulk:/)
    ]);
  });
});

describe("failed editor setup", () => {
  it("is reported per editor and cleared by a retry", async () => {
    await rule("style");
    await fs.writeFile(rulesDir(), "blocks the directory");
    await setupIntegrations(hub);
    expect(await editorIssues()).toMatchObject([
      { id: "editor-sync:claude-code:setup", title: "Claude Code setup failed", severity: "error" }
    ]);

    await fs.rm(rulesDir());
    expect((await retryEditorSync(hub)).remaining).toBe(0);
    expect(await fs.readdir(rulesDir())).toEqual(["style.md"]);
  });
});

describe("interrupted bulk changes", () => {
  it("finish with a full resync on retry", async () => {
    await rule("installed");
    await fs.writeFile(
      storeFile(),
      JSON.stringify({
        version: 1,
        records: { "pending:bulk:a": { state: "pending", operationId: "a", at: "2026-01-01T00:00:00.000Z" } }
      })
    );
    expect(await editorIssues()).toMatchObject([{ title: "Editor update interrupted", severity: "warning" }]);
    expect((await retryEditorSync(hub)).remaining).toBe(0);
    expect(await fs.readdir(rulesDir())).toEqual(["installed.md"]);
  });

  it("leave no marker after success or rejection", async () => {
    await withBulkSyncPending(hub, async () => undefined);
    await expect(
      withBulkSyncPending(hub, async () => {
        throw new ConflictError("rejected");
      })
    ).rejects.toThrow("rejected");
    expect(JSON.parse(await fs.readFile(storeFile(), "utf8")).records).toEqual({});
  });
});

it("stays on this machine", () => {
  expect(() => assertNoDenied(["system/editor-sync.json"])).toThrow();
});
