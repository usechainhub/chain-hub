import path from "node:path";
import { promises as fs } from "node:fs";

import { type AssetDetail, type Integration } from "@chain-hub/contracts";

import { deriveDescription, stringifyFrontmatter } from "./frontmatter.js";
import { buildInvokedSkillContent, DISABLE_MODEL_INVOCATION } from "./invoke-skill.js";
import { projectedFrontmatter } from "./marker.js";
import { discoverMcpServers, syncMcpServers } from "./mcp-config.js";
import {
  buildIntegrationStatus,
  listFlatCandidates,
  listSkillCandidates,
  pathExists,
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
  type KindHandler,
  type KindHandlers
} from "./kind-handlers.js";
import type { DiscoveredCandidate, EditorAdapter } from "./types.js";

// Google Antigravity (2.0 app, IDE and `agy` CLI share ~/.gemini/config/):
// notes/docs/antigravity-adapter-research.md
// Assets are projected into a single Chain-Hub-owned plugin instead of the loose
// global folders, so hand-written files stay untouched and `agy plugin disable chain-hub`
// switches everything off at once. Global rules otherwise only live in the single
// ~/.gemini/GEMINI.md (shared with Gemini CLI), which we intentionally never write.
// Workflows are retired by Antigravity on 2026-11-01 — so prompts and workflows
// project as invoke-only skills inside the plugin instead.
// MCP servers merge into the shared global ~/.gemini/config/mcp_config.json (read
// by the 2.0 app, the IDE and the `agy` CLI) with `url` + `serverUrl` for remote
// entries — the plugin's own mcp_config.json would duplicate entries the user
// already keeps in the global file, so managed markers claim the slot there.
const PLUGIN_NAME = "chain-hub";
const RULE_CHAR_LIMIT = 12_000;

const PLUGIN_FOLDERS = ["skills", "agents", "rules"] as const;
type PluginFolder = (typeof PLUGIN_FOLDERS)[number];

function configDir(homeDir: string): string {
  return path.join(homeDir, ".gemini", "config");
}

function mcpConfigPath(homeDir: string): string {
  return path.join(configDir(homeDir), "mcp_config.json");
}

function pluginDir(homeDir: string): string {
  return path.join(configDir(homeDir), "plugins", PLUGIN_NAME);
}

function manifestPath(homeDir: string): string {
  return path.join(pluginDir(homeDir), "plugin.json");
}

function baseDir(homeDir: string, kind: PluginFolder): string {
  return path.join(pluginDir(homeDir), kind);
}

function skillPath(homeDir: string, name: string): string {
  return path.join(baseDir(homeDir, "skills"), name, "SKILL.md");
}

function flatPath(kind: "agents" | "rules") {
  return (homeDir: string, name: string) => path.join(baseDir(homeDir, kind), `${name}.md`);
}

function buildManifest(): string {
  const manifest = {
    $schema: "https://antigravity.google/schemas/v1/plugin.json",
    name: PLUGIN_NAME,
    version: "1.0.0",
    description: "Skills, agents and rules synced from Chain Hub (~/.chain-hub). Edit them in Chain Hub, not here."
  };

  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * plugin.json can't carry the frontmatter ownership marker, so ownership is inferred
 * from `name`: write when missing or when it already names our plugin; leave any
 * other manifest alone. Returns false when the folder belongs to someone else.
 */
async function ensureManifest(homeDir: string): Promise<boolean> {
  const filePath = manifestPath(homeDir);

  if (await pathExists(filePath)) {
    try {
      const existing = JSON.parse(await fs.readFile(filePath, "utf8")) as { name?: unknown };
      if (existing.name !== PLUGIN_NAME) {
        console.warn(`[chain-hub] skipping ${pluginDir(homeDir)}: plugin.json does not belong to Chain Hub`);
        return false;
      }
    } catch {
      console.warn(`[chain-hub] skipping ${pluginDir(homeDir)}: plugin.json is not valid JSON`);
      return false;
    }
  }

  await fs.mkdir(pluginDir(homeDir), { recursive: true });
  await fs.writeFile(filePath, buildManifest(), "utf8");
  return true;
}

/** Claude-specific agent fields: a Claude model id or tool name means nothing to a Gemini subagent. */
const CLAUDE_ONLY_AGENT_FIELDS = ["model", "tools"] as const;

function buildContent(asset: AssetDetail): string {
  const { data: source, body, description } = deriveDescription(asset.content, asset.name);

  if (asset.kind === "skills" || asset.kind === "agents") {
    const omit = asset.kind === "agents" ? CLAUDE_ONLY_AGENT_FIELDS : [];
    return stringifyFrontmatter(projectedFrontmatter(asset, source, { name: true, description, omit }), body);
  }

  if (body.length > RULE_CHAR_LIMIT) {
    console.warn(`[chain-hub] rule ${asset.name} exceeds Antigravity's ${RULE_CHAR_LIMIT}-character limit and may be truncated`);
  }

  // Rules: always-on so a synced rule behaves like a persistent instruction, matching Cursor/Windsurf.
  const defaults = { trigger: "globs" in source ? "glob" : "always_on" };
  return stringifyFrontmatter(projectedFrontmatter(asset, source, { description, defaults }), body);
}

const buildInvoked = (asset: AssetDetail) => buildInvokedSkillContent(asset, DISABLE_MODEL_INVOCATION);

/** Plugin files only load with a plugin.json, so skip the write when it can't be claimed. */
function inPlugin(handler: KindHandler): KindHandler {
  return {
    async write(context, asset) {
      if (await ensureManifest(context.homeDir)) {
        await handler.write(context, asset);
      }
    },
    remove: handler.remove
  };
}

const HANDLERS: KindHandlers = {
  skills: inPlugin(skillHandler(skillPath, buildContent)),
  agents: inPlugin(managedFileHandler(flatPath("agents"), buildContent)),
  rules: inPlugin(managedFileHandler(flatPath("rules"), buildContent)),
  prompts: inPlugin(invokedSkillHandler("prompts", skillPath, buildInvoked)),
  workflows: inPlugin(invokedSkillHandler("workflows", skillPath, buildInvoked)),
  // Global config file, not the plugin — no plugin.json needed for it to load.
  mcp: mcpServerHandler(mcpConfigPath, { serverUrlAlias: true })
};
const SUPPORTED_KINDS = supportedKindsOf(HANDLERS);
const { writeAsset, removeAsset } = handlerMethods(HANDLERS);

async function resync(chainHome: string, homeDir: string, assets: AssetDetail[]): Promise<void> {
  await resyncSupportedAssets(SUPPORTED_KINDS, assets, (asset, options) => writeAsset(chainHome, homeDir, asset, options));
  await syncMcpServers(mcpConfigPath(homeDir), assets.filter((asset) => asset.kind === "mcp"), { serverUrlAlias: true });
}

/** Files left under the plugin dir after managed assets were removed. */
async function listRemainingPluginFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listRemainingPluginFiles(entryPath)));
    } else {
      results.push(entryPath);
    }
  }
  return results;
}

async function teardown(_chainHome: string, homeDir: string): Promise<void> {
  const dir = pluginDir(homeDir);
  const manifest = manifestPath(homeDir);
  if (!(await pathExists(dir)) || !(await pathExists(manifest))) {
    return;
  }

  try {
    const existing = JSON.parse(await fs.readFile(manifest, "utf8")) as { name?: unknown };
    if (existing.name !== PLUGIN_NAME) {
      return;
    }
  } catch {
    return;
  }

  const leftovers = (await listRemainingPluginFiles(dir)).filter((file) => file !== manifest);
  if (leftovers.length > 0) {
    console.warn(`[chain-hub] keeping ${dir}: contains files Chain Hub did not create (${leftovers.join(", ")})`);
    return;
  }

  await fs.rm(dir, { recursive: true, force: true });
}

async function status(homeDir: string): Promise<Omit<Integration, "installed">> {
  return buildIntegrationStatus({
    id: "antigravity",
    label: "Google Antigravity",
    targetPaths: [...PLUGIN_FOLDERS.map((kind) => baseDir(homeDir, kind)), mcpConfigPath(homeDir)],
    supportedKinds: SUPPORTED_KINDS
  });
}

// Import candidates come from the user's own global folders. Other plugins belong to
// their publishers, and ~/.gemini/GEMINI.md can't be split back into named rules.
async function discover(homeDir: string): Promise<DiscoveredCandidate[]> {
  return [
    ...(await readUnmanagedCandidates(await listSkillCandidates(path.join(configDir(homeDir), "skills")), "skills")),
    ...(await readUnmanagedCandidates(await listFlatCandidates(path.join(configDir(homeDir), "agents"), ".md"), "agents")),
    ...(await discoverMcpServers(mcpConfigPath(homeDir)))
  ];
}

export const antigravityAdapter: EditorAdapter = {
  id: "antigravity",
  label: "Google Antigravity",
  supportedKinds: SUPPORTED_KINDS,
  mergeKinds: [],
  status,
  writeAsset,
  removeAsset,
  resync,
  discover,
  teardown
};
