import { useCallback, useEffect } from 'react';
import type { SetURLSearchParams } from 'react-router-dom';

import type {
  AssetKind,
  AssetSortOption,
  AssetStatusFilter,
  AssetTimeFilter,
  OwnershipFilter
} from '@/types';
import {
  parseKindParam,
  parseOwnershipParam,
  parseSelectedAssetParams,
  parseSortParam,
  parseStatusParam,
  parseTimeFilterParam
} from './asset-helpers';

interface SelectedAsset {
  kind: AssetKind;
  name: string;
}

interface UseLibraryFilterParamsOptions {
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  setCreateOpenFromParams: (open: boolean) => void;
  seedCreateDraft: (seed: { name?: string; intent?: string; kind?: AssetKind }) => void;
  setSelected: (asset: SelectedAsset | null) => void;
  setAutoAuditAsset: (name: string | null) => void;
  setFromLearningsAsset: (name: string | null) => void;
  setSearchQuery: (query: string) => void;
  setFilterKind: (kind: AssetKind | '__all__') => void;
  setOwnership: (ownership: OwnershipFilter) => void;
  setSort: (sort: AssetSortOption) => void;
  setStatus: (status: AssetStatusFilter) => void;
  setTime: (time: AssetTimeFilter) => void;
}

/**
 * Synchronizes Library filter and deep-link query params with local view state.
 */
export function useLibraryFilterParams({
  searchParams,
  setSearchParams,
  setCreateOpenFromParams,
  seedCreateDraft,
  setSelected,
  setAutoAuditAsset,
  setFromLearningsAsset,
  setSearchQuery,
  setFilterKind,
  setOwnership,
  setSort,
  setStatus,
  setTime
}: UseLibraryFilterParamsOptions) {
  useEffect(() => {
    setCreateOpenFromParams(searchParams.get('create') === '1');
    setFilterKind(parseKindParam(searchParams.get('kind')));
    setOwnership(parseOwnershipParam(searchParams.get('ownership')));
    setSort(parseSortParam(searchParams.get('sort')));
    setStatus(parseStatusParam(searchParams.get('status')));
    setTime(parseTimeFilterParam(searchParams.get('time')));

    // Deep-link into the create flow: ?create=1&name=<slug>&intent=<text> seeds the draft,
    // e.g. from Learnings when a topic's reports have no skill yet.
    const seedName = searchParams.get('name');
    const seedIntent = searchParams.get('intent');
    if (searchParams.get('create') === '1' && (seedName || seedIntent)) {
      const parsedKind = parseKindParam(searchParams.get('kind'));
      seedCreateDraft({
        name: seedName ?? undefined,
        intent: seedIntent ?? undefined,
        kind: parsedKind === '__all__' ? undefined : parsedKind
      });
      const next = new URLSearchParams(searchParams);
      next.delete('name');
      next.delete('intent');
      setSearchParams(next, { replace: true });
      return;
    }

    const linkedAsset = parseSelectedAssetParams(searchParams.get('kind'), searchParams.get('asset'));
    if (linkedAsset) {
      setSelected(linkedAsset);
      if (searchParams.get('audit') === '1') {
        setAutoAuditAsset(linkedAsset.name);
      }
      if (searchParams.get('from') === 'learnings') {
        setFromLearningsAsset(linkedAsset.name);
      }
      // Consume the deep link so closing the panel does not reopen it on the next param change.
      const next = new URLSearchParams(searchParams);
      next.delete('asset');
      next.delete('audit');
      next.delete('from');
      setSearchParams(next, { replace: true });
    }
  }, [
    searchParams,
    setCreateOpenFromParams,
    setSearchParams,
    setSelected,
    setAutoAuditAsset,
    setFromLearningsAsset,
    setFilterKind,
    setOwnership,
    setSort,
    setStatus,
    setTime,
    seedCreateDraft
  ]);

  const updateParam = useCallback(
    (key: string, value: string, defaultValue: string) => {
      const next = new URLSearchParams(searchParams);
      if (value === defaultValue) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const setOwnershipSynced = (nextOwnership: OwnershipFilter) => {
    setOwnership(nextOwnership);
    updateParam('ownership', nextOwnership, 'all');
  };

  const setSortSynced = (nextSort: AssetSortOption) => {
    setSort(nextSort);
    updateParam('sort', nextSort, 'default');
  };

  const setStatusSynced = (nextStatus: AssetStatusFilter) => {
    setStatus(nextStatus);
    updateParam('status', nextStatus, 'all');
  };

  const setTimeSynced = (nextTime: AssetTimeFilter) => {
    setTime(nextTime);
    updateParam('time', nextTime, 'all');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setOwnership('all');
    setSort('default');
    setStatus('all');
    setTime('all');
    const next = new URLSearchParams(searchParams);
    next.delete('ownership');
    next.delete('sort');
    next.delete('status');
    next.delete('time');
    setSearchParams(next, { replace: true });
  };

  return {
    setOwnershipSynced,
    setSortSynced,
    setStatusSynced,
    setTimeSynced,
    resetFilters
  };
}
