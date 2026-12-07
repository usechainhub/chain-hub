import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { zedConfigDir } from "./adapters/zed.js";
import { createAsset, initializeHub } from "./core.js";
import { isEditorInstalled, setupIntegrations, syncAssetToEditors, teardownIntegrations } from "./integrations.js";

// Adapters write under process.env.HOME (see resolveHomeDir); keep every test in a throwaway home.
const originalHome = process.env.HOME;
let tmpHome: string;

beforeEach(async () => {
  tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-integrations-home-"));
  process.env.HOME = tmpHome;
});

afterEach(() => {
  process.env.HOME = originalHome;
});

async function exists(target: string): Promise<boolean> {
  return fs.lstat(target).then(
    () => true,
    () => false
  );
}

describe("isEditorInstalled", () => {
  it("detects Windsurf from any of its config roots", async () => {
    expect(await isEditorInstalled("windsurf", tmpHome)).toBe(false);
    await fs.mkdir(path.join(tmpHome, ".windsurf"), { recursive: true });
    expect(await isEditorInstalled("windsurf", tmpHome)).toBe(true);
  });

  it("detects Devin CLI from ~/.devin or its platform config folder", async () => {
    expect(await isEditorInstalled("devin", tmpHome)).toBe(false);
    await fs.mkdir(path.join(tmpHome, ".devin"), { recursive: true });
    expect(await isEditorInstalled("devin", tmpHome)).toBe(true);
  });

  it("detects Zed from its platform config folder", async () => {
    expect(await isEditorInstalled("zed", tmpHome)).toBe(false);
    await fs.mkdir(zedConfigDir(tmpHome), { recursive: true });
    expect(await isEditorInstalled("zed", tmpHome)).toBe(true);
  });

  it("returns false for an unknown editor id", async () => {
    expect(await isEditorInstalled("unknown-editor", tmpHome)).toBe(false);
  });
});

describe("syncAssetToEditors", () => {
  it("writes to installed editors only and removes the projection when the asset is gone", async () => {
    const hub = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-integrations-hub-"));
    await initializeHub(hub);
    await fs.mkdir(path.join(tmpHome, ".claude"), { recursive: true });
    const asset = await createAsset(hub, { kind: "rules", name: "style", content: "# Style\n\nUse tabs." });

    await syncAssetToEditors(hub, "rules", "style", asset);

    const claudeRule = path.join(tmpHome, ".claude", "rules", "style.md");
    expect(await exists(claudeRule)).toBe(true);
    expect(await exists(path.join(tmpHome, ".cursor"))).toBe(false);

    await syncAssetToEditors(hub, "rules", "style", null);

    expect(await exists(claudeRule)).toBe(false);
  });
});

describe("teardownIntegrations", () => {
  async function makeHub() {
    const hub = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-teardown-hub-"));
    await initializeHub(hub);
    return hub;
  }

  it("removes 1:1 projections, merged entries and hook scripts from installed editors", async () => {
    const hub = await makeHub();
    await fs.mkdir(path.join(tmpHome, ".claude"), { recursive: true });
    await fs.mkdir(path.join(tmpHome, ".cursor"), { recursive: true });
    await createAsset(hub, { kind: "rules", name: "style", content: "# Style\n\nUse tabs." });
    await createAsset(hub, {
      kind: "mcp",
      name: "docs",
      content: "---\nname: docs\ncommand: npx\nargs:\n  - docs-server\n---\n\nMCP entry."
    });
    await createAsset(hub, {
      kind: "hooks",
      name: "fmt",
      content: "---\nevent: PreToolUse\n---\n\necho formatted"
    });
    await setupIntegrations(hub);

    expect(await exists(path.join(tmpHome, ".claude", "rules", "style.md"))).toBe(true);
    expect(await exists(path.join(tmpHome, ".claude", "hooks", "fmt.sh"))).toBe(true);
    const claudeJson = JSON.parse(await fs.readFile(path.join(tmpHome, ".claude.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect(claudeJson.mcpServers.docs).toBeDefined();

    await teardownIntegrations(hub);

    expect(await exists(path.join(tmpHome, ".claude", "rules", "style.md"))).toBe(false);
    expect(await exists(path.join(tmpHome, ".cursor", "rules", "style.mdc"))).toBe(false);
    expect(await exists(path.join(tmpHome, ".claude", "hooks", "fmt.sh"))).toBe(false);

    const claudeJsonAfter = JSON.parse(await fs.readFile(path.join(tmpHome, ".claude.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect(claudeJsonAfter.mcpServers.docs).toBeUndefined();

    const settings = JSON.parse(await fs.readFile(path.join(tmpHome, ".claude", "settings.json"), "utf8")) as {
      hooks?: Record<string, unknown[]>;
    };
    expect(JSON.stringify(settings.hooks ?? {})).not.toContain("fmt.sh");
  });

  it("deletes a fully-generated AGENTS.md and strips the section from a user-owned one", async () => {
    const hub = await makeHub();
    await fs.mkdir(path.join(tmpHome, ".codex"), { recursive: true });
    await fs.mkdir(zedConfigDir(tmpHome), { recursive: true });
    await createAsset(hub, { kind: "rules", name: "style", content: "# Style\n\nUse tabs." });
    await fs.writeFile(
      path.join(zedConfigDir(tmpHome), "AGENTS.md"),
      "# My Zed notes\n\nKeep this.\n",
      "utf8"
    );
    await setupIntegrations(hub);

    await teardownIntegrations(hub);

    expect(await exists(path.join(tmpHome, ".codex", "AGENTS.md"))).toBe(false);
    const zedFile = await fs.readFile(path.join(zedConfigDir(tmpHome), "AGENTS.md"), "utf8");
    expect(zedFile).toContain("My Zed notes");
    expect(zedFile).not.toContain("chain-hub:rules");
  });

  it("removes the Antigravity plugin dir when only the manifest remains", async () => {
    const hub = await makeHub();
    await fs.mkdir(path.join(tmpHome, ".gemini"), { recursive: true });
    await createAsset(hub, { kind: "skills", name: "demo", content: "---\ndescription: demo\n---\n\n# Demo" });
    await setupIntegrations(hub);

    const pluginDir = path.join(tmpHome, ".gemini", "config", "plugins", "chain-hub");
    expect(await exists(path.join(pluginDir, "plugin.json"))).toBe(true);

    await teardownIntegrations(hub);

    expect(await exists(pluginDir)).toBe(false);
  });

  it("keeps foreign editor files and sweeps stale marked projections", async () => {
    const hub = await makeHub();
    const foreignSkill = path.join(tmpHome, ".claude", "skills", "mine", "SKILL.md");
    await fs.mkdir(path.dirname(foreignSkill), { recursive: true });
    await fs.writeFile(foreignSkill, "---\nname: mine\ndescription: hand-written\n---\n\n# Mine\n", "utf8");

    const staleRule = path.join(tmpHome, ".claude", "rules", "stale.md");
    await fs.mkdir(path.dirname(staleRule), { recursive: true });
    await fs.writeFile(
      staleRule,
      "---\nchain_hub_source: rules/stale\n---\n\nLeftover from an old install.\n",
      "utf8"
    );

    const results = await teardownIntegrations(hub);

    expect(await fs.readFile(foreignSkill, "utf8")).toContain("hand-written");
    expect(await exists(staleRule)).toBe(false);
    const claude = results.find((entry) => entry.editorId === "claude-code");
    expect(claude?.swept).toBeGreaterThan(0);
  });

  it("does not create or seed a hub dir that does not exist", async () => {
    const missing = path.join(tmpHome, "no-such-hub");
    await teardownIntegrations(missing);
    expect(await exists(missing)).toBe(false);
  });
});
