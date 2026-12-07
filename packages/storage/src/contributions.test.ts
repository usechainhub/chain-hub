import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { initializeHub } from "./core.js";
import { listContributions, readContribution, writeContributionPrState } from "./contributions.js";

async function makeTmpHub(): Promise<string> {
  const hub = await fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-contributions-"));
  await initializeHub(hub);
  return hub;
}

const DATE = "2026-12-05";
const SKILL = "better-ui";

const DOC = `# Contribution: better-ui

**Repo:** https://github.com/jakubkrehel/skills
**File:** \`skills/better-ui/SKILL.md\`

## What happened

Body text.
`;

async function seed(hub: string, content = DOC): Promise<string> {
  const dir = path.join(hub, "memory", "learnings", "contributions", DATE);
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${SKILL}.md`);
  await fs.writeFile(filePath, content, "utf8");
  return filePath;
}

describe("listContributions", () => {
  it("parses repo, file and state from the field headers", async () => {
    const hub = await makeTmpHub();
    await seed(hub);

    const [item] = await listContributions(hub);

    expect(item).toMatchObject({
      date: DATE,
      skill: SKILL,
      repo: "jakubkrehel/skills",
      file: "skills/better-ui/SKILL.md",
      prUrl: null,
      compareUrl: null,
      state: "prepared",
      fileName: `${SKILL}.md`
    });
  });

  it("parses a recorded Compare url for the prefilled PR form", async () => {
    const hub = await makeTmpHub();
    await seed(hub, `${DOC}\n**Compare:** https://github.com/jakubkrehel/skills/compare/main...martijnbokma:contrib/x?expand=1\n`);

    const [item] = await listContributions(hub);

    expect(item.compareUrl).toBe(
      "https://github.com/jakubkrehel/skills/compare/main...martijnbokma:contrib/x?expand=1"
    );
    expect(item.state).toBe("prepared");
  });

  it("treats a recorded Issue url as awaiting maintainer agreement", async () => {
    const hub = await makeTmpHub();
    await seed(hub, `${DOC}\n**Issue:** https://github.com/GoogleChrome/modern-web-guidance-src/issues/3784\n`);

    const [item] = await listContributions(hub);

    expect(item.issueUrl).toBe(
      "https://github.com/GoogleChrome/modern-web-guidance-src/issues/3784"
    );
    expect(item.state).toBe("awaiting");
  });

  it("treats a recorded PR url as open until a state says otherwise", async () => {
    const hub = await makeTmpHub();
    await seed(hub, `${DOC}\n**PR:** https://github.com/jakubkrehel/skills/pull/7\n`);

    const [item] = await listContributions(hub);

    expect(item.prUrl).toBe("https://github.com/jakubkrehel/skills/pull/7");
    expect(item.state).toBe("open");
  });

  it("returns an empty list when the directory does not exist", async () => {
    const hub = await makeTmpHub();

    expect(await listContributions(hub)).toEqual([]);
  });
});

describe("writeContributionPrState", () => {
  it("inserts PR and state lines after the File header", async () => {
    const hub = await makeTmpHub();
    const filePath = await seed(hub);

    await writeContributionPrState(hub, DATE, SKILL, "https://github.com/jakubkrehel/skills/pull/7", "open");

    const written = await fs.readFile(filePath, "utf8");
    const fileIdx = written.indexOf("**File:**");
    const prIdx = written.indexOf("**PR:** https://github.com/jakubkrehel/skills/pull/7");
    const stateIdx = written.indexOf("**PR-state:** open");
    expect(prIdx).toBeGreaterThan(fileIdx);
    expect(stateIdx).toBeGreaterThan(prIdx);
  });

  it("rewrites the state line in place on refresh", async () => {
    const hub = await makeTmpHub();
    const filePath = await seed(hub);
    await writeContributionPrState(hub, DATE, SKILL, "https://github.com/jakubkrehel/skills/pull/7", "open");

    await writeContributionPrState(hub, DATE, SKILL, "https://github.com/jakubkrehel/skills/pull/7", "merged");

    const written = await fs.readFile(filePath, "utf8");
    expect(written).toContain("**PR-state:** merged");
    expect(written).not.toContain("**PR-state:** open");
    expect(written.match(/\*\*PR:\*\*/g)).toHaveLength(1);
  });
});

describe("readContribution", () => {
  it("returns the parsed fields plus the full content", async () => {
    const hub = await makeTmpHub();
    await seed(hub);

    const item = await readContribution(hub, DATE, SKILL);

    expect(item.skill).toBe(SKILL);
    expect(item.content).toContain("## What happened");
  });
});
