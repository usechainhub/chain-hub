import path from "node:path";
import { promises as fs } from "node:fs";

import { CORE_DIRS, LEGACY_INDEX_FILES, readMeta, resolveChainHome, writeMeta } from "./asset-paths.js";
import { migrateHubInternalLockEntries } from "./install-lock.js";
import { seedLearningsRule, seedWelcomeSkill } from "./seed.js";
import { ensureDir } from "./shared.js";

export async function initializeHub(chainHomeInput?: string): Promise<{ chainHome: string; isFirstRun: boolean }> {
  const chainHome = resolveChainHome(chainHomeInput);

  await ensureDir(chainHome);

  for (const dirName of CORE_DIRS) {
    await ensureDir(path.join(chainHome, dirName));
  }

  const meta = await readMeta(chainHome);
  const isFirstRun = !meta.initializedAt;

  // Seed only on first init — otherwise deleting welcome is undone by every listAssets call.
  // Learnings is opt-in for new hubs: persist `false` so the flag exists, and
  // seed the agent rule only when a pre-written meta already enabled it.
  if (isFirstRun) {
    const learningsEnabled = meta.learningsEnabled ?? false;
    await seedWelcomeSkill(chainHome);
    if (learningsEnabled) {
      await seedLearningsRule(chainHome);
    }
    await writeMeta(chainHome, { ...meta, initializedAt: new Date().toISOString(), learningsEnabled });
  }

  for (const fileName of LEGACY_INDEX_FILES) {
    await fs.rm(path.join(chainHome, "system", fileName), { force: true });
  }

  // Best-effort repair of self-referential path installs: a failed write must
  // not block hub access — the entries just stay upstream-owned until it works.
  await migrateHubInternalLockEntries(chainHome).catch((error: unknown) => {
    console.warn(`[chain-hub] hub-internal lock migration failed: ${error instanceof Error ? error.message : String(error)}`);
  });

  return { chainHome, isFirstRun };
}
