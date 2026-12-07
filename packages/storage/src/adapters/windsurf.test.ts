import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { AssetDetail } from "@chain-hub/contracts";

import { parseFrontmatter } from "./frontmatter.js";
import { windsurfAdapter } from "./windsurf.js";

async function makeTmpHome(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-windsurf-test-"));
}

function makeAsset(overrides: Partial<AssetDetail> = {}): AssetDetail {
  return {
    id: "rules:style",
    name: "style",
    kind: "rules",
    relativePath: "rules/style.md",
    updatedAt: new Date().toISOString(),
    content: "# Style\n\nUse tabs.",
    ...overrides
  };
}

describe("windsurfAdapter.writeAsset", () => {
  it("writes a rule to .windsurf/rules with trigger: always_on, leaving .devin to the devin adapter", async () => {
    const homeDir = await makeTmpHome();
    await fs.mkdir(path.join(homeDir, ".devin"));
    await fs.mkdir(path.join(homeDir, ".windsurf"));
    await windsurfAdapter.writeAsset("/chain-home", homeDir, makeAsset());

    const filePath = path.join(homeDir, ".windsurf", "rules", "style.md");
    const { data } = parseFrontmatter(await fs.readFile(filePath, "utf8"));
    expect(data.trigger).toBe("always_on");
    expect(data.description).toBe("Style");
    expect(data.chain_hub_source).toBe("rules/style");

    await expect(fs.access(path.join(homeDir, ".devin", "rules"))).rejects.toThrow();
  });

  it("creates ~/.windsurf when only ~/.codeium/windsurf exists", async () => {
    const homeDir = await makeTmpHome();
    await fs.mkdir(path.join(homeDir, ".codeium", "windsurf"), { recursive: true });

    await windsurfAdapter.writeAsset("/chain-home", homeDir, makeAsset());

    await expect(fs.access(path.join(homeDir, ".windsurf", "rules", "style.md"))).resolves.toBeUndefined();
    await expect(fs.access(path.join(homeDir, ".devin"))).rejects.toThrow();
  });

  it("writes a workflow to .windsurf/workflows without a trigger field", async () => {
    const homeDir = await makeTmpHome();
    const asset = makeAsset({ id: "workflows:deploy", kind: "workflows", name: "deploy", content: "# Deploy\n\n1. Build\n2. Ship" });

    await windsurfAdapter.writeAsset("/chain-home", homeDir, asset);

    const filePath = path.join(homeDir, ".windsurf", "workflows", "deploy.md");
    const { data } = parseFrontmatter(await fs.readFile(filePath, "utf8"));
    expect(data.trigger).toBeUndefined();
    expect(data.description).toBe("Deploy");
  });

  it("writes a skill to ~/.codeium/windsurf/skills with name+description frontmatter", async () => {
    const homeDir = await makeTmpHome();
    const asset = makeAsset({
      id: "skills:demo",
      kind: "skills",
      name: "demo",
      relativePath: "skills/demo/SKILL.md",
      content: "# Demo Skill\n\nDoes a demo thing."
    });

    await windsurfAdapter.writeAsset("/chain-home", homeDir, asset);

    const filePath = path.join(homeDir, ".codeium", "windsurf", "skills", "demo", "SKILL.md");
    const { data } = parseFrontmatter(await fs.readFile(filePath, "utf8"));
    expect(data.name).toBe("demo");
    expect(data.description).toBe("Demo Skill");
    expect(data.chain_hub_source).toBe("skills/demo");
  });

  it("skips agents (no native target)", async () => {
    const homeDir = await makeTmpHome();
    await windsurfAdapter.writeAsset("/chain-home", homeDir, makeAsset({ kind: "agents", name: "reviewer" }));

    await expect(fs.stat(path.join(homeDir, ".windsurf", "agents"))).rejects.toThrow();
    await expect(fs.stat(path.join(homeDir, ".codeium", "windsurf", "agents"))).rejects.toThrow();
  });
});

describe("windsurfAdapter.removeAsset", () => {
  it("removes the managed rule file", async () => {
    const homeDir = await makeTmpHome();
    await windsurfAdapter.writeAsset("/chain-home", homeDir, makeAsset());
    await windsurfAdapter.removeAsset("/chain-home", homeDir, "rules", "style");

    await expect(fs.stat(path.join(homeDir, ".windsurf", "rules", "style.md"))).rejects.toThrow();
  });

  it("removes a managed skill file and its directory", async () => {
    const homeDir = await makeTmpHome();
    const asset = makeAsset({
      id: "skills:demo",
      kind: "skills",
      name: "demo",
      relativePath: "skills/demo/SKILL.md",
      content: "# Demo\n\nBody."
    });
    await windsurfAdapter.writeAsset("/chain-home", homeDir, asset);
    await windsurfAdapter.removeAsset("/chain-home", homeDir, "skills", "demo");

    await expect(fs.stat(path.join(homeDir, ".codeium", "windsurf", "skills", "demo"))).rejects.toThrow();
  });
});

describe("windsurfAdapter.discover", () => {
  it("finds a plain, unmanaged rule under .windsurf/rules", async () => {
    const homeDir = await makeTmpHome();
    const filePath = path.join(homeDir, ".windsurf", "rules", "hand-written.md");
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, "Rule body.", "utf8");

    const discovered = await windsurfAdapter.discover(homeDir);

    expect(discovered).toHaveLength(1);
    expect(discovered[0]).toMatchObject({ kind: "rules", name: "hand-written", content: "Rule body." });
  });

  it("finds an unmanaged skill under ~/.codeium/windsurf/skills", async () => {
    const homeDir = await makeTmpHome();
    const filePath = path.join(homeDir, ".codeium", "windsurf", "skills", "hand-written", "SKILL.md");
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, "---\nname: hand-written\ndescription: Local skill\n---\n\nBody.", "utf8");

    const discovered = await windsurfAdapter.discover(homeDir);

    expect(discovered).toHaveLength(1);
    expect(discovered[0]).toMatchObject({ kind: "skills", name: "hand-written" });
  });

  it("ignores ~/.devin files — those belong to the devin adapter", async () => {
    const homeDir = await makeTmpHome();
    const filePath = path.join(homeDir, ".devin", "workflows", "deploy.md");
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, "Devin version.", "utf8");

    const discovered = await windsurfAdapter.discover(homeDir);

    expect(discovered).toHaveLength(0);
  });

  it("excludes chain-hub-managed rules/workflows", async () => {
    const homeDir = await makeTmpHome();
    await windsurfAdapter.writeAsset("/chain-home", homeDir, makeAsset());

    const discovered = await windsurfAdapter.discover(homeDir);

    expect(discovered).toHaveLength(0);
  });
});

describe("windsurfAdapter.status", () => {
  it("reports skills+rules+workflows as supported, agents as unsupported", async () => {
    const homeDir = await makeTmpHome();
    const result = await windsurfAdapter.status(homeDir);
    expect(result.supportedKinds).toEqual(["skills", "rules", "workflows", "prompts", "mcp"]);
    expect(result.unsupportedKinds).toEqual(["agents", "hooks"]);
    expect(result.label).toBe("Windsurf (Devin Desktop)");
    expect(result.targetPaths).toContain(path.join(homeDir, ".codeium", "windsurf", "skills"));
  });

  it("reports connected when global skills dir has entries", async () => {
    const homeDir = await makeTmpHome();
    const skillFile = path.join(homeDir, ".codeium", "windsurf", "skills", "demo", "SKILL.md");
    await fs.mkdir(path.dirname(skillFile), { recursive: true });
    await fs.writeFile(skillFile, "---\nname: demo\ndescription: Demo\n---\n\nBody.", "utf8");

    const result = await windsurfAdapter.status(homeDir);
    expect(result.connected).toBe(true);
    expect(result.mode).toBe("managed");
  });
});

describe("windsurfAdapter mcp", () => {
  const mcpAsset = (name: string): AssetDetail => makeAsset({
    id: `mcp:${name}`,
    kind: "mcp",
    name,
    relativePath: `mcp/${name}.md`,
    content: `---\nname: ${name}\nurl: "https://${name}.example.com/mcp"\nheaders: { Authorization: "Bearer tok" }\ntype: http\n---\n\nx.`
  });

  it("writes marked entries with serverUrl to ~/.codeium/windsurf/mcp_config.json", async () => {
    const homeDir = await makeTmpHome();
    await windsurfAdapter.writeAsset("/chain-home", homeDir, mcpAsset("demo"));

    const config = JSON.parse(await fs.readFile(path.join(homeDir, ".codeium", "windsurf", "mcp_config.json"), "utf8"));
    expect(config.mcpServers.demo._chain_hub_source).toBe("mcp/demo");
    expect(config.mcpServers.demo.url).toBe("https://demo.example.com/mcp");
    expect(config.mcpServers.demo.serverUrl).toBe("https://demo.example.com/mcp");
  });

  it("resync drops stale managed entries and keeps foreign servers", async () => {
    const homeDir = await makeTmpHome();
    const file = path.join(homeDir, ".codeium", "windsurf", "mcp_config.json");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify({ mcpServers: { mine: { serverUrl: "https://mine.example.com" }, stale: { _chain_hub_source: "mcp/stale" } } }), "utf8");

    await windsurfAdapter.resync("/chain-home", homeDir, [mcpAsset("demo")]);

    const config = JSON.parse(await fs.readFile(file, "utf8"));
    expect(config.mcpServers.mine).toEqual({ serverUrl: "https://mine.example.com" });
    expect(config.mcpServers.stale).toBeUndefined();
    expect(config.mcpServers.demo._chain_hub_source).toBe("mcp/demo");
  });

  it("discovers foreign mcp servers as import candidates", async () => {
    const homeDir = await makeTmpHome();
    const file = path.join(homeDir, ".codeium", "windsurf", "mcp_config.json");
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify({ mcpServers: { foreign: { serverUrl: "https://f.example.com" } } }), "utf8");

    const candidates = await windsurfAdapter.discover(homeDir);
    expect(candidates).toEqual([
      expect.objectContaining({ kind: "mcp", name: "foreign" })
    ]);
  });
});
