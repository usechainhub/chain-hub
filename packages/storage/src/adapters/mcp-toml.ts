import { promises as fs } from "node:fs";
import path from "node:path";

import type { AssetDetail } from "@chain-hub/contracts";

import { parseFrontmatter } from "./frontmatter.js";
import { markerSource } from "./marker.js";
import { pathExists } from "./files.js";
import { buildMcpAssetContent, MCP_MARKER_KEY } from "./mcp-config.js";
import type { DiscoveredCandidate } from "./types.js";

// Codex reads MCP servers from `[mcp_servers.<name>]` tables in ~/.codex/config.toml:
// {command, args, env} for stdio, {url, http_headers, bearer_token_env_var} for
// streamable HTTP. config.toml also carries the user's model/profile settings, so
// we hand-roll a section-level editor that preserves every foreign table and line
// verbatim and only rewrites `mcp_servers` tables marked `_chain_hub_source`.
const MCP_TABLE_PREFIX = "mcp_servers";

interface TomlSection {
  /** Raw text inside the brackets, e.g. `mcp_servers."name"` or `[profiles.x]` for array tables. */
  key: string;
  /** Lines following the header, up to the next header. */
  lines: string[];
  /** The original header line, preserved verbatim. */
  headerLine: string;
}

interface TomlDocument {
  preamble: string[];
  sections: TomlSection[];
}

/** Matches `[table]` and `[[array-of-tables]]` headers; multiline values can't start a line with `[`. */
const TABLE_HEADER_RE = /^\s*\[(\[[^\]]+\]|[^\]]+)\]\s*$/;

function parseTomlSections(text: string): TomlDocument {
  const preamble: string[] = [];
  const sections: TomlSection[] = [];
  let current: TomlSection | null = null;

  for (const line of text.split("\n")) {
    const match = TABLE_HEADER_RE.exec(line);
    if (match) {
      current = { key: match[1], lines: [], headerLine: line };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      preamble.push(line);
    }
  }
  return { preamble, sections };
}

function renderToml(doc: TomlDocument): string {
  const parts: string[] = [...doc.preamble];
  for (const section of doc.sections) {
    parts.push(section.headerLine, ...section.lines);
  }
  return parts.join("\n");
}

/** Splits `a."b.c".d` into `["a", "b.c", "d"]` — dots inside quotes don't split. */
function splitDottedKey(key: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inBasic = false;
  let inLiteral = false;
  for (const ch of key) {
    if (inBasic) {
      current += ch;
      if (ch === '"') inBasic = false;
      continue;
    }
    if (inLiteral) {
      current += ch;
      if (ch === "'") inLiteral = false;
      continue;
    }
    if (ch === '"') inBasic = true;
    else if (ch === "'") inLiteral = true;
    else if (ch === ".") {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  parts.push(current.trim());
  return parts;
}

function unquoteKey(part: string): string {
  if (part.startsWith('"') && part.endsWith('"')) {
    return part.slice(1, -1).replace(/\\(.)/g, "$1");
  }
  if (part.startsWith("'") && part.endsWith("'")) {
    return part.slice(1, -1);
  }
  return part;
}

/** `[mcp_servers.<name>]` / `[mcp_servers.<name>.<sub>]` → `<name>`; anything else → null. */
function mcpServerNameOfSection(section: TomlSection): string | null {
  if (section.key.startsWith("[")) {
    return null;
  }
  const parts = splitDottedKey(section.key);
  if (parts[0] !== MCP_TABLE_PREFIX || parts.length < 2) {
    return null;
  }
  return unquoteKey(parts[1]);
}

function tomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : `"${key.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function tomlBasicString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t")}"`;
}

/** Serializes a scalar/array/inline-table TOML value. */
export function tomlValue(value: unknown): string {
  if (typeof value === "string") {
    return tomlBasicString(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(tomlValue).join(", ")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const pairs = Object.entries(value).map(([key, item]) => `${tomlKey(key)} = ${tomlValue(item)}`);
    return `{ ${pairs.join(", ")} }`;
  }
  return tomlBasicString(String(value));
}

// Fields an mcp asset may carry that map 1:1 onto Codex's [mcp_servers.*] schema;
// `headers` translates to `http_headers` and `type` is dropped (Codex infers the
// transport from command-vs-url). Unknown fields stay out — Codex's schema
// declares deny_unknown_fields.
const CODEX_STDIO_FIELDS = ["command", "args", "env", "env_vars", "cwd"] as const;
const CODEX_HTTP_FIELDS = ["url", "bearer_token_env_var", "http_headers", "env_http_headers", "http_headers_helper"] as const;
const CODEX_SHARED_FIELDS = ["enabled", "enabled_tools", "disabled_tools", "startup_timeout_sec", "tool_timeout_sec"] as const;

function buildCodexMcpServerLines(asset: AssetDetail): string[] {
  const { data } = parseFrontmatter(asset.content);
  const lines = [`${MCP_MARKER_KEY} = ${tomlBasicString(markerSource(asset.kind, asset.name))}`];

  for (const key of [...CODEX_STDIO_FIELDS, ...CODEX_HTTP_FIELDS, ...CODEX_SHARED_FIELDS] as const) {
    if (data[key] !== undefined) {
      lines.push(`${key} = ${tomlValue(data[key])}`);
    }
  }
  if (data.headers !== undefined && data.http_headers === undefined) {
    lines.push(`http_headers = ${tomlValue(data.headers)}`);
  }
  return lines;
}

function mcpServerSection(asset: AssetDetail): TomlSection {
  return {
    key: `${MCP_TABLE_PREFIX}.${tomlKey(asset.name)}`,
    headerLine: `[${MCP_TABLE_PREFIX}.${tomlKey(asset.name)}]`,
    lines: buildCodexMcpServerLines(asset)
  };
}

function sectionIsManaged(section: TomlSection): boolean {
  return section.lines.some((line) => new RegExp(`^\\s*${MCP_MARKER_KEY}\\s*=`).test(line));
}

/** Names whose `[mcp_servers.<name>]` table carries our marker — subtables inherit the parent's ownership. */
function managedServerNames(doc: TomlDocument): Set<string> {
  const names = new Set<string>();
  for (const section of doc.sections) {
    const name = mcpServerNameOfSection(section);
    if (name === null) {
      continue;
    }
    const isTopLevel = splitDottedKey(section.key).length === 2;
    if (isTopLevel && sectionIsManaged(section)) {
      names.add(name);
    }
  }
  return names;
}

async function readToml(filePath: string): Promise<TomlDocument> {
  if (!(await pathExists(filePath))) {
    return { preamble: [], sections: [] };
  }
  return parseTomlSections(await fs.readFile(filePath, "utf8"));
}

async function writeToml(filePath: string, doc: TomlDocument): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  let next = renderToml(doc);
  if (!next.endsWith("\n")) {
    next += "\n";
  }
  const existing = (await pathExists(filePath)) ? await fs.readFile(filePath, "utf8") : "";
  if (next !== existing) {
    await fs.writeFile(filePath, next, "utf8");
  }
}

/** Replaces managed `[mcp_servers.*]` tables with the current asset set; all other config survives verbatim. */
export async function syncCodexMcpServers(filePath: string, assets: AssetDetail[]): Promise<void> {
  const doc = await readToml(filePath);
  const managed = managedServerNames(doc);

  const kept = doc.sections.filter((section) => {
    const name = mcpServerNameOfSection(section);
    return name === null || !managed.has(name);
  });

  doc.sections = [...kept, ...assets.map(mcpServerSection)];
  await writeToml(filePath, doc);
}

/** Upserts one managed `[mcp_servers.<name>]` table — never overwrites a foreign server. */
export async function writeCodexMcpServer(filePath: string, asset: AssetDetail): Promise<void> {
  const doc = await readToml(filePath);
  const managed = managedServerNames(doc);

  const existingIndex = doc.sections.findIndex((section) => {
    const parts = splitDottedKey(section.key);
    return parts[0] === MCP_TABLE_PREFIX && parts.length === 2 && unquoteKey(parts[1]) === asset.name;
  });

  if (existingIndex !== -1 && !managed.has(asset.name)) {
    console.warn(`[chain-hub] skipping ${filePath}: mcp_servers.${asset.name} exists and is not Chain Hub managed`);
    return;
  }

  const kept = doc.sections.filter((section) => mcpServerNameOfSection(section) !== asset.name);
  const insertAt = existingIndex === -1 ? kept.length : Math.min(existingIndex, kept.length);
  kept.splice(insertAt, 0, mcpServerSection(asset));
  doc.sections = kept;

  await writeToml(filePath, doc);
}

/** Removes a managed `[mcp_servers.<name>]` table (+ subtables) — a foreign server under the same name stays. */
export async function removeCodexMcpServer(filePath: string, name: string): Promise<void> {
  const doc = await readToml(filePath);
  if (!managedServerNames(doc).has(name)) {
    return;
  }
  doc.sections = doc.sections.filter((section) => mcpServerNameOfSection(section) !== name);
  await writeToml(filePath, doc);
}

// --- Minimal TOML value parser for discovery (strings, numbers, booleans, arrays, inline tables) ---

function parseTomlValue(text: string): unknown {
  const value = text.trim();
  if (value.startsWith('"')) {
    return value.slice(1, -1).replace(/\\(.)/g, "$1");
  }
  if (value.startsWith("'")) {
    return value.slice(1, -1);
  }
  if (value === "true" || value === "false") {
    return value === "true";
  }
  if (value.startsWith("[")) {
    return splitTomlList(value.slice(1, -1)).map(parseTomlValue);
  }
  if (value.startsWith("{")) {
    const entries: Record<string, unknown> = {};
    for (const pair of splitTomlList(value.slice(1, -1))) {
      const eq = pair.indexOf("=");
      if (eq === -1) {
        continue;
      }
      entries[unquoteKey(pair.slice(0, eq).trim())] = parseTomlValue(pair.slice(eq + 1));
    }
    return entries;
  }
  const num = Number(value);
  return Number.isNaN(num) ? value : num;
}

/** Splits `a, "b,c", {d=1}` on top-level commas only — commas inside strings/tables don't split. */
function splitTomlList(inner: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let inBasic = false;
  let inLiteral = false;
  for (const ch of inner) {
    if (inBasic) {
      current += ch;
      if (ch === '"') inBasic = false;
      continue;
    }
    if (inLiteral) {
      current += ch;
      if (ch === "'") inLiteral = false;
      continue;
    }
    if (ch === '"') inBasic = true;
    else if (ch === "'") inLiteral = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim() !== "") {
    parts.push(current);
  }
  return parts;
}

/** Foreign (unmarked) `[mcp_servers.<name>]` tables — import candidates for the hub. */
export async function discoverCodexMcpServers(filePath: string): Promise<DiscoveredCandidate[]> {
  if (!(await pathExists(filePath))) {
    return [];
  }
  const doc = parseTomlSections(await fs.readFile(filePath, "utf8"));
  const managed = managedServerNames(doc);

  const results: DiscoveredCandidate[] = [];
  for (const section of doc.sections) {
    const parts = splitDottedKey(section.key);
    if (parts[0] !== MCP_TABLE_PREFIX || parts.length !== 2) {
      continue;
    }
    const name = unquoteKey(parts[1]);
    if (managed.has(name)) {
      continue;
    }

    const entry: Record<string, unknown> = {};
    for (const line of section.lines) {
      const match = /^\s*([A-Za-z0-9_-]+|"[^"]*")\s*=\s*(.+?)\s*$/.exec(line);
      if (!match || match[1] === MCP_MARKER_KEY) {
        continue;
      }
      try {
        const key = unquoteKey(match[1]) === "http_headers" ? "headers" : unquoteKey(match[1]);
        entry[key] = parseTomlValue(match[2]);
      } catch {
        // Leave unparseable values out rather than guessing.
      }
    }
    results.push({ kind: "mcp", name, content: buildMcpAssetContent(name, entry, filePath), sourcePath: filePath });
  }
  return results;
}
