import { useState } from 'react';
import { ChevronDown, ListFilter, Search, Plus, Sparkles, Download, ScanSearch, X } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type {
  AssetSortOption,
  AssetStatusFilter,
  AssetTimeFilter,
  FilterKind,
  OwnershipFilter
} from '@/types';
import {
  assetSorts,
  ASSET_SORT_LABELS,
  assetStatuses,
  ASSET_STATUS_LABELS,
  assetTimeFilters,
  ASSET_TIME_LABELS,
  parseSortParam,
  parseStatusParam,
  parseTimeFilterParam
} from './asset-helpers';

import { SkillUpdateMenu, type SkillUpdateItem } from './SkillUpdateMenu';

interface LibraryToolbarProps {
  assetCount: number;
  filterKind: FilterKind;
  isCompact: boolean;
  view: 'assets' | 'review';
  reviewOpenCount: number;
  onViewChange: (view: 'assets' | 'review') => void;
  ownership: OwnershipFilter;
  searchQuery: string;
  onOwnershipChange: (value: OwnershipFilter) => void;
  onSearchQueryChange: (value: string) => void;
  sort: AssetSortOption;
  onSortChange: (value: AssetSortOption) => void;
  status: AssetStatusFilter;
  onStatusChange: (value: AssetStatusFilter) => void;
  time: AssetTimeFilter;
  onTimeChange: (value: AssetTimeFilter) => void;
  onResetFilters?: () => void;
  onCreate: () => void;
  onInstall: () => void;
  onDiscover: () => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
  onUpdateSkills: () => void;
  onUpdateSkill: (name: string) => void;
  isUpdatingSkills: boolean;
  skillUpdateItems?: SkillUpdateItem[];
}

export function LibraryToolbar({
  assetCount,
  filterKind,
  isCompact,
  view,
  reviewOpenCount,
  onViewChange,
  ownership,
  searchQuery,
  onOwnershipChange,
  onSearchQueryChange,
  sort,
  onSortChange,
  status,
  onStatusChange,
  time,
  onTimeChange,
  onResetFilters,
  onCreate,
  onInstall,
  onDiscover,
  onAnalyze,
  isAnalyzing,
  onUpdateSkills,
  onUpdateSkill,
  isUpdatingSkills,
  skillUpdateItems = []
}: LibraryToolbarProps) {
  const showSkillActions = filterKind === 'skills';
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    ownership !== 'all' ||
    sort !== 'default' ||
    status !== 'all' ||
    time !== 'all';
  const secondaryFilterCount =
    Number(sort !== 'default') + Number(status !== 'all') + Number(time !== 'all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <div className="grid min-w-0 shrink-0 gap-3 pb-4">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Assets</h1>
          <Badge variant="default">{assetCount}</Badge>
        </div>

        <TooltipProvider>
          <div className="flex shrink-0 items-center gap-2">
            {isCompact ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button aria-label="Create asset" onClick={onCreate} size="icon-sm">
                      <Plus className="size-4" />
                    </Button>
                  }
                />
                <TooltipContent>Create asset</TooltipContent>
              </Tooltip>
            ) : (
              <Button className="w-fit" onClick={onCreate} size="sm">
                <Plus className="size-4" />
                <span className="hidden sm:inline">Create</span>
              </Button>
            )}

            {showSkillActions ? (
              <>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        aria-label="Install skill"
                        onClick={onInstall}
                        size="icon-sm"
                        variant="secondary"
                      >
                        <Download className="size-4" />
                      </Button>
                    }
                  />
                  <TooltipContent>Install skill</TooltipContent>
                </Tooltip>

                <SkillUpdateMenu
                  isCompact={isCompact}
                  isUpdatingSkills={isUpdatingSkills}
                  items={skillUpdateItems}
                  onUpdateSkill={onUpdateSkill}
                  onUpdateSkills={onUpdateSkills}
                />
              </>
            ) : null}

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={isAnalyzing ? 'Analyzing assets' : 'Analyze assets'}
                    onClick={onAnalyze}
                    size="icon-sm"
                    variant="secondary"
                  >
                    <ScanSearch className={cn('size-4', isAnalyzing && 'animate-pulse')} />
                  </Button>
                }
              />
              <TooltipContent>{isAnalyzing ? 'Analyzing…' : 'Analyze'}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button aria-label="Discover" onClick={onDiscover} size="icon-sm" variant="secondary">
                    <Sparkles className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Discover</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>

      <div
        className={cn(
          'flex min-w-0 flex-col gap-3',
          !isCompact && 'lg:flex-row lg:items-center'
        )}
      >
        <Tabs
          className="shrink-0 gap-0"
          onValueChange={(value) => {
            if (value === 'assets' || value === 'review') {
              onViewChange(value);
            }
          }}
          value={view}
        >
          <TabsList aria-label="Library view">
            <TabsTrigger value="assets">Assets</TabsTrigger>
            <TabsTrigger value="review">
              Needs review
              {reviewOpenCount > 0 ? (
                <Badge className="ml-1.5 px-1.5 py-0" variant="accent">
                  {reviewOpenCount}
                </Badge>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {view === 'assets' ? (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search assets"
              className="h-9 pl-9"
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder="Search name, path, or author"
              value={searchQuery}
            />
          </div>
        ) : null}
      </div>

      {view === 'assets' ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Tabs
            className={cn('shrink-0 gap-0', isCompact ? 'w-full sm:w-auto' : 'w-full sm:w-auto')}
            onValueChange={(value) => {
              if (value === 'all' || value === 'editable' || value === 'upstream') {
                onOwnershipChange(value);
              }
            }}
            value={ownership}
          >
            <TabsList aria-label="Filter by ownership" className="w-full sm:w-auto">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="editable">Editable</TabsTrigger>
              <TabsTrigger value="upstream">Upstream</TabsTrigger>
            </TabsList>
          </Tabs>

          {isCompact ? (
            <>
              <Button
                aria-expanded={filtersOpen}
                className={cn(
                  'h-9 gap-1.5 px-2.5 text-xs',
                  filtersOpen || secondaryFilterCount > 0
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => setFiltersOpen((open) => !open)}
                size="sm"
                type="button"
                variant="ghost"
              >
                <ListFilter className="size-3.5" />
                Filters
                {secondaryFilterCount > 0 ? (
                  <Badge className="px-1.5 py-0" variant="accent">
                    {secondaryFilterCount}
                  </Badge>
                ) : null}
                <ChevronDown
                  aria-hidden
                  className={cn('size-3.5 transition-transform', filtersOpen && 'rotate-180')}
                />
              </Button>
            </>
          ) : (
            <>
              <Select
                aria-label="Sort assets"
                className="w-full shrink-0 sm:w-44"
                onChange={(event) => onSortChange(parseSortParam(event.target.value))}
                value={sort}
              >
                {assetSorts.map((value) => (
                  <option key={value} value={value}>
                    {ASSET_SORT_LABELS[value]}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by status"
                className="w-full shrink-0 sm:w-40"
                onChange={(event) => onStatusChange(parseStatusParam(event.target.value))}
                value={status}
              >
                {assetStatuses.map((value) => (
                  <option key={value} value={value}>
                    {ASSET_STATUS_LABELS[value]}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by time"
                className="w-full shrink-0 sm:w-36"
                onChange={(event) => onTimeChange(parseTimeFilterParam(event.target.value))}
                value={time}
              >
                {assetTimeFilters.map((value) => (
                  <option key={value} value={value}>
                    {ASSET_TIME_LABELS[value]}
                  </option>
                ))}
              </Select>
            </>
          )}

          {hasActiveFilters && onResetFilters ? (
            <Button
              className="h-9 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              onClick={onResetFilters}
              size="sm"
              type="button"
              variant="ghost"
            >
              <X className="size-3.5" />
              Reset
            </Button>
          ) : null}
        </div>
      ) : null}

      {view === 'assets' && isCompact && filtersOpen ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Select
            aria-label="Sort assets"
            className="w-full shrink-0 sm:w-44"
            onChange={(event) => onSortChange(parseSortParam(event.target.value))}
            value={sort}
          >
            {assetSorts.map((value) => (
              <option key={value} value={value}>
                {ASSET_SORT_LABELS[value]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by status"
            className="w-full shrink-0 sm:w-40"
            onChange={(event) => onStatusChange(parseStatusParam(event.target.value))}
            value={status}
          >
            {assetStatuses.map((value) => (
              <option key={value} value={value}>
                {ASSET_STATUS_LABELS[value]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by time"
            className="w-full shrink-0 sm:w-36"
            onChange={(event) => onTimeChange(parseTimeFilterParam(event.target.value))}
            value={time}
          >
            {assetTimeFilters.map((value) => (
              <option key={value} value={value}>
                {ASSET_TIME_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
    </div>
  );
}
