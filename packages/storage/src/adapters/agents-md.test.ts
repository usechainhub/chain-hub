import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { rebuildAgentsMdFile, removeRulesSection, RULES_SECTION_START } from "./agents-md.js";
import { HEADER_MARKER } from "./marker.js";
import type { AssetDetail } from "@chain-hub/contracts";

async function makeTmpDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-agents-md-"));
}

async function exists(target: string): Promise<boolean> {
  return fs.lstat(target).then(
    () => true,
    () => false
  );
}

function ruleAsset(name: string): AssetDetail {
  return {
    id: `rules:${name}`,
    name,
    kind: "rules",
    relativePath: `rules/${name}.md`,
    updatedAt: new Date().toISOString(),
    content: `# ${name}\n\nBody of ${name}.`
  };
}

describe("removeRulesSection", () => {
  it("deletes a fully-generated AGENTS.md instead of leaving a stub", async () => {
    const dir = await makeTmpDir();
    const filePath = path.join(dir, "AGENTS.md");
    await rebuildAgentsMdFile(filePath, [ruleAsset("style")]);

    await removeRulesSection(filePath);

    expect(await exists(filePath)).toBe(false);
  });

  it("strips only the Chain Hub section and keeps user content", async () => {
    const dir = await makeTmpDir();
    const filePath = path.join(dir, "AGENTS.md");
    await fs.writeFile(filePath, "# My own rules\n\nHand-written text.\n", "utf8");
    await rebuildAgentsMdFile(filePath, [ruleAsset("style")]);

    await removeRulesSection(filePath);

    const content = await fs.readFile(filePath, "utf8");
    expect(content).toContain("My own rules");
    expect(content).toContain("Hand-written text.");
    expect(content).not.toContain(RULES_SECTION_START);
    expect(content).not.toContain("Body of style");
  });

  it("deletes a legacy fully-generated file (header marker, no section)", async () => {
    const dir = await makeTmpDir();
    const filePath = path.join(dir, "AGENTS.md");
    await fs.writeFile(filePath, `${HEADER_MARKER}\n# Chain Hub Rules\n\nOld generated body.\n`, "utf8");

    await removeRulesSection(filePath);

    expect(await exists(filePath)).toBe(false);
  });

  it("leaves a foreign file with no Chain Hub content untouched", async () => {
    const dir = await makeTmpDir();
    const filePath = path.join(dir, "AGENTS.md");
    await fs.writeFile(filePath, "# Only mine\n", "utf8");

    await removeRulesSection(filePath);

    expect(await fs.readFile(filePath, "utf8")).toBe("# Only mine\n");
  });

  it("is a no-op for a missing file", async () => {
    const dir = await makeTmpDir();
    await expect(removeRulesSection(path.join(dir, "AGENTS.md"))).resolves.toBeUndefined();
  });
});
