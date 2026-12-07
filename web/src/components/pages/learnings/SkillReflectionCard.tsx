import { Link } from 'react-router-dom';

import { badgeVariants } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { libraryCreateFromReportsLink, librarySkillLink } from '@/lib/learnings';
import { cn } from '@/lib/utils';
import type { CaptureEvent, SkillReflection } from '@/types';
import { openItemsLabel, TREND_BADGE } from './learnings-meta';

export function SkillReflectionCard({
  skill,
  inHub,
  openReports,
  pendingCount,
  onDismiss,
  dismissing,
  onReview,
  reviewing
}: {
  skill: SkillReflection;
  inHub: boolean;
  openReports: CaptureEvent[];
  pendingCount: number;
  onDismiss: () => void;
  dismissing: boolean;
  onReview: () => void;
  reviewing: boolean;
}) {
  const trend = TREND_BADGE[skill.trend];
  const showAction = pendingCount > 0;
  const openLabel = openItemsLabel({
    correctionCount: skill.openCorrectionCount,
    failureCount: skill.openFailureCount,
    noteCount: skill.openNoteCount
  });
  const actionText = inHub
    ? `${openLabel} open. Review applies the findings to the skill; dismiss clears them once handled.`
    : `${openLabel} open, but no skill named "${skill.skill}" exists in the hub. Create it to apply the reports, or dismiss them.`;

  return (
    <Card>
      <CardHeader>
        <div className="grid gap-1">
          <CardTitle>{skill.skill}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {[
              `${skill.successCount} success${skill.successCount === 1 ? '' : 'es'}`,
              `${skill.failureCount} failure${skill.failureCount === 1 ? '' : 's'}`,
              `${skill.correctionCount} correction${skill.correctionCount === 1 ? '' : 's'}`,
              `${skill.noteCount} note${skill.noteCount === 1 ? '' : 's'}`
            ].join(', ')}{' '}
            captured over {skill.totalEvents} event{skill.totalEvents === 1 ? '' : 's'}
          </p>
        </div>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger className={cn(badgeVariants({ variant: trend.variant }), 'cursor-help')} type="button">
              {trend.label}
            </TooltipTrigger>
            <TooltipContent>{trend.description}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </CardHeader>
      {skill.recentEvents.length > 0 || showAction ? (
        <CardContent className="grid gap-3">
          {skill.recentEvents.length > 0 ? (
            <ul className="grid gap-1.5">
              {skill.recentEvents.map((event) => (
                <li className="text-xs leading-5 text-foreground" key={event.id}>
                  <span className="font-mono text-2xs text-muted-foreground">[{event.type}]</span>{' '}
                  {event.summary}
                </li>
              ))}
            </ul>
          ) : null}
          {showAction ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <p className="text-xs leading-5 text-pretty text-muted-foreground">{actionText}</p>
              <div className="flex shrink-0 items-center gap-2">
                {inHub ? (
                  <Button loading={reviewing} onClick={onReview} size="sm">
                    Review &amp; apply
                  </Button>
                ) : null}
                {inHub ? (
                  <Link
                    className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                    to={librarySkillLink(skill.skill, { audit: true })}
                  >
                    Audit skill
                  </Link>
                ) : (
                  <Link
                    className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                    to={libraryCreateFromReportsLink(skill.skill, openReports)}
                  >
                    Create skill
                  </Link>
                )}
                <Button disabled={dismissing} onClick={onDismiss} size="sm" variant="ghost">
                  {dismissing ? 'Dismissing…' : 'Dismiss'}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
