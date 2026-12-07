import path from "node:path";

import { type AssetDetail, type AssetKind, type Integration } from "@chain-hub/contracts";

import { deriveDescription, stringifyFrontmatter } from "./frontmatter.js";
import { buildInvokedSkillContent, DISABLE_MODEL_INVOCATION } from "./invoke-skill.js";
import { projectedFrontmatter } from "./marker.js";
import { discoverMcpServers, syncMcpServers } from "./mcp-config.js";
import { removeHook, syncHooks, writeHook } from "./hooks-config.js";
import {
  buildIntegrationStatus,
  listFlatCandidates,
  listSkillCandidates,
  readUnmanagedCandidates,
  resyncSupportedAssets
} from "./files.js";
import {
  handlerMethods,
  invokedSkillHandler,
  managedFileHandler,
  mcpServerHandler,
  skillHandler,
  supportedKindsOf,
  type KindHandlers
} from "./kind-handlers.js";
import type { DiscoveredCandidate, EditorAdapter } from "./types.js";

// Claude Code discovery paths (user-level): notes/docs/editor-adapters-research.md#claude-code
// Prompts/workflows project as invoke-only skills (slash commands merged into
// skills upstream): .claude/skills/<name>/SKILL.md + disable-model-invocation.
// MCP servers merge into ~/.claude.json (user-level Claude Code config).
// Hooks merge into ~/.claude/settings.json with scripts under ~/.claude/hooks/.

function mcpConfigPath(homeDir: string): string {
  return path.join(homeDir, ".claude.json");
}

function hooksSettingsPath(homeDir: string): string {
  return path.join(homeDir, ".claude", "settings.json");
}

function hooksDir(homeDir: string): string {
  return path.join(homeDir, ".claude", "hooks");
}

function baseDir(homeDir: string, kind: AssetKind): string {
  return path.join(homeDir, ".claude", kind);
}

function skillPath(homeDir: string, name: string): string {
  return path.join(baseDir(homeDir, "skills"), name, "SKILL.md");
}

function flatPath(kind: "agents" | "rules") {
  return (homeDir: string, name: string) => path.join(baseDir(homeDir, kind), `${name}.md`);
}

function buildContent(asset: AssetDetail): string {
  const { data: source, body, description } = deriveDescription(asset.content, asset.name);

  // Skills/agents use description for routing; rules are plain always-on instructions in Claude Code.
  const routed = asset.kind === "skills" || asset.kind === "agents";
  const data = routed
    ? projectedFrontmatter(asset, source, { name: true, description })
    : projectedFrontmatter(asset, source, {});

  return stringifyFrontmatter(data, body);
}

const buildInvoked = (asset: AssetDetail) => buildInvokedSkillContent(asset, DISABLE_MODEL_INVOCATION);

const HANDLERS: KindHandlers = {
  skills: skillHandler(skillPath, buildContent),
  agents: managedFileHandler(flatPath("agents"), buildContent),
  rules: managedFileHandler(flatPath("rules"), buildContent),
  prompts: invokedSkillHandler("prompts", skillPath, buildInvoked),
  workflows: invokedSkillHandler("workflows", skillPath, buildInvoked),
  mcp: mcpServerHandler(mcpConfigPath),
  hooks: {
    async write({ homeDir }, asset) {
      await writeHook(hooksSettingsPath(homeDir), hooksDir(homeDir), asset);
    },
    async remove(homeDir, name) {
      await removeHook(hooksSettingsPath(homeDir), hooksDir(homeDir), "hooks", name);
    }
  }
};
const SUPPORTED_KINDS = supportedKindsOf(HANDLERS);
const { writeAsset, removeAsset } = handlerMethods(HANDLERS);

async function resync(chainHome: string, homeDir: string, assets: AssetDetail[]): Promise<void> {
  await resyncSupportedAssets(SUPPORTED_KINDS, assets, (asset, options) => writeAsset(chainHome, homeDir, asset, options));
  await syncMcpServers(mcpConfigPath(homeDir), assets.filter((asset) => asset.kind === "mcp"));
  await syncHooks(hooksSettingsPath(homeDir), hooksDir(homeDir), assets.filter((asset) => asset.kind === "hooks"));
}

async function status(homeDir: string): Promise<Omit<Integration, "installed">> {
  return buildIntegrationStatus({
    id: "claude-code",
    label: "Claude Code",
    targetPaths: [baseDir(homeDir, "skills"), baseDir(homeDir, "agents"), baseDir(homeDir, "rules"), mcpConfigPath(homeDir), hooksSettingsPath(homeDir)],
    supportedKinds: SUPPORTED_KINDS
  });
}

async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  const results: DiscoveredCandidate[] = [];

  results.push(...(await readUnmanagedCandidates(await listSkillCandidates(baseDir(homeDir, "skills")), "skills")));
  results.push(...(await readUnmanagedCandidates(await listFlatCandidates(baseDir(homeDir, "agents"), ".md"), "agents")));
  results.push(...(await readUnmanagedCandidates(await listFlatCandidates(baseDir(homeDir, "rules"), ".md"), "rules")));
  results.push(...(await discoverMcpServers(mcpConfigPath(homeDir))));

  return results;
}

export const claudeCodeAdapter: EditorAdapter = {
  id: "claude-code",
  label: "Claude Code",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: [],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover
};
