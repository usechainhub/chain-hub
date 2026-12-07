import { createHash } from "node:crypto";

import {
  type AnalysisItem,
  type AnalysisItemType,
  type AnalysisReport,
  ensureExplicitDescription,
  InvalidInputError,
  isEditableHubAsset,
  NotFoundError,
  type SaveAnalysisInput,
  type UpdateAnalysisItemInput
} from "@chain-hub/contracts";
import {
  getAsset,
  readAnalysisReport,
  syncAssetToEditors,
  updateAsset,
  withEditorSyncPending,
  writeAnalysisReport
} from "@chain-hub/storage";

/** A check must fail in this many consecutive runs before it becomes a review item. */
const CHECK_FAILED_THRESHOLD = 2;

function analysisItemId(kind: string, name: string, type: AnalysisItemType): string {
  return `${kind}/${name}/${type}`;
}

/** Auto-dismissed check failures carry an explicit failureCount below the threshold; user dismissals stay respected. */
function isAutoDismissedCheckFailure(item: AnalysisItem): boolean {
  return item.type === "check-failed" && item.status === "dismissed" && (item.failureCount ?? CHECK_FAILED_THRESHOLD) < CHECK_FAILED_THRESHOLD;
}

/**
 * Applies the deterministic compat fix (explicit description) for editable
 * assets during the run, so only upstream assets and dismissals stay open.
 * Returns true when the fix landed.
 */
async function tryAutoFixCompatIssue(
  chainHome: string | undefined,
  kind: AnalysisItem["kind"],
  name: string,
  detail: Awaited<ReturnType<typeof getAsset>> | null,
  wasDismissed: boolean
): Promise<boolean> {
  if (!detail || wasDismissed || !isEditableHubAsset(detail)) {
    return false;
  }
  const next = ensureExplicitDescription(detail.content, name);
  if (next === detail.content) {
    return false;
  }
  try {
    await withEditorSyncPending(chainHome, [{ kind, name }], async () => {
      const asset = await updateAsset(chainHome, kind, name, next);
      await syncAssetToEditors(chainHome, asset.kind, asset.name, asset);
    });
    return true;
  } catch {
    return false;
  }
}

export async function getHubAnalysisReport(chainHome?: string): Promise<AnalysisReport | null> {
  return readAnalysisReport(chainHome);
}

/**
 * Turns a finished client-side run into persisted worklist items and merges
 * with the previous report: items dismissed for identical content stay
 * dismissed; everything else (re)opens.
 */
export async function saveHubAnalysisReport(
  chainHome: string | undefined,
  input: SaveAnalysisInput
): Promise<AnalysisReport> {
  const previous = await readAnalysisReport(chainHome);
  const previousItems = previous?.items ?? [];
  const dismissedById = new Map(
    previousItems
      .filter((item) => item.status === "dismissed" && !isAutoDismissedCheckFailure(item))
      .map((item) => [item.id, item.contentHash])
  );
  const checkFailureCountById = new Map(
    previousItems
      .filter((item) => item.type === "check-failed")
      .map((item) => [item.id, item.failureCount ?? 1])
  );

  const items: AnalysisItem[] = [];
  for (const entry of input.entries) {
    const detail = await getAsset(chainHome, entry.kind, entry.name).catch(() => null);
    const contentHash = detail ? createHash("sha256").update(detail.content).digest("hex") : "";

    const status = (id: string): AnalysisItem["status"] =>
      dismissedById.get(id) === contentHash ? "dismissed" : "open";

    const push = (type: AnalysisItemType, fields: Partial<AnalysisItem>) => {
      const id = analysisItemId(entry.kind, entry.name, type);
      items.push({ id, kind: entry.kind, name: entry.name, type, status: status(id), contentHash, ...fields });
    };

    if (entry.classification && !entry.classification.matchesCurrent) {
      push("kind-mismatch", {
        recommendedKind: entry.classification.recommendedKind,
        reason: entry.classification.reason
      });
    }
    if (entry.audit && entry.audit.findings.length > 0) {
      push("audit-findings", { summary: entry.audit.summary, findings: entry.audit.findings });
    }
    if ((entry.compatIssues?.length ?? 0) > 0) {
      const compatId = analysisItemId(entry.kind, entry.name, "compat-issue");
      const autoApplied = await tryAutoFixCompatIssue(chainHome, entry.kind, entry.name, detail, dismissedById.get(compatId) === contentHash);
      items.push({
        id: compatId,
        kind: entry.kind,
        name: entry.name,
        type: "compat-issue",
        status: autoApplied ? "done" : status(compatId),
        contentHash: autoApplied && detail
          ? createHash("sha256").update(ensureExplicitDescription(detail.content, entry.name)).digest("hex")
          : contentHash,
        compatIssues: entry.compatIssues,
        ...(autoApplied ? { autoApplied: true } : {})
      });
    }
    const checkError = [entry.classifyError, entry.auditError].filter(Boolean).join(" · ");
    if (checkError) {
      const id = analysisItemId(entry.kind, entry.name, "check-failed");
      const failureCount = (checkFailureCountById.get(id) ?? 0) + 1;
      if (failureCount >= CHECK_FAILED_THRESHOLD) {
        push("check-failed", { error: checkError, failureCount });
      } else {
        items.push({
          id,
          kind: entry.kind,
          name: entry.name,
          type: "check-failed",
          status: "dismissed",
          contentHash,
          error: checkError,
          failureCount
        });
      }
    }
  }

  const report: AnalysisReport = {
    version: 1,
    runAt: new Date().toISOString(),
    totalAssets: input.totalAssets,
    items
  };
  await writeAnalysisReport(chainHome, report);
  return report;
}

export async function updateHubAnalysisItemStatus(
  chainHome: string | undefined,
  input: UpdateAnalysisItemInput
): Promise<AnalysisReport> {
  const report = await readAnalysisReport(chainHome);
  if (!report) {
    throw new InvalidInputError("No analysis report exists yet");
  }
  const item = report.items.find((candidate) => candidate.id === input.id);
  if (!item) {
    throw new NotFoundError(`Analysis item not found: ${input.id}`);
  }
  item.status = input.status;
  await writeAnalysisReport(chainHome, report);
  return report;
}
