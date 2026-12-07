import type {
  AssetKind,
  AuditAssetInput,
  CaptureInput,
  ClassifyAssetInput,
  ConvertAssetInput,
  CreateAssetInput,
  DraftAssetInput,
  DraftPromptInput,
  ImportAssetInput,
  ImproveAssetInput,
  RenameAssetInput,
  ResolveConflictsInput,
  SyncConnectInput,
  UpdateAiSettingsInput,
  UpdateHubSettingsInput
} from "@chain-hub/contracts";
import {
  assertSafeAssetKind,
  assertSafeAssetName,
  autoSyncIfDirty,
  autoSyncOnStart,
  buildReflectionReport,
  captureEvent,
  writeReflectionMarkdown,
  convertAssetKind,
  createAsset,
  deleteAsset,
  discoverAssets,
  getAiSettingsPublic,
  getAsset,
  getIntegrations,
  getLearningsTimeline,
  getSkillLearnings,
  listFoldArtifacts,
  readFoldArtifact,
  getHealth,
  getOverview,
  listHubIssues,
  getSetupGuide,
  importDiscoveredAsset,
  connectSync,
  disconnectSync,
  getSyncStatus,
  initializeHub,
  listAssets,
  listSkillFiles,
  readAiConfig,
  readAiSecrets,
  readHubSettings,
  readSkillFile,
  removeSecurityScan,
  renameAsset,
  resolveChainHome,
  resolveSkillLearnings,
  resolveSyncConflicts,
  syncNow,
  setupIntegrations,
  teardownIntegrations,
  retryEditorSync,
  syncAssetToEditors,
  withBulkSyncPending,
  withEditorSyncPending,
  updateAiSettings,
  updateAsset,
  updateHubSettings as updateStoredHubSettings,
  validateHub
} from "@chain-hub/storage";

import { auditExistingAsset, classifyExistingAsset, generateAssetDraft, improveExistingAsset } from "./ai-providers.js";
import { AUDIT_LEARNINGS_LIMIT } from "./learn-fold.js";
import { assertLearningsEnabled } from "./learnings-guard.js";
import { buildSecurityExtraScanner } from "./security.js";

export { buildSecurityExtraScanner, rescanHubAssets } from "./security.js";

export { AiProviderError } from "./ai-providers.js";
export {
  checkLibrarySkillUpdates,
  discoverLibrarySkillDirs,
  forkLibrarySkill,
  getHubAgentsSkillsDrift,
  getLibrarySkillUpstreamDirs,
  exportLibraryWorkflowToGhAw,
  installLibrarySkill,
  installLibraryRepoBundle,
  installLibrarySkillBundle,
  migrateAgentsLibrarySkills,
  relinkLibrarySkill,
  scanLibrarySkillSource,
  summarizeAgentsSkillSync,
  syncAgentsSkillsIntoHub,
  unlinkLibrarySkill,
  updateLibrarySkills
} from "./skills.js";

export { getHubAnalysisReport, saveHubAnalysisReport, updateHubAnalysisItemStatus } from "./analysis.js";

export { getLibraryCatalog, installLibraryCatalogEntry, refreshLibraryCatalog, scanLibraryCatalogEntry } from "./catalog.js";

export { foldHubLearnings } from "./learn-fold.js";

export async function initializeChainHub(chainHome?: string) {
  const result = await initializeHub(chainHome);
  return {
    message: `Initialized Chain Hub at ${result.chainHome}`,
    chainHome: result.chainHome,
    isFirstRun: result.isFirstRun
  };
}

export async function getDashboardOverview(chainHome?: string) {
  return getOverview(chainHome);
}

export async function getLibrary(chainHome?: string, kind?: AssetKind) {
  return listAssets(chainHome, kind);
}

export async function getLibraryAsset(chainHome: string | undefined, kind: AssetKind, name: string) {
  return getAsset(chainHome, kind, name);
}

export async function createLibraryAsset(chainHome: string | undefined, input: CreateAssetInput) {
  return withEditorSyncPending(chainHome, [{ kind: input.kind, name: input.name }], async () => {
    const asset = await createAsset(chainHome, input);
    await syncAssetToEditors(chainHome, asset.kind, asset.name, asset);
    return asset;
  });
}

export async function updateLibraryAsset(chainHome: string | undefined, kind: AssetKind, name: string, content: string) {
  return withEditorSyncPending(chainHome, [{ kind, name }], async () => {
    const asset = await updateAsset(chainHome, kind, name, content);
    await syncAssetToEditors(chainHome, asset.kind, asset.name, asset);
    return asset;
  });
}

export async function deleteLibraryAsset(chainHome: string | undefined, kind: AssetKind, name: string) {
  await withEditorSyncPending(chainHome, [{ kind, name }], async () => {
    await deleteAsset(chainHome, kind, name);
    await syncAssetToEditors(chainHome, kind, name, null);
  });
}

export async function getSkillFiles(chainHome: string | undefined, name: string) {
  return listSkillFiles(chainHome, name);
}

export async function getSkillFile(chainHome: string | undefined, name: string, path: string) {
  return readSkillFile(chainHome, name, path);
}

export async function renameLibraryAsset(
  chainHome: string | undefined,
  kind: AssetKind,
  name: string,
  input: RenameAssetInput
) {
  return withEditorSyncPending(chainHome, [{ kind, name }, { kind, name: input.name }], async () => {
    // Hub first: a rejected change must leave the editor copy in place.
    const asset = await renameAsset(chainHome, kind, name, input.name);
    await syncAssetToEditors(chainHome, kind, name, null);
    await syncAssetToEditors(chainHome, asset.kind, asset.name, asset);
    return asset;
  });
}

export async function convertLibraryAssetKind(
  chainHome: string | undefined,
  kind: AssetKind,
  name: string,
  input: ConvertAssetInput
) {
  return withEditorSyncPending(chainHome, [{ kind, name }, { kind: input.toKind, name: input.name ?? name }], async () => {
    // Hub first: a rejected change must leave the editor copy in place.
    const asset = await convertAssetKind(chainHome, kind, name, input.toKind, input.name);
    await syncAssetToEditors(chainHome, kind, name, null);
    await syncAssetToEditors(chainHome, asset.kind, asset.name, asset);
    return asset;
  });
}

export async function discoverLibraryAssets(chainHome?: string) {
  return discoverAssets(chainHome);
}

export async function importLibraryAsset(chainHome: string | undefined, input: ImportAssetInput) {
  const extraScanner = await buildSecurityExtraScanner(chainHome);
  return withBulkSyncPending(chainHome, async () => {
    const asset = await importDiscoveredAsset(chainHome, input, { extraScanner });
    await syncAssetToEditors(chainHome, asset.kind, asset.name, asset);
    return asset;
  });
}

export async function getIntegrationStatus(chainHome?: string) {
  return getIntegrations(chainHome);
}

export async function getHubSyncStatus(chainHome?: string) {
  return getSyncStatus(chainHome);
}

export async function connectHubSync(chainHome: string | undefined, input: SyncConnectInput) {
  return connectSync(chainHome, input);
}

export async function disconnectHubSync(chainHome?: string) {
  return disconnectSync(chainHome);
}

export async function syncHubNow(chainHome?: string) {
  return syncNow(chainHome);
}

export async function resolveHubSyncConflicts(chainHome: string | undefined, input: ResolveConflictsInput) {
  return resolveSyncConflicts(chainHome, input);
}

/** Fire-and-forget sync for `chain hub`/`chain setup` — no-op unless sync is connected with autoSync on. */
export async function autoSyncHubOnStart(chainHome?: string): Promise<void> {
  return autoSyncOnStart(chainHome);
}

/** Periodic background sync — no-op unless sync is connected, autoSync is on, and the hub drifted. */
export async function autoSyncHubIfDirty(chainHome?: string): Promise<void> {
  return autoSyncIfDirty(chainHome);
}

export async function connectEditors(chainHome?: string) {
  return setupIntegrations(chainHome);
}

export async function retryHubEditorSync(chainHome?: string) {
  return retryEditorSync(chainHome);
}

export async function teardownHubIntegrations(chainHome?: string) {
  return teardownIntegrations(chainHome);
}

export async function validateChainHub(chainHome?: string) {
  return validateHub(chainHome);
}

export async function getGuidedSetup(chainHome?: string) {
  return getSetupGuide(chainHome);
}

export async function getHubIssues(chainHome?: string) {
  return listHubIssues(chainHome);
}

export async function getHubHealth(chainHome?: string) {
  return getHealth(chainHome);
}

/** Delete one persisted security-scan record, e.g. for an asset that was removed. */
export async function removeHubSecurityScan(chainHome: string | undefined, kind: string, name: string) {
  assertSafeAssetKind(kind);
  assertSafeAssetName(name);
  await removeSecurityScan(resolveChainHome(chainHome), kind, name);
  return { ok: true as const };
}

export async function captureHubEvent(chainHome: string | undefined, input: CaptureInput) {
  await assertLearningsEnabled(chainHome);
  return captureEvent(chainHome, input);
}

export async function getHubLearningsTimeline(chainHome: string | undefined, limit?: number, offset?: number) {
  return getLearningsTimeline(chainHome, limit, offset);
}

export async function getHubReflectionReport(chainHome?: string) {
  return buildReflectionReport(chainHome);
}

export async function resolveHubSkillLearnings(chainHome: string | undefined, skill: string) {
  await assertLearningsEnabled(chainHome);
  return resolveSkillLearnings(chainHome, skill);
}

export async function writeHubReflection(chainHome?: string) {
  return writeReflectionMarkdown(chainHome);
}

export async function listHubFoldArtifacts(chainHome?: string) {
  return listFoldArtifacts(chainHome);
}

export async function getHubFoldArtifact(chainHome: string | undefined, date: string, skill: string) {
  return readFoldArtifact(chainHome, date, skill);
}

export {
  getHubContribution,
  listHubContributions,
  refreshHubContributions,
  recordHubContributionPr
} from "./contributions.js";

export async function getHubSettings(chainHome?: string) {
  return readHubSettings(chainHome);
}

export async function updateHubSettings(chainHome: string | undefined, input: UpdateHubSettingsInput) {
  return updateStoredHubSettings(chainHome, input);
}

export async function getHubAiSettings(chainHome?: string) {
  return getAiSettingsPublic(chainHome);
}

export async function updateHubAiSettings(chainHome: string | undefined, input: UpdateAiSettingsInput) {
  return updateAiSettings(chainHome, input);
}

export async function draftHubAsset(chainHome: string | undefined, input: DraftAssetInput) {
  const config = await readAiConfig(chainHome);
  const secrets = await readAiSecrets(chainHome);
  return generateAssetDraft({ config, secrets, input });
}

export async function classifyHubAsset(chainHome: string | undefined, input: ClassifyAssetInput) {
  const config = await readAiConfig(chainHome);
  const secrets = await readAiSecrets(chainHome);
  const content =
    input.content?.trim() ||
    (await getAsset(chainHome, input.kind, input.name)).content;
  return classifyExistingAsset({
    config,
    secrets,
    currentKind: input.kind,
    name: input.name,
    content
  });
}

/** Field reports given to one audit share the fold pipeline's limit. */

export async function auditHubAsset(chainHome: string | undefined, input: AuditAssetInput) {
  const config = await readAiConfig(chainHome);
  const secrets = await readAiSecrets(chainHome);
  const content =
    input.content?.trim() ||
    (await getAsset(chainHome, input.kind, input.name)).content;
  // Learning events are captured per skill slug, so only skills receive field reports.
  const learningsEnabled = (await readHubSettings(chainHome)).learningsEnabled;
  const learnings =
    input.kind === "skills" && learningsEnabled
      ? await getSkillLearnings(chainHome, input.name, AUDIT_LEARNINGS_LIMIT)
      : undefined;
  const result = await auditExistingAsset({
    config,
    secrets,
    kind: input.kind,
    name: input.name,
    content,
    learnings
  });
  return learnings ? { ...result, learningsConsidered: learnings.length } : result;
}

export async function improveHubAsset(chainHome: string | undefined, input: ImproveAssetInput) {
  const config = await readAiConfig(chainHome);
  const secrets = await readAiSecrets(chainHome);
  const content =
    input.content?.trim() ||
    (await getAsset(chainHome, input.kind, input.name)).content;
  return improveExistingAsset({
    config,
    secrets,
    kind: input.kind,
    name: input.name,
    content,
    summary: input.summary,
    findings: input.findings
  });
}

/** @deprecated Prefer draftHubAsset */
export async function draftHubPrompt(chainHome: string | undefined, input: DraftPromptInput) {
  return draftHubAsset(chainHome, { ...input, kind: input.kind ?? "prompts" });
}
