import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { contributionsApi, errorMessage } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import type { Contribution, ContributionState } from '@/types';

const VISIBLE_CONTRIBUTION_COUNT = 8;

const STATE_VARIANT: Record<ContributionState, 'accent' | 'success' | 'warning' | 'destructive' | 'default'> = {
  prepared: 'default',
  awaiting: 'warning',
  open: 'accent',
  merged: 'success',
  closed: 'destructive'
};

const STATE_LABEL: Record<ContributionState, string> = {
  prepared: 'prepared',
  awaiting: 'awaiting',
  open: 'open',
  merged: 'merged',
  closed: 'rejected'
};

/** Upstream contributions prepared from folds, with live PR state via Refresh. */
export function ContributionsCard() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Contribution | null>(null);
  const [expanded, setExpanded] = useState(false);

  const contributions = useQuery({
    queryKey: queryKeys.contributions,
    queryFn: () => contributionsApi.list()
  });

  const detail = useQuery({
    queryKey: [...queryKeys.contributions, selected?.date, selected?.skill],
    queryFn: () => contributionsApi.get(selected!.date, selected!.skill),
    enabled: selected !== null
  });

  const refresh = useMutation({
    mutationFn: () => contributionsApi.refresh(),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.contributions });
      for (const error of result.errors) {
        toast.error(error);
      }
    },
    onError: (error) => toast.error(errorMessage(error, 'Unable to refresh PR states'))
  });

  const items = contributions.data ?? [];
  if (contributions.isLoading || items.length === 0) {
    return null;
  }

  const hasMore = items.length > VISIBLE_CONTRIBUTION_COUNT;
  const visible = expanded ? items : items.slice(0, VISIBLE_CONTRIBUTION_COUNT);
  const pendingCount = items.filter((item) => item.state === 'open').length;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <CardTitle>Upstream contributions</CardTitle>
            <p className="text-xs text-muted-foreground">
              Improvements packaged for upstream skill repos. Submit with `chain contribute`;
              {pendingCount > 0 ? ` ${pendingCount} PR${pendingCount === 1 ? '' : 's'} awaiting review.` : ''}
            </p>
          </div>
          <Button
            aria-label="Refresh PR states"
            loading={refresh.isPending}
            onClick={() => refresh.mutate()}
            size="sm"
            variant="ghost"
          >
            <RefreshCw aria-hidden="true" className={cn('size-3.5', refresh.isPending ? 'animate-spin' : '')} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2">
          <ul className="grid gap-2">
            {visible.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
                key={`${item.date}/${item.skill}`}
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{item.skill}</span>
                  <Badge variant={STATE_VARIANT[item.state]}>{STATE_LABEL[item.state]}</Badge>
                  {item.repo ? (
                    <span className="text-xs text-muted-foreground">→ {item.repo}</span>
                  ) : null}
                  <span className="text-xs text-muted-foreground">{item.date}</span>
                </div>
                <div className="flex items-center gap-1">
                  {item.prUrl ? (
                    <a
                      className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      href={item.prUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      PR
                      <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  ) : item.issueUrl ? (
                    <a
                      className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      href={item.issueUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Issue
                      <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  ) : item.compareUrl ? (
                    <a
                      className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      href={item.compareUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Create PR
                      <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  ) : null}
                  <Button onClick={() => setSelected(item)} size="sm" variant="ghost">
                    View
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {hasMore ? (
            <Button
              aria-expanded={expanded}
              className="w-full"
              onClick={() => setExpanded((value) => !value)}
              size="sm"
              variant="ghost"
            >
              {expanded ? 'Show fewer' : `Show all ${items.length} contributions`}
              <ChevronDown
                aria-hidden="true"
                className={cn('size-3.5 transition-transform', expanded ? 'rotate-180' : '')}
              />
            </Button>
          ) : null}
        </div>
      </CardContent>
      <Dialog onOpenChange={(open) => !open && setSelected(null)} open={selected !== null}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {selected?.skill} · {selected?.date}
            </DialogTitle>
            <DialogDescription>Contribution draft, read-only review.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {detail.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : detail.isError ? (
              <p className="text-sm text-destructive-foreground">Unable to load the contribution.</p>
            ) : (
              <pre className="max-h-[60vh] overflow-y-auto rounded-xl border border-border bg-muted/40 p-3 font-mono text-xs leading-5 whitespace-pre-wrap">
                {detail.data?.content}
              </pre>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
