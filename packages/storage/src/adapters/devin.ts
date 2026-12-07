import path from "node:path";

import { type AssetDetail, type Integration } from "@chain-hub/contracts";

import { deriveDescription, stringifyFrontmatter } from "./frontmatter.js";
import { buildInvokedSkillContent, USER_TRIGGER } from "./invoke-skill.js";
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

// Devin CLI discovery paths (user-level): notes/docs/editor-adapters-research.md#devin-cli.
// ~/.devin/ is shared with Devin Desktop (rules/workflows); ~/.config/devin/
// (%APPDATA%\devin on Windows) is the CLI's own config root for skills/agents.
// MCP servers merge into the Cortex-managed <devin config>/mcp_config.json — the
// file Cascade's "Open MCP config file" action edits — with `serverUrl` + `url`
// for remote entries (the documented Devin/Windsurf-lineage field pair).
const DEVIN_HOME = ".devin";

/**
 * Devin CLI's config folder: %APPDATA%\devin on Windows, ~/.config/devin on macOS and Linux.
 * Always derived from `homeDir` (never XDG_CONFIG_HOME) so a redirected HOME can't reach the real config.
 */
export function devinConfigDir(homeDir: string, platform: NodeJS.Platform = process.platform): string {
  return platform === "win32"
    ? path.join(homeDir, "AppData", "Roaming", "devin")
    : path.join(homeDir, ".config", "devin");
}

function mcpConfigPath(homeDir: string): string {
  return path.join(devinConfigDir(homeDir), "mcp_config.json");
}

function skillsDir(homeDir: string): string {
  return path.join(devinConfigDir(homeDir), "skills");
}

function agentsDir(homeDir: string): string {
  return path.join(devinConfigDir(homeDir), "agents");
}

function skillPath(homeDir: string, name: string): string {
  return path.join(skillsDir(homeDir), name, "SKILL.md");
}

function sharedPath(homeDir: string, kind: "rules" | "workflows", name: string): string {
  return path.join(homeDir, DEVIN_HOME, kind, `${name}.md`);
}

function buildContent(asset: AssetDetail): string {
  const { data: source, body, description } = deriveDescription(asset.content, asset.name);

  if (asset.kind === "skills" || asset.kind === "agents") {
    return stringifyFrontmatter(projectedFrontmatter(asset, source, { name: true, description }), body);
  }

  // Rules: same frontmatter as .windsurf/rules — always-on by default, a glob rule
  // when the asset declares `globs`.
  const defaults = asset.kind === "rules" ? { trigger: "globs" in source ? "glob" : "always_on" } : {};
  return stringifyFrontmatter(projectedFrontmatter(asset, source, { description, defaults }), body);
}

/**
 * Devin CLI has no prompt or workflow file format — the equivalent of a manually
 * invoked asset is a user-triggered skill (slash command /name). ~/.devin/workflows/
 * still gets a copy for Devin Desktop, which does read it.
 */
const buildInvoked = (asset: AssetDetail) => buildInvokedSkillContent(asset, USER_TRIGGER);
const sharedWorkflow = managedFileHandler((homeDir, name) => sharedPath(homeDir, "workflows", name), buildContent);
const invokedWorkflow = invokedSkillHandler("workflows", skillPath, buildInvoked);

const HANDLERS: KindHandlers = {
  skills: skillHandler(skillPath, buildContent),
  agents: managedFileHandler((homeDir, name) => path.join(agentsDir(homeDir), `${name}.md`), buildContent),
  rules: managedFileHandler((homeDir, name) => sharedPath(homeDir, "rules", name), buildContent),
  workflows: {
    async write(context, asset) {
      await sharedWorkflow.write(context, asset);
      await invokedWorkflow.write(context, asset);
    },
    async remove(homeDir, name) {
      await sharedWorkflow.remove(homeDir, name);
      await invokedWorkflow.remove(homeDir, name);
    }
  },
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
    id: "devin",
    label: "Devin CLI",
    targetPaths: [
      skillsDir(homeDir),
      agentsDir(homeDir),
      path.join(homeDir, DEVIN_HOME, "rules"),
      path.join(homeDir, DEVIN_HOME, "workflows"),
      mcpConfigPath(homeDir)
    ],
    supportedKinds: SUPPORTED_KINDS
  });
}

async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  return [
    ...(await readUnmanagedCandidates(await listSkillCandidates(skillsDir(homeDir)), "skills")),
    ...(await readUnmanagedCandidates(await listFlatCandidates(agentsDir(homeDir), ".md"), "agents")),
    ...(await readUnmanagedCandidates(await listFlatCandidates(path.join(homeDir, DEVIN_HOME, "rules"), ".md"), "rules")),
    ...(await readUnmanagedCandidates(await listFlatCandidates(path.join(homeDir, DEVIN_HOME, "workflows"), ".md"), "workflows")),
    ...(await discoverMcpServers(mcpConfigPath(homeDir)))
  ];
}

export const devinAdapter: EditorAdapter = {
  id: "devin",
  label: "Devin CLI",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: [],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover
};
