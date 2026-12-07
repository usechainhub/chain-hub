import type { useMutation } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import type { libraryApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { HubIssue, HubIssueAction } from '@/types';

type NameMutation = ReturnType<typeof useMutation<Awaited<ReturnType<typeof libraryApi.checkSkillUpdates>>, Error, string>>;
type UpdateMutation = ReturnType<typeof useMutation<Awaited<ReturnType<typeof libraryApi.updateSkills>>, Error, string>>;
type UnlinkMutation = ReturnType<typeof useMutation<Awaited<ReturnType<typeof libraryApi.unlinkSkill>>, Error, string>>;
type ImportMutation = ReturnType<typeof useMutation<Awaited<ReturnType<typeof libraryApi.migrateAgentsSkills>>, Error, void>>;
export type RemoveScanMutation = ReturnType<
  typeof useMutation<{ ok: true }, Error, { kind: string; name: string }>
>;

export type RetryEditorSyncMutation = ReturnType<typeof useMutation<{ remaining: number }, Error, void>>;

interface IssueActionsProps {
  issue: HubIssue;
  retryCheck: NameMutation;
  retryUpdate: UpdateMutation;
  unlinkSkill: UnlinkMutation;
  importAgentsSkills: ImportMutation;
  removeScan: RemoveScanMutation;
  retryEditorSync: RetryEditorSyncMutation;
  onRelink: (name: string) => void;
}

function IssueAction({
  issue,
  action,
  retryCheck,
  retryUpdate,
  unlinkSkill,
  importAgentsSkills,
  removeScan,
  retryEditorSync,
  onRelink
}: IssueActionsProps & { action: HubIssueAction }) {
  const name = issue.assetName ?? '';
  switch (action) {
    case 'remove-scan':
      return issue.assetKind && issue.assetName ? (
        <Button
          key={action}
          loading={
            removeScan.isPending &&
            removeScan.variables?.kind === issue.assetKind &&
            removeScan.variables?.name === issue.assetName
          }
          onClick={() => removeScan.mutate({ kind: issue.assetKind!, name: issue.assetName! })}
          size="sm"
          type="button"
          variant="secondary"
        >
          Remove record
        </Button>
      ) : null;
    case 'retry-editor-sync':
      return (
        <Button
          key={action}
          loading={retryEditorSync.isPending}
          onClick={() => retryEditorSync.mutate()}
          size="sm"
          type="button"
          variant="secondary"
        >
          Retry editor update
        </Button>
      );
    case 'retry-check':
      return (
        <Button
          key={action}
          loading={retryCheck.isPending && retryCheck.variables === name}
          onClick={() => retryCheck.mutate(name)}
          size="sm"
          type="button"
          variant="secondary"
        >
          Retry check
        </Button>
      );
    case 'retry-update':
      return (
        <Button
          key={action}
          loading={retryUpdate.isPending && retryUpdate.variables === name}
          onClick={() => retryUpdate.mutate(name)}
          size="sm"
          type="button"
          variant="secondary"
        >
          Retry update
        </Button>
      );
    case 'relink':
      return (
        <Button
          key={action}
          onClick={() => onRelink(name)}
          size="sm"
          type="button"
          variant="secondary"
        >
          Relink…
        </Button>
      );
    case 'unlink':
      return (
        <Button
          key={action}
          loading={unlinkSkill.isPending && unlinkSkill.variables === name}
          onClick={() => unlinkSkill.mutate(name)}
          size="sm"
          type="button"
          variant="ghost"
        >
          Unlink
        </Button>
      );
    case 'open-asset':
      return (
        <Link
          className={cn(buttonVariants({ size: 'sm', variant: 'secondary' }))}
          key={action}
          to={`/library?kind=${issue.assetKind}&asset=${encodeURIComponent(name)}`}
        >
          Open in Library
        </Link>
      );
    case 'import-agents':
      return (
        <Button
          key={action}
          loading={importAgentsSkills.isPending}
          onClick={() => importAgentsSkills.mutate()}
          size="sm"
          type="button"
          variant="secondary"
        >
          Import into Hub
        </Button>
      );
    case 'open-setup':
      return (
        <Link className={cn(buttonVariants({ size: 'sm', variant: 'secondary' }))} key={action} to="/setup">
          Open setup
        </Link>
      );
    case 'open-integrations':
      return (
        <Link
          className={cn(buttonVariants({ size: 'sm', variant: 'secondary' }))}
          key={action}
          to="/integrations"
        >
          Open backup settings
        </Link>
      );
    default:
      return null;
  }
}

export function HubIssueList({
  issues,
  title = 'Issues',
  ...actions
}: IssueActionsProps extends never ? never : Omit<IssueActionsProps, 'issue'> & { issues: HubIssue[]; title?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
        <Badge variant="warning">{issues.length}</Badge>
      </div>
      {issues.length > 9 ? (
        <ul className="divide-y divide-border px-4">
          {issues.map((issue) => (
            <li className="flex items-start gap-3 py-2.5" key={issue.id}>
              {issue.severity === 'error' ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{issue.title}</p>
                {issue.detail ? (
                  <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground" title={issue.detail}>
                    {issue.detail}
                  </p>
                ) : null}
              </div>
              {issue.actions.length > 0 ? (
                <div className="flex shrink-0 flex-wrap justify-end gap-2 self-center">
                  {issue.actions.map((action) => (
                    <IssueAction action={action} issue={issue} key={action} {...actions} />
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid items-start gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {issues.map((issue) => (
            <li className="h-full rounded-lg bg-muted/40 px-3 py-3" key={issue.id}>
              <div className="flex min-w-0 items-start gap-3">
                {issue.severity === 'error' ? (
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                ) : (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{issue.title}</p>
                  {issue.detail ? (
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{issue.detail}</p>
                  ) : null}
                  {issue.actions.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {issue.actions.map((action) => (
                        <IssueAction action={action} issue={issue} key={action} {...actions} />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
