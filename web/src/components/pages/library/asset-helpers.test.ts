import { describe, expect, it } from "vitest";

import type { AssetRecord, SkillLockEntry } from "@/types";
import {
  contentForClipboard,
  filterLibraryAssets,
  formatSkillSource,
  formatSkillSourceType,
  groupAssetsByKind,
  parseKindParam,
  parseSelectedAssetParams,
  parseOwnershipParam,
  parseSortParam,
  parseStatusParam,
  parseTimeFilterParam,
  resolveKindMeta,
  stripYamlFrontmatter
} from "./asset-helpers";
import { suggestAssetNameFromText } from "./asset-name";

function lockEntry(
  overrides: Partial<SkillLockEntry> & Pick<SkillLockEntry, "sourceType" | "source">
): SkillLockEntry {
  return {
    subdir: null,
    contentHash: null,
    installedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

const sampleAssets: AssetRecord[] = [
  {
    id: "1",
    name: "review-pr",
    kind: "skills",
    relativePath: "skills/review-pr/SKILL.md",
    updatedAt: "2026-01-01T00:00:00.000Z",
    provenance: null
  },
  {
    id: "2",
    name: "meeting-notes",
    kind: "prompts",
    relativePath: "prompts/meeting-notes.md",
    updatedAt: "2026-01-01T00:00:00.000Z"
  },
  {
    id: "3",
    name: "design",
    kind: "skills",
    relativePath: "skills/design/SKILL.md",
    updatedAt: "2026-01-01T00:00:00.000Z",
    provenance: lockEntry({ sourceType: "git", source: "https://github.com/a/b" }),
    author: "Martijn Bokma"
  },
  {
    id: "4",
    name: "uploaded-skill",
    kind: "skills",
    relativePath: "skills/uploaded-skill/SKILL.md",
    updatedAt: "2026-01-01T00:00:00.000Z",
    provenance: lockEntry({ sourceType: "path", source: "upload://uploaded-skill" })
  }
];

describe("parseKindParam", () => {
  it("returns __all__ for missing or unknown values", () => {
    expect(parseKindParam(null)).toBe("__all__");
    expect(parseKindParam("nope")).toBe("__all__");
  });

  it("accepts known asset kinds", () => {
    expect(parseKindParam("prompts")).toBe("prompts");
    expect(parseKindParam("skills")).toBe("skills");
  });
});

describe("parseOwnershipParam", () => {
  it("returns all for missing or unknown values", () => {
    expect(parseOwnershipParam(null)).toBe("all");
    expect(parseOwnershipParam("mine")).toBe("all");
  });

  it("accepts editable and upstream", () => {
    expect(parseOwnershipParam("editable")).toBe("editable");
    expect(parseOwnershipParam("upstream")).toBe("upstream");
  });
});

describe("parseSortParam", () => {
  it("returns default for missing or unknown values", () => {
    expect(parseSortParam(null)).toBe("default");
    expect(parseSortParam("invalid")).toBe("default");
  });

  it("accepts known sort values", () => {
    expect(parseSortParam("active")).toBe("active");
    expect(parseSortParam("newest")).toBe("newest");
    expect(parseSortParam("name")).toBe("name");
    expect(parseSortParam("name-desc")).toBe("name-desc");
  });
});

describe("parseStatusParam", () => {
  it("returns all for missing or unknown values", () => {
    expect(parseStatusParam(null)).toBe("all");
    expect(parseStatusParam("broken")).toBe("all");
  });

  it("accepts updates and issues", () => {
    expect(parseStatusParam("updates")).toBe("updates");
    expect(parseStatusParam("issues")).toBe("issues");
  });
});

describe("parseTimeFilterParam", () => {
  it("returns all for missing or unknown values", () => {
    expect(parseTimeFilterParam(null)).toBe("all");
    expect(parseTimeFilterParam("1y")).toBe("all");
  });

  it("accepts 7d and 30d", () => {
    expect(parseTimeFilterParam("7d")).toBe("7d");
    expect(parseTimeFilterParam("30d")).toBe("30d");
  });
});

describe("filterLibraryAssets", () => {
  it("filters by kind and search query", () => {
    expect(filterLibraryAssets(sampleAssets, "skills", "").map((asset) => asset.name)).toEqual([
      "review-pr",
      "design",
      "uploaded-skill"
    ]);
    expect(filterLibraryAssets(sampleAssets, "__all__", "meeting").map((asset) => asset.name)).toEqual([
      "meeting-notes"
    ]);
  });

  it("filters by ownership", () => {
    expect(
      filterLibraryAssets(sampleAssets, "__all__", "", "editable").map((asset) => asset.name)
    ).toEqual(["review-pr", "meeting-notes", "uploaded-skill"]);
    expect(
      filterLibraryAssets(sampleAssets, "__all__", "", "upstream").map((asset) => asset.name)
    ).toEqual(["design"]);
    expect(
      filterLibraryAssets(sampleAssets, "skills", "", "editable").map((asset) => asset.name)
    ).toEqual(["review-pr", "uploaded-skill"]);
  });

  it("matches author in search query", () => {
    expect(
      filterLibraryAssets(sampleAssets, "__all__", "Martijn").map((asset) => asset.name)
    ).toEqual(["design"]);
  });

  it("sorts by recently updated", () => {
    const assetsWithDates: AssetRecord[] = [
      { id: "1", name: "old", kind: "skills", relativePath: "skills/old/SKILL.md", updatedAt: "2026-01-01T00:00:00.000Z" },
      { id: "2", name: "newest", kind: "skills", relativePath: "skills/newest/SKILL.md", updatedAt: "2026-06-01T00:00:00.000Z" },
      { id: "3", name: "middle", kind: "skills", relativePath: "skills/middle/SKILL.md", updatedAt: "2026-03-01T00:00:00.000Z" }
    ];
    expect(filterLibraryAssets(assetsWithDates, "skills", "", "all", { sort: "active" }).map((a) => a.name)).toEqual([
      "newest",
      "middle",
      "old"
    ]);
  });

  it("sorts by recently added / installed", () => {
    const assetsWithInstalled: AssetRecord[] = [
      {
        id: "1",
        name: "first-installed",
        kind: "skills",
        relativePath: "skills/first-installed/SKILL.md",
        updatedAt: "2026-05-01T00:00:00.000Z",
        provenance: lockEntry({ sourceType: "git", source: "repo", installedAt: "2026-01-01T00:00:00.000Z" })
      },
      {
        id: "2",
        name: "last-installed",
        kind: "skills",
        relativePath: "skills/last-installed/SKILL.md",
        updatedAt: "2026-02-01T00:00:00.000Z",
        provenance: lockEntry({ sourceType: "git", source: "repo", installedAt: "2026-04-01T00:00:00.000Z" })
      }
    ];
    expect(filterLibraryAssets(assetsWithInstalled, "skills", "", "all", { sort: "newest" }).map((a) => a.name)).toEqual([
      "last-installed",
      "first-installed"
    ]);
  });

  it("sorts alphabetically A-Z and Z-A", () => {
    expect(filterLibraryAssets(sampleAssets, "skills", "", "all", { sort: "name" }).map((a) => a.name)).toEqual([
      "design",
      "review-pr",
      "uploaded-skill"
    ]);
    expect(filterLibraryAssets(sampleAssets, "skills", "", "all", { sort: "name-desc" }).map((a) => a.name)).toEqual([
      "uploaded-skill",
      "review-pr",
      "design"
    ]);
  });

  it("filters by status updates and issues", () => {
    const skillUpdates = new Map<string, boolean>([
      ["design", true],
      ["review-pr", false]
    ]);
    expect(
      filterLibraryAssets(sampleAssets, "skills", "", "all", { status: "updates", skillUpdates }).map((a) => a.name)
    ).toEqual(["design"]);

    const assetsWithIssues: AssetRecord[] = [
      {
        id: "1",
        name: "clean",
        kind: "skills",
        relativePath: "skills/clean/SKILL.md",
        updatedAt: "2026-01-01T00:00:00.000Z"
      },
      {
        id: "2",
        name: "with-compat-error",
        kind: "skills",
        relativePath: "skills/with-compat-error/SKILL.md",
        updatedAt: "2026-01-01T00:00:00.000Z",
        compatIssues: [{ code: "missing_description", severity: "error", message: "Missing description" }]
      }
    ];
    expect(
      filterLibraryAssets(assetsWithIssues, "skills", "", "all", { status: "issues" }).map((a) => a.name)
    ).toEqual(["with-compat-error"]);
  });

  it("filters by time range (e.g. 7d)", () => {
    const refDate = new Date("2026-06-10T00:00:00.000Z");
    const assetsWithDates: AssetRecord[] = [
      { id: "1", name: "recent", kind: "skills", relativePath: "skills/recent/SKILL.md", updatedAt: "2026-06-08T00:00:00.000Z" },
      { id: "2", name: "older", kind: "skills", relativePath: "skills/older/SKILL.md", updatedAt: "2026-05-01T00:00:00.000Z" }
    ];
    expect(
      filterLibraryAssets(assetsWithDates, "skills", "", "all", { timeFilter: "7d", referenceDate: refDate }).map(
        (a) => a.name
      )
    ).toEqual(["recent"]);
  });
});

describe("groupAssetsByKind", () => {
  it("groups records under their kind key", () => {
    const grouped = groupAssetsByKind(sampleAssets);
    expect(Object.keys(grouped).sort()).toEqual(["prompts", "skills"]);
    expect(grouped.skills).toHaveLength(3);
  });
});

describe("suggestAssetNameFromText", () => {
  it("derives a kebab slug from intent text", () => {
    expect(suggestAssetNameFromText("Review pull requests for security")).toContain("review");
  });
});

describe("resolveKindMeta", () => {
  it("returns the matching kind label", () => {
    expect(resolveKindMeta("agents").label).toBe("Agent");
    expect(resolveKindMeta("prompts").label).toBe("Prompt");
  });

  it("falls back to skills for unknown kinds", () => {
    expect(resolveKindMeta("unknown-kind").label).toBe("Skill");
  });
});

describe("formatSkillSource", () => {
  it("labels a missing lock entry as local", () => {
    expect(formatSkillSource(null)).toBe("Local hub (no lock entry)");
  });

  it("labels uploads distinctly from their raw source string", () => {
    expect(formatSkillSource(lockEntry({ sourceType: "path", source: "upload://foo" }))).toBe(
      "Uploaded via dashboard"
    );
  });

  it("includes the subdir for git sources when present", () => {
    expect(
      formatSkillSource(lockEntry({ sourceType: "git", source: "https://github.com/a/b", subdir: "skills/foo" }))
    ).toBe("https://github.com/a/b · skills/foo");
    expect(formatSkillSource(lockEntry({ sourceType: "git", source: "https://github.com/a/b" }))).toBe(
      "https://github.com/a/b"
    );
  });

  it("returns the raw source for non-git, non-upload entries", () => {
    expect(formatSkillSource(lockEntry({ sourceType: "path", source: "/local/path" }))).toBe("/local/path");
  });
});

describe("formatSkillSourceType", () => {
  it("returns local for a missing lock entry", () => {
    expect(formatSkillSourceType(null)).toBe("local");
  });

  it("returns upload for upload:// sources regardless of sourceType", () => {
    expect(formatSkillSourceType(lockEntry({ sourceType: "path", source: "upload://foo" }))).toBe("upload");
  });

  it("otherwise returns the raw sourceType", () => {
    expect(formatSkillSourceType(lockEntry({ sourceType: "git", source: "https://github.com/a/b" }))).toBe("git");
  });
});

describe("stripYamlFrontmatter", () => {
  it("removes a leading YAML frontmatter block", () => {
    expect(stripYamlFrontmatter("---\ntitle: Foo\n---\nBody text")).toBe("Body text");
  });

  it("returns the content unchanged when there is no frontmatter", () => {
    expect(stripYamlFrontmatter("Body text")).toBe("Body text");
  });

  it("returns the content unchanged when the frontmatter fence is unterminated", () => {
    expect(stripYamlFrontmatter("---\ntitle: Foo\nBody text")).toBe("---\ntitle: Foo\nBody text");
  });
});

describe("contentForClipboard", () => {
  it("strips frontmatter for prompts", () => {
    expect(contentForClipboard("---\ntitle: Foo\n---\nBody text", "prompts")).toBe("Body text");
  });

  it("leaves other kinds untouched", () => {
    expect(contentForClipboard("---\ntitle: Foo\n---\nBody text", "skills")).toBe(
      "---\ntitle: Foo\n---\nBody text"
    );
  });
});

describe("parseSelectedAssetParams", () => {
  it("returns the linked asset for a valid kind and name", () => {
    expect(parseSelectedAssetParams("skills", "review-pr")).toEqual({ kind: "skills", name: "review-pr" });
  });

  it("ignores links without a specific kind or name", () => {
    expect(parseSelectedAssetParams(null, "review-pr")).toBeNull();
    expect(parseSelectedAssetParams("unknown", "review-pr")).toBeNull();
    expect(parseSelectedAssetParams("skills", "  ")).toBeNull();
    expect(parseSelectedAssetParams("skills", null)).toBeNull();
  });
});
