import path from "node:path";

import { type AssetDetail, type Integration } from "@chain-hub/contracts";

import { deriveDescription, stringifyFrontmatter } from "./frontmatter.js";
import { buildInvokedSkillContent, DISABLE_MODEL_INVOCATION } from "./invoke-skill.js";
import { projectedFrontmatter } from "./marker.js";
import { discoverMcpServers, syncMcpServers } from "./mcp-config.js";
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

// Windsurf legacy paths — the product rebranded to "Devin Desktop" and Devin-generation
// paths (~/.devin/, ~/.config/devin/) are owned by the devin adapter (see devin.ts).
// These legacy locations are still read by Devin Desktop and imported by Devin CLI
// (read_config_from.windsurf), so old Windsurf installs keep working.
// - Rules/workflows: `~/.windsurf/{rules,workflows}/<name>.md`
// - Skills (global): `~/.codeium/windsurf/skills/<name>/SKILL.md` per Devin Desktop FAQ.
// - MCP: `~/.codeium/windsurf/mcp_config.json` — the legacy discovery file the editor
//   still reads (`chat.mcp.discovery.enabled` "windsurf" source); the Cortex-managed
//   ~/.config/devin/mcp_config.json belongs to the devin adapter.
// Remote entries use `serverUrl` (the documented Windsurf field) plus a `url` mirror.
// Prompts project as invoke-only skills (Windsurf has no native prompt format);
// workflows keep their native ~/.windsurf/workflows/ files.
const LEGACY_ROOT = ".windsurf";

function mcpConfigPath(homeDir: string): string {
  return path.join(homeDir, ".codeium", "windsurf", "mcp_config.json");
}

function globalSkillsDir(homeDir: string): string {
  return path.join(homeDir, ".codeium", "windsurf", "skills");
}

function skillPath(homeDir: string, name: string): string {
  return path.join(globalSkillsDir(homeDir), name, "SKILL.md");
}

function baseDir(homeDir: string, kind: "rules" | "workflows"): string {
  return path.join(homeDir, LEGACY_ROOT, kind);
}

function targetPath(homeDir: string, kind: "rules" | "workflows", name: string): string {
  return path.join(baseDir(homeDir, kind), `${name}.md`);
}

function buildContent(asset: AssetDetail): string {
  const { data: source, body, description } = deriveDescription(asset.content, asset.name);

  if (asset.kind === "skills") {
    return stringifyFrontmatter(projectedFrontmatter(asset, source, { name: true, description }), body);
  }

  // Rules: always-on so a synced rule behaves like a persistent instruction by default;
  // a rule that declares `globs` becomes a glob rule instead.
  const defaults = asset.kind === "rules" ? { trigger: "globs" in source ? "glob" : "always_on" } : {};
  return stringifyFrontmatter(projectedFrontmatter(asset, source, { description, defaults }), body);
}

const buildInvoked = (asset: AssetDetail) => buildInvokedSkillContent(asset, DISABLE_MODEL_INVOCATION);

const HANDLERS: KindHandlers = {
  skills: skillHandler(skillPath, buildContent),
  rules: managedFileHandler((homeDir, name) => targetPath(homeDir, "rules", name), buildContent),
  workflows: managedFileHandler((homeDir, name) => targetPath(homeDir, "workflows", name), buildContent),
  prompts: invokedSkillHandler("prompts", skillPath, buildInvoked),
  mcp: mcpServerHandler(mcpConfigPath, { serverUrlAlias: true })
};
const SUPPORTED_KINDS = supportedKindsOf(HANDLERS);
const { writeAsset, removeAsset } = handlerMethods(HANDLERS);

async function resync(chainHome: string, homeDir: string, assets: AssetDetail[]): Promise<void> {
  await resyncSupportedAssets(SUPPORTED_KINDS, assets, (asset, options) => writeAsset(chainHome, homeDir, asset, options));
  await syncMcpServers(mcpConfigPath(homeDir), assets.filter((asset) => asset.kind === "mcp"), { serverUrlAlias: true });
}

async function status(homeDir: string): Promise<Omit<Integration, "installed">> {
  return buildIntegrationStatus({
    id: "windsurf",
    label: "Windsurf (Devin Desktop)",
    targetPaths: [globalSkillsDir(homeDir), baseDir(homeDir, "rules"), baseDir(homeDir, "workflows"), mcpConfigPath(homeDir)],
    supportedKinds: SUPPORTED_KINDS
  });
}

async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  return [
    ...(await readUnmanagedCandidates(await listSkillCandidates(globalSkillsDir(homeDir)), "skills")),
    ...(await readUnmanagedCandidates(await listFlatCandidates(baseDir(homeDir, "rules"), ".md"), "rules")),
    ...(await readUnmanagedCandidates(await listFlatCandidates(baseDir(homeDir, "workflows"), ".md"), "workflows")),
    ...(await discoverMcpServers(mcpConfigPath(homeDir)))
  ];
}

export const windsurfAdapter: EditorAdapter = {
  id: "windsurf",
  label: "Windsurf (Devin Desktop)",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: [],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover
};
