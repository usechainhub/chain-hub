import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { initializeHub } from "./core.js";
import { readHubSettings, updateHubSettings } from "./hub-settings.js";

async function makeTmpDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-settings-"));
}

async function readMetaFile(hub: string): Promise<{ initializedAt: string | null; learningsEnabled?: boolean }> {
  return JSON.parse(await fs.readFile(path.join(hub, "system", "meta.json"), "utf8"));
}

describe("readHubSettings", () => {
  it("treats a never-initialized directory as disabled — the new-hub default", async () => {
    const hub = await makeTmpDir();
    expect((await readHubSettings(hub)).learningsEnabled).toBe(false);
  });

  it("keeps learnings enabled for hubs created before the toggle", async () => {
    const hub = await makeTmpDir();
    // Pre-toggle hubs only persisted initializedAt — no learnings flag.
    await fs.mkdir(path.join(hub, "system"), { recursive: true });
    await fs.writeFile(
      path.join(hub, "system", "meta.json"),
      JSON.stringify({ initializedAt: "2026-01-01T00:00:00.000Z" })
    );

    expect((await readHubSettings(hub)).learningsEnabled).toBe(true);
  });

  it("persists learningsEnabled=false on first init", async () => {
    const hub = await makeTmpDir();
    await initializeHub(hub);

    expect((await readHubSettings(hub)).learningsEnabled).toBe(false);
    expect((await readMetaFile(hub)).learningsEnabled).toBe(false);
  });
});

describe("updateHubSettings", () => {
  it("seeds the agent rule when enabling and keeps it when disabling", async () => {
    const hub = await makeTmpDir();
    const rulePath = path.join(hub, "rules", "chain-hub-learnings.md");

    const enabled = await updateHubSettings(hub, { learningsEnabled: true });
    expect(enabled.learningsEnabled).toBe(true);
    await expect(fs.stat(rulePath)).resolves.toBeTruthy();

    const disabled = await updateHubSettings(hub, { learningsEnabled: false });
    expect(disabled.learningsEnabled).toBe(false);
    await expect(fs.stat(rulePath)).resolves.toBeTruthy();
  });

  it("preserves initializedAt across updates", async () => {
    const hub = await makeTmpDir();
    await initializeHub(hub);
    const before = (await readMetaFile(hub)).initializedAt;

    await updateHubSettings(hub, { learningsEnabled: true });

    expect((await readMetaFile(hub)).initializedAt).toBe(before);
  });
});
