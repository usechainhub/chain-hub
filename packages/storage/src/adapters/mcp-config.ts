import { promises as fs } from "node:fs";
import path from "node:path";

import type { AssetDetail } from "@chain-hub/contracts";

import { parseFrontmatter, stringifyFrontmatter, type FrontmatterData } from "./frontmatter.js";
import { markerSource } from "./marker.js";
import { pathExists } from "./files.js";
import type { DiscoveredCandidate } from "./types.js";

// MCP server entries merge into each editor's single shared config file
// (`{"mcpServers": {"<name>": {...}}}` — Claude Code ~/.claude.json, Cursor
// ~/.cursor/mcp.json). Ownership rides inside the entry as `_chain_hub_source`;
// foreign servers are never touched, and resync removes only our own stale entries.
export const MCP_MARKER_KEY = "_chain_hub_source";

export interface McpEntryOptions {
  /**
   * Mirror `url` into `serverUrl` as well — the remote field Windsurf/Devin/Gemini-family
   * clients document (they accept `url` too, so emitting both keeps old and new builds happy).
   */
  serverUrlAlias?: boolean;
}

interface McpConfigFile {
  mcpServers?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

/** Builds the editor-side MCP server entry from an mcp asset's frontmatter. */
export function buildMcpServerEntry(asset: AssetDetail, options?: McpEntryOptions): Record<string, unknown> {
  const { data } = parseFrontmatter(asset.content);
  const entry: Record<string, unknown> = { [MCP_MARKER_KEY]: markerSource(asset.kind, asset.name) };

  for (const key of ["type", "command", "args", "env", "url", "headers"] as const) {
    if (data[key] !== undefined) {
      entry[key] = data[key];
    }
  }

  if (options?.serverUrlAlias && typeof entry.url === "string" && entry.serverUrl === undefined) {
    entry.serverUrl = entry.url;
  }
  return entry;
}

/**
 * Synthesizes an mcp asset's markdown from a foreign editor entry — the inverse of
 * `buildMcpServerEntry`, used when discovering servers the user configured by hand.
 */
export function buildMcpAssetContent(name: string, entry: Record<string, unknown>, sourcePath: string): string {
  const { [MCP_MARKER_KEY]: _marker, ...fields } = entry;
  const data: FrontmatterData = { name, ...fields };
  return stringifyFrontmatter(data, `Imported from \`${sourcePath}\`.\n\nHub-managed MCP server entry; projects into editor \`mcpServers\` configs.\n`);
}

function isManagedEntry(entry: unknown): boolean {
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof (entry as Record<string, unknown>)[MCP_MARKER_KEY] === "string"
  );
}

async function readConfig(filePath: string): Promise<McpConfigFile> {
  if (!(await pathExists(filePath))) {
    return {};
  }
  try {
    const raw = await fs.readFile(filePath, "utf8");
    // An empty file is a blank config, not corruption — editors create empty mcp_config.json files.
    const parsed = (raw.trim() === "" ? {} : JSON.parse(raw)) as McpConfigFile;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    // A corrupt editor config must never be clobbered by us — leave it alone.
    console.warn(`[chain-hub] skipping ${filePath}: not valid JSON`);
    return { mcpServers: undefined, __corrupt: true };
  }
}

/**
 * Replaces Chain-Hub-managed entries in `mcpServers` with the current asset
 * set, then writes the file back. Foreign keys and foreign servers survive
 * byte-for-byte in the object graph.
 */
export async function syncMcpServers(filePath: string, assets: AssetDetail[], options?: McpEntryOptions): Promise<void> {
  const config = await readConfig(filePath);
  if (config.__corrupt) {
    return;
  }
  delete config.__corrupt;

  const servers = { ...(config.mcpServers ?? {}) };
  for (const name of Object.keys(servers)) {
    if (isManagedEntry(servers[name])) {
      delete servers[name];
    }
  }
  for (const asset of assets) {
    servers[asset.name] = buildMcpServerEntry(asset, options);
  }
  config.mcpServers = servers;

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const next = `${JSON.stringify(config, null, 2)}\n`;
  const existing = (await pathExists(filePath)) ? await fs.readFile(filePath, "utf8") : "";
  if (next !== existing) {
    await fs.writeFile(filePath, next, "utf8");
  }
}

/** Upserts one managed server entry — used for single-asset writes. */
export async function writeMcpServer(filePath: string, asset: AssetDetail, options?: McpEntryOptions): Promise<void> {
  const config = await readConfig(filePath);
  if (config.__corrupt) {
    return;
  }
  delete config.__corrupt;

  const servers = { ...(config.mcpServers ?? {}) };
  // Never overwrite a server the user owns under the same name.
  if (servers[asset.name] !== undefined && !isManagedEntry(servers[asset.name])) {
    console.warn(`[chain-hub] skipping ${filePath}: mcpServers.${asset.name} exists and is not Chain Hub managed`);
    return;
  }
  servers[asset.name] = buildMcpServerEntry(asset, options);
  config.mcpServers = servers;

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

/** Removes a managed server entry only — foreign servers under the same name stay. */
export async function removeMcpServer(filePath: string, name: string): Promise<void> {
  const config = await readConfig(filePath);
  if (config.__corrupt) {
    return;
  }
  delete config.__corrupt;

  const servers = config.mcpServers;
  if (!servers || !isManagedEntry(servers[name])) {
    return;
  }
  const next = { ...servers };
  delete next[name];
  config.mcpServers = next;

  await fs.writeFile(filePath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

/** Foreign (unmarked) server entries in an `mcpServers` config — import candidates for the hub. */
export async function discoverMcpServers(filePath: string): Promise<DiscoveredCandidate[]> {
  const config = await readConfig(filePath);
  if (config.__corrupt || !config.mcpServers) {
    return [];
  }

  const results: DiscoveredCandidate[] = [];
  for (const [name, entry] of Object.entries(config.mcpServers)) {
    if (typeof entry !== "object" || entry === null || isManagedEntry(entry)) {
      continue;
    }
    results.push({ kind: "mcp", name, content: buildMcpAssetContent(name, entry, filePath), sourcePath: filePath });
  }
  return results;
}
