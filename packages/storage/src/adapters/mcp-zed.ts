import { promises as fs } from "node:fs";
import path from "node:path";

import type { AssetDetail } from "@chain-hub/contracts";

import { parseFrontmatter } from "./frontmatter.js";
import { markerSource } from "./marker.js";
import { pathExists } from "./files.js";
import { buildMcpAssetContent, MCP_MARKER_KEY } from "./mcp-config.js";
import type { DiscoveredCandidate } from "./types.js";

// Zed keeps MCP servers under `context_servers` in ~/.config/zed/settings.json
// (%APPDATA%\Zed on Windows): {url, headers} for remote HTTP, {command, args, env}
// for stdio. The file is JSONC — comments and trailing commas are legal — so we
// strip them for parsing and preserve Zed's own leading comment block on write.
// Ownership rides inside the entry as `_chain_hub_source`: the untagged
// ContextServerSettings enum ignores unknown fields at parse time (the JSON
// schema may flag the key as unrecognized, which is cosmetic only).
export const ZED_CONTEXT_SERVERS_KEY = "context_servers";

interface ZedSettingsFile {
  context_servers?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

interface ZedSettings {
  /** The leading `//` comment block, kept verbatim on write. */
  header: string;
  data: ZedSettingsFile;
}

/** Removes `//`/`/* *\/` comments and trailing commas without touching string contents. */
export function stripJsonc(source: string): string {
  let out = "";
  let inString = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        out += ch;
      }
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (ch === "\\") {
        if (i + 1 < source.length) {
          out += source[++i];
        }
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLineComment = true;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
      continue;
    }
    out += ch;
  }

  // Second pass: drop trailing commas outside strings.
  let result = "";
  inString = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      result += ch;
      if (ch === "\\") {
        if (i + 1 < out.length) {
          result += out[++i];
        }
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      result += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) {
        j++;
      }
      if (j < out.length && (out[j] === "}" || out[j] === "]")) {
        continue;
      }
    }
    result += ch;
  }
  return result;
}

async function readSettings(filePath: string): Promise<ZedSettings | null> {
  if (!(await pathExists(filePath))) {
    return { header: "", data: {} };
  }

  const raw = await fs.readFile(filePath, "utf8");
  const lines = raw.split("\n");
  let headerEnd = 0;
  while (headerEnd < lines.length && (lines[headerEnd].trim() === "" || lines[headerEnd].trimStart().startsWith("//"))) {
    headerEnd++;
  }
  const header = lines.slice(0, headerEnd).join("\n");
  const rest = lines.slice(headerEnd).join("\n");

  try {
    const parsed = rest.trim() === "" ? {} : (JSON.parse(stripJsonc(rest)) as ZedSettingsFile);
    return {
      header,
      data: typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {}
    };
  } catch {
    // A corrupt editor config must never be clobbered by us — leave it alone.
    console.warn(`[chain-hub] skipping ${filePath}: not valid JSON/JSONC`);
    return null;
  }
}

async function writeSettings(filePath: string, settings: ZedSettings): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const next = `${settings.header === "" ? "" : `${settings.header}\n`}${JSON.stringify(settings.data, null, 2)}\n`;
  const existing = (await pathExists(filePath)) ? await fs.readFile(filePath, "utf8") : "";
  if (next !== existing) {
    await fs.writeFile(filePath, next, "utf8");
  }
}

function isManagedEntry(entry: unknown): boolean {
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof (entry as Record<string, unknown>)[MCP_MARKER_KEY] === "string"
  );
}

/**
 * Builds a Zed `context_servers` entry from an mcp asset. Zed-specific optional
 * fields (`enabled`, `timeout`, `remote`, `oauth`) round-trip so imported Zed
 * entries don't lose behavior; `args` defaults to [] because a stdio entry
 * without it fails Zed's deserialization silently.
 */
export function buildZedContextServerEntry(asset: AssetDetail): Record<string, unknown> {
  const { data } = parseFrontmatter(asset.content);
  const entry: Record<string, unknown> = { [MCP_MARKER_KEY]: markerSource(asset.kind, asset.name) };

  for (const key of ["command", "args", "env", "url", "headers", "enabled", "timeout", "remote", "oauth"] as const) {
    if (data[key] !== undefined) {
      entry[key] = data[key];
    }
  }
  if (entry.command !== undefined && entry.args === undefined) {
    entry.args = [];
  }
  return entry;
}

/** Replaces managed `context_servers` entries with the current asset set; foreign servers survive. */
export async function syncZedContextServers(filePath: string, assets: AssetDetail[]): Promise<void> {
  const settings = await readSettings(filePath);
  if (settings === null) {
    return;
  }

  const servers = { ...(settings.data[ZED_CONTEXT_SERVERS_KEY] ?? {}) };
  for (const name of Object.keys(servers)) {
    if (isManagedEntry(servers[name])) {
      delete servers[name];
    }
  }
  for (const asset of assets) {
    servers[asset.name] = buildZedContextServerEntry(asset);
  }
  settings.data[ZED_CONTEXT_SERVERS_KEY] = servers;

  await writeSettings(filePath, settings);
}

/** Upserts one managed `context_servers` entry — never overwrites a foreign server. */
export async function writeZedContextServer(filePath: string, asset: AssetDetail): Promise<void> {
  const settings = await readSettings(filePath);
  if (settings === null) {
    return;
  }

  const servers = { ...(settings.data[ZED_CONTEXT_SERVERS_KEY] ?? {}) };
  if (servers[asset.name] !== undefined && !isManagedEntry(servers[asset.name])) {
    console.warn(`[chain-hub] skipping ${filePath}: context_servers.${asset.name} exists and is not Chain Hub managed`);
    return;
  }
  servers[asset.name] = buildZedContextServerEntry(asset);
  settings.data[ZED_CONTEXT_SERVERS_KEY] = servers;

  await writeSettings(filePath, settings);
}

/** Removes a managed `context_servers` entry only — foreign servers under the same name stay. */
export async function removeZedContextServer(filePath: string, name: string): Promise<void> {
  const settings = await readSettings(filePath);
  if (settings === null) {
    return;
  }

  const servers = settings.data[ZED_CONTEXT_SERVERS_KEY];
  if (!servers || !isManagedEntry(servers[name])) {
    return;
  }
  const next = { ...servers };
  delete next[name];
  settings.data[ZED_CONTEXT_SERVERS_KEY] = next;

  await writeSettings(filePath, settings);
}

/** True when settings.json already carries at least one of our context server entries. */
export async function hasZedManagedServers(filePath: string): Promise<boolean> {
  const settings = await readSettings(filePath);
  if (settings === null) {
    return false;
  }
  return Object.values(settings.data[ZED_CONTEXT_SERVERS_KEY] ?? {}).some(isManagedEntry);
}

/** Foreign (unmarked) `context_servers` entries — import candidates for the hub. */
export async function discoverZedContextServers(filePath: string): Promise<DiscoveredCandidate[]> {
  const settings = await readSettings(filePath);
  if (settings === null || !settings.data[ZED_CONTEXT_SERVERS_KEY]) {
    return [];
  }

  const results: DiscoveredCandidate[] = [];
  for (const [name, entry] of Object.entries(settings.data[ZED_CONTEXT_SERVERS_KEY])) {
    if (typeof entry !== "object" || entry === null || isManagedEntry(entry)) {
      continue;
    }
    results.push({ kind: "mcp", name, content: buildMcpAssetContent(name, entry, filePath), sourcePath: filePath });
  }
  return results;
}
