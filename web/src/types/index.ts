import type { AssetDetail, AssetKind } from "@chain-hub/contracts";

// Dashboard types: the HTTP contract types from @chain-hub/contracts plus a few UI-only types.
export type {
  AgentsSkillsDrift,
  AiProvider,
  AnalysisEntryInput,
  AnalysisItem,
  AnalysisItemStatus,
  AnalysisItemType,
  AnalysisReport,
  SaveAnalysisInput,
  UpdateAnalysisItemInput,
  AiSettingsPublic,
  AssetCompatIssue,
  AssetDetail,
  AssetKind,
  AssetRecord,
  AuditAssetFinding,
  AuditAssetInput,
  AuditAssetResult,
  CaptureEvent,
  CatalogCategory,
  CatalogEntryResult,
  CatalogKind,
  CatalogResult,
  InstallCatalogEntryInput,
  ScanCatalogEntryInput,
  ScanCatalogEntryResult,
  CaptureEventType,
  CaptureInput,
  Contribution,
  ContributionDetail,
  ContributionState,
  ContributionsRefreshResult,
  CheckSkillUpdatesResult,
  ClassifyAssetInput,
  ClassifyAssetResult,
  DiscoveredAsset,
  DiscoverSkillDirsInput,
  DiscoverSkillDirsResult,
  DraftAssetInput,
  DraftAssetResult,
  DraftPromptInput,
  DraftPromptResult,
  FoldArtifact,
  FoldArtifactSummary,
  FoldLearningsInput,
  FoldLearningsResult,
  FoldSkillOutcome,
  FoldSkillResult,
  HealthMetric,
  HealthReport,
  HealthStatus,
  HealthSubsystem,
  HealthSubsystemId,
  HubIssue,
  HubIssueAction,
  HubIssueKind,
  HubIssuesResult,
  HubSettings,
  ImportAssetInput,
  ImproveAssetInput,
  ImproveAssetResult,
  InstallSkillBundleInput,
  InstallSkillInput,
  InstallSkillResult,
  Integration,
  IntegrationMode,
  LearningsTimeline,
  MigrateAgentsSkillsResult,
  Overview,
  ReflectionReport,
  RelinkSkillInput,
  RescanAssetsResult,
  ResolveConflictsInput,
  ResolveLearningsInput,
  ResolveLearningsResult,
  ScanSkillSourceInput,
  ScanSkillSourceResult,
  SecurityScanRecord,
  SecurityScanReport,
  SetupGuide,
  SetupStep,
  SkillBatchItemResult,
  SkillCheckItemResult,
  SkillFileContent,
  SkillFileEntry,
  SkillLockEntry,
  SkillReflection,
  SkillUpdateStatus,
  SkillUpstreamDirsResult,
  SyncConnectInput,
  SyncStatus,
  UpdateAiSettingsInput,
  UpdateHubSettingsInput,
  UpdateSkillsResult,
  ValidationResult
} from "@chain-hub/contracts";

/** `POST /api/catalog/install` response: the installed asset plus whether it ships scripts. */
export interface InstallCatalogEntryResult {
  asset: AssetDetail;
  scriptsDetected: boolean;
}

/** Library filter chip: all kinds or one specific kind. */
export type FilterKind = AssetKind | "__all__";

/** Library ownership filter: all assets, hub-editable only, or upstream-locked skills. */
export type OwnershipFilter = "all" | "editable" | "upstream";

/** Library sort options. */
export type AssetSortOption = "default" | "active" | "newest" | "name" | "name-desc";

/** Library status filter: all, update available, or needing attention. */
export type AssetStatusFilter = "all" | "updates" | "issues";

/** Library time range filter: all time, past 7 days, past 30 days. */
export type AssetTimeFilter = "all" | "7d" | "30d";

