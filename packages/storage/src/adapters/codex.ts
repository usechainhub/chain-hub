import { promises as fs } from "node:fs";
import path from "node:path";

import { assetKinds, type AssetDetail, type Integration } from "@chain-hub/contracts";

import { rebuildAgentsMdFile, removeRulesSection, RULES_SECTION_START } from "./agents-md.js";
import { hasHeaderMarker } from "./marker.js";
import { MCP_MARKER_KEY } from "./mcp-config.js";
import {
  discoverCodexMcpServers,
  removeCodexMcpServer,
  syncCodexMcpServers,
  writeCodexMcpServer
} from "./mcp-toml.js";
import { pathExists } from "./files.js";
import { handlerMethods, supportedKindsOf, type KindHandlers } from "./kind-handlers.js";
import type { DiscoveredCandidate, EditorAdapter } from "./types.js";

// OpenAI Codex reads global rules from ~/.codex/AGENTS.md (the AAIF standard).
// Hub rules merge into one marked section; user content outside it is kept.
// Skills/prompts/workflows reach Codex through the portable ~/.agents/skills
// dir (agent-skills adapter); agents are intentionally skipped.
// MCP servers merge into `[mcp_servers.*]` tables in ~/.codex/config.toml — see mcp-toml.ts.

export function codexDir(homeDir: string): string {
  return path.join(homeDir, ".codex");
}

function rulesFilePath(homeDir: string): string {
  return path.join(codexDir(homeDir), "AGENTS.md");
}

function configPath(homeDir: string): string {
  return path.join(codexDir(homeDir), "config.toml");
}

const HANDLERS: KindHandlers = {
  rules: {
    // Merge kind: syncAssetToEditors routes rules through resync() with the full
    // list. This only exists so a single rules write can't silently drop the file.
    async write({ homeDir }, asset) {
      await rebuildAgentsMdFile(rulesFilePath(homeDir), [asset]);
    },
    // Nothing 1:1 to remove — the next resync rebuilds the file.
    async remove() {}
  },
  mcp: {
    async write({ homeDir }, asset) {
      await writeCodexMcpServer(configPath(homeDir), asset);
    },
    async remove(homeDir, name) {
      await removeCodexMcpServer(configPath(homeDir), name);
    }
  }
};
const SUPPORTED_KINDS = supportedKindsOf(HANDLERS);
const { writeAsset, removeAsset } = handlerMethods(HANDLERS);

async function resync(_chainHome: string, homeDir: string, assets: AssetDetail[]): Promise<void> {
  await rebuildAgentsMdFile(rulesFilePath(homeDir), assets.filter((asset) => asset.kind === "rules"));
  await syncCodexMcpServers(configPath(homeDir), assets.filter((asset) => asset.kind === "mcp"));
}

async function teardown(_chainHome: string, homeDir: string): Promise<void> {
  // resync([]) leaves a "No rules yet." stub in a fully-generated AGENTS.md —
  // uninstall deletes the file entirely when no user content remains.
  await removeRulesSection(rulesFilePath(homeDir));
}

async function status(homeDir: string): Promise<Omit<Integration, "installed">> {
  const rulesFile = rulesFilePath(homeDir);
  const rulesContent = (await pathExists(rulesFile)) ? await fs.readFile(rulesFile, "utf8") : "";
  const configContent = (await pathExists(configPath(homeDir))) ? await fs.readFile(configPath(homeDir), "utf8") : "";
  const connected =
    rulesContent.includes(RULES_SECTION_START) ||
    hasHeaderMarker(rulesContent) ||
    configContent.includes(MCP_MARKER_KEY);

  return {
    id: "codex",
    label: "OpenAI Codex",
    targetPaths: [rulesFile, configPath(homeDir)],
    connected,
    mode: connected ? "managed" : "missing",
    supportedKinds: SUPPORTED_KINDS,
    unsupportedKinds: assetKinds.filter((kind) => !SUPPORTED_KINDS.includes(kind))
  };
}

// Rules are not discoverable — there's no reliable way to split a hand-written
// AGENTS.md back into discrete named rule assets. MCP servers are: each
// `[mcp_servers.*]` table maps 1:1 onto an asset.
async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  return discoverCodexMcpServers(configPath(homeDir));
}

export const codexAdapter: EditorAdapter = {
  id: "codex",
  label: "OpenAI Codex",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: ["rules"],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover,
  teardown
};
