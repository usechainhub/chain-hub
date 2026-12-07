import { ConflictError } from "@chain-hub/contracts";
import { readHubSettings } from "@chain-hub/storage";

/**
 * Learnings is an opt-in module: while disabled, capture, resolve and fold
 * writes throw here so CLI and API surfaces share one error and status (409).
 */
export async function assertLearningsEnabled(chainHome: string | undefined): Promise<void> {
  const { learningsEnabled } = await readHubSettings(chainHome);
  if (!learningsEnabled) {
    throw new ConflictError("Learnings are disabled — enable them under Settings → Learnings.");
  }
}
