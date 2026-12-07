import type {
  Overview,
  AnalysisReport,
  SaveAnalysisInput,
  UpdateAnalysisItemInput,
  AssetKind,
  AssetRecord,
  AssetDetail,
  DiscoveredAsset,
  DiscoverSkillDirsInput,
  DiscoverSkillDirsResult,
  ImportAssetInput,
  InstallSkillInput,
  InstallSkillBundleInput,
  InstallSkillResult,
  Integration,
  MigrateAgentsSkillsResult,
  SetupGuide,
  UpdateSkillsResult,
  ValidationResult,
  AiSettingsPublic,
  HubSettings,
  UpdateAiSettingsInput,
  UpdateHubSettingsInput,
  CheckSkillUpdatesResult,
  HubIssuesResult,
  SkillCheckItemResult,
  SkillUpstreamDirsResult,
  DraftAssetInput,
  DraftAssetResult,
  DraftPromptInput,
  DraftPromptResult,
  ClassifyAssetInput,
  ClassifyAssetResult,
  AuditAssetInput,
  AuditAssetResult,
  ImproveAssetInput,
  ImproveAssetResult,
  SkillFileEntry,
  SkillFileContent,
  CaptureInput,
  CaptureEvent,
  Contribution,
  ContributionDetail,
  ContributionsRefreshResult,
  FoldArtifact,
  FoldArtifactSummary,
  FoldLearningsInput,
  FoldLearningsResult,
  HealthReport,
  LearningsTimeline,
  ReflectionReport,
  ResolveLearningsInput,
  ResolveLearningsResult,
  ResolveConflictsInput,
  SyncConnectInput,
  SyncStatus,
  CatalogResult,
  InstallCatalogEntryInput,
  ScanCatalogEntryInput,
  ScanCatalogEntryResult,
  InstallCatalogEntryResult,
  RescanAssetsResult,
  ScanSkillSourceInput,
  ScanSkillSourceResult
} from '@/types';

import { getJson, sendJson } from './http';

/** Asset names come from files on disk (imports keep spaces, `#`, …), so encode them. */
function assetUrl(kind: string, name: string): string {
  return `/api/library/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`;
}

// Overview API
export const overviewApi = {
  get: () => getJson<Overview>('/api/overview')
};

// Validate API
export const validateApi = {
  run: () => getJson<ValidationResult>('/api/validate')
};

// Issues API — every known hub problem, errors first
export const issuesApi = {
  get: () => getJson<HubIssuesResult>('/api/issues')
};

// Health API — per-subsystem status board; issues arrive grouped per subsystem
export const healthApi = {
  get: () => getJson<HealthReport>('/api/health')
};

// Library API
export const libraryApi = {
  getAll: () => getJson<AssetRecord[]>('/api/library'),
  getByKindAndName: (kind: string, name: string) =>
    getJson<AssetDetail>(assetUrl(kind, name)),
  create: (data: { kind: string; name: string; content: string }) =>
    sendJson<AssetDetail>('/api/library', 'POST', data),
  update: (kind: string, name: string, data: { content: string }) =>
    sendJson<AssetDetail>(assetUrl(kind, name), 'PUT', data),
  rename: (kind: string, name: string, data: { name: string }) =>
    sendJson<AssetDetail>(`${assetUrl(kind, name)}/rename`, 'POST', data),
  convert: (kind: string, name: string, data: { toKind: string; name?: string }) =>
    sendJson<AssetDetail>(`${assetUrl(kind, name)}/convert`, 'POST', data),
  delete: (kind: string, name: string) =>
    sendJson<{ ok: true }>(assetUrl(kind, name), 'DELETE'),
  discover: () => getJson<DiscoveredAsset[]>('/api/library/discover'),
  import: (data: ImportAssetInput) =>
    sendJson<AssetDetail>('/api/library/import', 'POST', data),
  installSkill: (data: InstallSkillInput) =>
    sendJson<InstallSkillResult>('/api/library/skills/install', 'POST', data),
  installSkillBundle: (data: InstallSkillBundleInput) =>
    sendJson<InstallSkillResult>('/api/library/skills/install-bundle', 'POST', data),
  discoverSkillDirs: (data: DiscoverSkillDirsInput) =>
    sendJson<DiscoverSkillDirsResult>('/api/library/skills/discover-dirs', 'POST', data),
  checkSkillUpdates: (options: { name?: string; force?: boolean } = {}) =>
    sendJson<CheckSkillUpdatesResult>('/api/library/skills/check-updates', 'POST', options),
  getSkillUpstreamDirs: (name: string) =>
    getJson<SkillUpstreamDirsResult>(`/api/library/skills/${encodeURIComponent(name)}/upstream-dirs`),
  relinkSkill: (name: string, subdir: string) =>
    sendJson<InstallSkillResult>(`/api/library/skills/${encodeURIComponent(name)}/relink`, 'POST', { subdir }),
  unlinkSkill: (name: string, options: { reason?: 'source-missing' | 'manual' } = {}) =>
    sendJson<{ ok: true }>(`/api/library/skills/${encodeURIComponent(name)}/unlink`, 'POST', options),
  forkSkill: (data: { kind?: AssetKind; name: string; as?: string }) =>
    sendJson<AssetDetail>('/api/library/skills/fork', 'POST', data),
  scanSkillSource: (data: ScanSkillSourceInput) =>
    sendJson<ScanSkillSourceResult>('/api/library/skills/scan-source', 'POST', data),
  updateSkills: (data: { name?: string; force?: boolean; allowUnsafe?: boolean } = {}) =>
    sendJson<UpdateSkillsResult>('/api/library/skills/update', 'POST', data),
  getSkillFiles: (name: string) =>
    getJson<{ files: SkillFileEntry[] }>(`/api/library/skills/${encodeURIComponent(name)}/files`),
  getSkillFile: (name: string, path: string) =>
    getJson<SkillFileContent>(
      `/api/library/skills/${encodeURIComponent(name)}/files/${path.split('/').map(encodeURIComponent).join('/')}`
    ),
  migrateAgentsSkills: (data: { lockPath?: string; force?: boolean } = {}) =>
    sendJson<MigrateAgentsSkillsResult>('/api/library/skills/migrate-agents', 'POST', data)
};

export type { InstallSkillResult, UpdateSkillsResult, MigrateAgentsSkillsResult, CheckSkillUpdatesResult, SkillCheckItemResult, ScanSkillSourceResult };

// Catalog API: curated pointer index of community assets; install reuses the git install flow
export const catalogApi = {
  getAll: (options: { refresh?: boolean } = {}) =>
    getJson<CatalogResult>(`/api/catalog${options.refresh ? '?refresh=true' : ''}`),
  install: (data: InstallCatalogEntryInput) =>
    sendJson<InstallCatalogEntryResult>('/api/catalog/install', 'POST', data),
  /** Pre-install security scan: clones the upstream source and returns the gate verdict. */
  scan: (data: ScanCatalogEntryInput) =>
    sendJson<ScanCatalogEntryResult>('/api/catalog/scan', 'POST', data)
};

// Analysis API — persisted library analysis report + per-item status
export const analysisApi = {
  get: () => getJson<AnalysisReport | null>('/api/analysis'),
  save: (data: SaveAnalysisInput) => sendJson<AnalysisReport>('/api/analysis', 'PUT', data),
  setItemStatus: (data: UpdateAnalysisItemInput) =>
    sendJson<AnalysisReport>('/api/analysis/items', 'PATCH', data)
};

// Security API — re-scan installed assets; blocked installs return 403 + scan on all install endpoints
export const securityApi = {
  rescan: (data: { kind?: string; name?: string } = {}) =>
    sendJson<RescanAssetsResult>('/api/security/rescan', 'POST', data),
  removeScan: (kind: string, name: string) =>
    sendJson<{ ok: true }>(
      `/api/security/scans/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`,
      'DELETE'
    )
};

export type { RescanAssetsResult };

// Integrations API
export const integrationsApi = {
  getAll: () => getJson<Integration[]>('/api/integrations'),
  setup: () => sendJson<Integration[]>('/api/integrations/setup', 'POST'),
  retrySync: () => sendJson<{ remaining: number }>('/api/integrations/retry-sync', 'POST')
};

// Sync API — GitHub-backed cloud backup of the hub folder
export const syncApi = {
  status: () => getJson<SyncStatus>('/api/sync/status'),
  connect: (data: SyncConnectInput) => sendJson<SyncStatus>('/api/sync/connect', 'POST', data),
  disconnect: () => sendJson<SyncStatus>('/api/sync/disconnect', 'POST'),
  now: () => sendJson<SyncStatus>('/api/sync/now', 'POST'),
  resolve: (data: ResolveConflictsInput) => sendJson<SyncStatus>('/api/sync/resolve', 'POST', data)
};

// Setup API
export const setupApi = {
  getGuide: () => getJson<SetupGuide>('/api/setup')
};

// Learnings API
export const learningsApi = {
  getTimeline: () => getJson<LearningsTimeline>('/api/learnings'),
  getReflection: () => getJson<ReflectionReport>('/api/learnings/reflect'),
  capture: (data: CaptureInput) =>
    sendJson<CaptureEvent>('/api/learnings/capture', 'POST', data),
  resolveSkill: (data: ResolveLearningsInput) =>
    sendJson<ResolveLearningsResult>('/api/learnings/resolve', 'POST', data),
  fold: (data: FoldLearningsInput = {}) =>
    sendJson<FoldLearningsResult>('/api/learnings/fold', 'POST', data),
  getFolds: () => getJson<FoldArtifactSummary[]>('/api/learnings/folds'),
  getFold: (date: string, skill: string) =>
    getJson<FoldArtifact>(`/api/learnings/folds/${encodeURIComponent(date)}/${encodeURIComponent(skill)}`)
};

// Contributions API — upstream PRs prepared from fold artifacts
export const contributionsApi = {
  list: () => getJson<Contribution[]>('/api/contributions'),
  get: (date: string, skill: string) =>
    getJson<ContributionDetail>(`/api/contributions/${encodeURIComponent(date)}/${encodeURIComponent(skill)}`),
  refresh: () => sendJson<ContributionsRefreshResult>('/api/contributions/refresh', 'POST')
};

export type { CaptureEvent };

// Hub-level feature switches
export const hubSettingsApi = {
  get: () => getJson<HubSettings>('/api/settings/hub'),
  update: (data: UpdateHubSettingsInput) =>
    sendJson<HubSettings>('/api/settings/hub', 'PUT', data)
};

export type { HubSettings, UpdateHubSettingsInput };

// AI settings + prompt drafting
export const aiSettingsApi = {
  get: () => getJson<AiSettingsPublic>('/api/settings/ai'),
  update: (data: UpdateAiSettingsInput) =>
    sendJson<AiSettingsPublic>('/api/settings/ai', 'PUT', data),
  draftPrompt: (data: DraftAssetInput) =>
    sendJson<DraftAssetResult>('/api/ai/draft-prompt', 'POST', data),
  classifyAsset: (data: ClassifyAssetInput) =>
    sendJson<ClassifyAssetResult>('/api/ai/classify-asset', 'POST', data),
  auditAsset: (data: AuditAssetInput) =>
    sendJson<AuditAssetResult>('/api/ai/audit-asset', 'POST', data),
  improveAsset: (data: ImproveAssetInput) =>
    sendJson<ImproveAssetResult>('/api/ai/improve-asset', 'POST', data)
};

export type {
  AiSettingsPublic,
  UpdateAiSettingsInput,
  DraftAssetInput,
  DraftAssetResult,
  DraftPromptInput,
  DraftPromptResult,
  ClassifyAssetInput,
  ClassifyAssetResult,
  AuditAssetInput,
  AuditAssetResult,
  ImproveAssetInput,
  ImproveAssetResult
};
