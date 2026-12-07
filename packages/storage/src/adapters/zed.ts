import { promises as fs } from "node:fs";
import path from "node:path";

import { assetKinds, type AssetDetail, type Integration } from "@chain-hub/contracts";

import { rebuildAgentsMdFile, removeRulesSection, RULES_SECTION_START } from "./agents-md.js";
import { hasHeaderMarker } from "./marker.js";
import {
  discoverZedContextServers,
  hasZedManagedServers,
  removeZedContextServer,
  syncZedContextServers,
  writeZedContextServer
} from "./mcp-zed.js";
import { pathExists } from "./files.js";
import { handlerMethods, supportedKindsOf, type KindHandlers } from "./kind-handlers.js";
import type { DiscoveredCandidate, EditorAdapter } from "./types.js";

// Zed discovery paths (user-level): notes/docs/editor-adapters-research.md#zed
// Zed reads skills from the shared ~/.agents/skills directory — the
// agent-skills adapter owns that target, so this adapter only handles rules.
// Agents/workflows have no native concept in Zed — intentionally skipped.
// Rules are a MERGE kind: Zed reads exactly one instruction file per scope
// (first match of .rules/AGENTS.md/etc.), so all Chain Hub rule assets get
// concatenated into one marked section of <Zed config>/AGENTS.md (see zedConfigDir). Anything the
// user wrote outside that section is left alone.
// MCP servers merge into `context_servers` in <Zed config>/settings.json — see mcp-zed.ts.

/**
 * Zed's config folder: %APPDATA%\Zed on Windows, ~/.config/zed on macOS and Linux.
 * Always derived from `homeDir` (never XDG_CONFIG_HOME) so a redirected HOME can't reach the real config.
 */
export function zedConfigDir(homeDir: string, platform: NodeJS.Platform = process.platform): string {
  return platform === "win32"
    ? path.join(homeDir, "AppData", "Roaming", "Zed")
    : path.join(homeDir, ".config", "zed");
}

function rulesFilePath(homeDir: string): string {
  return path.join(zedConfigDir(homeDir), "AGENTS.md");
}

function settingsPath(homeDir: string): string {
  return path.join(zedConfigDir(homeDir), "settings.json");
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
      await writeZedContextServer(settingsPath(homeDir), asset);
    },
    async remove(homeDir, name) {
      await removeZedContextServer(settingsPath(homeDir), name);
    }
  }
};
const SUPPORTED_KINDS = supportedKindsOf(HANDLERS);
const { writeAsset, removeAsset } = handlerMethods(HANDLERS);

async function resync(_chainHome: string, homeDir: string, assets: AssetDetail[]): Promise<void> {
  await rebuildAgentsMdFile(rulesFilePath(homeDir), assets.filter((asset) => asset.kind === "rules"));
  await syncZedContextServers(settingsPath(homeDir), assets.filter((asset) => asset.kind === "mcp"));
}

async function teardown(_chainHome: string, homeDir: string): Promise<void> {
  // resync([]) leaves a "No rules yet." stub in a fully-generated AGENTS.md —
  // uninstall deletes the file entirely when no user content remains.
  await removeRulesSection(rulesFilePath(homeDir));
}

async function status(homeDir: string): Promise<Omit<Integration, "installed">> {
  const rulesFile = rulesFilePath(homeDir);
  const rulesContent = (await pathExists(rulesFile)) ? await fs.readFile(rulesFile, "utf8") : "";
  const connected =
    rulesContent.includes(RULES_SECTION_START) ||
    hasHeaderMarker(rulesContent) ||
    (await hasZedManagedServers(settingsPath(homeDir)));

  return {
    id: "zed",
    label: "Zed",
    targetPaths: [rulesFile, settingsPath(homeDir)],
    connected,
    mode: connected ? "managed" : "missing",
    supportedKinds: SUPPORTED_KINDS,
    unsupportedKinds: assetKinds.filter((kind) => !SUPPORTED_KINDS.includes(kind))
  };
}

// Skills under ~/.agents/skills belong to the agent-skills adapter, and there's
// no reliable way to split a foreign, hand-written AGENTS.md back into discrete
// named rule assets. MCP servers are discoverable: they map 1:1 onto assets.
async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  return discoverZedContextServers(settingsPath(homeDir));
}

export const zedAdapter: EditorAdapter = {
  id: "zed",
  label: "Zed",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: ["rules"],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover,
  teardown
};
