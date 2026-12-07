import type { HubSettings, UpdateHubSettingsInput } from "@chain-hub/contracts";

import { readMeta, resolveChainHome, writeMeta } from "./asset-paths.js";
import { initializeHub } from "./hub-init.js";
import { seedLearningsRule } from "./seed.js";

/**
 * A missing flag means "enabled" only on hubs that already existed before the
 * toggle (they have meta.initializedAt); a never-initialized directory is a
 * new hub and starts disabled, matching what first-run init persists.
 */
export async function readHubSettings(chainHomeInput?: string): Promise<HubSettings> {
  const chainHome = resolveChainHome(chainHomeInput);
  const meta = await readMeta(chainHome);
  return { learningsEnabled: meta.learningsEnabled ?? meta.initializedAt !== null };
}

export async function updateHubSettings(
  chainHomeInput: string | undefined,
  input: UpdateHubSettingsInput
): Promise<HubSettings> {
  const chainHome = resolveChainHome(chainHomeInput);
  // First-run init persists `learningsEnabled: false`; the write below then
  // records the operator's explicit choice either way.
  await initializeHub(chainHome);
  const meta = await readMeta(chainHome);
  await writeMeta(chainHome, { ...meta, learningsEnabled: input.learningsEnabled });
  // Opting back in restores the seeded agent rule when it was never written.
  if (input.learningsEnabled) {
    await seedLearningsRule(chainHome);
  }
  return { learningsEnabled: input.learningsEnabled };
}
