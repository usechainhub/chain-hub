import { isEditableHubAsset } from '@chain-hub/contracts';
import {
  AgentsKindIcon,
  HooksKindIcon,
  McpKindIcon,
  PromptsKindIcon,
  RulesKindIcon,
  SkillsKindIcon,
  WorkflowsKindIcon,
  type AssetKindIcon
} from '@/components/ui/asset-kind-icons';
import { ASSET_KINDS } from '@/lib/constants';
import type {
  AssetKind,
  AssetRecord,
  AssetSortOption,
  AssetStatusFilter,
  AssetTimeFilter,
  DiscoveredAsset,
  FilterKind,
  OwnershipFilter,
  SkillLockEntry
} from '@/types';

export const assetSorts = ['default', 'active', 'newest', 'name', 'name-desc'] as const;

export const ASSET_SORT_LABELS = {
  default: 'Default order',
  active: 'Recently updated',
  newest: 'Recently added',
  name: 'Name (A–Z)',
  'name-desc': 'Name (Z–A)'
} as const satisfies Record<AssetSortOption, string>;

export const assetStatuses = ['all', 'updates', 'issues'] as const;

export const ASSET_STATUS_LABELS = {
  all: 'All status',
  updates: 'Updates available',
  issues: 'Needs attention'
} as const satisfies Record<AssetStatusFilter, string>;

export const assetTimeFilters = ['all', '7d', '30d'] as const;

export const ASSET_TIME_LABELS = {
  all: 'All time',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days'
} as const satisfies Record<AssetTimeFilter, string>;

export function parseSortParam(value: string | null): AssetSortOption {
  if (value && (assetSorts as readonly string[]).includes(value)) {
    return value as AssetSortOption;
  }
  return 'default';
}

export function parseStatusParam(value: string | null): AssetStatusFilter {
  if (value && (assetStatuses as readonly string[]).includes(value)) {
    return value as AssetStatusFilter;
  }
  return 'all';
}

export function parseTimeFilterParam(value: string | null): AssetTimeFilter {
  if (value && (assetTimeFilters as readonly string[]).includes(value)) {
    return value as AssetTimeFilter;
  }
  return 'all';
}

export interface FilterLibraryAssetsOptions {
  sort?: AssetSortOption;
  status?: AssetStatusFilter;
  timeFilter?: AssetTimeFilter;
  skillUpdates?: Map<string, boolean>;
  referenceDate?: Date;
}

export function parseKindParam(value: string | null): FilterKind {
  if (value !== null && (ASSET_KINDS as readonly string[]).includes(value)) {
    return value as AssetKind;
  }
  return '__all__';
}

/** Deep link `?kind=<kind>&asset=<name>` opens that asset's detail panel. */
export function parseSelectedAssetParams(
  kind: string | null,
  asset: string | null
): { kind: AssetKind; name: string } | null {
  const parsedKind = parseKindParam(kind);
  const name = asset?.trim();
  if (parsedKind === '__all__' || !name) {
    return null;
  }
  return { kind: parsedKind, name };
}

export function parseOwnershipParam(value: string | null): OwnershipFilter {
  if (value === 'editable' || value === 'upstream') {
    return value;
  }
  return 'all';
}

export function filterLibraryAssets(
  assets: AssetRecord[],
  filterKind: FilterKind,
  searchQuery: string,
  ownership: OwnershipFilter = 'all',
  options?: FilterLibraryAssetsOptions
): AssetRecord[] {
  const query = searchQuery.trim().toLowerCase();
  const sort = options?.sort ?? 'default';
  const status = options?.status ?? 'all';
  const timeFilter = options?.timeFilter ?? 'all';
  const skillUpdates = options?.skillUpdates;
  const now = options?.referenceDate ?? new Date();

  const filtered = assets.filter((asset) => {
    const matchesKind = filterKind === '__all__' || asset.kind === filterKind;
    const matchesQuery =
      query.length === 0 ||
      `${asset.name} ${asset.relativePath} ${asset.kind} ${asset.author ?? ''}`
        .toLowerCase()
        .includes(query);
    const editable = isEditableHubAsset(asset);
    const matchesOwnership =
      ownership === 'all' ||
      (ownership === 'editable' && editable) ||
      (ownership === 'upstream' && !editable);

    let matchesStatus = true;
    if (status === 'updates') {
      matchesStatus = Boolean(skillUpdates?.get(asset.name));
    } else if (status === 'issues') {
      const hasCompatIssues = (asset.compatIssues ?? []).some((issue) => issue.severity === 'error');
      const hasSourceIssue = Boolean(asset.provenance?.lastCheckError || asset.provenance?.lastUpdateError);
      const isUnlinked = Boolean(asset.provenance?.unlinkedAt);
      const hasSecurityIssue = asset.securityScan?.verdict === 'fail' || asset.securityScan?.verdict === 'warn';
      matchesStatus = hasCompatIssues || hasSourceIssue || isUnlinked || hasSecurityIssue;
    }

    let matchesTime = true;
    if (timeFilter !== 'all') {
      const assetTime = new Date(asset.updatedAt).getTime();
      const cutoffDays = timeFilter === '7d' ? 7 : 30;
      const cutoffTime = now.getTime() - cutoffDays * 24 * 60 * 60 * 1000;
      matchesTime = !Number.isNaN(assetTime) && assetTime >= cutoffTime;
    }

    return matchesKind && matchesQuery && matchesOwnership && matchesStatus && matchesTime;
  });

  if (sort === 'default') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'active': {
        const timeA = new Date(a.updatedAt).getTime() || 0;
        const timeB = new Date(b.updatedAt).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return a.name.localeCompare(b.name);
      }
      case 'newest': {
        const timeA = new Date(a.provenance?.installedAt ?? a.updatedAt).getTime() || 0;
        const timeB = new Date(b.provenance?.installedAt ?? b.updatedAt).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return a.name.localeCompare(b.name);
      }
      case 'name':
        return a.name.localeCompare(b.name);
      case 'name-desc':
        return b.name.localeCompare(a.name);
      default:
        return 0;
    }
  });
}

export function groupAssetsByKind(assets: AssetRecord[]): Record<string, AssetRecord[]> {
  const grouped = assets.reduce<Record<string, AssetRecord[]>>((accumulator, asset) => {
    accumulator[asset.kind] ??= [];
    accumulator[asset.kind].push(asset);
    return accumulator;
  }, {});

  const ordered: Record<string, AssetRecord[]> = {};
  for (const kind of ASSET_KINDS) {
    if (grouped[kind]) {
      ordered[kind] = grouped[kind];
    }
  }
  for (const kind of Object.keys(grouped)) {
    if (!ordered[kind]) {
      ordered[kind] = grouped[kind];
    }
  }
  return ordered;
}

export function groupDiscoveredByEditor(candidates: DiscoveredAsset[]): Record<string, DiscoveredAsset[]> {
  return candidates.reduce<Record<string, DiscoveredAsset[]>>((accumulator, candidate) => {
    accumulator[candidate.editorLabel] ??= [];
    accumulator[candidate.editorLabel].push(candidate);
    return accumulator;
  }, {});
}

export const KIND_META: Record<AssetKind, { label: string; plural: string; icon: AssetKindIcon }> = {
  skills: { label: 'Skill', plural: 'Skills', icon: SkillsKindIcon },
  agents: { label: 'Agent', plural: 'Agents', icon: AgentsKindIcon },
  workflows: { label: 'Workflow', plural: 'Workflows', icon: WorkflowsKindIcon },
  rules: { label: 'Rule', plural: 'Rules', icon: RulesKindIcon },
  prompts: { label: 'Prompt', plural: 'Prompts', icon: PromptsKindIcon },
  mcp: { label: 'MCP', plural: 'MCP', icon: McpKindIcon },
  hooks: { label: 'Hook', plural: 'Hooks', icon: HooksKindIcon }
};

export function resolveKindMeta(kind: string): { label: string; plural: string; icon: AssetKindIcon } {
  if (kind === 'skills' || kind === 'agents' || kind === 'workflows' || kind === 'rules' || kind === 'prompts' || kind === 'mcp' || kind === 'hooks') {
    return KIND_META[kind];
  }
  return KIND_META.skills;
}

export function formatSkillSource(provenance: SkillLockEntry | null | undefined): string {
  if (!provenance) {
    return 'Local hub (no lock entry)';
  }

  if (provenance.source.startsWith('upload://')) {
    return 'Uploaded via dashboard';
  }

  if (provenance.source.startsWith('hub://')) {
    return `Hub folder · ${provenance.source.slice('hub://'.length)}`;
  }

  if (provenance.sourceType === 'git') {
    return provenance.subdir ? `${provenance.source} · ${provenance.subdir}` : provenance.source;
  }

  return provenance.source;
}

export function formatSkillSourceType(provenance: SkillLockEntry | null | undefined): string {
  if (!provenance) {
    return 'local';
  }
  if (provenance.source.startsWith('upload://')) {
    return 'upload';
  }
  if (provenance.source.startsWith('hub://')) {
    return 'hub';
  }
  return provenance.sourceType;
}

/** Strip leading YAML frontmatter so clipboard paste is usable prompt body. */
export function stripYamlFrontmatter(content: string): string {
  const trimmed = content.trimStart();
  if (!trimmed.startsWith('---')) {
    return content;
  }

  const fenceEnd = trimmed.indexOf('\n---', 3);
  if (fenceEnd === -1) {
    return content;
  }

  const afterFence = trimmed.slice(fenceEnd + 4);
  return afterFence.replace(/^\r?\n/, '');
}

/** Text ready to paste into a chat — prompts drop frontmatter; other kinds copy as-is. */
export function contentForClipboard(content: string, kind: AssetKind): string {
  if (kind === 'prompts') {
    return stripYamlFrontmatter(content);
  }
  return content;
}
