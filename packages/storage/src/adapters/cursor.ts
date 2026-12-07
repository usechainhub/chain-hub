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

// Cursor discovery paths (user-level): notes/docs/editor-adapters-research.md#cursor
// Agents have no native target — Custom Modes were removed in Cursor 2.1.0.
// Prompts/workflows project as invoke-only skills: .cursor/skills/<name>/SKILL.md
// + disable-model-invocation, matching how Cursor folds Commands into Skills.
// MCP servers merge into ~/.cursor/mcp.json.

function mcpConfigPath(homeDir: string): string {
  return path.join(homeDir, ".cursor", "mcp.json");
}

function baseDir(homeDir: string, kind: "skills" | "rules"): string {
  return path.join(homeDir, ".cursor", kind);
}

function skillPath(homeDir: string, name: string): string {
  return path.join(baseDir(homeDir, "skills"), name, "SKILL.md");
}

function rulePath(homeDir: string, name: string): string {
  return path.join(baseDir(homeDir, "rules"), `${name}.mdc`);
}

function buildContent(asset: AssetDetail): string {
  const { data: source, body, description } = deriveDescription(asset.content, asset.name);

  if (asset.kind === "skills") {
    return stringifyFrontmatter(projectedFrontmatter(asset, source, { name: true, description }), body);
  }

  // Rules: default to "Always Apply" so a synced Chain Hub rule behaves like a
  // persistent instruction, matching how it behaves in Claude Code/other editors.
  // A rule that scopes itself with `globs` keeps that scope instead.
  const defaults = "globs" in source ? {} : { alwaysApply: true };
  return stringifyFrontmatter(projectedFrontmatter(asset, source, { description, defaults }), body);
}

const buildInvoked = (asset: AssetDetail) => buildInvokedSkillContent(asset, DISABLE_MODEL_INVOCATION);

const HANDLERS: KindHandlers = {
  skills: skillHandler(skillPath, buildContent),
  rules: managedFileHandler(rulePath, buildContent),
  prompts: invokedSkillHandler("prompts", skillPath, buildInvoked),
  workflows: invokedSkillHandler("workflows", skillPath, buildInvoked),
  mcp: mcpServerHandler(mcpConfigPath)
};
const SUPPORTED_KINDS = supportedKindsOf(HANDLERS);
const { writeAsset, removeAsset } = handlerMethods(HANDLERS);

async function resync(chainHome: string, homeDir: string, assets: AssetDetail[]): Promise<void> {
  await resyncSupportedAssets(SUPPORTED_KINDS, assets, (asset, options) => writeAsset(chainHome, homeDir, asset, options));
  await syncMcpServers(mcpConfigPath(homeDir), assets.filter((asset) => asset.kind === "mcp"));
}

async function status(homeDir: string): Promise<Omit<Integration, "installed">> {
  return buildIntegrationStatus({
    id: "cursor",
    label: "Cursor",
    targetPaths: [baseDir(homeDir, "skills"), baseDir(homeDir, "rules"), mcpConfigPath(homeDir)],
    supportedKinds: SUPPORTED_KINDS
  });
}

async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  const results: DiscoveredCandidate[] = [];

  results.push(...(await readUnmanagedCandidates(await listSkillCandidates(baseDir(homeDir, "skills")), "skills")));
  results.push(...(await readUnmanagedCandidates(await listFlatCandidates(baseDir(homeDir, "rules"), ".mdc"), "rules")));
  results.push(...(await discoverMcpServers(mcpConfigPath(homeDir))));

  return results;
}

export const cursorAdapter: EditorAdapter = {
  id: "cursor",
  label: "Cursor",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: [],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover
};
