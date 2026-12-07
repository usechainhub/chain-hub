import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/format-time';
import { isUpstreamOwnedSkill } from '@/lib/skill-ownership';
import { cn } from '@/lib/utils';
import type { AssetRecord } from '@/types';
import { formatSkillSource, formatSkillSourceType, resolveKindMeta } from './asset-helpers';

interface AssetCardProps {
  asset: AssetRecord;
  selected: boolean;
  compact?: boolean;
  onSelect: () => void;
  updateAvailable?: boolean;
}

export function AssetCard({ asset, selected, compact = false, onSelect, updateAvailable = false }: AssetCardProps) {
  const meta = resolveKindMeta(asset.kind);
  const Icon = meta.icon;
  const showsSource = asset.kind === 'skills' || Boolean(asset.provenance);
  const sourceLabel = showsSource ? formatSkillSource(asset.provenance) : null;
  const upstreamOwned = isUpstreamOwnedSkill(asset.provenance ?? null);
  const hasCompatError = (asset.compatIssues ?? []).some((issue) => issue.severity === 'error');
  const hasSourceIssue = Boolean(asset.provenance?.lastCheckError || asset.provenance?.lastUpdateError);
  const isUnlinked = Boolean(asset.provenance?.unlinkedAt);

  return (
    <button
      className={cn(
        'group relative grid w-full min-w-0 gap-3 rounded-xl border border-border bg-card text-left shadow-card transition-colors',
        'hover:border-primary/25 hover:bg-muted/50',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        selected && 'border-primary/40 bg-primary/5 ring-1 ring-primary/15',
        compact ? 'gap-2 p-3' : 'p-4'
      )}
      onClick={onSelect}
      type="button"
    >
      <div className="flex min-w-0 items-start gap-3">
        <Icon
          aria-hidden="true"
          className={cn('mt-0.5 size-4 shrink-0 transition-colors', selected ? 'text-primary-strong' : 'text-muted-foreground')}
        />
        <div className="grid min-w-0 flex-1 gap-1 overflow-hidden">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 truncate text-sm font-medium text-foreground">{asset.name}</span>
            <Badge variant="accent">{meta.label}</Badge>
            {showsSource ? (
              <Badge variant="default">{formatSkillSourceType(asset.provenance)}</Badge>
            ) : null}
            {upstreamOwned ? <Badge variant="default">Upstream-owned</Badge> : null}
            {updateAvailable ? <Badge variant="accent">Update available</Badge> : null}
            {hasCompatError ? <Badge variant="warning">Missing description</Badge> : null}
            {hasSourceIssue ? <Badge variant="warning">Source issue</Badge> : null}
            {isUnlinked ? (
              <Badge variant="warning">
                {asset.provenance?.unlinkedReason === 'source-missing' ? 'Source gone' : 'Unlinked'}
              </Badge>
            ) : null}
          </div>
          {compact ? null : (
            <>
              <p className="truncate text-xs text-muted-foreground" title={asset.relativePath}>
                {asset.relativePath}
              </p>
              {asset.author ? (
                <p className="truncate text-xs text-muted-foreground" title={asset.author}>
                  Author · {asset.author}
                </p>
              ) : null}
              {sourceLabel ? (
                <p className="truncate text-xs text-muted-foreground" title={sourceLabel}>
                  Source · {sourceLabel}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Updated {formatDate(asset.updatedAt)}
              </p>
            </>
          )}
        </div>
        {compact ? (
          <time
            className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground"
            dateTime={asset.updatedAt}
          >
            {formatDate(asset.updatedAt)}
          </time>
        ) : null}
      </div>
    </button>
  );
}
