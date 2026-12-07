import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { createAsset, getAsset, updateAsset } from "@chain-hub/storage";
import { describe, expect, it } from "vitest";

import { getHubAnalysisReport, saveHubAnalysisReport, updateHubAnalysisItemStatus } from "./analysis.js";

async function makeTmpHub(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "chain-hub-analysis-"));
}

const mismatchEntry = {
  kind: "agents" as const,
  name: "maybe-skill",
  classification: {
    currentKind: "agents" as const,
    recommendedKind: "skills" as const,
    matchesCurrent: false,
    reason: "Reads like a skill"
  },
  classifyError: null,
  audit: {
    summary: "Needs work",
    findings: [{ severity: "high" as const, title: "Vague", detail: "Be concrete" }]
  },
  auditError: null,
  compatIssues: [{ code: "missing_description" as const, severity: "error" as const, message: "Missing description" }]
};

const cleanEntry = {
  kind: "skills" as const,
  name: "fine",
  classification: {
    currentKind: "skills" as const,
    recommendedKind: "skills" as const,
    matchesCurrent: true,
    reason: "OK"
  },
  classifyError: null,
  audit: { summary: "Clean", findings: [] },
  auditError: null,
  compatIssues: []
};

describe("saveHubAnalysisReport", () => {
  it("derives one item per finding type and skips clean assets", async () => {
    const hub = await makeTmpHub();
    await createAsset(hub, { kind: "agents", name: "maybe-skill", content: "---\ndescription: Reviews code\n---\n\n# Hi" });
    await createAsset(hub, { kind: "skills", name: "fine", content: "# Fine\n\nDescribed." });

    const report = await saveHubAnalysisReport(hub, {
      totalAssets: 2,
      entries: [mismatchEntry, cleanEntry]
    });

    expect(report.totalAssets).toBe(2);
    expect(report.items.map((item) => item.type).sort()).toEqual([
      "audit-findings",
      "compat-issue",
      "kind-mismatch"
    ]);
    const compat = report.items.find((item) => item.type === "compat-issue");
    // Already-described content cannot be auto-fixed, so it stays open for review.
    expect(compat?.status).toBe("open");
    expect(compat?.autoApplied).toBeUndefined();
    expect(report.items.every((item) => item.status === "open")).toBe(true);
    expect(report.items.every((item) => item.contentHash.length > 0)).toBe(true);

    const persisted = await getHubAnalysisReport(hub);
    expect(persisted?.items).toHaveLength(3);
  });

  it("hides transient check failures until they fail twice in a row", async () => {
    const hub = await makeTmpHub();
    await createAsset(hub, { kind: "agents", name: "flaky", content: "---\ndescription: Reviews code\n---\n\n# Hi" });
    const failing = { ...cleanEntry, kind: "agents" as const, name: "flaky", classifyError: "Provider timeout", audit: null };

    const first = await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [failing] });
    const item = first.items.find((entry) => entry.type === "check-failed");
    expect(item?.status).toBe("dismissed");
    expect(item?.failureCount).toBe(1);

    const second = await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [failing] });
    const surfaced = second.items.find((entry) => entry.type === "check-failed");
    expect(surfaced?.status).toBe("open");
    expect(surfaced?.failureCount).toBe(2);
  });

  it("auto-applies the compat fix only for editable assets", async () => {
    const hub = await makeTmpHub();
    await createAsset(hub, { kind: "agents", name: "no-desc", content: "---\ndescription: Temp\n---\n\n# Agent without description\n\nBody." });
    // Strip the description directly: createAsset/updateAsset validate it away.
    await fs.writeFile(path.join(hub, "agents", "no-desc.md"), "# Agent without description\n\nBody.");
    const entry = { ...cleanEntry, kind: "agents" as const, name: "no-desc", compatIssues: [{ code: "missing_description" as const, severity: "error" as const, message: "Missing description" }] };

    const report = await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [entry] });
    const item = report.items.find((entry) => entry.type === "compat-issue");
    expect(item?.status).toBe("done");
    expect(item?.autoApplied).toBe(true);

    const asset = await getAsset(hub, "agents", "no-desc");
    expect(asset?.content).toContain("description:");
  });

  it("keeps dismissed items dismissed while content is unchanged, reopens after edits", async () => {
    const hub = await makeTmpHub();
    await createAsset(hub, { kind: "agents", name: "maybe-skill", content: "---\ndescription: Reviews code\n---\n\n# Hi" });
    await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [mismatchEntry] });

    const itemId = "agents/maybe-skill/kind-mismatch";
    await updateHubAnalysisItemStatus(hub, { id: itemId, status: "dismissed" });

    const unchanged = await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [mismatchEntry] });
    expect(unchanged.items.find((item) => item.id === itemId)?.status).toBe("dismissed");

    await updateAsset(hub, "agents", "maybe-skill", "---\ndescription: Reviews code\n---\n\n# Hi\n\nEdited body.");
    const changed = await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [mismatchEntry] });
    expect(changed.items.find((item) => item.id === itemId)?.status).toBe("open");
  });

  it("drops items that no longer appear in the new run", async () => {
    const hub = await makeTmpHub();
    await createAsset(hub, { kind: "agents", name: "maybe-skill", content: "---\ndescription: Reviews code\n---\n\n# Hi" });
    await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [mismatchEntry] });

    const clean = await saveHubAnalysisReport(hub, {
      totalAssets: 1,
      entries: [{ ...mismatchEntry, classification: { ...mismatchEntry.classification, recommendedKind: "agents" as const, matchesCurrent: true }, audit: { summary: "Clean", findings: [] }, compatIssues: [] }]
    });
    expect(clean.items).toHaveLength(0);
  });
});

describe("updateHubAnalysisItemStatus", () => {
  it("sets the status and persists the report", async () => {
    const hub = await makeTmpHub();
    await createAsset(hub, { kind: "agents", name: "maybe-skill", content: "---\ndescription: Reviews code\n---\n\n# Hi" });
    await saveHubAnalysisReport(hub, { totalAssets: 1, entries: [mismatchEntry] });

    const report = await updateHubAnalysisItemStatus(hub, {
      id: "agents/maybe-skill/audit-findings",
      status: "done"
    });
    expect(report.items.find((item) => item.type === "audit-findings")?.status).toBe("done");
  });
});
