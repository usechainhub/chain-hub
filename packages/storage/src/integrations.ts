import path from "node:path";
import { promises as fs } from "node:fs";

import {
  type AssetDetail,
  type AssetKind,
  assetKinds,
  type DiscoveredAsset,
  HubError,
  type ImportAssetInput,
  type Integration,
  InvalidInputError,
  NotFoundError,
  type RetryEditorSyncResult
} from "@chain-hub/contracts";

import { assertSafeAssetName, createAsset, getAsset, initializeHub, listAssets, loadAllAssetDetails, resolveChainHome } from "./core.js";
import { normalizeAssetName } from "./asset-paths.js";
import type { SkillInstallSecurity } from "./security-gate.js";
import { EDITOR_ADAPTERS } from "./adapters/index.js";
import { devinConfigDir } from "./adapters/devin.js";
import { zedConfigDir } from "./adapters/zed.js";
import { parseFrontmatter } from "./adapters/frontmatter.js";
import {
  clearBulkSyncPending,
  clearEditorSyncPending,
  type EditorSyncFailure,
  listEditorSyncRecords,
  markBulkSyncPending,
  markEditorSyncPending,
  recordEditorSetupOutcome,
  recordEditorSyncOutcome
} from "./editor-sync-store.js";
import { sweepManagedFiles } from "./adapters/files.js";
import { copySkillSidecars } from "./skill-copy.js";
import { ensureDir, looksLikeHubDir, makeExcerpt, pathExists, resolveHomeDir } from "./shared.js";

/**
 * Legacy whole-folder symlink targets. Used as a fallback for any editor id
 * that doesn't have a real EditorAdapter yet, and to clean up old symlinks
 * once an adapter takes over for that id.
 */
const LEGACY_INTEGRATION_TARGETS = [
  { id: "cursor", label: "Cursor", relativeTarget: ".cursor/chain-hub" },
  { id: "claude-code", label: "Claude Code", relativeTarget: ".claude/chain-hub" },
  { id: "windsurf", label: "Windsurf (Devin Desktop)", relativeTarget: ".codeium/windsurf/chain-hub" },
  // No legacy symlink ever existed for Devin CLI; removeLegacySymlink only unlinks symlinks, so this is inert.
  { id: "devin", label: "Devin CLI", relativeTarget: ".config/devin/chain-hub" },
  { id: "zed", label: "Zed", relativeTarget: ".config/zed/chain-hub" },
  // No legacy symlink ever existed for Antigravity; removeLegacySymlink only unlinks symlinks, so this is inert.
  { id: "antigravity", label: "Google Antigravity", relativeTarget: ".gemini/config/plugins/chain-hub" },
  // No legacy symlink ever existed for the portable skills dir either.
  { id: "agent-skills", label: "Agent Skills (portable)", relativeTarget: ".agents/chain-hub" },
  // No legacy symlink for Codex; its rules surface is a merged section in ~/.codex/AGENTS.md.
  { id: "codex", label: "OpenAI Codex", relativeTarget: ".codex/chain-hub" }
] as const;

/**
 * Config roots of agents that read the open-standard `~/.agents/skills`
 * directory (agentskills.io): Codex, Copilot, Gemini CLI, plus the directory
 * itself (created by `npx skills` or any compliant agent) and Zed's config —
 * Zed's only skills surface is the shared dir.
 */
const AGENT_SKILLS_CONSUMER_ROOTS = [".agents", ".codex", ".copilot", ".gemini"];

/**
 * Config folders that show an editor is installed. Chain Hub only projects into
 * editors found here, so it never creates ~/.gemini or ~/.config/zed for editors
 * the user doesn't have.
 */
const EDITOR_CONFIG_ROOTS: Record<string, string[]> = {
  cursor: [".cursor"],
  "claude-code": [".claude"],
  windsurf: [".codeium/windsurf", ".windsurf"],
  antigravity: [".gemini"]
};

export async function isEditorInstalled(id: string, homeDir: string): Promise<boolean> {
  if (id === "zed") {
    // Zed's config folder is platform specific (%APPDATA%\Zed on Windows).
    return pathExists(zedConfigDir(homeDir));
  }

  if (id === "devin") {
    // Devin CLI's config folder is platform specific (%APPDATA%\devin on Windows);
    // ~/.devin is the shared Devin product folder (Desktop writes rules/workflows there).
    return (await pathExists(devinConfigDir(homeDir))) || (await pathExists(path.join(homeDir, ".devin")));
  }

  if (id === "codex") {
    return pathExists(path.join(homeDir, ".codex"));
  }

  if (id === "agent-skills") {
    if (await pathExists(zedConfigDir(homeDir))) {
      return true;
    }
    for (const root of AGENT_SKILLS_CONSUMER_ROOTS) {
      if (await pathExists(path.join(homeDir, root))) {
        return true;
      }
    }
    return false;
  }

  for (const root of EDITOR_CONFIG_ROOTS[id] ?? []) {
    if (await pathExists(path.join(homeDir, root))) {
      return true;
    }
  }
  return false;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function findAdapter(id: string) {
  return EDITOR_ADAPTERS.find((adapter) => adapter.id === id);
}

async function legacyIntegrationStatus(
  target: (typeof LEGACY_INTEGRATION_TARGETS)[number],
  homeDir: string
): Promise<Integration> {
  const targetPath = path.join(homeDir, target.relativeTarget);
  const connected = await pathExists(targetPath);

  return {
    id: target.id,
    label: target.label,
    targetPaths: [targetPath],
    installed: await isEditorInstalled(target.id, homeDir),
    connected,
    mode: connected ? "symlink" : "missing",
    supportedKinds: [],
    unsupportedKinds: [...assetKinds]
  };
}

/** Removes a legacy whole-folder symlink for `id`, if one still exists — called once an adapter takes over. */
async function removeLegacySymlink(id: string, homeDir: string): Promise<void> {
  const target = LEGACY_INTEGRATION_TARGETS.find((entry) => entry.id === id);

  if (!target) {
    return;
  }

  const targetPath = path.join(homeDir, target.relativeTarget);

  try {
    const stats = await fs.lstat(targetPath);
    if (stats.isSymbolicLink()) {
      await fs.unlink(targetPath);
    }
  } catch {
    // nothing to clean up
  }
}

export async function getIntegrations(_chainHomeInput?: string): Promise<Integration[]> {
  const homeDir = resolveHomeDir();

  return Promise.all(
    LEGACY_INTEGRATION_TARGETS.map(async (target) => {
      const adapter = findAdapter(target.id);
      if (!adapter) {
        return legacyIntegrationStatus(target, homeDir);
      }
      return { ...(await adapter.status(homeDir)), installed: await isEditorInstalled(target.id, homeDir) };
    })
  );
}

/** Rewrites every asset into every installed editor and records the editors that failed. */
async function resyncEditors(chainHome: string): Promise<void> {
  const homeDir = resolveHomeDir();

  const assets = await loadAllAssetDetails(chainHome);
  const failures: EditorSyncFailure[] = [];

  // Run adapters sequentially — parallel resync races when editor paths alias the same
  // directory (e.g. ~/.claude/skills/foo symlinked to ~/.agents/skills/foo).
  for (const target of LEGACY_INTEGRATION_TARGETS) {
    if (!(await isEditorInstalled(target.id, homeDir))) {
      continue;
    }

    try {
      const adapter = findAdapter(target.id);

      if (adapter) {
        await removeLegacySymlink(target.id, homeDir);
        await adapter.resync(chainHome, homeDir, assets);
        continue;
      }

      const targetPath = path.join(homeDir, target.relativeTarget);
      const targetParent = path.dirname(targetPath);

      await ensureDir(targetParent);

      if (await pathExists(targetPath)) {
        continue;
      }

      await fs.symlink(chainHome, targetPath, "dir");
    } catch (error) {
      console.warn(`[chain-hub] editor setup failed for ${target.id}:`, error);
      failures.push({ editorId: target.id, editorLabel: target.label, error: errorText(error) });
    }
  }

  await recordEditorSetupOutcome(chainHome, failures);
}

export async function setupIntegrations(chainHomeInput?: string): Promise<Integration[]> {
  const chainHome = resolveChainHome(chainHomeInput);
  await resyncEditors(chainHome);
  // A resync rewrites assets but never removes stale files; finish those here.
  await finishEditorSync(chainHome);

  return getIntegrations(chainHome);
}

export interface TeardownReportEntry {
  editorId: string;
  label: string;
  /** Hub assets whose projections were removed for this editor. */
  removed: Array<{ kind: AssetKind; name: string }>;
  /** Extra stale managed files found and removed by the marker sweep. */
  swept: number;
  error?: string;
}

/**
 * Removes every Chain Hub projection from every installed editor — the mirror
 * of `setupIntegrations`. Per adapter: `removeAsset` for each hub asset it
 * supports, `resync([])` to strip merged entries (mcpServers, hooks,
 * context_servers, AGENTS.md sections), a marker sweep of its target
 * directories for stale projections, then its `teardown` hook and any legacy
 * whole-folder symlink. Files the hub did not create are never touched.
 */
export async function teardownIntegrations(chainHomeInput?: string): Promise<TeardownReportEntry[]> {
  const chainHome = resolveChainHome(chainHomeInput);
  const homeDir = resolveHomeDir();
  // loadAllAssetDetails would initialize (create) the hub — skip it when the
  // dir is missing or not a hub, so uninstall never seeds a fresh one.
  const assets = (await looksLikeHubDir(chainHome)) ? await loadAllAssetDetails(chainHome) : [];
  const results: TeardownReportEntry[] = [];

  for (const target of LEGACY_INTEGRATION_TARGETS) {
    if (!(await isEditorInstalled(target.id, homeDir))) {
      continue;
    }

    const adapter = findAdapter(target.id);
    const removed = adapter
      ? assets
          .filter((asset) => adapter.supportedKinds.includes(asset.kind))
          .map((asset) => ({ kind: asset.kind, name: asset.name }))
      : [];

    let swept = 0;
    try {
      if (adapter) {
        for (const asset of assets) {
          if (adapter.supportedKinds.includes(asset.kind)) {
            await adapter.removeAsset(chainHome, homeDir, asset.kind, asset.name);
          }
        }
        await adapter.resync(chainHome, homeDir, []);

        const { targetPaths } = await adapter.status(homeDir);
        for (const targetPath of targetPaths) {
          const stats = await fs.stat(targetPath).catch(() => null);
          if (stats?.isDirectory()) {
            swept += await sweepManagedFiles(targetPath);
          }
        }

        await adapter.teardown?.(chainHome, homeDir);
      }

      await removeLegacySymlink(target.id, homeDir);
      results.push({ editorId: target.id, label: target.label, removed, swept });
    } catch (error) {
      console.warn(`[chain-hub] editor teardown failed for ${target.id}:`, error);
      results.push({
        editorId: target.id,
        label: target.label,
        removed,
        swept,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return results;
}

/**
 * Pushes a single asset change out to every editor adapter that supports its kind.
 * Never throws — the source-of-truth write already succeeded. Failures are logged
 * and recorded, so they show up as hub issues until a later sync succeeds.
 */
export async function syncAssetToEditors(
  chainHomeInput: string | undefined,
  kind: AssetKind,
  name: string,
  asset: AssetDetail | null
): Promise<void> {
  const chainHome = resolveChainHome(chainHomeInput);
  const homeDir = resolveHomeDir();

  // Loaded at most once per change and shared by every adapter that merges this kind.
  let allAssets: Promise<AssetDetail[]> | null = null;
  const failures: EditorSyncFailure[] = [];

  for (const adapter of EDITOR_ADAPTERS) {
    if (!adapter.supportedKinds.includes(kind) || !(await isEditorInstalled(adapter.id, homeDir))) {
      continue;
    }

    try {
      if (adapter.mergeKinds.includes(kind)) {
        // Merge kinds rebuild a single generated file from ALL assets, not just the changed kind —
        // fetch the full list so other supported kinds aren't dropped from the rebuild.
        allAssets ??= loadAllAssetDetails(chainHome);
        await adapter.resync(chainHome, homeDir, await allAssets);
        continue;
      }

      if (asset) {
        // Hub owns this kind/name — claim the editor projection slot even if an
        // unmarked twin already exists there (Hub is source of truth).
        await adapter.writeAsset(chainHome, homeDir, asset, { force: true });
      } else {
        await adapter.removeAsset(chainHome, homeDir, kind, name);
      }
    } catch (error) {
      console.warn(`[chain-hub] editor sync failed for ${adapter.id} (${kind}/${name}):`, error);
      failures.push({
        editorId: adapter.id,
        editorLabel: adapter.label,
        error: errorText(error)
      });
    }
  }

  await recordEditorSyncOutcome(chainHome, kind, name, failures);
}

/** Hub errors are refusals raised before anything changes; the rest may come from half-done work. */
function isRejection(error: unknown): boolean {
  return error instanceof HubError;
}

function isSafeName(name: string): boolean {
  try {
    return assertSafeAssetName(name) === name;
  } catch {
    return false;
  }
}

/**
 * Runs a hub change plus its editor sync with a marker on disk, so a process
 * that dies in between leaves a retryable record instead of a stale editor file.
 * A rejected change clears the marker: the editors still match the hub. Any other
 * error may have changed the hub halfway, so its marker stays for a retry.
 */
export async function withEditorSyncPending<T>(
  chainHomeInput: string | undefined,
  assets: Array<{ kind: AssetKind; name: string }>,
  operation: () => Promise<T>
): Promise<T> {
  const chainHome = resolveChainHome(chainHomeInput);
  await initializeHub(chainHome);
  // Renames store a normalized name, so mark that spelling too.
  const marked = assets
    .flatMap(({ kind, name }) =>
      [...new Set([name, normalizeAssetName(name)])].map((spelling) => ({ kind, name: spelling }))
    )
    .filter(({ kind, name }) => assetKinds.includes(kind) && isSafeName(name));

  const added: typeof marked = [];
  const clear = async (entries: typeof marked) => {
    for (const { kind, name } of entries) {
      await clearEditorSyncPending(chainHome, kind, name);
    }
  };

  for (const entry of marked) {
    if (await markEditorSyncPending(chainHome, entry.kind, entry.name)) {
      added.push(entry);
    }
  }
  try {
    const result = await operation();
    await clear(marked);
    return result;
  } catch (error) {
    if (isRejection(error)) {
      await clear(added);
    }
    throw error;
  }
}

/**
 * Runs a hub change whose asset names are only known afterwards (installs, batch
 * updates). An interrupted one is finished by a full editor resync.
 */
export async function withBulkSyncPending<T>(chainHomeInput: string | undefined, operation: () => Promise<T>): Promise<T> {
  const chainHome = resolveChainHome(chainHomeInput);
  await initializeHub(chainHome);
  const operationId = await markBulkSyncPending(chainHome);
  try {
    const result = await operation();
    await clearBulkSyncPending(chainHome, operationId);
    return result;
  } catch (error) {
    if (isRejection(error)) {
      await clearBulkSyncPending(chainHome, operationId);
    }
    throw error;
  }
}

/** Finishes everything on record except failed setups, which need a full resync first. */
async function finishEditorSync(chainHome: string): Promise<void> {
  const records = await listEditorSyncRecords(chainHome);
  const named = records.flatMap(({ kind, name }) => (kind && name && isSafeName(name) ? [{ kind, name }] : []));

  const names = new Set(named.map((record) => record.name));
  const present =
    names.size > 0 ? (await listAssets(chainHome)).filter((asset) => names.has(asset.name)) : [];
  const presentKeys = new Set(present.map((asset) => `${asset.kind}/${asset.name}`));

  // Removals first, then every asset with that name: kinds can share one editor
  // path (skills and prompts both use <name>/SKILL.md).
  for (const { kind, name } of named) {
    if (!presentKeys.has(`${kind}/${name}`)) {
      await syncAssetToEditors(chainHome, kind, name, null);
    }
  }
  for (const { kind, name } of present) {
    await syncAssetToEditors(chainHome, kind, name, await getAsset(chainHome, kind, name));
  }
  for (const { kind, name } of named) {
    await clearEditorSyncPending(chainHome, kind, name);
  }
  for (const { operationId } of records) {
    if (operationId) {
      await clearBulkSyncPending(chainHome, operationId);
    }
  }
}

/** Brings every unfinished projection back in line with the hub. */
export async function retryEditorSync(chainHomeInput?: string): Promise<RetryEditorSyncResult> {
  const chainHome = resolveChainHome(chainHomeInput);
  if ((await listEditorSyncRecords(chainHome)).some((record) => !record.kind)) {
    await resyncEditors(chainHome);
  }
  await finishEditorSync(chainHome);

  return { remaining: (await listEditorSyncRecords(chainHome)).length };
}

/**
 * Native editor files that aren't yet in the hub — import candidates.
 * Skips: (1) Chain-Hub-managed editor files (adapter marker), and
 * (2) any kind/name that already exists in the hub inventory (even if the
 * editor copy is still unmarked — those can't be imported without colliding).
 */
export async function discoverAssets(chainHomeInput?: string): Promise<DiscoveredAsset[]> {
  const chainHome = resolveChainHome(chainHomeInput);
  const homeDir = resolveHomeDir();
  const hubKeys = new Set((await listAssets(chainHome)).map((asset) => `${asset.kind}/${asset.name}`));
  const results: DiscoveredAsset[] = [];

  for (const adapter of EDITOR_ADAPTERS) {
    for (const candidate of await adapter.discover(homeDir)) {
      if (hubKeys.has(`${candidate.kind}/${candidate.name}`)) {
        continue;
      }

      results.push({
        editorId: adapter.id,
        editorLabel: adapter.label,
        kind: candidate.kind,
        name: candidate.name,
        preview: makeExcerpt(parseFrontmatter(candidate.content).body),
        sourcePath: candidate.sourcePath
      });
    }
  }

  return results;
}

/** Adopts a discovered native file into the hub as a regular managed asset. */
export async function importDiscoveredAsset(
  chainHomeInput: string | undefined,
  input: ImportAssetInput,
  security?: SkillInstallSecurity
): Promise<AssetDetail> {
  const chainHome = resolveChainHome(chainHomeInput);
  const adapter = EDITOR_ADAPTERS.find((candidate) => candidate.id === input.editorId);

  if (!adapter) {
    throw new InvalidInputError(`Unknown editor: ${input.editorId}`);
  }

  const candidates = await adapter.discover(resolveHomeDir());
  const match = candidates.find((candidate) => candidate.kind === input.kind && candidate.name === input.name);

  if (!match) {
    throw new NotFoundError(`No importable ${input.kind}/${input.name} found for ${input.editorId}`);
  }

  const asset = await createAsset(
    chainHome,
    { kind: match.kind, name: match.name, content: match.content },
    { context: "import", allowUnsafe: input.allowUnsafe, extraScanner: security?.extraScanner }
  );

  if (asset.kind === "skills") {
    // Scripts and references travel with the skill, so every other editor gets a working copy.
    await copySkillSidecars(path.dirname(match.sourcePath), path.dirname(path.join(chainHome, asset.relativePath)));
  }

  // Adopt the exact source file: force-write the marker into it so it stops being
  // "foreign" from the origin adapter's point of view. Hub sync also force-claims
  // projection slots, but import must claim the source even before a full resync.
  const homeDir = resolveHomeDir();
  await adapter.writeAsset(chainHome, homeDir, asset, { force: true });

  return asset.kind === "skills" ? getAsset(chainHome, asset.kind, asset.name) : asset;
}
