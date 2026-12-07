import { promises as fs } from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import type { Command } from "commander";

import { getIntegrationStatus, getLibrary, teardownHubIntegrations } from "@chain-hub/domain";
import { looksLikeHubDir, resolveChainHome, resolveHomeDir } from "@chain-hub/storage";
import { resolveChainHubApiPort } from "@chain-hub/contracts/dev-ports";
import type { AssetKind } from "@chain-hub/contracts";

import { checkExistingHub } from "./hub.js";

export interface UninstallOptions {
  chainHome?: string;
  dryRun?: boolean;
  yes?: boolean;
  keepData?: boolean;
  keepProjections?: boolean;
  restoreBackups?: boolean;
}

interface PlannedRemoval {
  kind: AssetKind;
  name: string;
}

interface PlannedEditor {
  id: string;
  label: string;
  connected: boolean;
  removals: PlannedRemoval[];
}

export interface UninstallPlan {
  chainHome: string;
  hubExists: boolean;
  assetCount: number;
  editors: PlannedEditor[];
  serverRunning: boolean;
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

/** Builds the removal plan shared by --dry-run, the confirmation prompt, and execution. */
export async function buildUninstallPlan(chainHomeInput?: string): Promise<UninstallPlan> {
  const chainHome = resolveChainHome(chainHomeInput);
  const hubExists = (await pathExists(chainHome)) && (await looksLikeHubDir(chainHome));
  const assets = hubExists ? await getLibrary(chainHome) : [];
  const integrations = await getIntegrationStatus(chainHome);
  const serverRunning = ((await checkExistingHub(resolveChainHubApiPort()))?.isRunning) ?? false;

  const editors: PlannedEditor[] = [];
  for (const integration of integrations) {
    if (!integration.installed) {
      continue;
    }
    editors.push({
      id: integration.id,
      label: integration.label,
      connected: integration.connected,
      removals: assets
        .filter((asset) => integration.supportedKinds.includes(asset.kind))
        .map((asset) => ({ kind: asset.kind, name: asset.name }))
    });
  }

  return { chainHome, hubExists, assetCount: assets.length, editors, serverRunning };
}

export function printUninstallPlan(plan: UninstallPlan, options: UninstallOptions): void {
  console.log("\nChain Hub uninstall — this will remove:");
  if (options.keepProjections) {
    console.log("\n  Editor projections: kept (--keep-projections)");
  } else if (plan.editors.length === 0) {
    console.log("\n  Editor projections: none found (no connected editors)");
  } else {
    console.log("\n  Editor projections:");
    for (const editor of plan.editors) {
      const detail =
        editor.removals.length > 0
          ? editor.removals.map((removal) => `${removal.kind}/${removal.name}`).join(", ")
          : "no hub assets projected";
      console.log(`    ${editor.label}: ${detail}`);
    }
  }

  if (options.keepData) {
    console.log(`\n  Hub folder: kept (--keep-data) — ${plan.chainHome}`);
  } else if (plan.hubExists) {
    console.log(`\n  Hub folder: ${plan.chainHome} (${plan.assetCount} asset${plan.assetCount === 1 ? "" : "s"}, memory, secrets, backups, logs)`);
    if (plan.serverRunning) {
      console.log("    ⚠ The Chain Hub dashboard is still running — stop it first or the folder stays.");
    }
  } else {
    console.log(`\n  Hub folder: nothing found at ${plan.chainHome}`);
  }

  console.log("\nNot touched:");
  console.log("  - files and config entries in your editors that Chain Hub did not create");
  if (options.restoreBackups) {
    console.log("  - editor files replaced by Chain Hub are restored from ~/.chain-hub/backups (--restore-backups)");
  } else {
    console.log("  - backups of editor files replaced by Chain Hub (deleted with the hub unless --keep-data or --restore-backups)");
  }

  console.log("\nManual steps afterwards (Chain Hub cannot do these itself):");
  console.log("  npm uninstall -g @usechain/chain-hub    # or: bun remove -g @usechain/chain-hub");
  console.log("  bun unlink chain-hub                   # only for linked development checkouts");
  console.log("  - remove the Chain Hub browser extension from your browser");
  console.log("  - optionally delete your GitHub sync repository\n");
}

async function confirmUninstall(): Promise<boolean> {
  if (!process.stdin.isTTY) {
    console.error("Uninstall needs confirmation — pass --yes in non-interactive use.");
    return false;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question("Proceed with uninstall? [y/N] ");
    return answer.trim().toLowerCase() === "y" || answer.trim().toLowerCase() === "yes";
  } finally {
    rl.close();
  }
}

const FILE_MARKERS = ["chain_hub_source", "<!-- chain-hub:managed -->", "# chain-hub:managed"];

async function fileIsChainHubManaged(filePath: string): Promise<boolean> {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return FILE_MARKERS.some((marker) => content.includes(marker));
  } catch {
    return false;
  }
}

/**
 * Copies backed-up editor files back to their original home-relative paths.
 * Latest dated backup wins; a destination is only overwritten when absent or
 * still Chain-Hub-managed (never clobbers a hand-written file).
 */
export async function restoreHubBackups(chainHome: string): Promise<string[]> {
  const backupsDir = path.join(chainHome, "backups");
  const homeDir = resolveHomeDir();
  const days = (await fs.readdir(backupsDir, { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const latestBackupByRelative = new Map<string, string>();
  async function collect(dir: string, relative: string): Promise<void> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const entryPath = path.join(dir, entry.name);
      const relPath = relative ? path.join(relative, entry.name) : entry.name;
      if (entry.isDirectory()) {
        await collect(entryPath, relPath);
      } else {
        latestBackupByRelative.set(relPath, entryPath);
      }
    }
  }
  for (const day of days) {
    await collect(path.join(backupsDir, day), "");
  }

  const restored: string[] = [];
  for (const [relative, backupPath] of latestBackupByRelative) {
    const destination = path.join(homeDir, relative);
    if ((await pathExists(destination)) && !(await fileIsChainHubManaged(destination))) {
      continue;
    }
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(backupPath, destination);
    restored.push(relative);
  }
  return restored;
}

export interface UninstallReport {
  projectionsRemoved: boolean;
  hubRemoved: boolean;
  restoredBackups: string[];
  skippedHubReason?: string;
}

export async function runUninstall(options: UninstallOptions): Promise<UninstallReport | null> {
  const plan = await buildUninstallPlan(options.chainHome);
  printUninstallPlan(plan, options);

  if (options.dryRun) {
    return null;
  }

  if (!options.yes && !(await confirmUninstall())) {
    console.log("Aborted — nothing was removed.");
    return null;
  }

  const report: UninstallReport = { projectionsRemoved: false, hubRemoved: false, restoredBackups: [] };

  if (!options.keepProjections) {
    const results = await teardownHubIntegrations(options.chainHome);
    for (const result of results) {
      const count = result.removed.length;
      const extra = result.swept > 0 ? ` (+${result.swept} stale)` : "";
      if (result.error) {
        console.log(`  ${result.label}: failed — ${result.error}`);
      } else if (count > 0 || result.swept > 0) {
        console.log(`  ${result.label}: removed ${count} projection${count === 1 ? "" : "s"}${extra}`);
      }
    }
    report.projectionsRemoved = true;
  }

  if (options.restoreBackups && plan.hubExists) {
    report.restoredBackups = await restoreHubBackups(plan.chainHome);
    if (report.restoredBackups.length > 0) {
      console.log(`  Restored ${report.restoredBackups.length} backed-up file${report.restoredBackups.length === 1 ? "" : "s"} to your editors.`);
    }
  }

  if (!options.keepData && plan.hubExists) {
    if (plan.serverRunning) {
      report.skippedHubReason = "dashboard still running";
      console.log(`  Kept ${plan.chainHome}: the Chain Hub dashboard is still running — stop it and rerun with the same flags.`);
    } else {
      await fs.rm(plan.chainHome, { recursive: true, force: true });
      report.hubRemoved = true;
      console.log(`  Deleted ${plan.chainHome}`);
    }
  }

  console.log("\nDone. To finish removing Chain Hub:");
  console.log("  npm uninstall -g @usechain/chain-hub    # or: bun remove -g @usechain/chain-hub");
  console.log("  bun unlink chain-hub                   # only for linked development checkouts");
  console.log("  - remove the Chain Hub browser extension");
  console.log("  - optionally delete your GitHub sync repository\n");

  return report;
}

export function registerUninstallCommand(program: Command): void {
  program
    .command("uninstall")
    .description("Remove Chain Hub projections from editors and delete the hub folder")
    .option("--dry-run", "Show what would be removed without touching anything")
    .option("--yes", "Skip the confirmation prompt")
    .option("--keep-data", "Keep the hub folder (~/.chain-hub)")
    .option("--keep-projections", "Keep projected files inside your editors")
    .option("--restore-backups", "Restore editor files Chain Hub replaced, from hub backups")
    .action(async (commandOptions: Omit<UninstallOptions, "chainHome">) => {
      const options = program.opts<{ chainHome?: string }>();
      await runUninstall({ ...commandOptions, chainHome: options.chainHome });
    });
}
